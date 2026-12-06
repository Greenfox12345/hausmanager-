import { requireActivityActor } from "../beta-integration.activities.access";
import { createAdditionalActivityLog } from "../beta-integration.activities.audit";
import { z } from "zod";
import { router, protectedProcedure } from "../_core/trpc";
import { getDb, createActivityLog, getHouseholdById, dateToWallClockString } from "../db";
import {
  projectCreated,
  projectUpdated,
  projectDeleted,
  projectArchived,
  projectUnarchived,
  projectStatusChanged,
  projectPlanActivity,
} from "../activityTexts";
import { projects, projectHouseholds, tasks, taskDependencies, householdMembers } from "../../drizzle/schema";
import { eq, and, inArray, desc, asc } from "drizzle-orm";
import { wouldCreatePrerequisiteCycle, type TaskDependencyEdge } from "../../shared/taskDependencies";
import { resolveProjectVariableQuantity } from "../../shared/projectVariableQuantity";
import { analyseProjectVariableAvailability, isProjectRuntimeInputVariable, planTaskKey } from "../../shared/projectVariableAvailability";
import { normalizeShoppingItemDetails } from "../../shared/shoppingDetails";
import {
  planTemplates,
  planTemplateShoppingItems,
  planTemplateTaskItems,
  shoppingItems,
  projectsExtended,
  type PlanPhase,
  type PlanVariable,
  type ProjectPlanShoppingItem,
  type ProjectPlanTaskItem,
} from "../../drizzle/schema";

/** Alt-JSON beim Lesen verlustfrei vereinheitlichen; Updates dürfen details ausdrücklich leeren. */
function normalizePlanShoppingItems(items: ProjectPlanShoppingItem[], isUpdate = false) {
  return items.map(item => normalizeShoppingItemDetails(
    isUpdate && item.details === "" ? { ...item, notes: undefined } : item,
  ));
}

/** Resolve the member name for a given memberId (householdMembers.id). */
async function getMemberName(memberId: number): Promise<string> {
  const db = await getDb();
  if (!db) return "Unknown";
  const [m] = await db
    .select({ memberName: householdMembers.memberName })
    .from(householdMembers)
    .where(eq(householdMembers.id, memberId))
    .limit(1);
  return m?.memberName ?? "Unknown";
}

async function validateDependencyGraph(
  db: any,
  householdId: number,
  currentTaskId: number,
  prerequisites: number[] = [],
  followups: number[] = [],
  replaceExisting: boolean = false,
): Promise<{ prerequisites: number[]; followups: number[] }> {
  const normalizedPrerequisites = Array.from(new Set(prerequisites));
  const normalizedFollowups = Array.from(new Set(followups));
  const referencedIds = Array.from(new Set([currentTaskId, ...normalizedPrerequisites, ...normalizedFollowups]));

  if (normalizedPrerequisites.includes(currentTaskId) || normalizedFollowups.includes(currentTaskId)) {
    throw new Error("Eine Aufgabe kann nicht von sich selbst abhängen.");
  }

  const referencedTasks = await db.select({ id: tasks.id, householdId: tasks.householdId })
    .from(tasks)
    .where(inArray(tasks.id, referencedIds));
  if (referencedTasks.length !== referencedIds.length || referencedTasks.some((task: { householdId: number }) => task.householdId !== householdId)) {
    throw new Error("Alle verknüpften Aufgaben müssen zum selben Haushalt gehören.");
  }

  const householdTaskIds = (await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.householdId, householdId)))
    .map((task: { id: number }) => task.id);
  const existingDependencies: TaskDependencyEdge[] = householdTaskIds.length > 0
    ? await db.select({
      taskId: taskDependencies.taskId,
      dependsOnTaskId: taskDependencies.dependsOnTaskId,
      dependencyType: taskDependencies.dependencyType,
    }).from(taskDependencies).where(inArray(taskDependencies.taskId, householdTaskIds))
    : [];

  // Beim Ersetzen werden die Beziehungen der aktuell bearbeiteten Aufgabe
  // neu erstellt. Beim Ergänzen bleiben sie Teil der Zyklusprüfung.
  const graph = replaceExisting
    ? existingDependencies.filter(
      (dependency) => dependency.taskId !== currentTaskId && dependency.dependsOnTaskId !== currentTaskId,
    )
    : [...existingDependencies];
  for (const prerequisiteId of normalizedPrerequisites) {
    if (wouldCreatePrerequisiteCycle(currentTaskId, prerequisiteId, graph)) {
      throw new Error("Diese Voraussetzung würde einen zyklischen Aufgabenablauf erzeugen.");
    }
    graph.push({ taskId: currentTaskId, dependsOnTaskId: prerequisiteId, dependencyType: "prerequisite" });
  }
  for (const followupId of normalizedFollowups) {
    if (wouldCreatePrerequisiteCycle(followupId, currentTaskId, graph)) {
      throw new Error("Diese Folgeaufgabe würde einen zyklischen Aufgabenablauf erzeugen.");
    }
    graph.push({ taskId: followupId, dependsOnTaskId: currentTaskId, dependencyType: "prerequisite" });
  }

  return { prerequisites: normalizedPrerequisites, followups: normalizedFollowups };
}

async function insertDependencyIfMissing(
  db: any,
  taskId: number,
  dependsOnTaskId: number,
  dependencyType: "prerequisite" | "followup",
) {
  const [existing] = await db.select({ id: taskDependencies.id })
    .from(taskDependencies)
    .where(and(
      eq(taskDependencies.taskId, taskId),
      eq(taskDependencies.dependsOnTaskId, dependsOnTaskId),
      eq(taskDependencies.dependencyType, dependencyType),
    ))
    .limit(1);
  if (!existing) {
    await db.insert(taskDependencies).values({ taskId, dependsOnTaskId, dependencyType });
  }
}

async function insertBidirectionalDependencies(
  db: any,
  currentTaskId: number,
  prerequisites: number[],
  followups: number[],
) {
  for (const prerequisiteId of prerequisites) {
    await insertDependencyIfMissing(db, currentTaskId, prerequisiteId, "prerequisite");
    await insertDependencyIfMissing(db, prerequisiteId, currentTaskId, "followup");
  }
  for (const followupId of followups) {
    await insertDependencyIfMissing(db, currentTaskId, followupId, "followup");
    await insertDependencyIfMissing(db, followupId, currentTaskId, "prerequisite");
  }
}

/** Übernimmt alle Abhängigkeiten, deren Planaufgaben bereits als Projektaufgaben existieren. */
async function syncPlanTaskDependencies(
  db: any,
  householdId: number,
  projectId: number,
  planItems: ProjectPlanTaskItem[],
) {
  const householdTasks = await db.select({
    id: tasks.id,
    projectIds: tasks.projectIds,
    planTaskItemId: tasks.planTaskItemId,
  }).from(tasks).where(eq(tasks.householdId, householdId));
  const taskIdByPlanItemId = new Map<number, number>();
  householdTasks.forEach((task: any) => {
    if (task.planTaskItemId && task.projectIds?.includes(projectId)) {
      taskIdByPlanItemId.set(task.planTaskItemId, task.id);
    }
  });
  // Rückfall für bereits gestartete Projekte aus der Zeit vor planTaskItemId.
  for (const item of planItems) {
    if (item.id == null || taskIdByPlanItemId.has(item.id)) continue;
    const matchingTask = householdTasks.find((task: any) =>
      task.projectIds?.includes(projectId) && task.name === item.name,
    );
    if (matchingTask) taskIdByPlanItemId.set(item.id, matchingTask.id);
  }
  for (const item of planItems) {
    if (item.id == null) continue;
    const taskId = taskIdByPlanItemId.get(item.id);
    if (!taskId) continue;
    const prerequisites = (item.prerequisites ?? []).map((id) => taskIdByPlanItemId.get(id)).filter((id): id is number => id !== undefined);
    const followups = (item.followups ?? []).map((id) => taskIdByPlanItemId.get(id)).filter((id): id is number => id !== undefined);
    if (prerequisites.length || followups.length) {
      await insertBidirectionalDependencies(db, taskId, prerequisites, followups);
    }
  }
}

/**
 * Verknüpft erzeugte Aufgaben zusätzlich mit der Aufgabe, die einen benötigten
 * Eingabewert dokumentiert. So kann eine Folgeaufgabe erst abgeschlossen werden,
 * wenn der zugrunde liegende Projektwert tatsächlich erfasst wurde.
 */
async function syncVariableInputDependencies(
  db: any,
  householdId: number,
  projectId: number,
  planItems: ProjectPlanTaskItem[],
  availability: ReturnType<typeof analyseProjectVariableAvailability>,
) {
  const projectTasks = await db.select({ id: tasks.id, planTaskItemId: tasks.planTaskItemId, projectIds: tasks.projectIds })
    .from(tasks)
    .where(eq(tasks.householdId, householdId));
  const taskIdByPlanKey = new Map<string, number>();
  for (let index = 0; index < planItems.length; index += 1) {
    const planItem = planItems[index];
    if (planItem.id == null) continue;
    const projectTask = projectTasks.find((task: any) => (task.planTaskItemId === planItem.id || task.id === planItem.id) && task.projectIds?.includes(projectId));
    if (projectTask) {
      const taskKey = planTaskKey(planItem, index);
      taskIdByPlanKey.set(taskKey, projectTask.id);
      await db.update(tasks).set({ variableInputNames: availability.taskInputNamesByKey[taskKey] ?? [] }).where(eq(tasks.id, projectTask.id));
    }
  }

  for (const [taskKey, prerequisiteKeys] of Object.entries(availability.prerequisiteInputTaskKeysByKey)) {
    const taskId = taskIdByPlanKey.get(taskKey);
    if (!taskId) continue;
    for (const prerequisiteKey of prerequisiteKeys) {
      const prerequisiteTaskId = taskIdByPlanKey.get(prerequisiteKey);
      if (prerequisiteTaskId && prerequisiteTaskId !== taskId) {
        await insertBidirectionalDependencies(db, taskId, [prerequisiteTaskId], []);
      }
    }
  }
}

async function linkCreatedPlanTasks(
  db: any,
  createdTaskIds: number[],
  startedPlanItems: ProjectPlanTaskItem[],
  variableInputNamesByPlanTaskKey: Record<string, string[]> = {},
) {
  for (let index = 0; index < createdTaskIds.length; index += 1) {
    const taskId = createdTaskIds[index];
    const planTaskItemId = startedPlanItems[index]?.id;
    if (planTaskItemId == null) continue;
    await db.update(tasks).set({
      planTaskItemId,
      variableInputNames: variableInputNamesByPlanTaskKey[planTaskKey(startedPlanItems[index], index)] ?? [],
    }).where(eq(tasks.id, taskId));
  }
}

export const projectsRouter = router({
  // List all projects accessible to the household
  list: protectedProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Get projects where household is a participant
      const projectHouseholdRecords = await db
        .select()
        .from(projectHouseholds)
        .where(eq(projectHouseholds.householdId, input.householdId));

      if (projectHouseholdRecords.length === 0) {
        return [];
      }

      const projectIds = projectHouseholdRecords.map((ph) => ph.projectId);
      const projectList = await db
        .select()
        .from(projectsExtended)
        .where(inArray(projectsExtended.id, projectIds))
        .orderBy(desc(projectsExtended.createdAt));

      return projectList.map(project => ({
        ...project,
        planShoppingItems: Array.isArray(project.planShoppingItems)
          ? normalizePlanShoppingItems(project.planShoppingItems)
          : project.planShoppingItems,
      }));
    }),

  // Create a new project
  create: protectedProcedure
    .input(
      z.object({
        householdId: z.number(),
        memberId: z.number(),
        name: z.string().min(1),
        description: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        isNeighborhoodProject: z.boolean().default(false),
        enableVariables: z.boolean().default(false),
        planPhases: z.array(z.object({
          id: z.string().min(1),
          name: z.string().min(1),
          color: z.string().min(1),
          order: z.number().int().min(0),
          status: z.enum(["pending", "active", "completed"]).optional(),
        })).max(12).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Create project
      const result = await db.insert(projectsExtended).values({
        name: input.name,
        description: input.description,
        startDate: input.startDate ? new Date(input.startDate) : undefined,
        endDate: input.endDate ? new Date(input.endDate) : undefined,
        status: "planning",
        isNeighborhoodProject: input.isNeighborhoodProject,
        enableVariables: input.enableVariables,
        planPhases: input.planPhases,
        createdBy: input.memberId,
      });

      const projectId = Number(result[0].insertId);

      // Add household to project
      await db.insert(projectHouseholds).values({
        projectId,
        householdId: input.householdId,
      });

      // Activity log
      const household = await getHouseholdById(input.householdId);
      const lang = ((household?.language || "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar");
      const memberName = await getMemberName(input.memberId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "project",
        action: "projectCreated",
        description: projectCreated(lang, input.name, memberName, input.description),
        relatedItemId: projectId,
        metadata: { betaDetails: { projectId, startDate: input.startDate ?? null, endDate: input.endDate ?? null, isNeighborhoodProject: input.isNeighborhoodProject }, project: { name: input.name, description: input.description ?? null, status: "planned" } },
      });

      return { projectId };
    }),

  // Get all tasks (household tasks) accessible to the household for dependency selection
  getAvailableTasks: protectedProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const taskList = await db
        .select({
          id: tasks.id,
          name: tasks.name,
          dueDate: tasks.dueDate,
          projectIds: tasks.projectIds,
        })
        .from(tasks)
        .where(eq(tasks.householdId, input.householdId))
        .orderBy(desc(tasks.createdAt));

      // Convert Date objects to wall-clock strings to prevent Superjson UTC shift
      return taskList.map(t => ({
        ...t,
        dueDate: t.dueDate ? dateToWallClockString(t.dueDate) : null,
      }));
    }),

  // Add task dependencies
  addDependencies: protectedProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        prerequisites: z.array(z.number()).optional(),
        followups: z.array(z.number()).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const dependencies = await validateDependencyGraph(
        db, input.householdId, input.taskId, input.prerequisites, input.followups,
      );
      await insertBidirectionalDependencies(
        db, input.taskId, dependencies.prerequisites, dependencies.followups,
      );
      return { success: true };
    }),

  // Update task dependencies (replaces all existing dependencies)
  updateDependencies: protectedProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        prerequisites: z.array(z.number()).optional(),
        followups: z.array(z.number()).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const dependencies = await validateDependencyGraph(
        db, input.householdId, input.taskId, input.prerequisites, input.followups, true,
      );

      // Delete all existing dependencies for this task (both direct and mirrored)
      await db.delete(taskDependencies).where(eq(taskDependencies.taskId, input.taskId));
      
      // Also delete mirrored dependencies where this task is the target
      await db.delete(taskDependencies).where(eq(taskDependencies.dependsOnTaskId, input.taskId));

      await insertBidirectionalDependencies(
        db, input.taskId, dependencies.prerequisites, dependencies.followups,
      );
      return { success: true };
    }),

  // Get task dependencies
  getDependencies: protectedProcedure
    .input(z.object({ taskId: z.number(), householdId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Validate task belongs to household
      const task = await db.select().from(tasks).where(eq(tasks.id, input.taskId)).limit(1);
      if (!task[0] || task[0].householdId !== input.householdId) {
        throw new Error("Unauthorized: Task does not belong to your household");
      }

      const deps = await db
        .select()
        .from(taskDependencies)
        .where(eq(taskDependencies.taskId, input.taskId));

      return deps;
    }),

  // Get all task dependencies for household
  getAllDependencies: protectedProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Get all tasks for the household
      const householdTasks = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.householdId, input.householdId));

      if (householdTasks.length === 0) {
        return [];
      }

      const taskIds = householdTasks.map((t) => t.id);

      // Get all dependencies for these tasks
      const deps = await db
        .select()
        .from(taskDependencies)
        .where(inArray(taskDependencies.taskId, taskIds));

      return deps;
    }),
  
  // Get dependencies for a specific task
  getTaskDependencies: protectedProcedure
    .input(z.object({ taskId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Get prerequisites (tasks that must be completed before this task)
      const prerequisiteDeps = await db
        .select({
          id: tasks.id,
          name: tasks.name,
        })
        .from(taskDependencies)
        .innerJoin(tasks, eq(taskDependencies.dependsOnTaskId, tasks.id))
        .where(
          and(
            eq(taskDependencies.taskId, input.taskId),
            eq(taskDependencies.dependencyType, "prerequisite")
          )
        );

      // Get followups (tasks that should follow this task)
      const followupDeps = await db
        .select({
          id: tasks.id,
          name: tasks.name,
        })
        .from(taskDependencies)
        .innerJoin(tasks, eq(taskDependencies.dependsOnTaskId, tasks.id))
        .where(
          and(
            eq(taskDependencies.taskId, input.taskId),
            eq(taskDependencies.dependencyType, "followup")
          )
        );

      return {
        prerequisites: prerequisiteDeps,
        followups: followupDeps,
      };
    }),

  // Add household to project (multi-household collaboration)
  addHouseholdToProject: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        householdId: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Check if household is already part of the project
      const existing = await db
        .select()
        .from(projectHouseholds)
        .where(
          and(
            eq(projectHouseholds.projectId, input.projectId),
            eq(projectHouseholds.householdId, input.householdId)
          )
        );

      if (existing.length > 0) {
        throw new Error("Household is already part of this project");
      }

      // Add household to project
      await db.insert(projectHouseholds).values({
        projectId: input.projectId,
        householdId: input.householdId,
      });

      return { success: true };
    }),

  // Update project
  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        name: z.string().min(1).optional(),
        description: z.string().optional(),
        status: z.enum(["planning", "active", "completed", "cancelled"]).optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        isNeighborhoodProject: z.boolean().optional(),
        enableVariables: z.boolean().optional(),
        planPhases: z.array(z.object({
          id: z.string().min(1),
          name: z.string().min(1),
          color: z.string().min(1),
          order: z.number().int().min(0),
          status: z.enum(["pending", "active", "completed"]).optional(),
        })).max(12).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Fetch existing project to detect changes
      const [existing] = await db.select().from(projects).where(eq(projects.id, input.id)).limit(1);
      const [membership] = await db.select({ projectId: projectHouseholds.projectId }).from(projectHouseholds).where(and(eq(projectHouseholds.projectId, input.id), eq(projectHouseholds.householdId, input.householdId))).limit(1);
      if (!existing || !membership) throw new Error("Projekt wurde im Haushalt nicht gefunden");

      const { id, householdId, memberId, ...updateData } = input;
      
      // Convert date strings to Date objects if provided
      const processedData: Record<string, unknown> = { ...updateData };
      if (updateData.startDate) {
        processedData.startDate = new Date(updateData.startDate);
      }
      if (updateData.endDate) {
        processedData.endDate = new Date(updateData.endDate);
      }

      await db.update(projectsExtended).set(processedData).where(eq(projectsExtended.id, id));

      // Build change summary
      const changeParts: string[] = [];
      if (updateData.name && existing && updateData.name !== existing.name) {
        changeParts.push(`Name: „${existing.name}" → „${updateData.name}"`);
      }
      if (updateData.status && existing && updateData.status !== existing.status) {
        changeParts.push(`Status: ${existing.status} → ${updateData.status}`);
      }
      if (updateData.description !== undefined && existing && updateData.description !== existing.description) {
        changeParts.push(`Beschreibung geändert`);
      }

      // Activity log
      const household = await getHouseholdById(householdId);
      const lang = ((household?.language || "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar");
      const memberName = await getMemberName(memberId);
      const projectName = updateData.name ?? existing?.name ?? `#${id}`;

      // If only status changed, use dedicated status-change log
      if (updateData.status && changeParts.length === 1 && changeParts[0].startsWith("Status:")) {
        await createActivityLog({
          householdId,
          memberId,
          activityType: "project",
          action: "projectStatusChanged",
          description: projectStatusChanged(lang, projectName, memberName, updateData.status),
          relatedItemId: id,
          metadata: { project: { name: projectName, status: updateData.status, previousStatus: existing?.status ?? null } },
        });
      } else {
        await createActivityLog({
          householdId,
          memberId,
          activityType: "project",
          action: "projectUpdated",
          description: projectUpdated(lang, projectName, memberName, changeParts.length > 0 ? changeParts.join(", ") : undefined),
          relatedItemId: id,
          metadata: { betaDetails: { projectId: id, previousValues: { name: existing.name, description: existing.description, startDate: existing.startDate, endDate: existing.endDate, status: existing.status }, changedFields: Object.keys(processedData), newValues: processedData }, project: { name: projectName, description: updateData.description ?? existing?.description ?? null, changes: changeParts } },
        });
      }

      return { success: true };
    }),

  // Delete project
  delete: protectedProcedure
    .input(z.object({ id: z.number(), householdId: z.number(), memberId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Fetch project name before deletion
      const [project] = await db.select().from(projects).where(eq(projects.id, input.id)).limit(1);
      const [membership] = await db.select({ projectId: projectHouseholds.projectId }).from(projectHouseholds).where(and(eq(projectHouseholds.projectId, input.id), eq(projectHouseholds.householdId, input.householdId))).limit(1);
      if (!project || !membership) throw new Error("Projekt wurde im Haushalt nicht gefunden");
      const projectName = project?.name ?? `#${input.id}`;

      // Delete project households first (foreign key constraint)
      await db.delete(projectHouseholds).where(eq(projectHouseholds.projectId, input.id));

      // Delete project
      await db.delete(projects).where(eq(projects.id, input.id));

      // Activity log
      const household = await getHouseholdById(input.householdId);
      const lang = ((household?.language || "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar");
      const memberName = await getMemberName(input.memberId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "project",
        action: "projectDeleted",
        description: projectDeleted(lang, projectName, memberName),
        relatedItemId: input.id,
        metadata: { betaDetails: { projectId: input.id, deletedProject: { name: project.name, description: project.description, status: project.status, startDate: project.startDate, endDate: project.endDate } } },
      });

      return { success: true };
    }),

  // Archive project
  archive: protectedProcedure
    .input(z.object({ id: z.number(), householdId: z.number(), memberId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const [project] = await db.select().from(projects).where(eq(projects.id, input.id)).limit(1);
      const [membership] = await db.select({ projectId: projectHouseholds.projectId }).from(projectHouseholds).where(and(eq(projectHouseholds.projectId, input.id), eq(projectHouseholds.householdId, input.householdId))).limit(1);
      if (!project || !membership) throw new Error("Projekt wurde im Haushalt nicht gefunden");

      await db.update(projects).set({ isArchived: true }).where(eq(projects.id, input.id));

      // Activity log
      const household = await getHouseholdById(input.householdId);
      const lang = ((household?.language || "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar");
      const memberName = await getMemberName(input.memberId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "project",
        action: "projectArchived",
        description: projectArchived(lang, project?.name ?? `#${input.id}`, memberName),
        relatedItemId: input.id,
        metadata: { betaDetails: { projectId: input.id, previousArchived: project.isArchived, isArchived: true } },
      });

      return { success: true };
    }),

  // Unarchive project
  unarchive: protectedProcedure
    .input(z.object({ id: z.number(), householdId: z.number(), memberId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const [project] = await db.select().from(projects).where(eq(projects.id, input.id)).limit(1);
      const [membership] = await db.select({ projectId: projectHouseholds.projectId }).from(projectHouseholds).where(and(eq(projectHouseholds.projectId, input.id), eq(projectHouseholds.householdId, input.householdId))).limit(1);
      if (!project || !membership) throw new Error("Projekt wurde im Haushalt nicht gefunden");

      await db.update(projects).set({ isArchived: false }).where(eq(projects.id, input.id));

      // Activity log
      const household = await getHouseholdById(input.householdId);
      const lang = ((household?.language || "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar");
      const memberName = await getMemberName(input.memberId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "project",
        action: "projectUnarchived",
        description: projectUnarchived(lang, project?.name ?? `#${input.id}`, memberName),
        relatedItemId: input.id,
        metadata: { betaDetails: { projectId: input.id, previousArchived: project.isArchived, isArchived: false } },
      });

      return { success: true };
    }),

  // Update bidirectional dependencies
  updateBidirectionalDependencies: protectedProcedure
    .input(
      z.object({
        householdId: z.number(),
        dependencies: z.array(
          z.object({
            taskId: z.number(),
            type: z.enum(["prerequisite", "followup"]),
          })
        ),
        currentTaskId: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const prerequisites = input.dependencies
        .filter((dependency) => dependency.type === "prerequisite")
        .map((dependency) => dependency.taskId);
      const followups = input.dependencies
        .filter((dependency) => dependency.type === "followup")
        .map((dependency) => dependency.taskId);
      const dependencies = await validateDependencyGraph(
        db, input.householdId, input.currentTaskId, prerequisites, followups,
      );
      await insertBidirectionalDependencies(
        db, input.currentTaskId, dependencies.prerequisites, dependencies.followups,
      );

      return { success: true };
    }),
});
// ─── Plan-Integration ──────────────────────────────────────────────────────────
// Diese Prozeduren werden dem projectsRouter nachträglich hinzugefügt.
// Da TypeScript keine direkte Erweiterung von router()-Objekten erlaubt,
// exportieren wir einen separaten planProjectsRouter.

/**
 * Löst einen VAR-String in eine Dezimalzahl auf.
 * Wenn der Wert ein VAR-Name ist (z.B. "VARGitterLänge"), wird der Wert
 * aus der Variablen-Map geholt und als Dezimalzahl zurückgegeben.
 * Wenn der Wert bereits eine Zahl ist, wird sie direkt zurückgegeben.
 * Wenn nicht auflösbar, wird null zurückgegeben.
 */
/** Ersetzt alle VARName-Tokens in einem Text durch berechnete Werte */
function resolveVarText(
  text: string | null | undefined,
  _variables: PlanVariable[]
): string | null {
  return text ?? null;
}

function resolveVarQuantity(
  quantity: string | null | undefined,
  variables: PlanVariable[]
): string | null {
  return resolveProjectVariableQuantity(quantity, variables);
}

/**
 * Verhindert, dass eine Phase Aufgaben oder Einkaufsartikel mit Werten startet,
 * die weder bereits im Projekt gespeichert sind noch in einer gleichzeitig
 * erzeugten Eingabeaufgabe dokumentiert werden können.
 */
function assertStartedItemsHaveAvailableVariables(
  variables: PlanVariable[],
  phases: Array<{ id: string; order: number; name: string }>,
  taskItems: ProjectPlanTaskItem[],
  shoppingItems: ProjectPlanShoppingItem[],
  selectedPhaseIds: string[] | null,
) {
  const analysis = analyseProjectVariableAvailability(variables, phases, taskItems, shoppingItems);
  const shouldStartTask = (task: ProjectPlanTaskItem) => selectedPhaseIds === null || !task.phaseId || selectedPhaseIds.includes(task.phaseId);
  const shouldStartShopping = (item: ProjectPlanShoppingItem) => selectedPhaseIds === null || !item.phaseId || selectedPhaseIds.includes(item.phaseId);
  const selectedTaskKeys = new Set(taskItems
    .map((task, index) => ({ task, key: planTaskKey(task, index) }))
    .filter(({ task }) => shouldStartTask(task))
    .map(({ key }) => key));
  const messages = new Set<string>();

  for (let index = 0; index < taskItems.length; index += 1) {
    const task = taskItems[index];
    if (!shouldStartTask(task)) continue;
    const key = planTaskKey(task, index);
    const unresolved = analysis.unresolvedNamesByTaskKey[key] ?? [];
    if (unresolved.length > 0) {
      messages.add(`Aufgabe „${task.name}“ verwendet nicht auflösbare Variablen: ${unresolved.join(", ")}.`);
    }
    for (const inputName of analysis.requiredInputNamesByTaskKey[key] ?? []) {
      if (analysis.availableInputNames.includes(inputName)) continue;
      const sourceTaskKey = analysis.inputTaskKeyByName[inputName];
      if (!sourceTaskKey || !selectedTaskKeys.has(sourceTaskKey)) {
        messages.add(`Für Aufgabe „${task.name}“ muss „${inputName}“ vorher in einer gestarteten Eingabeaufgabe erfasst werden.`);
      } else {
        const sourcePhaseId = analysis.taskPhaseIdByKey[sourceTaskKey] ?? null;
        const dependentPhaseId = task.phaseId ?? null;
        if (selectedPhaseIds !== null && sourcePhaseId && dependentPhaseId && sourcePhaseId !== dependentPhaseId) {
          messages.add(`Aufgabe „${task.name}“ verwendet „${inputName}“ aus einer gleichzeitig gestarteten früheren Phase. Starte die Folgephase erst nach der dokumentierten Eingabe.`);
        }
      }
    }
  }

  for (let shoppingIndex = 0; shoppingIndex < shoppingItems.length; shoppingIndex += 1) {
    const item = shoppingItems[shoppingIndex];
    if (!shouldStartShopping(item)) continue;
    const key = `index:${shoppingIndex}`;
    const unresolved = analysis.unresolvedNamesByShoppingKey[key] ?? [];
    if (unresolved.length > 0) {
      messages.add(`Einkaufsartikel „${item.name}“ verwendet nicht auflösbare Variablen: ${unresolved.join(", ")}.`);
    }
    for (const inputName of analysis.requiredInputNamesByShoppingKey[key] ?? []) {
      if (!analysis.availableInputNames.includes(inputName)) {
        messages.add(`Für Einkaufsartikel „${item.name}“ muss „${inputName}“ bereits als Projektwert erfasst sein.`);
      }
    }
  }

  if (messages.size > 0) {
    throw new Error(Array.from(messages).join(" "));
  }
  return analysis;
}

export const planProjectsRouter = router({
  /** Projekt aus einer Plankiste-Vorlage erstellen */
  createFromTemplate: protectedProcedure
    .input(z.object({
      householdId: z.number(),
      memberId: z.number(),
      templateId: z.number(),
      name: z.string().optional(),
      description: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = (await getDb())!;
      const [template] = await db.select().from(planTemplates).where(eq(planTemplates.id, input.templateId));
      if (!template || template.householdId !== input.householdId) throw new Error("Vorlage nicht gefunden");
      const shoppingItemRows = await db.select().from(planTemplateShoppingItems)
        .where(eq(planTemplateShoppingItems.templateId, input.templateId))
        .orderBy(asc(planTemplateShoppingItems.sortOrder));
      const taskItemRows = await db.select().from(planTemplateTaskItems)
        .where(eq(planTemplateTaskItems.templateId, input.templateId))
        .orderBy(asc(planTemplateTaskItems.sortOrder));
      const [result] = await db.insert(projectsExtended).values({
        name: input.name ?? template.name,
        description: input.description ?? template.description ?? undefined,
        status: "planning",
        isNeighborhoodProject: false,
        createdBy: input.memberId,
        planTemplateId: input.templateId,
        planPhases: (template.phases ?? []) as PlanPhase[],
        planVariables: (template.variables ?? []) as PlanVariable[],
        enableVariables: template.enableVariables,
        planShoppingItems: shoppingItemRows.map((item, idx) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity ?? undefined,
          unitId: item.unitId ?? undefined,
          categoryId: item.categoryId ?? undefined,
          details: normalizeShoppingItemDetails(item).details,
          phaseId: (item as any).phaseId ?? undefined,
          sortOrder: item.sortOrder ?? idx,
        })) as ProjectPlanShoppingItem[],
        planTaskItems: taskItemRows.map((item, idx) => ({
          id: item.id,
          name: item.name,
          description: item.description ?? undefined,
          phaseId: item.phaseId ?? undefined,
          sortOrder: item.sortOrder ?? idx,
          repeatType: item.frequency ?? undefined,
          repeatInterval: item.repeatInterval ?? undefined,
          repeatUnit: item.repeatUnit ?? undefined,
          daysOffset: item.dueDaysFromStart ?? undefined,
          prerequisites: (item.prerequisiteItemIds ?? []).map((p: any) => typeof p === "object" ? p.id : p),
          followups: (item.followupItemIds ?? []).map((f: any) => typeof f === "object" ? f.id : f),
          variableInputNames: (item.variableInputNames ?? []) as string[],
        })) as ProjectPlanTaskItem[],
      });
      const projectId = Number(result.insertId);
      await db.insert(projectHouseholds).values({ projectId, householdId: input.householdId });
      const household = await getHouseholdById(input.householdId);
      const lang = ((household?.language || "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar");
      const memberName = await getMemberName(input.memberId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "project",
        action: "projectCreated",
        description: projectCreated(lang, template.name, memberName),
        relatedItemId: projectId,
      });
      return { projectId };
    }),

  /** Plan-Daten eines Projekts aktualisieren (Variablen, Phasen, Items) */
  updatePlanData: protectedProcedure
    .input(z.object({
      projectId: z.number(),
      planPhases: z.any().optional(),
      planVariables: z.any().optional(),
      planShoppingItems: z.any().optional(),
      planTaskItems: z.any().optional(),
      enableVariables: z.boolean().optional(),
    }))
    .mutation(async ({ input }) => {
      const db = (await getDb())!;
      const updateData: Record<string, any> = {};
      if (input.planPhases !== undefined) updateData.planPhases = input.planPhases;
      if (input.planVariables !== undefined) updateData.planVariables = input.planVariables;
      if (input.planShoppingItems !== undefined) updateData.planShoppingItems = Array.isArray(input.planShoppingItems)
        ? normalizePlanShoppingItems(input.planShoppingItems, true)
        : input.planShoppingItems;
      if (input.planTaskItems !== undefined) updateData.planTaskItems = input.planTaskItems;
      if (input.enableVariables !== undefined) updateData.enableVariables = input.enableVariables;
      await db.update(projectsExtended).set(updateData).where(eq(projectsExtended.id, input.projectId));
      return { success: true };
    }),

  /** Projekt starten: Aufgaben und Einkäufe aus dem Plan übertragen */
  /** Projekt starten: Aufgaben und Einkäufe aus dem Plan übertragen */
  startProject: protectedProcedure
    .input(z.object({
      projectId: z.number(),
      householdId: z.number(),
      memberId: z.number(),
      startDate: z.string().optional(),
      phasesToStart: z.array(z.string()).optional(),
      variableValues: z.record(z.string(), z.string()).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = (await getDb())!;
      const [project] = await db.select().from(projectsExtended).where(eq(projectsExtended.id, input.projectId));
      if (!project) throw new Error("Projekt nicht gefunden");
      const [membership] = await db.select({ projectId: projectHouseholds.projectId }).from(projectHouseholds).where(and(eq(projectHouseholds.projectId, input.projectId), eq(projectHouseholds.householdId, input.householdId))).limit(1);
      if (!membership) throw new Error("Projekt wurde im Haushalt nicht gefunden");
      const startDate = input.startDate ? new Date(input.startDate) : new Date();
      const variables = (project.planVariables ?? []) as PlanVariable[];
      let updatedVariables = variables;
      if (input.variableValues && Object.keys(input.variableValues).length > 0) {
        updatedVariables = variables.map(v => {
          const newVal = input.variableValues![v.name];
          return newVal !== undefined ? { ...v, value: newVal } as PlanVariable : v;
        }) as PlanVariable[];
      }
      const phases = (project.planPhases ?? []) as Array<{ id: string; name: string; color: string; order: number; status?: string }>;
      const phasesToStart = input.phasesToStart ?? null;
      if (phasesToStart?.some(id => !phases.some(phase => phase.id === id))) throw new Error("Projektphase wurde nicht gefunden");
      const taskItemsList = (project.planTaskItems ?? []) as ProjectPlanTaskItem[];
      const shoppingItemsList = normalizePlanShoppingItems((project.planShoppingItems ?? []) as ProjectPlanShoppingItem[]);
      const variableAvailability = assertStartedItemsHaveAvailableVariables(updatedVariables, phases, taskItemsList, shoppingItemsList, phasesToStart);
      const updatedPhases = phases.map(ph => ({
        ...ph,
        status: ((phasesToStart === null || phasesToStart.includes(ph.id)) ? "active" : (ph.status ?? "pending")) as "active" | "completed" | "pending",
      }));
      if (input.variableValues && Object.keys(input.variableValues).length > 0) {
        await db.update(projectsExtended).set({ planVariables: updatedVariables as PlanVariable[] }).where(eq(projectsExtended.id, input.projectId));
      }
      if (phases.length > 0) {
        await db.update(projectsExtended).set({ planPhases: updatedPhases as any }).where(eq(projectsExtended.id, input.projectId));
      }
      const createdTaskIds: number[] = [];
      const createdShoppingIds: number[] = [];
      for (const item of taskItemsList) {
        const phaseId = (item as any).phaseId;
        if (phasesToStart !== null && phaseId && !phasesToStart.includes(phaseId)) continue;
        // Übertragung beim initialen Projektstart mit vorbereiteter Variableneingabe
        let dueDate: Date | undefined;
        if (item.daysOffset != null) {
          dueDate = new Date(startDate);
          dueDate.setDate(dueDate.getDate() + item.daysOffset);
        }
        const [res] = await db.insert(tasks).values({
          householdId: input.householdId,
          name: resolveVarText(item.name, updatedVariables) ?? item.name,
          description: resolveVarText(item.description, updatedVariables),
          assignedTo: [],
          frequency: (item.repeatType as any) ?? "once",
          repeatInterval: item.repeatInterval ?? null,
          repeatUnit: (item.repeatUnit as any) ?? null,
          durationDays: 0,
          durationMinutes: 0,
          enableRotation: false,
          dueDate: dueDate,
          isCompleted: false,
          createdBy: input.memberId,
          projectIds: [input.projectId],
        });
        createdTaskIds.push(Number(res.insertId));
      }
      for (const item of shoppingItemsList) {
        const phaseId = (item as any).phaseId;
        if (phasesToStart !== null && phaseId && !phasesToStart.includes(phaseId)) continue;
        const [res] = await db.insert(shoppingItems).values({
          householdId: input.householdId,
          name: item.name,
          categoryId: item.categoryId ?? null,
          quantity: resolveVarQuantity(item.quantity, updatedVariables),
          unitId: item.unitId ?? null,
          details: item.details,
          addedBy: input.memberId,
          isCompleted: false,
        });
        createdShoppingIds.push(Number(res.insertId));
      }
      if (createdShoppingIds.length > 0) {
        await db.update(shoppingItems).set({ projectId: input.projectId }).where(inArray(shoppingItems.id, createdShoppingIds));
      }
      await linkCreatedPlanTasks(
        db,
        createdTaskIds,
        taskItemsList.filter((item) => {
          const phaseId = (item as any).phaseId;
          return phasesToStart === null || !phaseId || phasesToStart.includes(phaseId);
        }),
        variableAvailability.taskInputNamesByKey,
      );
      await syncPlanTaskDependencies(db, input.householdId, input.projectId, taskItemsList);
      await syncVariableInputDependencies(db, input.householdId, input.projectId, taskItemsList, variableAvailability);
      await db.update(projectsExtended).set({ status: "active", startDate: startDate }).where(eq(projectsExtended.id, input.projectId));
      const household = await getHouseholdById(input.householdId);
      const lang = ((household?.language || "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar");
      const memberName = await getMemberName(input.memberId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "project",
        action: "projectStatusChanged",
        description: projectStatusChanged(lang, project.name, memberName, "active"),
        relatedItemId: input.projectId,
        metadata: { project: { name: project.name, previousStatus: project.status, status: "active" }, betaDetails: { projectId: input.projectId, startDate: startDate.toISOString(), createdTaskIds, createdShoppingIds, activatedPhaseIds: phasesToStart ?? phases.map(phase => phase.id), variableValues: input.variableValues ?? {} } },
      });
      return { createdTaskIds, createdShoppingIds };
    }),

  /** Weitere Phase eines laufenden Projekts starten */
  startPhase: protectedProcedure
    .input(z.object({
      projectId: z.number(),
      householdId: z.number(),
      memberId: z.number(),
      phaseId: z.string(),
      startDate: z.string().optional(),
      variableValues: z.record(z.string(), z.string()).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = (await getDb())!;
      const [project] = await db.select().from(projectsExtended).where(eq(projectsExtended.id, input.projectId));
      if (!project) throw new Error("Projekt nicht gefunden");
      const [membership] = await db.select({ projectId: projectHouseholds.projectId }).from(projectHouseholds).where(and(eq(projectHouseholds.projectId, input.projectId), eq(projectHouseholds.householdId, input.householdId))).limit(1);
      if (!membership) throw new Error("Projekt wurde im Haushalt nicht gefunden");
      const startDate = input.startDate ? new Date(input.startDate) : new Date();
      const variables = (project.planVariables ?? []) as PlanVariable[];
      let updatedVariables = variables;
      if (input.variableValues && Object.keys(input.variableValues).length > 0) {
        updatedVariables = variables.map(v => {
          const newVal = input.variableValues![v.name];
          return newVal !== undefined ? { ...v, value: newVal } as PlanVariable : v;
        }) as PlanVariable[];
      }
      const phases = (project.planPhases ?? []) as Array<{ id: string; name: string; color: string; order: number; status?: string }>;
      const phase = phases.find(candidate => candidate.id === input.phaseId);
      if (!phase) throw new Error("Projektphase wurde nicht gefunden");
      const taskItemsList = (project.planTaskItems ?? []) as ProjectPlanTaskItem[];
      const shoppingItemsList = normalizePlanShoppingItems((project.planShoppingItems ?? []) as ProjectPlanShoppingItem[]);
      const variableAvailability = assertStartedItemsHaveAvailableVariables(updatedVariables, phases, taskItemsList, shoppingItemsList, [input.phaseId]);
      const updatedPhases = phases.map(ph => ph.id === input.phaseId ? { ...ph, status: "active" as const } : ph);
      if (input.variableValues && Object.keys(input.variableValues).length > 0) {
        await db.update(projectsExtended).set({ planVariables: updatedVariables as PlanVariable[] }).where(eq(projectsExtended.id, input.projectId));
      }
      await db.update(projectsExtended).set({ planPhases: updatedPhases as any }).where(eq(projectsExtended.id, input.projectId));
      const createdTaskIds: number[] = [];
      const createdShoppingIds: number[] = [];
      for (const item of taskItemsList) {
        if ((item as any).phaseId !== input.phaseId) continue;
        // Übertragung beim späteren Phasenstart
        let dueDate: Date | undefined;
        if (item.daysOffset != null) {
          dueDate = new Date(startDate);
          dueDate.setDate(dueDate.getDate() + item.daysOffset);
        }
        const [res] = await db.insert(tasks).values({
          householdId: input.householdId,
          name: resolveVarText(item.name, updatedVariables) ?? item.name,
          description: resolveVarText(item.description, updatedVariables),
          assignedTo: [],
          frequency: (item.repeatType as any) ?? "once",
          repeatInterval: item.repeatInterval ?? null,
          repeatUnit: (item.repeatUnit as any) ?? null,
          durationDays: 0,
          durationMinutes: 0,
          enableRotation: false,
          dueDate: dueDate,
          isCompleted: false,
          createdBy: input.memberId,
          projectIds: [input.projectId],
        });
        createdTaskIds.push(Number(res.insertId));
      }
      for (const item of shoppingItemsList) {
        if ((item as any).phaseId !== input.phaseId) continue;
        const [res] = await db.insert(shoppingItems).values({
          householdId: input.householdId,
          name: item.name,
          categoryId: item.categoryId ?? null,
          quantity: resolveVarQuantity(item.quantity, updatedVariables),
          unitId: item.unitId ?? null,
          details: item.details,
          addedBy: input.memberId,
          isCompleted: false,
        });
        createdShoppingIds.push(Number(res.insertId));
      }
      if (createdShoppingIds.length > 0) {
        await db.update(shoppingItems).set({ projectId: input.projectId }).where(inArray(shoppingItems.id, createdShoppingIds));
      }
      await linkCreatedPlanTasks(
        db,
        createdTaskIds,
        taskItemsList.filter((item) => (item as any).phaseId === input.phaseId),
        variableAvailability.taskInputNamesByKey,
      );
      await syncPlanTaskDependencies(db, input.householdId, input.projectId, taskItemsList);
      await syncVariableInputDependencies(db, input.householdId, input.projectId, taskItemsList, variableAvailability);
      try {
      const household = await getHouseholdById(input.householdId);
      await createAdditionalActivityLog({ householdId: input.householdId, memberId: actor.id, activityType: "project", action: "project_phase_started", description: projectPlanActivity((household?.language ?? "de") as "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar", project.name, "phase_started", phase.name), relatedItemId: input.projectId, metadata: { projectId: input.projectId, phaseId: input.phaseId, phaseName: phase.name, previousPhaseStatus: phase.status ?? "pending", phaseStatus: "active", startDate: startDate.toISOString(), createdTaskIds, createdShoppingIds, variableValues: input.variableValues ?? {} } });
      } catch (error) { console.error("[Beta integration] Auxiliary phase metadata unavailable", error); }
      return { createdTaskIds, createdShoppingIds };
    }),

  /** Phase eines normalen Projekts aktivieren, ohne bereits existierende Aufgaben zu kopieren. */
  activateExistingPhase: protectedProcedure
    .input(z.object({ projectId: z.number(), phaseId: z.string(), householdId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const actor = await requireActivityActor(ctx, input);
      const db = (await getDb())!;
      const [project] = await db.select().from(projectsExtended).where(eq(projectsExtended.id, input.projectId));
      if (!project) throw new Error("Projekt nicht gefunden");
      const [membership] = await db.select({ projectId: projectHouseholds.projectId }).from(projectHouseholds).where(and(eq(projectHouseholds.projectId, input.projectId), eq(projectHouseholds.householdId, input.householdId))).limit(1);
      if (!membership) throw new Error("Projekt wurde im Haushalt nicht gefunden");
      const phases = (project.planPhases ?? []) as Array<{ id: string; name: string; color: string; order: number; status?: string }>;
      if (!phases.some((phase) => phase.id === input.phaseId)) throw new Error("Projektphase nicht gefunden");
      const updatedPhases = phases.map((phase) => phase.id === input.phaseId ? { ...phase, status: "active" as const } : phase);
      const planItems = (project.planTaskItems ?? []) as ProjectPlanTaskItem[];
      const availability = analyseProjectVariableAvailability(
        (project.planVariables ?? []) as PlanVariable[],
        phases,
        planItems,
        normalizePlanShoppingItems((project.planShoppingItems ?? []) as ProjectPlanShoppingItem[]),
      );
      await db.update(projectsExtended).set({
        planPhases: updatedPhases as PlanPhase[],
        status: project.status === "planning" ? "active" : project.status,
      }).where(eq(projectsExtended.id, input.projectId));
      await syncVariableInputDependencies(db, input.householdId, input.projectId, planItems, availability);
      return { success: true };
    }),

  /** Eingabe-Variablen eines Projekts zurücksetzen (Werte löschen, Grenzen behalten) */
  resetInputVariables: protectedProcedure
    .input(z.object({ projectId: z.number() }))
    .mutation(async ({ input }) => {
      const db = (await getDb())!;
      const [project] = await db.select().from(projectsExtended).where(eq(projectsExtended.id, input.projectId));
      if (!project) throw new Error("Projekt nicht gefunden");
      const variables = (project.planVariables ?? []) as PlanVariable[];
      // Eingabe-Variablen: keine Definition aus anderen Variablen (kein VAR im value)
      const resetVars = variables.map(v => {
        const isInputVar = !v.value || !v.value.includes("VAR");
        if (isInputVar) {
          return { ...v, value: undefined }; // Wert löschen, min/max/locked bleiben
        }
        return v;
      });
      await db.update(projectsExtended).set({ planVariables: resetVars }).where(eq(projectsExtended.id, input.projectId));
      return { success: true, resetCount: resetVars.filter((v, i) => v.value === undefined && variables[i].value !== undefined).length };
    }),

  /** Eine bestehende Projektaufgabe einer Phase zuordnen oder phasenlos machen. */
  assignTaskPhase: protectedProcedure
    .input(z.object({
      householdId: z.number(),
      projectId: z.number(),
      taskId: z.number(),
      phaseId: z.string().nullable(),
    }))
    .mutation(async ({ input }) => {
      const db = (await getDb())!;
      const [membership] = await db.select({ projectId: projectHouseholds.projectId })
        .from(projectHouseholds)
        .where(and(eq(projectHouseholds.projectId, input.projectId), eq(projectHouseholds.householdId, input.householdId)))
        .limit(1);
      if (!membership) throw new Error("Projekt gehört nicht zu diesem Haushalt");

      const [task] = await db.select({ id: tasks.id, name: tasks.name, description: tasks.description, projectIds: tasks.projectIds, householdId: tasks.householdId })
        .from(tasks).where(eq(tasks.id, input.taskId)).limit(1);
      if (!task || task.householdId !== input.householdId || !(task.projectIds ?? []).includes(input.projectId)) {
        throw new Error("Aufgabe gehört nicht zu diesem Projekt");
      }

      const [project] = await db.select().from(projectsExtended).where(eq(projectsExtended.id, input.projectId)).limit(1);
      if (!project) throw new Error("Projekt nicht gefunden");
      const phases = (project.planPhases ?? []) as PlanPhase[];
      if (input.phaseId && !phases.some((phase) => phase.id === input.phaseId)) {
        throw new Error("Projektphase nicht gefunden");
      }

      const items = (project.planTaskItems ?? []) as ProjectPlanTaskItem[];
      const existingIndex = items.findIndex((item: any) => Number(item.id ?? item.taskId) === input.taskId);
      const updatedItems = existingIndex >= 0
        ? items.map((item: any, index) => index === existingIndex ? { ...item, phaseId: input.phaseId ?? undefined } : item)
        : [...items, {
            id: input.taskId,
            name: task.name,
            description: task.description ?? undefined,
            phaseId: input.phaseId ?? undefined,
            sortOrder: items.length,
          } as ProjectPlanTaskItem];
      await db.update(projectsExtended).set({ planTaskItems: updatedItems }).where(eq(projectsExtended.id, input.projectId));
      return { success: true };
    }),

  /** Legt fest, in welcher bestehenden Projektaufgabe eine Durchlaufvariable eingegeben wird. */
  assignVariableInputTask: protectedProcedure
    .input(z.object({
      householdId: z.number(),
      projectId: z.number(),
      taskId: z.number().nullable(),
      variableName: z.string().trim().min(1).max(191),
    }))
    .mutation(async ({ input }) => {
      const db = (await getDb())!;
      const [membership] = await db.select({ projectId: projectHouseholds.projectId })
        .from(projectHouseholds)
        .where(and(eq(projectHouseholds.projectId, input.projectId), eq(projectHouseholds.householdId, input.householdId)))
        .limit(1);
      if (!membership) throw new Error("Projekt gehört nicht zu diesem Haushalt");

      const [project] = await db.select().from(projectsExtended).where(eq(projectsExtended.id, input.projectId)).limit(1);
      if (!project) throw new Error("Projekt nicht gefunden");
      const variables = (project.planVariables ?? []) as PlanVariable[];
      const variable = variables.find((entry) => entry.name === input.variableName);
      if (!variable || !isProjectRuntimeInputVariable(variable)) {
        throw new Error("Nur durchlaufbezogene Eingabevariablen können einer Aufgabe zugeordnet werden");
      }

      const projectTasks = await db.select({ id: tasks.id, name: tasks.name, description: tasks.description, projectIds: tasks.projectIds, householdId: tasks.householdId })
        .from(tasks).where(eq(tasks.householdId, input.householdId));
      const targetTask = input.taskId === null ? undefined : projectTasks.find((task: any) => task.id === input.taskId && task.projectIds?.includes(input.projectId));
      if (input.taskId !== null && !targetTask) throw new Error("Die ausgewählte Aufgabe gehört nicht zu diesem Projekt");

      const planItems = (project.planTaskItems ?? []) as ProjectPlanTaskItem[];
      const updatedPlanItems = planItems.map((item: any) => ({
        ...item,
        variableInputNames: (item.variableInputNames ?? []).filter((name: string) => name !== input.variableName),
      }));
      const targetIndex = targetTask ? updatedPlanItems.findIndex((item: any) => Number(item.id ?? item.taskId) === targetTask.id) : -1;
      if (targetTask && targetIndex >= 0) {
        const target = updatedPlanItems[targetIndex] as any;
        updatedPlanItems[targetIndex] = { ...target, variableInputNames: Array.from(new Set([...(target.variableInputNames ?? []), input.variableName])) };
      } else if (targetTask) {
        updatedPlanItems.push({
          id: targetTask.id,
          name: targetTask.name,
          description: targetTask.description ?? undefined,
          sortOrder: updatedPlanItems.length,
          variableInputNames: [input.variableName],
        } as ProjectPlanTaskItem);
      }

      const availability = analyseProjectVariableAvailability(
        variables,
        (project.planPhases ?? []) as PlanPhase[],
        updatedPlanItems,
        normalizePlanShoppingItems((project.planShoppingItems ?? []) as ProjectPlanShoppingItem[]),
      );
      await db.update(projectsExtended).set({ planTaskItems: updatedPlanItems }).where(eq(projectsExtended.id, input.projectId));
      for (const projectTask of projectTasks.filter((task: any) => task.projectIds?.includes(input.projectId))) {
        const existingNames = Array.isArray((projectTask as any).variableInputNames) ? (projectTask as any).variableInputNames : [];
        const namesWithoutVariable = existingNames.filter((name: string) => name !== input.variableName);
        const nextNames = targetTask?.id === projectTask.id
          ? Array.from(new Set([...namesWithoutVariable, input.variableName]))
          : namesWithoutVariable;
        await db.update(tasks).set({ variableInputNames: nextNames }).where(eq(tasks.id, projectTask.id));
      }
      await syncVariableInputDependencies(db, input.householdId, input.projectId, updatedPlanItems, availability);
      return { success: true };
    }),

  /** Erweitertes Projekt-Objekt mit Plan-Daten laden */
  getWithPlanData: protectedProcedure
    .input(z.object({ projectId: z.number() }))
    .query(async ({ input }) => {
      const db = (await getDb())!;
      const [project] = await db.select().from(projectsExtended).where(eq(projectsExtended.id, input.projectId));
      return project ? {
        ...project,
        planShoppingItems: Array.isArray(project.planShoppingItems)
          ? normalizePlanShoppingItems(project.planShoppingItems)
          : project.planShoppingItems,
      } : null;
    }),

  /** Aktuelle Variablen mehrerer Projekte für reine Anzeigezwecke laden */
  getVariablesForProjects: protectedProcedure
    .input(z.object({ projectIds: z.array(z.number()).max(24) }))
    .query(async ({ input }) => {
      if (input.projectIds.length === 0) return {};
      const db = (await getDb())!;
      const rows = await db.select({ id: projectsExtended.id, variables: projectsExtended.planVariables })
        .from(projectsExtended)
        .where(inArray(projectsExtended.id, input.projectIds));
      return Object.fromEntries(rows.map((row) => [row.id, row.variables ?? []]));
    }),

  /** Projektname und Phasen für die aufklappbare Gruppierung in der Aufgabenansicht laden. */
  getTaskGroupingData: protectedProcedure
    .input(z.object({ projectIds: z.array(z.number()).max(24) }))
    .query(async ({ input }) => {
      if (input.projectIds.length === 0) return {};
      const db = (await getDb())!;
      const rows = await db.select({
        id: projectsExtended.id,
        name: projectsExtended.name,
        phases: projectsExtended.planPhases,
        taskItems: projectsExtended.planTaskItems,
      }).from(projectsExtended).where(inArray(projectsExtended.id, input.projectIds));
      return Object.fromEntries(rows.map((row) => [row.id, {
        name: row.name,
        phases: Array.isArray(row.phases) ? row.phases : [],
        taskItems: Array.isArray(row.taskItems) ? row.taskItems : [],
      }]));
    }),
});
