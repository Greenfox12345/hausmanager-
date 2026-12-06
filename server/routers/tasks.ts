import { requireActivityActor } from "../beta-integration.activities.access";
import { createAdditionalActivityLog } from "../beta-integration.activities.audit";
import { z } from "zod";
import { eq, and, sql, asc } from "drizzle-orm";
import { publicProcedure, router } from "../_core/trpc";
import { TRPCError } from "@trpc/server";
import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  deleteTask,
  createActivityLog,
  getHouseholdMembers,
  getHouseholdMemberById,
  createTaskRotationExclusions,
  getDb,
  getHouseholdById,
  getAllHouseholds,
  getRotationSchedule,
  setRotationSchedule,
  extendRotationSchedule,
  shiftRotationSchedule,
  deleteRotationOccurrence,
  skipRotationOccurrence,
  moveRotationOccurrence,
  calcOccurrenceNumber,
  upsertOccurrenceNoteByDate,
  getSkippedOccurrenceNumbers,
  getRealRotationSchedule,
  dateToWallClockString,
} from "../db";
import { notifyTaskAssigned, notifyTaskCompleted, notifyCommentAdded, createNotification } from "../notificationHelpers";
import { canWithdrawTaskProposal } from "../../shared/taskProposalWithdrawal";
import {
  taskCreated,
  taskUpdated,
  taskCompleted,
  taskUncompleted,
  taskDeleted,
  taskRotated,
  rotationScheduleUpdated,
  rotationOccurrenceChanged,
  type RotationOccurrenceChange,
  taskMilestone,
  taskReminder,
  taskSkipped,
  taskRestored,
} from "../activityTexts";

type Lang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";
async function getHouseholdLang(householdId: number): Promise<Lang> {
  const hh = await getHouseholdById(householdId);
  const l = hh?.language ?? "de";
  return (l === "en" || l === "es" || l === "fr" || l === "zh" || l === "tr") ? l as Lang : "de";
}

function taskVariableInputRecordedText(lang: Lang, memberName: string, taskName: string, variableName: string, value: string): string {
  if (lang === "en") return `${memberName} documented the variable “${variableName}” with ${value} for “${taskName}”.`;
  if (lang === "es") return `${memberName} documentó la variable «${variableName}» con ${value} para «${taskName}».`;
  if (lang === "fr") return `${memberName} a documenté la variable « ${variableName} » avec ${value} pour « ${taskName} ».`;
  if (lang === "tr") return `${memberName}, “${taskName}” için “${variableName}” değişkenini ${value} değeriyle belgeledi.`;
  if (lang === "zh") return `${memberName} 已为“${taskName}”记录变量“${variableName}”：${value}。`;
  if (lang === "ar") return `وثّق ${memberName} المتغير «${variableName}» بالقيمة ${value} للمهمة «${taskName}».`;
  return `${memberName} hat für „${taskName}“ die Variable „${variableName}“ mit ${value} dokumentiert.`;
}

function taskVariableInputConfirmedText(lang: Lang, memberName: string, taskName: string, names: string[]): string {
  const list = names.join(", ");
  if (lang === "en") return `${memberName} confirmed ${list} for this project run by completing “${taskName}”.`;
  if (lang === "es") return `${memberName} confirmó ${list} para esta ejecución del proyecto al completar «${taskName}».`;
  if (lang === "fr") return `${memberName} a confirmé ${list} pour cette exécution du projet en terminant « ${taskName} ».`;
  if (lang === "tr") return `${memberName}, “${taskName}” görevini tamamlayarak bu proje yürütmesi için ${list} değerlerini onayladı.`;
  if (lang === "zh") return `${memberName} 通过完成“${taskName}”确认了本次项目执行的 ${list}。`;
  if (lang === "ar") return `أكّد ${memberName} القيم ${list} لهذا التنفيذ من المشروع عند إكمال المهمة «${taskName}».`;
  return `${memberName} hat durch den Abschluss von „${taskName}“ die Werte ${list} für diesen Projektdurchlauf bestätigt.`;
}
import { taskRotationExclusions, activityHistory, projects, projectsExtended, shoppingCategories, taskCategoryAssignments, taskVariableInputs } from "../../drizzle/schema";
import { handleRecurringCompletion, advanceByInterval, isTaskRecurring, TaskForCompletion } from "./taskCompletion";
import { inArray } from "drizzle-orm";
import { canDirectlyManageTask, canReviewTaskProposal } from "../../shared/taskPermissions";
import { wouldCreatePrerequisiteCycle, type TaskDependencyEdge } from "../../shared/taskDependencies";
import { getTaskDueDateParts } from "../../shared/taskProposalApproval";
import { isProjectRuntimeInputVariable } from "../../shared/projectVariableAvailability";
import { buildVarValueMap, evaluateFormula, type PlanVariable } from "../../client/src/lib/varParser";
import { taskBalanceEffortsSchema, prepareTaskBalanceEfforts, saveTaskBalanceEfforts, withTaskBalanceTransaction } from "../balanceTaskEfforts";
import { afterTaskCommit } from "../dbTransactionContext";

async function confirmRuntimeTaskVariableInputs(task: any, householdId: number, memberId: number): Promise<string[]> {
  const projectId = Array.isArray(task.projectIds) ? task.projectIds[0] : undefined;
  const requestedNames = Array.isArray(task.variableInputNames) ? task.variableInputNames : [];
  if (!projectId || requestedNames.length === 0) return [];
  const db = (await getDb())!;
  const [project] = await db.select({ id: projectsExtended.id, planVariables: projectsExtended.planVariables })
    .from(projectsExtended)
    .where(eq(projectsExtended.id, projectId));
  if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Projekt für die Variablenbestätigung nicht gefunden." });

  const variables = Array.isArray(project.planVariables) ? project.planVariables as any[] : [];
  const runtimeNames = requestedNames.filter((name: string) => {
    const variable = variables.find((entry) => entry.name === name);
    return variable && isProjectRuntimeInputVariable(variable);
  });
  if (runtimeNames.length === 0) return [];

  const inputRows = await db.select().from(taskVariableInputs)
    .where(and(eq(taskVariableInputs.householdId, householdId), eq(taskVariableInputs.taskId, task.id)))
    .orderBy(asc(taskVariableInputs.createdAt));
  const latestByName = new Map<string, { value: string; unit: string | null; definition: string | null }>();
  inputRows.forEach((row) => {
    if (runtimeNames.includes(row.variableName)) latestByName.set(row.variableName, { value: row.value, unit: row.unit, definition: row.definition });
  });
  const missingNames = runtimeNames.filter((name: string) => !latestByName.has(name));
  if (missingNames.length > 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Vor dem Abschluss fehlen noch bestätigbare Eingaben: ${missingNames.join(", ")}.` });
  }

  const updatedVariables = variables.map((variable) => {
    const latest = latestByName.get(variable.name);
    return latest ? {
      ...variable,
      value: latest.value,
      ...(latest.unit ? { unit: latest.unit } : {}),
      ...(latest.definition ? { runtimeDefinition: latest.definition } : {}),
      runtimeConfirmed: true,
    } : variable;
  });
  await db.update(projectsExtended).set({ planVariables: updatedVariables }).where(eq(projectsExtended.id, projectId));
  const member = await getHouseholdMemberById(memberId);
  const lang = await getHouseholdLang(householdId);
  await createActivityLog({
    householdId,
    memberId,
    activityType: "task",
    action: "variable_input_confirmed",
    description: taskVariableInputConfirmedText(lang, member?.memberName ?? `#${memberId}`, task.name, runtimeNames),
    relatedItemId: task.id,
    metadata: { projectId, variableNames: runtimeNames, confirmedByTaskCompletion: true },
  });
  return runtimeNames;
}

// ─── German label helpers ───────────────────────────────────────────────────

const frequencyLabels: Record<string, string> = {
  once: "Einmalig",
  daily: "Täglich",
  weekly: "Wöchentlich",
  monthly: "Monatlich",
  custom: "Benutzerdefiniert",
};

const repeatUnitLabels: Record<string, string> = {
  days: "Tage",
  weeks: "Wochen",
  months: "Monate",
};

const permissionLabels: Record<string, string> = {
  full: "Vollzugriff",
  milestones_reminders: "Meilensteine & Erinnerungen",
  view_only: "Nur Ansicht",
};

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "–";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "–";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("de-DE", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/**
 * Resolve member IDs to a comma-separated name string.
 * Returns "–" when the list is empty/null.
 */
function memberIdsToNames(
  ids: number[] | null | undefined,
  members: { id: number; memberName: string }[],
): string {
  if (!ids || !Array.isArray(ids) || ids.length === 0) return "–";
  const names = ids
    .map((id) => members.find((m) => m.id === id)?.memberName ?? `#${id}`)
    .join(", ");
  return names || "–";
}

/**
 * Resolve project IDs to a comma-separated name string.
 */
function projectIdsToNames(
  ids: number[] | null | undefined,
  projectList: { id: number; name: string }[],
): string {
  if (!ids || !Array.isArray(ids) || ids.length === 0) return "–";
  const names = ids
    .map((id) => projectList.find((p) => p.id === id)?.name ?? `#${id}`)
    .join(", ");
  return names || "–";
}

/**
 * Resolve household IDs to a comma-separated name string.
 */
function householdIdsToNames(
  ids: number[] | null | undefined,
  householdList: { id: number; name: string }[],
): string {
  if (!ids || !Array.isArray(ids) || ids.length === 0) return "–";
  const names = ids
    .map((id) => householdList.find((h) => h.id === id)?.name ?? `#${id}`)
    .join(", ");
  return names || "–";
}

/** Resolve category IDs to a comma-separated category name string. */
function categoryIdsToNames(
  ids: number[] | null | undefined,
  categoryList: { id: number; name: string }[],
): string {
  if (!ids || !Array.isArray(ids) || ids.length === 0) return "–";
  const names = ids
    .map((id) => categoryList.find((category) => category.id === id)?.name ?? `#${id}`)
    .join(", ");
  return names || "–";
}

// Normalise arrays for comparison (null / undefined / [] all become [])
function normaliseArr(v: any): number[] {
  if (!v) return [];
  if (Array.isArray(v)) return [...v].sort((a, b) => a - b);
  return [v];
}

function arraysEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

/** Erzwingt die Regeln für direktes Bearbeiten, Löschen und Abschließen. */
async function requireRotationActor(ctx: Parameters<typeof requireActivityActor>[0], input: { taskId: number; householdId?: number; memberId?: number }) {
  const task = await getTaskById(input.taskId);
  if (!task) throw new TRPCError({ code: "NOT_FOUND" });
  if (input.householdId !== undefined && input.householdId !== task.householdId) throw new TRPCError({ code: "FORBIDDEN" });
  const actor = await requireActivityActor(ctx, { householdId: task.householdId, memberId: input.memberId });
  assertDirectTaskPermission(task, actor.id);
  return { task, actor };
}
async function rotationAudit(task: Awaited<ReturnType<typeof getTaskById>>, actorId: number, occurrenceNumber: number, change: RotationOccurrenceChange, occurrenceDate?: Date | string | null, metadata: Record<string, unknown> = {}) {
  try {
  if (!task) return;
  const date = occurrenceDate ? dateToWallClockString(occurrenceDate instanceof Date ? occurrenceDate : new Date(occurrenceDate)).slice(0, 10) : `#${occurrenceNumber}`;
  await createAdditionalActivityLog({ householdId: task.householdId, memberId: actorId, activityType: "task", action: "update", description: rotationOccurrenceChanged(await getHouseholdLang(task.householdId), task.name, occurrenceNumber, date, change), relatedItemId: task.id, metadata: { taskName: task.name, occurrenceNumber, occurrenceDate: occurrenceDate ?? null, changeType: `rotation_occurrence_${change}`, ...metadata } });
  } catch (error) { console.error("[Beta integration] Auxiliary rotation metadata unavailable", error); }
}
async function rotationDate(taskId: number, occurrenceNumber: number) {
  const schedule = await getRotationSchedule(taskId);
  const occurrence = schedule.find(entry => entry.occurrenceNumber === occurrenceNumber);
  // Never rebase historical occurrences against a later dueDate.
  return occurrence?.specialDate ?? occurrence?.occurrenceDate ?? null;
}

function assertDirectTaskPermission(task: { assignedTo?: number[] | null }, memberId: number) {
  if (!canDirectlyManageTask(task.assignedTo, memberId)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Nur verantwortliche Mitglieder dürfen diese Aufgabe direkt ändern. Bitte reiche einen Änderungsvorschlag ein.",
    });
  }
}

/**
 * Build a German description of all field-level changes between old and new task values.
 * Returns an array of change description strings and a metadata object.
 */
async function buildUpdateChanges(
  currentTask: any,
  updates: Record<string, any>,
  dueDatetime: Date | undefined,
  householdId: number,
): Promise<{ changes: string[]; metadata: Record<string, any> }> {
  const changes: string[] = [];
  const metadata: Record<string, any> = { fieldChanges: {} };

  // Lazy-load lookup data only when needed
  let _members: { id: number; memberName: string }[] | null = null;
  let _projectList: { id: number; name: string }[] | null = null;
  let _householdList: { id: number; name: string }[] | null = null;
  let _categoryList: { id: number; name: string }[] | null = null;
  let _currentCategoryIds: number[] | null = null;

  async function getMembers() {
    if (!_members) {
      // Collect all household IDs we might need members from
      const allHhIds = new Set<number>();
      allHhIds.add(householdId);
      const sharedOld = normaliseArr(currentTask.sharedHouseholdIds);
      const sharedNew = normaliseArr(updates.sharedHouseholdIds);
      [...sharedOld, ...sharedNew].forEach((id) => allHhIds.add(id));
      if (currentTask.householdId) allHhIds.add(currentTask.householdId);

      const memberSets = await Promise.all(
        Array.from(allHhIds).map((hhId) => getHouseholdMembers(hhId)),
      );
      const memberMap = new Map<number, { id: number; memberName: string }>();
      memberSets.flat().forEach((m) => memberMap.set(m.id, { id: m.id, memberName: m.memberName }));
      _members = Array.from(memberMap.values());
    }
    return _members;
  }

  async function getProjectList() {
    if (!_projectList) {
      const db = await getDb();
      if (db) {
        const allProjects = await db.select({ id: projects.id, name: projects.name }).from(projects);
        _projectList = allProjects;
      } else {
        _projectList = [];
      }
    }
    return _projectList;
  }

  async function getHouseholdList() {
    if (!_householdList) {
      _householdList = (await getAllHouseholds()).map((h) => ({ id: h.id, name: h.name }));
    }
    return _householdList;
  }

  async function getCategoryList() {
    if (!_categoryList) {
      const db = await getDb();
      _categoryList = db
        ? await db.select({ id: shoppingCategories.id, name: shoppingCategories.name })
          .from(shoppingCategories)
          .where(eq(shoppingCategories.householdId, householdId))
        : [];
    }
    return _categoryList;
  }

  async function getCurrentCategoryIds() {
    if (!_currentCategoryIds) {
      const db = await getDb();
      const assignments = db
        ? await db.select({ categoryId: taskCategoryAssignments.categoryId })
          .from(taskCategoryAssignments)
          .where(eq(taskCategoryAssignments.taskId, currentTask.id))
        : [];
      _currentCategoryIds = assignments.map((assignment) => assignment.categoryId).sort((left, right) => left - right);
    }
    return _currentCategoryIds;
  }

  // ── Name ──
  if (updates.name !== undefined && updates.name !== currentTask.name) {
    changes.push(`Name geändert von '${currentTask.name}' zu '${updates.name}'`);
    metadata.fieldChanges.name = { old: currentTask.name, new: updates.name };
  }

  // ── Description ──
  if (updates.description !== undefined && updates.description !== (currentTask.description ?? "")) {
    const oldDesc = currentTask.description || "(leer)";
    const newDesc = updates.description || "(leer)";
    changes.push(`Beschreibung geändert von '${oldDesc}' zu '${newDesc}'`);
    metadata.fieldChanges.description = { old: currentTask.description, new: updates.description };
  }

  // ── Assigned To ──
  if (updates.assignedTo !== undefined) {
    const oldArr = normaliseArr(currentTask.assignedTo);
    const newArr = normaliseArr(updates.assignedTo);
    if (!arraysEqual(oldArr, newArr)) {
      const members = await getMembers();
      const oldNames = memberIdsToNames(oldArr.length > 0 ? oldArr : null, members);
      const newNames = memberIdsToNames(newArr.length > 0 ? newArr : null, members);
      changes.push(`Verantwortliche geändert von '${oldNames}' zu '${newNames}'`);
      metadata.fieldChanges.assignedTo = { old: oldArr, new: newArr, oldNames, newNames };
    }
  }

  // ── Due Date ──
  if (dueDatetime !== undefined) {
    const oldDate = currentTask.dueDate ? formatDateTime(currentTask.dueDate) : "–";
    const newDate = formatDateTime(dueDatetime);
    if (oldDate !== newDate) {
      const isRecurring = updates.repeatInterval && updates.repeatUnit;
      changes.push(`${isRecurring ? "Termindatum" : "Fälligkeitsdatum"} geändert von '${oldDate}' zu '${newDate}'`);
      metadata.fieldChanges.dueDate = {
        old: currentTask.dueDate?.toString(),
        new: dueDatetime.toISOString(),
      };
    }
  }

  // ── Frequency ──
  if (updates.frequency !== undefined && updates.frequency !== currentTask.frequency) {
    const oldLabel = frequencyLabels[currentTask.frequency] ?? currentTask.frequency;
    const newLabel = frequencyLabels[updates.frequency] ?? updates.frequency;
    changes.push(`Häufigkeit geändert von '${oldLabel}' zu '${newLabel}'`);
    metadata.fieldChanges.frequency = { old: currentTask.frequency, new: updates.frequency };
  }

  if (updates.customFrequencyDays !== undefined && updates.customFrequencyDays !== currentTask.customFrequencyDays) {
    changes.push(`Benutzerdefiniertes Intervall geändert von '${currentTask.customFrequencyDays ?? "–"}' zu '${updates.customFrequencyDays ?? "–"}'`);
    metadata.fieldChanges.customFrequencyDays = { old: currentTask.customFrequencyDays, new: updates.customFrequencyDays };
  }
  if (updates.irregularRecurrence !== undefined && Boolean(updates.irregularRecurrence) !== Boolean(currentTask.irregularRecurrence)) {
    changes.push(`Unregelmäßige Wiederholung geändert von '${currentTask.irregularRecurrence ? "Ja" : "Nein"}' zu '${updates.irregularRecurrence ? "Ja" : "Nein"}'`);
    metadata.fieldChanges.irregularRecurrence = { old: Boolean(currentTask.irregularRecurrence), new: Boolean(updates.irregularRecurrence) };
  }
  if (updates.monthlyRecurrenceMode !== undefined && updates.monthlyRecurrenceMode !== currentTask.monthlyRecurrenceMode) {
    const monthlyLabels: Record<string, string> = { same_date: "gleicher Kalendertag", same_weekday: "gleicher Wochentag" };
    changes.push(`Monatliche Wiederholung geändert von '${monthlyLabels[currentTask.monthlyRecurrenceMode] ?? "–"}' zu '${monthlyLabels[updates.monthlyRecurrenceMode] ?? "–"}'`);
    metadata.fieldChanges.monthlyRecurrenceMode = { old: currentTask.monthlyRecurrenceMode, new: updates.monthlyRecurrenceMode };
  }
  if (updates.monthlyWeekday !== undefined && updates.monthlyWeekday !== currentTask.monthlyWeekday) {
    changes.push(`Monatlicher Wochentag geändert von '${currentTask.monthlyWeekday ?? "–"}' zu '${updates.monthlyWeekday ?? "–"}'`);
    metadata.fieldChanges.monthlyWeekday = { old: currentTask.monthlyWeekday, new: updates.monthlyWeekday };
  }
  if (updates.monthlyOccurrence !== undefined && updates.monthlyOccurrence !== currentTask.monthlyOccurrence) {
    changes.push(`Monatliches Vorkommen geändert von '${currentTask.monthlyOccurrence ?? "–"}' zu '${updates.monthlyOccurrence ?? "–"}'`);
    metadata.fieldChanges.monthlyOccurrence = { old: currentTask.monthlyOccurrence, new: updates.monthlyOccurrence };
  }

  // ── Repeat Interval ──
  if (updates.repeatInterval !== undefined && updates.repeatInterval !== currentTask.repeatInterval) {
    const oldVal = currentTask.repeatInterval ?? "–";
    changes.push(`Wiederholungsintervall geändert von '${oldVal}' zu '${updates.repeatInterval}'`);
    metadata.fieldChanges.repeatInterval = { old: currentTask.repeatInterval, new: updates.repeatInterval };
  }

  // ── Repeat Unit ──
  if (updates.repeatUnit !== undefined && updates.repeatUnit !== currentTask.repeatUnit) {
    const oldLabel = currentTask.repeatUnit ? (repeatUnitLabels[currentTask.repeatUnit] ?? currentTask.repeatUnit) : "–";
    const newLabel = repeatUnitLabels[updates.repeatUnit] ?? updates.repeatUnit;
    changes.push(`Wiederholungseinheit geändert von '${oldLabel}' zu '${newLabel}'`);
    metadata.fieldChanges.repeatUnit = { old: currentTask.repeatUnit, new: updates.repeatUnit };
  }

  // ── Enable Rotation ──
  if (updates.enableRotation !== undefined && updates.enableRotation !== currentTask.enableRotation) {
    const oldVal = currentTask.enableRotation ? "Ja" : "Nein";
    const newVal = updates.enableRotation ? "Ja" : "Nein";
    changes.push(`Rotation geändert von '${oldVal}' zu '${newVal}'`);
    metadata.fieldChanges.enableRotation = { old: currentTask.enableRotation, new: updates.enableRotation };
  }

  // ── Required Persons ──
  if (updates.requiredPersons !== undefined && updates.requiredPersons !== currentTask.requiredPersons) {
    const oldVal = currentTask.requiredPersons ?? "–";
    changes.push(`Benötigte Personen geändert von '${oldVal}' zu '${updates.requiredPersons}'`);
    metadata.fieldChanges.requiredPersons = { old: currentTask.requiredPersons, new: updates.requiredPersons };
  }

  if (updates.durationDays !== undefined && updates.durationDays !== currentTask.durationDays) {
    changes.push(`Dauer in Tagen geändert von '${currentTask.durationDays ?? "–"}' zu '${updates.durationDays ?? "–"}'`);
    metadata.fieldChanges.durationDays = { old: currentTask.durationDays, new: updates.durationDays };
  }
  if (updates.durationMinutes !== undefined && updates.durationMinutes !== currentTask.durationMinutes) {
    changes.push(`Dauer in Minuten geändert von '${currentTask.durationMinutes ?? "–"}' zu '${updates.durationMinutes ?? "–"}'`);
    metadata.fieldChanges.durationMinutes = { old: currentTask.durationMinutes, new: updates.durationMinutes };
  }

  // ── Project IDs ──
  if (updates.projectIds !== undefined) {
    const oldArr = normaliseArr(currentTask.projectIds);
    const newArr = normaliseArr(updates.projectIds);
    if (!arraysEqual(oldArr, newArr)) {
      const projectList = await getProjectList();
      const oldNames = projectIdsToNames(oldArr.length > 0 ? oldArr : null, projectList);
      const newNames = projectIdsToNames(newArr.length > 0 ? newArr : null, projectList);
      changes.push(`Projekte geändert von '${oldNames}' zu '${newNames}'`);
      metadata.fieldChanges.projectIds = { old: oldArr, new: newArr, oldNames, newNames };
    }
  }

  // ── Shared Household IDs ──
  if (updates.sharedHouseholdIds !== undefined) {
    const oldArr = normaliseArr(currentTask.sharedHouseholdIds);
    const newArr = normaliseArr(updates.sharedHouseholdIds);
    if (!arraysEqual(oldArr, newArr)) {
      const householdList = await getHouseholdList();
      const oldNames = householdIdsToNames(oldArr.length > 0 ? oldArr : null, householdList);
      const newNames = householdIdsToNames(newArr.length > 0 ? newArr : null, householdList);
      changes.push(`Geteilte Haushalte geändert von '${oldNames}' zu '${newNames}'`);
      metadata.fieldChanges.sharedHouseholdIds = { old: oldArr, new: newArr, oldNames, newNames };
    }
  }

  // ── Categories ──
  if (updates.categoryIds !== undefined) {
    const oldArr = await getCurrentCategoryIds();
    const newArr = normaliseArr(updates.categoryIds);
    if (!arraysEqual(oldArr, newArr)) {
      const categories = await getCategoryList();
      const oldNames = categoryIdsToNames(oldArr.length > 0 ? oldArr : null, categories);
      const newNames = categoryIdsToNames(newArr.length > 0 ? newArr : null, categories);
      changes.push(`Kategorien geändert von '${oldNames}' zu '${newNames}'`);
      metadata.fieldChanges.categoryIds = { old: oldArr, new: newArr, oldNames, newNames };
    }
  }

  // ── Non-Responsible Permission ──
  if (updates.nonResponsiblePermission !== undefined && updates.nonResponsiblePermission !== currentTask.nonResponsiblePermission) {
    const oldLabel = permissionLabels[currentTask.nonResponsiblePermission] ?? currentTask.nonResponsiblePermission;
    const newLabel = permissionLabels[updates.nonResponsiblePermission] ?? updates.nonResponsiblePermission;
    changes.push(`Berechtigung geändert von '${oldLabel}' zu '${newLabel}'`);
    metadata.fieldChanges.nonResponsiblePermission = { old: currentTask.nonResponsiblePermission, new: updates.nonResponsiblePermission };
  }

  return { changes, metadata };
}

// ─── Router ─────────────────────────────────────────────────────────────────

export const tasksRouter = router({
  // Get all tasks for a household
  list: publicProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      return await getTasks(input.householdId);
    }),

  // Dokumentierte Eingaben der einer Aufgabe zugeordneten Projektvariablen laden.
  listVariableInputs: publicProcedure
    .input(z.object({ householdId: z.number(), taskId: z.number() }))
    .query(async ({ input }) => {
      const task = await getTaskById(input.taskId);
      if (!task || task.householdId !== input.householdId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Aufgabe nicht gefunden." });
      }
      const db = (await getDb())!;
      const rows = await db.select()
        .from(taskVariableInputs)
        .where(and(eq(taskVariableInputs.householdId, input.householdId), eq(taskVariableInputs.taskId, input.taskId)))
        .orderBy(asc(taskVariableInputs.createdAt));
      return rows.map((row) => ({
        ...row,
        photoUrls: Array.isArray(row.photoUrls) ? row.photoUrls : [],
        fileUrls: Array.isArray(row.fileUrls) ? row.fileUrls : [],
      }));
    }),

  // Eine Variableneingabe mit optionalen Foto- und Dokumentationsanhängen festhalten.
  addVariableInput: publicProcedure
    .input(z.object({
      householdId: z.number(),
      taskId: z.number(),
      memberId: z.number(),
      projectId: z.number().optional(),
      variableName: z.string().trim().min(1).max(191),
      value: z.string().trim().min(1).max(255),
      unit: z.string().trim().max(64).optional(),
      definition: z.string().trim().max(2000).optional(),
      note: z.string().max(10000).optional(),
      photoUrls: z.array(z.object({ url: z.string().url(), filename: z.string().min(1).max(255) })).max(20).optional(),
      fileUrls: z.array(z.object({ url: z.string().url(), filename: z.string().min(1).max(255) })).max(20).optional(),
    }))
    .mutation(async ({ input }) => {
      const task = await getTaskById(input.taskId);
      if (!task || task.householdId !== input.householdId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Aufgabe nicht gefunden." });
      }
      assertDirectTaskPermission(task, input.memberId);

      const allowedNames = Array.isArray(task.variableInputNames) ? task.variableInputNames : [];
      if (!allowedNames.includes(input.variableName)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Diese Variable ist der Aufgabe nicht als Eingabe zugeordnet." });
      }
      const taskProjectIds = Array.isArray(task.projectIds) ? task.projectIds : [];
      if (input.projectId !== undefined && !taskProjectIds.includes(input.projectId)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Das Projekt gehört nicht zu dieser Aufgabe." });
      }
      const projectId = input.projectId ?? taskProjectIds[0];
      if (!projectId) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Für diese Aufgabe ist kein Projekt für die Variablenübernahme hinterlegt." });
      }

      const member = await getHouseholdMemberById(input.memberId);
      if (!member || member.householdId !== input.householdId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Haushaltsmitglied nicht gefunden." });
      }
      const db = (await getDb())!;
      const [project] = await db.select({ id: projectsExtended.id, planVariables: projectsExtended.planVariables })
        .from(projectsExtended)
        .where(eq(projectsExtended.id, projectId));
      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Projekt nicht gefunden." });
      }
      const projectVariables = Array.isArray(project.planVariables) ? project.planVariables as any[] : [];
      const projectVariable = projectVariables.find((variable) => variable.name === input.variableName);
      if (!projectVariable) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Diese Projektvariable ist nicht mehr verfügbar." });
      }
      if (!isProjectRuntimeInputVariable(projectVariable)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Nur durchlaufbezogene Eingabevariablen können in dieser Aufgabe dokumentiert werden." });
      }
      const resolveRangeBoundary = (boundary: unknown): number | undefined => {
        if (boundary === undefined || boundary === null || String(boundary).trim() === "") return undefined;
        const raw = String(boundary).trim().replace(",", ".");
        const direct = Number(raw);
        if (Number.isFinite(direct)) return direct;
        const result = evaluateFormula(raw, buildVarValueMap(projectVariables as PlanVariable[]));
        return result.ok && Number.isFinite(result.value) ? result.value : undefined;
      };
      const min = resolveRangeBoundary(projectVariable.min);
      const max = resolveRangeBoundary(projectVariable.max);
      const numericValue = Number(input.value.replace(",", "."));
      if (min !== undefined && max !== undefined && min <= max && (!Number.isFinite(numericValue) || numericValue < min || numericValue > max)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `Der Wert muss zwischen ${min} und ${max} liegen.` });
      }
      const result = await db.insert(taskVariableInputs).values({
        householdId: input.householdId,
        taskId: input.taskId,
        projectId: input.projectId ?? taskProjectIds[0] ?? null,
        variableName: input.variableName,
        value: input.value,
        unit: input.unit || null,
        definition: input.definition?.trim() || null,
        note: input.note?.trim() || null,
        photoUrls: input.photoUrls ?? [],
        fileUrls: input.fileUrls ?? [],
        recordedByMemberId: input.memberId,
      });
      const id = Number(result[0].insertId);
      const displayValue = `${input.value}${input.unit ? ` ${input.unit}` : ""}`;
      const lang = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "variable_input",
        description: taskVariableInputRecordedText(lang, member.memberName, task.name, input.variableName, displayValue),
        relatedItemId: input.taskId,
        metadata: {
          taskVariableInputId: id,
          projectId,
          projectVariableUpdated: false,
          awaitingTaskCompletionConfirmation: true,
          variableName: input.variableName,
          value: input.value,
          unit: input.unit || null,
          definition: input.definition?.trim() || null,
          note: input.note?.trim() || null,
          photoCount: input.photoUrls?.length ?? 0,
          fileCount: input.fileUrls?.length ?? 0,
        },
      });
      return { id, projectId, projectVariableUpdated: false };
    }),

  // Add new task
  add: publicProcedure
    .input(
      z.object({
        householdId: z.number(),
        memberId: z.number(),
        name: z.string().min(1),
        description: z.string().optional(),
        assignedTo: z.array(z.number()).optional(), // Array of member IDs
        frequency: z.enum(["once", "daily", "weekly", "monthly", "custom"]).default("once"),
        customFrequencyDays: z.number().optional(),
        repeatInterval: z.number().optional(),
        repeatUnit: z.enum(["days", "weeks", "months", "irregular"]).optional(),
        irregularRecurrence: z.boolean().optional(),
        monthlyRecurrenceMode: z.enum(["same_date", "same_weekday"]).optional(),
        monthlyWeekday: z.number().optional(),
        monthlyOccurrence: z.number().optional(),
        enableRotation: z.boolean().default(false),
        requiredPersons: z.number().optional(),
        excludedMembers: z.array(z.number()).optional(),
        dueDate: z.string().optional(),
        dueTime: z.string().optional(),
        durationDays: z.number().min(0).optional(),
        durationMinutes: z.number().min(0).max(1439).optional(), // 0-1439 (max 23:59)
        projectIds: z.array(z.number()).optional(),
        variableInputNames: z.array(z.string().trim().min(1).max(191)).optional(),
        sharedHouseholdIds: z.array(z.number()).optional(),
        nonResponsiblePermission: z.enum(["full", "milestones_reminders", "view_only"]).default("full"),
      })
    )
    .mutation(async ({ input }) => {
      // Combine date and time if both provided
      // Strategy: "wall-clock time" - store exactly what the user entered, no TZ conversion.
      let dueDatetime: Date | undefined;
      let dueDatetimeStringCreate: string | undefined;
      if (input.dueDate) {
        if (input.dueTime) {
          dueDatetimeStringCreate = `${input.dueDate} ${input.dueTime}:00`;
        } else {
          dueDatetimeStringCreate = `${input.dueDate} 00:00:00`;
        }
        // Date object for internal use (getHours() returns wall-clock time)
        dueDatetime = new Date(dueDatetimeStringCreate.replace(' ', 'T'));
      }

      const taskId = await createTask({
        householdId: input.householdId,
        name: input.name,
        description: input.description,
        assignedTo: input.assignedTo,
        frequency: input.frequency,
        customFrequencyDays: input.customFrequencyDays,
        repeatInterval: input.repeatInterval,
        repeatUnit: input.repeatUnit,
        irregularRecurrence: input.irregularRecurrence,
        monthlyRecurrenceMode: input.monthlyRecurrenceMode,
        enableRotation: input.enableRotation,
        requiredPersons: input.requiredPersons,
        dueDate: dueDatetime,
        dueDateRaw: dueDatetimeStringCreate,
        durationDays: input.durationDays,
        durationMinutes: input.durationMinutes,
        projectIds: input.projectIds || [],
        variableInputNames: input.variableInputNames || [],
        nonResponsiblePermission: input.nonResponsiblePermission,
        createdBy: input.memberId,
      });

      // Save rotation exclusions if provided
      if (input.excludedMembers && input.excludedMembers.length > 0) {
        await createTaskRotationExclusions(taskId, input.excludedMembers);
      }

      // Build detailed creation description (multilingual)
      const lang = await getHouseholdLang(input.householdId);
      let assigneeNames: string[] | undefined;
      if (input.assignedTo && input.assignedTo.length > 0) {
        const members = await getHouseholdMembers(input.householdId);
        assigneeNames = input.assignedTo
          .map((id) => members.find((m) => m.id === id)?.memberName ?? `#${id}`);
      }
      const creationDescription = taskCreated(lang, input.name, assigneeNames);

      const creationMetadata: Record<string, any> = {
        name: input.name,
        description: input.description,
        frequency: input.frequency,
        repeatInterval: input.repeatInterval,
        repeatUnit: input.repeatUnit,
        monthlyRecurrenceMode: input.monthlyRecurrenceMode,
        enableRotation: input.enableRotation,
        assignedTo: input.assignedTo,
        dueDate: dueDatetime?.toISOString(),
      };

      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "created",
        description: creationDescription,
        relatedItemId: taskId,
        metadata: creationMetadata,
      });

      // Send notification if task is assigned to someone
      if (input.assignedTo && input.assignedTo.length > 0) {
        for (const assigneeId of input.assignedTo) {
          if (assigneeId !== input.memberId) {
            await notifyTaskAssigned(
              input.householdId,
              assigneeId,
              taskId,
              input.name,
              lang
            );
          }
        }
      }

      // Update sharedHouseholdIds in the task itself
      if (input.sharedHouseholdIds && input.sharedHouseholdIds.length > 0) {
        const db = await getDb();
        if (db) {
          const { tasks } = await import("../../drizzle/schema");
          await db.update(tasks)
            .set({ sharedHouseholdIds: input.sharedHouseholdIds })
            .where(eq(tasks.id, taskId));
        }
      }

      return { id: taskId };
    }),

  // Update task
  update: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        name: z.string().optional(),
        description: z.string().optional(),
        assignedTo: z.array(z.number()).optional(),
        frequency: z.enum(["once", "daily", "weekly", "monthly", "custom"]).optional(),
        customFrequencyDays: z.number().optional(),
        repeatInterval: z.number().nullable().optional(),
        repeatUnit: z.enum(["days", "weeks", "months", "irregular"]).nullable().optional(),
        irregularRecurrence: z.boolean().nullable().optional(),
        monthlyRecurrenceMode: z.enum(["same_date", "same_weekday"]).nullable().optional(),
        monthlyWeekday: z.number().nullable().optional(),
        monthlyOccurrence: z.number().nullable().optional(),
        enableRotation: z.boolean().nullable().optional(),
        requiredPersons: z.number().nullable().optional(),
        excludedMembers: z.array(z.number()).optional(),
        dueDate: z.string().optional(),
        dueTime: z.string().optional(),
        durationDays: z.number().min(0).optional(),
        durationMinutes: z.number().min(0).max(1439).optional(), // 0-1439 (max 23:59)
        projectIds: z.array(z.number()).optional(),
        variableInputNames: z.array(z.string().trim().min(1).max(191)).optional(),
        sharedHouseholdIds: z.array(z.number()).optional(),
        nonResponsiblePermission: z.enum(["full", "milestones_reminders", "view_only"]).default("full"),
      })
    )
    .mutation(async ({ input }) => {
      const { taskId, householdId, memberId, dueDate, dueTime, ...updates } = input;

      // Get current task to compare old vs new values
      const tasksList = await getTasks(householdId);
      const currentTask = tasksList.find(t => t.id === taskId);

      if (!currentTask) {
        throw new Error("Task not found");
      }
      assertDirectTaskPermission(currentTask, memberId);

      // Combine date and time if both provided
      // Strategy: "wall-clock time" - store exactly what the user entered.
      // We use new Date(dateStr) WITHOUT timezone suffix so the server interprets
      // it as local time. Drizzle's mapToDriverValue then writes toISOString() which
      // would shift by server TZ. To avoid this, we pass the raw string to updateTask
      // which writes it via sql.raw() directly.
      let dueDatetime: Date | undefined;
      let dueDatetimeString: string | undefined;
      if (dueDate) {
        if (dueTime) {
          dueDatetimeString = `${dueDate} ${dueTime}:00`;
        } else {
          dueDatetimeString = `${dueDate} 00:00:00`;
        }
        // Also create a Date object for functions that need it (buildUpdateChanges, advanceByInterval)
        // Use local interpretation so getHours() returns the wall-clock time
        dueDatetime = new Date(dueDatetimeString.replace(' ', 'T'));
      }

      // Normalize sharedHouseholdIds: empty array -> null for clean DB storage
      if (updates.sharedHouseholdIds !== undefined) {
        updates.sharedHouseholdIds = (updates.sharedHouseholdIds as number[]).length > 0
          ? updates.sharedHouseholdIds
          : null as any;
      }

      // Normalize projectIds: empty array -> null for clean DB storage
      if (updates.projectIds !== undefined) {
        updates.projectIds = (updates.projectIds as number[]).length > 0
          ? updates.projectIds
          : null as any;
      }

      // Build detailed change description BEFORE applying the update
      const { changes, metadata } = await buildUpdateChanges(
        currentTask,
        updates,
        dueDatetime,
        householdId,
      );

      // Normalize nullable boolean fields: null -> false for notNull DB columns
      // (null means "clear/reset", which maps to false for boolean fields)
      const normalizedUpdates: any = { ...updates };
      if (normalizedUpdates.enableRotation === null) normalizedUpdates.enableRotation = false;
      if (normalizedUpdates.irregularRecurrence === null) normalizedUpdates.irregularRecurrence = false;

      // Update the task with all values in a single call
      // Pass dueDatetimeString (raw SQL string) to bypass Drizzle's UTC mapping
      await updateTask(taskId, {
        ...normalizedUpdates,
        dueDate: dueDatetime,
        ...(dueDatetimeString !== undefined ? { dueDateRaw: dueDatetimeString } : {}),
      });

      if (input.excludedMembers !== undefined) {
        const exclusionDb = await getDb();
        if (!exclusionDb) throw new Error("Database not available");
        await exclusionDb.delete(taskRotationExclusions).where(eq(taskRotationExclusions.taskId, taskId));
        if (input.excludedMembers.length > 0) {
          await createTaskRotationExclusions(taskId, input.excludedMembers);
        }
      }

      // Build description string (multilingual)
      const taskName = updates.name ?? currentTask.name;
      const updateLang = await getHouseholdLang(householdId);
      const changesStr = changes.length > 0 ? changes.join(" | ") : undefined;
      const description = taskUpdated(updateLang, taskName, changesStr);

      await createActivityLog({
        householdId,
        memberId,
        activityType: "task",
        action: "updated",
        description,
        relatedItemId: taskId,
        metadata,
      });

      return { success: true };
    }),

  // Toggle task completion and handle rotation
  toggleComplete: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        isCompleted: z.boolean(),
      })
    )
    .mutation(async ({ input }) => {
      const tasksList = await getTasks(input.householdId);
      const task = tasksList.find(t => t.id === input.taskId);

      if (!task) {
        throw new Error("Task not found");
      }
      assertDirectTaskPermission(task, input.memberId);

      // Store original due date for activity log
      const originalDueDate = task.dueDate;

      // Dieselbe Definition wie im ausführlichen Abschlussdialog verwenden.
      const isRecurring = isTaskRecurring(task);

      if (input.isCompleted) {
        await confirmRuntimeTaskVariableInputs(task, input.householdId, input.memberId);
      }

      if (input.isCompleted && isRecurring) {
        // For recurring tasks: delegate all recurring logic to shared helper
        const { nextDueDate } = await handleRecurringCompletion(
          task,
          input.householdId,
          null, // toggleComplete has no occurrenceDetails, use occurrence 1
        );

        // Update task to next occurrence (NOT completed)
        // Use dueDateRaw to bypass Drizzle's UTC conversion (wall-clock strategy)
        await updateTask(input.taskId, {
          dueDate: nextDueDate,
          dueDateRaw: dateToWallClockString(nextDueDate),
          isCompleted: false,
          completedBy: null,
          completedAt: null,
        });

        // Log completion of THIS occurrence with ORIGINAL due date
        const recurLang = await getHouseholdLang(input.householdId);
        const recurMembers = await getHouseholdMembers(input.householdId);
        const recurMember = recurMembers.find(m => m.id === input.memberId);
        const recurMemberName = recurMember?.memberName ?? `#${input.memberId}`;
        await createActivityLog({
          householdId: input.householdId,
          memberId: input.memberId,
          activityType: "task",
          action: "completed",
          description: taskCompleted(recurLang, task.name, recurMemberName, formatDate(originalDueDate)),
          relatedItemId: input.taskId,
          completedDate: originalDueDate || new Date(),
          metadata: {
            originalDueDate: originalDueDate?.toString(),
            nextDueDate: nextDueDate.toISOString(),
            taskName: task.name,
          },
        });
      } else {
        // For non-recurring tasks: normal completion logic
        await updateTask(input.taskId, {
          isCompleted: input.isCompleted,
          completedBy: input.isCompleted ? input.memberId : null,
          completedAt: input.isCompleted ? new Date() : null,
        });

        const toggleLang = await getHouseholdLang(input.householdId);
        const toggleMembers = await getHouseholdMembers(input.householdId);
        const toggleMember = toggleMembers.find(m => m.id === input.memberId);
        const toggleMemberName = toggleMember?.memberName ?? `#${input.memberId}`;
        if (input.isCompleted) {
          await createActivityLog({
            householdId: input.householdId,
            memberId: input.memberId,
            activityType: "task",
            action: "completed",
            description: taskCompleted(toggleLang, task.name, toggleMemberName),
            relatedItemId: input.taskId,
            metadata: { taskName: task.name },
          });
        } else {
          await createActivityLog({
            householdId: input.householdId,
            memberId: input.memberId,
            activityType: "task",
            action: "uncompleted",
            description: taskUncompleted(toggleLang, task.name, toggleMemberName),
            relatedItemId: input.taskId,
            metadata: { taskName: task.name },
          });
        }
      }

      return { success: true };
    }),

  // Delete task
  delete: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      // Get task name before deletion for the log
      const tasksList = await getTasks(input.householdId);
      const task = tasksList.find(t => t.id === input.taskId);
      const taskName = task?.name ?? `#${input.taskId}`;
      if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
      assertDirectTaskPermission(task, input.memberId);

      await deleteTask(input.taskId);

      const deleteLang = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "deleted",
        description: taskDeleted(deleteLang, taskName),
        relatedItemId: input.taskId,
        metadata: { taskName },
      });

      return { success: true };
    }),

  // Complete task with comment and photos
  completeTask: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        balanceEfforts: taskBalanceEffortsSchema,
        comment: z.string().optional(),
        photoUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
        fileUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
        shoppingItemsToInventory: z.array(z.object({
          itemId: z.number(),
          categoryId: z.number(),
          details: z.string().optional(),
          photoUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
          ownershipType: z.enum(["personal", "household"]),
          ownerIds: z.array(z.number()).optional(),
        })).optional(),
      })
    )
    .mutation(async ({ input }) => withTaskBalanceTransaction(Boolean(input.balanceEfforts?.length), async () => {
      console.log('[completeTask] Starting for taskId:', input.taskId);
      const tasksList = await getTasks(input.householdId);
      const task = tasksList.find(t => t.id === input.taskId);

      if (!task) {
        throw new Error("Task not found");
      }
      assertDirectTaskPermission(task, input.memberId);

      const preparedBalanceEfforts = await prepareTaskBalanceEfforts({
        householdId: input.householdId, memberId: input.memberId, task,
        sourceType: "task", comment: input.comment, efforts: input.balanceEfforts,
      });
      // Einheitliche Definition mit dem Checkbox-Abschluss verwenden.
      const isRecurring = isTaskRecurring(task);
      console.log('[completeTask] Task found:', { id: task.id, name: task.name, frequency: task.frequency, repeatInterval: task.repeatInterval, repeatUnit: task.repeatUnit, isRecurring });

      // Save original due date before updating (for activity history)
      // Will be updated to specialDate if the current occurrence is a special one
      let originalDueDate: Date | null | undefined = task.dueDate;

      // ===== 1. Load current occurrence details (Termin 1) for activity log =====
      let occurrenceDetails: {
        occurrenceNumber: number;
        members: { position: number; memberId: number }[];
        memberNames: string[];
        notes?: string;
        isSpecial?: boolean;
        specialName?: string;
        specialDate?: Date;
        items: { itemName: string; borrowStatus: string }[];
      } | null = null;

      const { getRotationSchedule, deleteRotationOccurrence, extendRotationSchedule: extendSchedule } = await import("../db");
      
      if (isRecurring) {
        try {
          const schedule = await getRotationSchedule(input.taskId);
          // Find the current occurrence: the one with the earliest effective date.
          // For special occurrences: effective date = specialDate
          // For regular occurrences: effective date = task.dueDate + (occurrenceNumber - 1) * interval
          // The chronologically earliest non-skipped occurrence is the current one.
          const taskDueDate = task.dueDate instanceof Date ? task.dueDate : new Date(task.dueDate!);
          const nonSkipped = schedule.filter(occ => !occ.isSkipped);
          const getEffectiveDate = (occ: typeof nonSkipped[0]) => {
            if (occ.isSpecial && occ.specialDate) {
              return new Date(occ.specialDate);
            }
            // Regular occurrence: calculate from task.dueDate + (occNum - 1) * interval
            const steps = occ.occurrenceNumber - 1;
            const d = new Date(taskDueDate);
            if (task.repeatUnit === 'days') d.setDate(d.getDate() + (task.repeatInterval || 1) * steps);
            else if (task.repeatUnit === 'weeks') d.setDate(d.getDate() + (task.repeatInterval || 1) * 7 * steps);
            else if (task.repeatUnit === 'months') d.setMonth(d.getMonth() + (task.repeatInterval || 1) * steps);
            return d;
          };
          // Sort by effective date and pick the earliest
          const sortedByDate = nonSkipped.sort((a, b) => getEffectiveDate(a).getTime() - getEffectiveDate(b).getTime());
          const currentOcc = sortedByDate[0] || schedule[0];
          
          if (currentOcc) {
            // Get member names for this occurrence
            const allMembers = await getHouseholdMembers(input.householdId);
            const memberNames = currentOcc.members
              .map(m => allMembers.find(am => am.id === m.memberId)?.memberName || `Mitglied ${m.memberId}`)
              .filter(Boolean);

            // Get occurrence items
            const db = await getDb();
            let occItems: { itemName: string; borrowStatus: string }[] = [];
            if (db) {
              const { taskOccurrenceItems: toiTable, inventoryItems: invTable } = await import("../../drizzle/schema");
              const items = await db.select({
                itemName: invTable.name,
                borrowStatus: toiTable.borrowStatus,
              })
                .from(toiTable)
                .leftJoin(invTable, eq(toiTable.inventoryItemId, invTable.id))
                .where(
                  and(
                    eq(toiTable.taskId, input.taskId),
                    eq(toiTable.occurrenceNumber, currentOcc.occurrenceNumber)
                  )
                );
              occItems = items.map(i => ({ itemName: i.itemName || 'Unbekannt', borrowStatus: i.borrowStatus }));
            }

            occurrenceDetails = {
              occurrenceNumber: currentOcc.occurrenceNumber,
              members: currentOcc.members,
              memberNames,
              notes: currentOcc.notes,
              isSpecial: currentOcc.isSpecial,
              specialName: currentOcc.specialName,
              specialDate: currentOcc.specialDate,
              items: occItems,
            };
          }
        } catch (e) {
          console.error('[completeTask] Error loading occurrence details:', e);
        }
        // If the current occurrence is a special one, use its specialDate as the originalDueDate
        // so the activity history correctly records the special appointment date
        if (occurrenceDetails?.isSpecial && occurrenceDetails?.specialDate) {
          originalDueDate = new Date(occurrenceDetails.specialDate);
        }
      }

      // ===== 2-5. Calculate next due date, skip-chain, rotation cleanup, ensure min occurrences =====
      let nextDueDate: Date | null = null;
      if (isRecurring) {
        const result = await handleRecurringCompletion(
          task,
          input.householdId,
          occurrenceDetails?.occurrenceNumber ?? null,
        );
        nextDueDate = result.nextDueDate;
      }

      // ===== 3. Bei durchlaufbezogenen Eingabeaufgaben dokumentierte Werte bestätigen =====
      await confirmRuntimeTaskVariableInputs(task, input.householdId, input.memberId);

      // ===== 4. Update task: for recurring → move to next occurrence; for one-time → mark completed =====
      if (isRecurring && nextDueDate) {
        await updateTask(input.taskId, {
          dueDate: nextDueDate,
          dueDateRaw: dateToWallClockString(nextDueDate),
          isCompleted: false,
          completedBy: null,
          completedAt: null,
          completionPhotoUrls: input.photoUrls || [],
          completionFileUrls: input.fileUrls || [],
        });
      } else {
        // For non-recurring tasks: mark as completed
        await updateTask(input.taskId, {
          isCompleted: true,
          completedBy: input.memberId,
          completedAt: new Date(),
          completionPhotoUrls: input.photoUrls || [],
          completionFileUrls: input.fileUrls || [],
        });
      }

      // ===== 6. Build activity log with occurrence details (multilingual) =====
      const completeLang = await getHouseholdLang(input.householdId);
      const completeMembersList = await getHouseholdMembers(input.householdId);
      const completeMemberObj = completeMembersList.find(m => m.id === input.memberId);
      const completeMemberName = completeMemberObj?.memberName ?? `#${input.memberId}`;
      const completeDesc = taskCompleted(
        completeLang,
        task.name,
        completeMemberName,
        isRecurring ? formatDate(originalDueDate) : undefined
      );
      const descParts: string[] = [completeDesc];
      if (isRecurring && nextDueDate) {
        const nextLabel = completeLang === "en" ? `Next due: ${formatDate(nextDueDate)}`
          : completeLang === "es" ? `Próxima fecha: ${formatDate(nextDueDate)}`
          : `Nächster Termin: ${formatDate(nextDueDate)}`;
        descParts.push(nextLabel);
      }
      if (occurrenceDetails) {
        if (occurrenceDetails.specialName) {
          const specLabel = completeLang === "en" ? `Special: ${occurrenceDetails.specialName}`
            : completeLang === "es" ? `Especial: ${occurrenceDetails.specialName}`
            : `Sondertermin: ${occurrenceDetails.specialName}`;
          descParts.push(specLabel);
        }
        if (occurrenceDetails.memberNames.length > 0) {
          const respLabel = completeLang === "en" ? `Responsible: ${occurrenceDetails.memberNames.join(', ')}`
            : completeLang === "es" ? `Responsable: ${occurrenceDetails.memberNames.join(', ')}`
            : `Verantwortlich: ${occurrenceDetails.memberNames.join(', ')}`;
          descParts.push(respLabel);
        }
        if (occurrenceDetails.notes) {
          const notesLabel = completeLang === "en" ? `Notes: ${occurrenceDetails.notes}`
            : completeLang === "es" ? `Notas: ${occurrenceDetails.notes}`
            : `Notizen: ${occurrenceDetails.notes}`;
          descParts.push(notesLabel);
        }
        if (occurrenceDetails.items.length > 0) {
          const itemsLabel = completeLang === "en" ? `Items: ${occurrenceDetails.items.map(i => i.itemName).join(', ')}`
            : completeLang === "es" ? `Artículos: ${occurrenceDetails.items.map(i => i.itemName).join(', ')}`
            : `Gegenstände: ${occurrenceDetails.items.map(i => i.itemName).join(', ')}`;
          descParts.push(itemsLabel);
        }
      }
      if (input.comment) {
        const commentLabel = completeLang === "en" ? `Comment: ${input.comment}`
          : completeLang === "es" ? `Comentario: ${input.comment}`
          : completeLang === "fr" ? `Commentaire : ${input.comment}`
          : completeLang === "zh" ? `评论：${input.comment}`
          : completeLang === "tr" ? `Yorum: ${input.comment}`
          : completeLang === "ar" ? `تعليق: ${input.comment}`
          : `Kommentar: ${input.comment}`;
        descParts.push(commentLabel);
      }
      if (input.photoUrls && input.photoUrls.length > 0) {
        const photoLabel = completeLang === "en" ? `${input.photoUrls.length} photo(s) attached`
          : completeLang === "es" ? `${input.photoUrls.length} foto(s) adjunta(s)`
          : `${input.photoUrls.length} Foto(s) angehängt`;
        descParts.push(photoLabel);
      }
      if (input.fileUrls && input.fileUrls.length > 0) {
        const fileLabel = completeLang === "en" ? `${input.fileUrls.length} file(s) attached`
          : completeLang === "es" ? `${input.fileUrls.length} archivo(s) adjunto(s)`
          : `${input.fileUrls.length} Datei(en) angehängt`;
        descParts.push(fileLabel);
      }

      // Create activity log with occurrence metadata
      let metadataObj: any = { taskName: task.name };
      if (originalDueDate) {
        try {
          const dueDateObj = originalDueDate instanceof Date ? originalDueDate : new Date(originalDueDate);
          metadataObj.originalDueDate = dueDateObj.toISOString();
        } catch (e) {
          metadataObj.originalDueDate = String(originalDueDate);
        }
      }
      if (occurrenceDetails) {
        metadataObj.occurrence = {
          number: occurrenceDetails.occurrenceNumber,
          memberNames: occurrenceDetails.memberNames,
          notes: occurrenceDetails.notes,
          isSpecial: occurrenceDetails.isSpecial,
          specialName: occurrenceDetails.specialName,
          specialDate: occurrenceDetails.specialDate ? (occurrenceDetails.specialDate instanceof Date ? occurrenceDetails.specialDate.toISOString() : String(occurrenceDetails.specialDate)) : undefined,
          items: occurrenceDetails.items,
        };
      }
      const completionActivityId = await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "completed",
        description: descParts.join(" | "),
        relatedItemId: input.taskId,
        comment: input.comment,
        photoUrls: input.photoUrls,
        fileUrls: input.fileUrls,
        metadata: metadataObj,
      });
      await saveTaskBalanceEfforts(preparedBalanceEfforts, completionActivityId, completeLang);

      // Benachrichtigung erst nach erfolgreicher gemeinsamer Speicherung senden.
      await afterTaskCommit(async () => {
      try {
        if (task.createdBy && task.createdBy !== input.memberId) {
          const members = await getHouseholdMembers(input.householdId);
          const completer = members.find(m => m.id === input.memberId);
          if (completer) {
            const completeLang = await getHouseholdLang(input.householdId);
            await notifyTaskCompleted(
              input.householdId,
              task.createdBy,
              input.taskId,
              task.name,
              completer.memberName,
              completeLang
            );
          }
        }
      } catch (notifError) {
        console.error('[completeTask] Notification error (non-fatal):', notifError);
      }

      });

      // Process linked shopping items
      const { getLinkedShoppingItems, deleteShoppingItem, addInventoryItem } = await import("../db");
      const linkedItems = await getLinkedShoppingItems(input.taskId);

      // Delete all linked shopping items from the list
      for (const item of linkedItems) {
        await deleteShoppingItem(item.id);
      }

      // Add selected items to inventory
      if (input.shoppingItemsToInventory && input.shoppingItemsToInventory.length > 0) {
        for (const inventoryData of input.shoppingItemsToInventory) {
          const originalItem = linkedItems.find(item => item.id === inventoryData.itemId);
          if (originalItem) {
            await addInventoryItem({
              householdId: input.householdId,
              memberId: input.memberId,
              name: originalItem.name,
              details: inventoryData.details,
              categoryId: inventoryData.categoryId,
              photoUrls: inventoryData.photoUrls,
              ownershipType: inventoryData.ownershipType,
              ownerIds: inventoryData.ownerIds,
            });
          }
        }
      }

      return { success: true, isRecurring: !!isRecurring, nextDueDate: nextDueDate?.toISOString() };
    })),

  // Add milestone (intermediate goal)
  addMilestone: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        balanceEfforts: taskBalanceEffortsSchema,
        comment: z.string().optional(),
        photoUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
        fileUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
      })
    )
    .mutation(async ({ input }) => withTaskBalanceTransaction(Boolean(input.balanceEfforts?.length), async () => {
      const tasksList = await getTasks(input.householdId);
      const task = tasksList.find(t => t.id === input.taskId);

      if (!task) {
        throw new Error("Task not found");
      }
      assertDirectTaskPermission(task, input.memberId);

      const preparedBalanceEfforts = await prepareTaskBalanceEfforts({
        householdId: input.householdId, memberId: input.memberId, task,
        sourceType: "milestone", comment: input.comment, efforts: input.balanceEfforts,
      });
      // Build detailed milestone description (multilingual)
      const milestoneLang = await getHouseholdLang(input.householdId);
      const milestoneLabel = milestoneLang === "en" ? "Progress"
        : milestoneLang === "es" ? "Progreso"
        : "Zwischensieg";
      const descParts: string[] = [taskMilestone(milestoneLang, task.name, milestoneLabel)];
      if (input.comment) {
        const commentLabel = milestoneLang === "en" ? `Comment: ${input.comment}`
          : milestoneLang === "es" ? `Comentario: ${input.comment}`
          : milestoneLang === "fr" ? `Commentaire : ${input.comment}`
          : milestoneLang === "zh" ? `评论：${input.comment}`
          : milestoneLang === "tr" ? `Yorum: ${input.comment}`
          : milestoneLang === "ar" ? `تعليق: ${input.comment}`
          : `Kommentar: ${input.comment}`;
        descParts.push(commentLabel);
      }
      if (input.photoUrls && input.photoUrls.length > 0) {
        const photoLabel = milestoneLang === "en" ? `${input.photoUrls.length} photo(s) attached`
          : milestoneLang === "es" ? `${input.photoUrls.length} foto(s) adjunta(s)`
          : `${input.photoUrls.length} Foto(s) angehängt`;
        descParts.push(photoLabel);
      }
      if (input.fileUrls && input.fileUrls.length > 0) {
        const fileLabel = milestoneLang === "en" ? `${input.fileUrls.length} file(s) attached`
          : milestoneLang === "es" ? `${input.fileUrls.length} archivo(s) adjunto(s)`
          : `${input.fileUrls.length} Datei(en) angehängt`;
        descParts.push(fileLabel);
      }

      const milestoneActivityId = await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "milestone",
        description: descParts.join(" | "),
        relatedItemId: input.taskId,
        comment: input.comment,
        photoUrls: input.photoUrls,
        fileUrls: input.fileUrls,
        metadata: {
          taskName: task.name,
          hasComment: !!input.comment,
          photoCount: input.photoUrls?.length ?? 0,
          fileCount: input.fileUrls?.length ?? 0,
        },
      });
      await saveTaskBalanceEfforts(preparedBalanceEfforts, milestoneActivityId, milestoneLang);

      return { success: true };
    })),

  // Send reminder
  sendReminder: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        comment: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const tasksList = await getTasks(input.householdId);
      const task = tasksList.find(t => t.id === input.taskId);

      if (!task) {
        throw new Error("Task not found");
      }
      assertDirectTaskPermission(task, input.memberId);

       const reminderLang = await getHouseholdLang(input.householdId);
      const reminderMembersList = await getHouseholdMembers(input.householdId);
      const reminderMemberObj = reminderMembersList.find(m => m.id === input.memberId);
      const reminderMemberName = reminderMemberObj?.memberName ?? `#${input.memberId}`;
      const reminderDescParts: string[] = [taskReminder(reminderLang, task.name, reminderMemberName)];
      if (input.comment) {
        const msgLabel = reminderLang === "en" ? `Message: ${input.comment}`
          : reminderLang === "es" ? `Mensaje: ${input.comment}`
          : reminderLang === "fr" ? `Message : ${input.comment}`
          : reminderLang === "zh" ? `消息：${input.comment}`
          : reminderLang === "tr" ? `Mesaj: ${input.comment}`
          : `Nachricht: ${input.comment}`;
        reminderDescParts.push(msgLabel);
      }
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "reminder",
        description: reminderDescParts.join(" | "),
        relatedItemId: input.taskId,
        comment: input.comment,
        metadata: { taskName: task.name },
      });

      // Send notification to all assigned members
      if (task.assignedTo && task.assignedTo.length > 0) {
        const senderMember = await getHouseholdMemberById(input.memberId);
        const senderName = senderMember?.memberName || "Jemand";
        const reminderLang = await getHouseholdLang(input.householdId);
        const reminderTitle = reminderLang === "en" ? "Reminder: " + task.name
          : reminderLang === "es" ? "Recordatorio: " + task.name
          : reminderLang === "fr" ? "Rappel : " + task.name
          : reminderLang === "zh" ? "提醒：" + task.name
          : reminderLang === "tr" ? "Hatırlatıcı: " + task.name
          : reminderLang === "ar" ? "تذكير: " + task.name
          : "Erinnerung: " + task.name;
        const reminderMsg = (l: typeof reminderLang) => {
          if (input.comment) {
            if (l === "en") return `${senderName} reminded you about this task: ${input.comment}`;
            if (l === "es") return `${senderName} te recordó sobre esta tarea: ${input.comment}`;
            if (l === "fr") return `${senderName} vous a rappelé cette tâche : ${input.comment}`;
            if (l === "tr") return `${senderName} bu görevi size hatırlattı: ${input.comment}`;
            if (l === "ar") return `ذكّرك ${senderName} بهذه المهمة: ${input.comment}`;
            if (l === "zh") return `${senderName} 提醒了你这个任务：${input.comment}`;
            return `${senderName} hat dich an diese Aufgabe erinnert: ${input.comment}`;
          }
          if (l === "en") return `${senderName} reminded you about this task.`;
          if (l === "es") return `${senderName} te recordó sobre esta tarea.`;
          if (l === "fr") return `${senderName} vous a rappelé cette tâche.`;
          if (l === "tr") return `${senderName} bu görevi size hatırlattı.`;
          if (l === "ar") return `ذكّرك ${senderName} بهذه المهمة.`;
          if (l === "zh") return `${senderName} 提醒了你这个任务。`;
          return `${senderName} hat dich an diese Aufgabe erinnert.`;
        };
        for (const assignedMemberId of task.assignedTo) {
          await createNotification({
            householdId: input.householdId,
            memberId: assignedMemberId,
            type: "reminder",
            title: reminderTitle,
            message: reminderMsg(reminderLang),
            relatedTaskId: input.taskId,
          });
        }
      }

      return { success: true };
    }),

  // Batch delete tasks
  batchDelete: publicProcedure
    .input(
      z.object({
        taskIds: z.array(z.number()),
        householdId: z.number(),
        memberId: z.number(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const language = await getHouseholdLang(input.householdId);
      const tasksList = await getTasks(input.householdId);
      const deletedCount = await Promise.all(
        input.taskIds.map(async (taskId) => {
          try {
            const task = tasksList.find((item) => item.id === taskId);
            if (!task || !canDirectlyManageTask(task.assignedTo, input.memberId)) return 0;
            await deleteTask(taskId);
            await createAdditionalActivityLog({ householdId: input.householdId, memberId: input.memberId, activityType: "task", action: "deleted", description: taskDeleted(language, task.name), relatedItemId: taskId, metadata: { taskName: task.name, batch: true } });
            return 1;
          } catch (error) {
            console.error(`Failed to delete task ${taskId}:`, error);
            return 0;
          }
        })
      );

      const successCount = deletedCount.reduce((a: number, b: number) => a + b, 0);
      return { success: true, deletedCount: successCount };
    }),

  // Batch assign tasks
  batchAssign: publicProcedure
    .input(
      z.object({
        taskIds: z.array(z.number()),
        householdId: z.number(),
        memberId: z.number(),
        assignedTo: z.array(z.number()),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const language = await getHouseholdLang(input.householdId);
      const tasksList = await getTasks(input.householdId);
      const updatedCount = await Promise.all(
        input.taskIds.map(async (taskId) => {
          try {
            const task = tasksList.find((item) => item.id === taskId);
            if (!task || !canDirectlyManageTask(task.assignedTo, input.memberId)) return 0;
            await updateTask(taskId, {
              assignedTo: input.assignedTo,
            });
            await createAdditionalActivityLog({ householdId: input.householdId, memberId: input.memberId, activityType: "task", action: "updated", description: taskUpdated(language, task.name), relatedItemId: taskId, metadata: { taskName: task.name, assignedTo: input.assignedTo, batch: true } });
            return 1;
          } catch (error) {
            console.error(`Failed to assign task ${taskId}:`, error);
            return 0;
          }
        })
      );

      const successCount = updatedCount.reduce((a: number, b: number) => a + b, 0);
      return { success: true, updatedCount: successCount };
    }),

  // Batch complete tasks
  batchComplete: publicProcedure
    .input(
      z.object({
        taskIds: z.array(z.number()),
        householdId: z.number(),
        memberId: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const tasksList = await getTasks(input.householdId);
      const completedCount = await Promise.all(
        input.taskIds.map(async (taskId) => {
          try {
            const task = tasksList.find(t => t.id === taskId);
            if (!task) return 0;
            if (!canDirectlyManageTask(task.assignedTo, input.memberId)) return 0;
            await confirmRuntimeTaskVariableInputs(task, input.householdId, input.memberId);

            await updateTask(taskId, {
              isCompleted: true,
              completedBy: input.memberId,
              completedAt: new Date(),
            });

        const batchLang = await getHouseholdLang(input.householdId);
        const batchMembers = await getHouseholdMembers(input.householdId);
        const batchMember = batchMembers.find(m => m.id === input.memberId);
        const batchMemberName = batchMember?.memberName ?? `#${input.memberId}`;
        await createActivityLog({
          householdId: input.householdId,
          memberId: input.memberId,
          activityType: "task",
          action: "completed",
          description: taskCompleted(batchLang, task.name, batchMemberName),
          relatedItemId: taskId,
          metadata: { taskName: task.name },
        });

            return 1;
          } catch (error) {
            console.error(`Failed to complete task ${taskId}:`, error);
            return 0;
          }
        })
      );

      const successCount = completedCount.reduce((a: number, b: number) => a + b, 0);
      return { success: true, completedCount: successCount };
    }),

  // Undo completion of a recurring task occurrence
  undoRecurringCompletion: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        activityId: z.number(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { task: authorizedTask } = await requireRotationActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      // Get the activity log entry to find original due date
      const activities = await db
        .select()
        .from(activityHistory)
        .where(
          and(
            eq(activityHistory.id, input.activityId),
            eq(activityHistory.householdId, input.householdId),
            eq(activityHistory.relatedItemId, input.taskId),
            eq(activityHistory.action, "completed")
          )
        )
        .limit(1);

      const activity = activities[0];
      if (!activity) {
        throw new Error("Activity log entry not found");
      }

      // Get original due date from metadata
      const actMeta = activity.metadata as { originalDueDate?: string } | null;
      const originalDueDate = actMeta?.originalDueDate
        ? new Date(actMeta.originalDueDate)
        : null;

      if (!originalDueDate) {
        throw new Error("Original due date not found in activity metadata");
      }

      // Get the task
      const tasksList = await getTasks(input.householdId);
      const task = tasksList.find((t: any) => t.id === input.taskId);

      if (!task) {
        throw new Error("Task not found");
      }

      // Check if task is recurring
      const isRecurring = task.repeatInterval && task.repeatUnit;
      if (!isRecurring) {
        throw new Error("Task is not recurring");
      }

      // Revert rotation if enabled
      let previousAssignee = task.assignedTo;
      if (task.enableRotation && task.assignedTo && Array.isArray(task.assignedTo) && task.assignedTo.length === 1) {
        const members = await getHouseholdMembers(input.householdId);
        const activeMembers = members.filter((m: any) => m.isActive);

        if (activeMembers.length > 1) {
          const currentAssigneeId = task.assignedTo[0];
          const currentIndex = activeMembers.findIndex(
            (m: any) => m.id === currentAssigneeId
          );
          const previousIndex =
            (currentIndex - 1 + activeMembers.length) % activeMembers.length;
          const previousMember = activeMembers[previousIndex];

          if (previousMember) {
            previousAssignee = [previousMember.id];
          }
        }
      }

      // Revert task to original due date and previous assignee
      await updateTask(input.taskId, {
        dueDate: originalDueDate,
        assignedTo: previousAssignee,
        isCompleted: false,
        completedBy: null,
        completedAt: null,
      });

      await createAdditionalActivityLog({ householdId: input.householdId, memberId: input.memberId, activityType: "task", action: "restored", description: taskRestored(await getHouseholdLang(input.householdId), task.name), relatedItemId: input.taskId, metadata: { revertedActivityId: input.activityId, originalDueDate: originalDueDate.toISOString(), restoredAssigneeIds: previousAssignee, recurring: true } });
      return { success: true };
    }),

  // Skip a specific occurrence of a recurring task
  skipOccurrence: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        dateToSkip: z.string(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireRotationActor(ctx, input);
      const task = await getTaskById(input.taskId);
      if (!task) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
      }

      // Read dueDate as raw string directly from DB to avoid any timezone conversion.
      // mysql2 returns datetime columns as Date objects (UTC-based), which dateToWallClockString
      // then converts using local time – causing off-by-one errors in non-UTC environments.
      // Using DATE_FORMAT gives us the stored value exactly as written.
      const db = await getDb();
      const [rawRows] = await db!.execute(
        sql`SELECT DATE_FORMAT(dueDate, '%Y-%m-%d') AS dueDateStr FROM tasks WHERE id = ${input.taskId} LIMIT 1`
      );
      const rawTask = (rawRows as unknown as any[])[0];
      const taskDueDateStr: string | null = rawTask?.dueDateStr ?? null;

      const skipDateStr = input.dateToSkip.slice(0, 10);
      const isCurrentOccurrence = taskDueDateStr !== null && taskDueDateStr === skipDateStr;

      if (isCurrentOccurrence && task.repeatInterval && task.repeatUnit) {
        // Der übersprungene Termin wird zuerst datumstabil protokolliert. Das
        // Fälligkeitsdatum darf danach weiterlaufen, ohne den Eintrag umzudeuten.
        const currentOccurrenceNumber = calcOccurrenceNumber(task, input.dateToSkip) ?? 1;
        await upsertOccurrenceNoteByDate(
          input.taskId,
          input.dateToSkip,
          currentOccurrenceNumber,
          { isSkipped: true },
        );
        const nextDueDate = await advanceByInterval(
          task.dueDate instanceof Date ? task.dueDate : new Date(String(task.dueDate!).replace(' ', 'T')),
          task as TaskForCompletion
        );
        const nextDueDateStr = `${nextDueDate.getFullYear()}-${String(nextDueDate.getMonth()+1).padStart(2,'0')}-${String(nextDueDate.getDate()).padStart(2,'0')} ${String(nextDueDate.getHours()).padStart(2,'0')}:${String(nextDueDate.getMinutes()).padStart(2,'0')}:00`;
        await updateTask(input.taskId, { dueDateRaw: nextDueDateStr });
      } else {
        // FUTURE OCCURRENCE PATH: Mark this specific occurrence as skipped via occurrenceNote.
        let taskForCalc = task;
        if (!task.dueDate) {
          await updateTask(input.taskId, { dueDateRaw: input.dateToSkip.includes(' ') ? input.dateToSkip : input.dateToSkip + ' 00:00:00' });
          taskForCalc = { ...task, dueDate: input.dateToSkip as any };
        }
        const occNum = calcOccurrenceNumber(taskForCalc, input.dateToSkip) ?? 1;
        await upsertOccurrenceNoteByDate(input.taskId, input.dateToSkip, occNum, { isSkipped: true });
      }

      const skipLang = await getHouseholdLang(input.householdId);
      const skipLocale = skipLang === "en" ? "en-GB" : skipLang === "es" ? "es-ES" : "de-DE";
      const formattedDate = new Date(input.dateToSkip).toLocaleDateString(skipLocale);
      // Store skippedDate with time component to avoid UTC midnight parsing issues in the frontend.
      // "2026-07-09" parses as UTC midnight → wrong local date in UTC+X zones.
      // "2026-07-09 12:00:00" is unambiguous regardless of timezone.
      const skippedDateWithTime = input.dateToSkip.length === 10 ? input.dateToSkip + ' 12:00:00' : input.dateToSkip;
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "skipped",
        description: taskSkipped(skipLang, task.name, formattedDate),
        relatedItemId: input.taskId,
        metadata: { skippedDate: skippedDateWithTime, taskName: task.name },
      });

      return { success: true };
    }),

  // Restore a skipped occurrence of a recurring task
  restoreSkippedDate: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        dateToRestore: z.string(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireRotationActor(ctx, input);
      // Use getTaskById to avoid householdId mismatch for shared tasks
      const task = await getTaskById(input.taskId);

      if (!task) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
      }

      // Das konkrete Datum bleibt der Schlüssel, auch nachdem dueDate weitergelaufen ist.
      const restoreOccNum = calcOccurrenceNumber(task, input.dateToRestore) ?? 1;
      await upsertOccurrenceNoteByDate(input.taskId, input.dateToRestore, restoreOccNum, { isSkipped: false });

      const restoreLang = await getHouseholdLang(input.householdId);
      const restoreLocale = restoreLang === "en" ? "en-GB" : restoreLang === "es" ? "es-ES" : "de-DE";
      const formattedDate = new Date(input.dateToRestore).toLocaleDateString(restoreLocale);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "restored",
        description: taskRestored(restoreLang, task.name, formattedDate),
        relatedItemId: input.taskId,
        metadata: { restoredDate: input.dateToRestore, taskName: task.name },
      });

      return { success: true };
    }),

  // Get shared households for a task
  getSharedHouseholds: publicProcedure
    .input(z.object({ taskId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return [];

      const { tasks, households } = await import("../../drizzle/schema");

      // Get the task's sharedHouseholdIds
      const task = await db.select({ sharedHouseholdIds: tasks.sharedHouseholdIds })
        .from(tasks)
        .where(eq(tasks.id, input.taskId))
        .limit(1);

      if (!task[0] || !task[0].sharedHouseholdIds || task[0].sharedHouseholdIds.length === 0) {
        return [];
      }

      // Get household names for the shared household IDs
      const shared = await db.select({
        id: households.id,
        name: households.name,
      })
        .from(households)
        .where(inArray(households.id, task[0].sharedHouseholdIds));

      return shared;
    }),

  // Get rotation schedule for a task
  getRotationSchedule: publicProcedure
    .input(z.object({ taskId: z.number() }))
    .query(async ({ input }) => {
      return await getRotationSchedule(input.taskId);
    }),

  // Get members excluded from a task's rotation
  getRotationExclusions: publicProcedure
    .input(z.object({ taskId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      return await db.select({ memberId: taskRotationExclusions.memberId })
        .from(taskRotationExclusions)
        .where(eq(taskRotationExclusions.taskId, input.taskId));
    }),

  // Set rotation schedule for a task
  setRotationSchedule: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number().optional(),
        memberId: z.number().optional(),
        schedule: z.array(
          z.object({
            occurrenceNumber: z.number(),
            members: z.array(
              z.object({
                position: z.number(),
                memberId: z.number(),
              })
            ),
            notes: z.string().optional(),
            isSkipped: z.boolean().optional(),
            isSpecial: z.boolean().optional(),
            specialName: z.string().optional(),
            calculatedDate: z.date().optional(),
            occurrenceDate: z.date().optional(),
            specialDate: z.date().optional(),
          })
        ),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { task, actor } = await requireRotationActor(ctx, input);
      console.log('\uD83D\uDD0D Server received rotation schedule:', JSON.stringify(input.schedule, null, 2));
      const result = await setRotationSchedule(input.taskId, input.schedule);
      // Create activity log if householdId and memberId are provided
      if (task.householdId && actor.id) {
        try {
          const lang = await getHouseholdLang(task.householdId);
          const desc = rotationScheduleUpdated(lang, task.name, input.schedule.length);
          await createActivityLog({
            householdId: task.householdId,
            memberId: actor.id,
            activityType: 'task',
            action: 'update',
            description: desc,
            relatedItemId: input.taskId,
            metadata: { betaDetails: { taskName: task.name, scheduleEntries: input.schedule.length, changeType: "rotation_schedule" } },
          });
        } catch (e) {
          console.error('Failed to create activity log for rotation schedule update:', e);
        }
      }
      return result;
    }),

  // Extend rotation schedule by adding one more occurrence
  extendRotationSchedule: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        occurrenceNumber: z.number(),
        householdId: z.number().optional(),
        memberId: z.number().optional(),
        members: z.array(
          z.object({
            position: z.number(),
            memberId: z.number(),
          })
        ),
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { task, actor } = await requireRotationActor(ctx, input);
      const occurrenceDate = await rotationDate(input.taskId, input.occurrenceNumber);
      const result = await extendRotationSchedule(
        input.taskId,
        input.occurrenceNumber,
        input.members,
        input.notes
      );
      await rotationAudit(task, actor.id, input.occurrenceNumber, "added", occurrenceDate);
      return result;
    }),

  // Delete a specific occurrence from rotation schedule
  deleteRotationOccurrence: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        occurrenceNumber: z.number(),
        householdId: z.number().optional(),
        memberId: z.number().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { task, actor } = await requireRotationActor(ctx, input);
      const occurrenceDate = await rotationDate(input.taskId, input.occurrenceNumber);
      const result = await deleteRotationOccurrence(input.taskId, input.occurrenceNumber);
      await rotationAudit(task, actor.id, input.occurrenceNumber, "removed", occurrenceDate);
      return result;
    }),

  // Skip/mark an occurrence as skipped
  skipRotationOccurrence: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        occurrenceNumber: z.number(),
        householdId: z.number().optional(),
        memberId: z.number().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { task, actor } = await requireRotationActor(ctx, input);
      const occurrenceDate = await rotationDate(input.taskId, input.occurrenceNumber);
      const result = await skipRotationOccurrence(input.taskId, input.occurrenceNumber);
      await rotationAudit(task, actor.id, input.occurrenceNumber, result.isSkipped ? "skipped" : "restored", occurrenceDate);
      return result;
    }),

  // Add or update a note for a specific occurrence (by date, for repeatInterval tasks)
  addOccurrenceNote: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        occurrenceDate: z.string(), // yyyy-MM-dd
        notes: z.string(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { actor } = await requireRotationActor(ctx, input);
      const task = await getTaskById(input.taskId);
      if (!task) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
      }

      // Ensure dueDate is set (needed for occurrenceNumber calculation)
      if (!task.dueDate) {
        await updateTask(input.taskId, { dueDateRaw: input.occurrenceDate.includes(' ') ? input.occurrenceDate : input.occurrenceDate + ' 00:00:00' });
        task.dueDate = input.occurrenceDate as any;
      }

      const occNum = calcOccurrenceNumber(task, input.occurrenceDate) ?? 1;
      await upsertOccurrenceNoteByDate(input.taskId, input.occurrenceDate, occNum, { notes: input.notes });

      await rotationAudit(task, actor.id, occNum, "note_updated", input.occurrenceDate, { notes: input.notes });
      return { success: true, occurrenceNumber: occNum };
    }),

  // Move an occurrence up or down in the schedule
  moveRotationOccurrence: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        occurrenceNumber: z.number(),
        householdId: z.number().optional(),
        memberId: z.number().optional(),
        direction: z.enum(['up', 'down']),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { task, actor } = await requireRotationActor(ctx, input);
      const occurrenceDate = await rotationDate(input.taskId, input.occurrenceNumber);
      const result = await moveRotationOccurrence(
        input.taskId,
        input.occurrenceNumber,
        input.direction
      );
      if (result.success) await rotationAudit(task, actor.id, input.occurrenceNumber, input.direction === "up" ? "moved_up" : "moved_down", occurrenceDate);
      return result;
    }),

  /**
   * Check if the next occurrence(s) after completing a recurring task are skipped.
   * Returns the first non-skipped next date and how many dates are skipped before it.
   */
  checkNextOccurrence: publicProcedure
    .input(
      z.object({
        taskId: z.number(),
        householdId: z.number(),
      })
    )
    .query(async ({ input }) => {
      const task = await getTaskById(input.taskId);
      if (!task || !task.repeatInterval || !task.repeatUnit || !task.dueDate) {
        return { skippedCount: 0, nextDate: null, skippedOccurrenceDates: [] as string[] };
      }

      // occurrenceNotes is the single source of truth for skip status
      const skippedOccNums = await getSkippedOccurrenceNumbers(input.taskId);

      const { getNextMonthlyOccurrence } = await import("../../shared/dateUtils");

      const advanceDate = (d: Date): Date => {
        // Wall-clock strategy: use LOCAL components
        const y = d.getFullYear(), mo = d.getMonth(), day = d.getDate();
        const h = d.getHours(), min = d.getMinutes();
        if (task.repeatUnit === "days") {
          return new Date(y, mo, day + (task.repeatInterval || 1), h, min);
        } else if (task.repeatUnit === "weeks") {
          return new Date(y, mo, day + (task.repeatInterval || 1) * 7, h, min);
        } else if (task.repeatUnit === "months") {
          return getNextMonthlyOccurrence(d, task.repeatInterval || 1, task.monthlyRecurrenceMode || "same_date");
        }
        return d;
      };

      // Format date as yyyy-MM-dd using LOCAL components
      const fmt = (d: Date) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
      };

      // Start from the NEXT occurrence after current dueDate (occurrence 2 = first after dueDate)
      let cur = advanceDate(new Date(task.dueDate));
      const skippedInChain: string[] = [];
      const maxIter = 500;
      let i = 0;

      while (i < maxIter) {
        const occNum = calcOccurrenceNumber(task, cur);
        const isSkipped = occNum !== null && skippedOccNums.has(occNum);
        if (isSkipped) {
          skippedInChain.push(fmt(cur));
          cur = advanceDate(cur);
          i++;
        } else {
          // Found first non-skipped next occurrence
          return {
            skippedCount: skippedInChain.length,
            nextDate: cur.toISOString(),
            skippedOccurrenceDates: skippedInChain,
          };
        }
      }

      return { skippedCount: skippedInChain.length, nextDate: cur.toISOString(), skippedOccurrenceDates: skippedInChain };
    }),

  // ─── Aufgaben-Kategorien ────────────────────────────────────────────────────

  /** Alle Kategorien eines Haushalts abrufen (nutzt die gemeinsamen shopping_categories) */
  listCategories: publicProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return [];
      const { shoppingCategories } = await import("../../drizzle/schema");
      return db.select().from(shoppingCategories)
        .where(eq(shoppingCategories.householdId, input.householdId))
        .orderBy(shoppingCategories.name);
    }),

  /** Neue Kategorie erstellen (nutzt die gemeinsamen shopping_categories) */
  createCategory: publicProcedure
    .input(z.object({
      householdId: z.number(),
      name: z.string().min(1).max(100),
      color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#6B7280"),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const { shoppingCategories } = await import("../../drizzle/schema");
      const result = await db.insert(shoppingCategories).values({
        householdId: input.householdId,
        name: input.name,
        color: input.color,
      });
      return { id: Number(result[0].insertId) };
    }),

  /** Kategorie löschen (nutzt die gemeinsamen shopping_categories) */
  deleteCategory: publicProcedure
    .input(z.object({ categoryId: z.number(), householdId: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const { shoppingCategories } = await import("../../drizzle/schema");
      await db.delete(shoppingCategories)
        .where(and(eq(shoppingCategories.id, input.categoryId), eq(shoppingCategories.householdId, input.householdId)));
      return { success: true };
    }),

  /** Kategorien einer Aufgabe setzen (ersetzt alle vorhandenen Zuordnungen) */
  setTaskCategories: publicProcedure
    .input(z.object({
      taskId: z.number(),
      categoryIds: z.array(z.number()),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const { taskCategoryAssignments } = await import("../../drizzle/schema");
      // Alle alten Zuordnungen löschen
      await db.delete(taskCategoryAssignments)
        .where(eq(taskCategoryAssignments.taskId, input.taskId));
      // Neue Zuordnungen einfügen
      if (input.categoryIds.length > 0) {
        await db.insert(taskCategoryAssignments).values(
          input.categoryIds.map(catId => ({ taskId: input.taskId, categoryId: catId }))
        );
      }
      return { success: true };
    }),

  /** Kategorien für mehrere Aufgaben abrufen (für die Listenansicht) */
  getTaskCategoryAssignments: publicProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return [];
      const { taskCategoryAssignments, shoppingCategories, tasks: tasksTable } = await import("../../drizzle/schema");
      // Alle Aufgaben des Haushalts holen, dann deren Kategorie-Zuordnungen
      const taskRows = await db.select({ id: tasksTable.id })
        .from(tasksTable)
        .where(eq(tasksTable.householdId, input.householdId));
      if (taskRows.length === 0) return [];
      const taskIds = taskRows.map(t => t.id);
      const assignments = await db
        .select({
          taskId: taskCategoryAssignments.taskId,
          categoryId: shoppingCategories.id,
          categoryName: shoppingCategories.name,
          categoryColor: shoppingCategories.color,
        })
        .from(taskCategoryAssignments)
        .innerJoin(shoppingCategories, eq(taskCategoryAssignments.categoryId, shoppingCategories.id))
        .where(inArray(taskCategoryAssignments.taskId, taskIds));
      return assignments;
    }),

  /** Kategorien einer einzelnen Aufgabe abrufen */
  getTaskCategories: publicProcedure
    .input(z.object({ taskId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) return [];
      const { taskCategoryAssignments, shoppingCategories } = await import("../../drizzle/schema");
      return db
        .select({
          id: shoppingCategories.id,
          name: shoppingCategories.name,
          color: shoppingCategories.color,
        })
        .from(taskCategoryAssignments)
        .innerJoin(shoppingCategories, eq(taskCategoryAssignments.categoryId, shoppingCategories.id))
        .where(eq(taskCategoryAssignments.taskId, input.taskId));
    }),

  /** Kommentare einer Aufgabe in zeitlicher Reihenfolge laden. */
  listTaskComments: publicProcedure
    .input(z.object({ householdId: z.number(), taskId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const { taskComments, householdMembers } = await import("../../drizzle/schema");
      return db.select({
        id: taskComments.id,
        content: taskComments.content,
        createdAt: taskComments.createdAt,
        memberId: taskComments.memberId,
        memberName: householdMembers.memberName,
      })
        .from(taskComments)
        .innerJoin(householdMembers, eq(taskComments.memberId, householdMembers.id))
        .where(and(
          eq(taskComments.householdId, input.householdId),
          eq(taskComments.taskId, input.taskId),
        ))
        .orderBy(asc(taskComments.createdAt));
    }),

  /** Kommentar speichern und die anderen verantwortlichen Mitglieder informieren. */
  addTaskComment: publicProcedure
    .input(z.object({
      householdId: z.number(),
      taskId: z.number(),
      memberId: z.number(),
      content: z.string().trim().min(1).max(2_000),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const task = await getTaskById(input.taskId);
      const member = await getHouseholdMemberById(input.memberId);
      if (!task || task.householdId !== input.householdId || !member || member.householdId !== input.householdId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Aufgabe oder Mitglied nicht gefunden" });
      }

      const { taskComments } = await import("../../drizzle/schema");
      const [result] = await db.insert(taskComments).values({
        householdId: input.householdId,
        taskId: input.taskId,
        memberId: input.memberId,
        content: input.content,
      });

      const lang = await getHouseholdLang(input.householdId);
      const assignees = Array.isArray(task.assignedTo) ? task.assignedTo : [];
      for (const recipientId of Array.from(new Set(assignees))) {
        if (recipientId === input.memberId) continue;
        await notifyCommentAdded(input.householdId, recipientId, task.id, task.name, member.memberName, lang);
      }

      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "commented",
        description: `${member.memberName} hat einen Kommentar zu „${task.name}“ hinzugefügt`,
        relatedItemId: task.id,
        comment: input.content,
      });

      return { id: Number(result.insertId), success: true };
    }),

  /**
   * Nicht verantwortliche Mitglieder schlagen eine inhaltliche Änderung vor,
   * statt die Aufgabe direkt zu ändern. Die erste Version beschränkt sich
   * bewusst auf Name und Beschreibung, damit Annahmen nachvollziehbar bleiben.
   */
  proposeTaskChange: publicProcedure
    .input(z.object({
      householdId: z.number(),
      taskId: z.number(),
      memberId: z.number(),
      name: z.string().trim().min(1).max(255).optional(),
      description: z.string().max(10_000).nullable().optional(),
      changes: z.object({
        name: z.string().trim().min(1).max(255).optional(),
        description: z.string().max(10_000).nullable().optional(),
        assignedTo: z.array(z.number()).optional(),
        frequency: z.enum(["once", "daily", "weekly", "monthly", "custom"]).optional(),
        customFrequencyDays: z.number().nullable().optional(),
        repeatInterval: z.number().nullable().optional(),
        repeatUnit: z.enum(["days", "weeks", "months", "irregular"]).nullable().optional(),
        irregularRecurrence: z.boolean().optional(),
        monthlyRecurrenceMode: z.enum(["same_date", "same_weekday"]).nullable().optional(),
        monthlyWeekday: z.number().nullable().optional(),
        monthlyOccurrence: z.number().nullable().optional(),
        enableRotation: z.boolean().optional(),
        requiredPersons: z.number().nullable().optional(),
        dueDate: z.string().nullable().optional(),
        dueTime: z.string().nullable().optional(),
        durationDays: z.number().min(0).optional(),
        durationMinutes: z.number().min(0).max(1439).optional(),
        projectIds: z.array(z.number()).optional(),
        sharedHouseholdIds: z.array(z.number()).optional(),
        nonResponsiblePermission: z.enum(["full", "milestones_reminders", "view_only"]).optional(),
        categoryIds: z.array(z.number()).optional(),
        excludedMembers: z.array(z.number()).optional(),
        prerequisites: z.array(z.number()).optional(),
        followups: z.array(z.number()).optional(),
        rotationSchedule: z.array(z.object({
          occurrenceNumber: z.number(),
          members: z.array(z.object({ position: z.number(), memberId: z.number() })),
          notes: z.string().optional(),
          isSkipped: z.boolean().optional(),
          isSpecial: z.boolean().optional(),
          specialName: z.string().nullable().optional(),
          occurrenceDate: z.string().nullable().optional(),
          specialDate: z.string().nullable().optional(),
        })).optional(),
      }).optional(),
      note: z.string().trim().max(2_000).optional(),
    }).refine((input) => input.name !== undefined || input.description !== undefined || Object.keys(input.changes ?? {}).length > 0, {
      message: "Mindestens eine Änderung muss vorgeschlagen werden.",
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const task = await getTaskById(input.taskId);
      const member = await getHouseholdMemberById(input.memberId);
      if (!task || task.householdId !== input.householdId || !member || member.householdId !== input.householdId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Aufgabe oder Mitglied nicht gefunden" });
      }
      if (canDirectlyManageTask(task.assignedTo, input.memberId)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Du darfst diese Aufgabe direkt bearbeiten." });
      }

      const { taskChangeProposals } = await import("../../drizzle/schema");
      const requestedPayload: Record<string, unknown> = { ...(input.changes ?? {}) };
      if (input.name !== undefined) requestedPayload.name = input.name;
      if (input.description !== undefined) requestedPayload.description = input.description;
      const proposedDueDate = typeof requestedPayload.dueDate === "string"
        ? new Date(`${requestedPayload.dueDate}${typeof requestedPayload.dueTime === "string" ? `T${requestedPayload.dueTime}` : "T00:00"}`)
        : undefined;
      const proposedChangeDetails = await buildUpdateChanges(task, requestedPayload, proposedDueDate, input.householdId);
      const actualFieldChanges = proposedChangeDetails.metadata.fieldChanges ?? {};
      const explicitlyManagedComplexFields = new Set([
        "categoryIds", "excludedMembers", "prerequisites", "followups", "rotationSchedule",
      ]);
      const payload = Object.fromEntries(
        Object.entries(requestedPayload).filter(([field]) =>
          Object.prototype.hasOwnProperty.call(actualFieldChanges, field) || explicitlyManagedComplexFields.has(field),
        ),
      );
      if (Object.keys(payload).length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Es wurden keine tatsächlichen Änderungen vorgeschlagen." });
      }
      const proposalFieldLabels: Record<string, string> = {
        name: "Name", description: "Beschreibung", assignedTo: "Verantwortliche", frequency: "Wiederholung",
        customFrequencyDays: "Benutzerdefiniertes Intervall", repeatInterval: "Intervall", repeatUnit: "Einheit",
        irregularRecurrence: "Unregelmäßige Wiederholung", monthlyRecurrenceMode: "Monatliche Wiederholung",
        monthlyWeekday: "Monatlicher Wochentag", monthlyOccurrence: "Monatliches Vorkommen",
        enableRotation: "Rotation", requiredPersons: "Benötigte Personen", dueDate: "Datum", dueTime: "Uhrzeit",
        durationDays: "Dauer in Tagen", durationMinutes: "Dauer in Minuten", categoryIds: "Kategorien", projectIds: "Projekte",
        sharedHouseholdIds: "Geteilte Haushalte", nonResponsiblePermission: "Berechtigung", excludedMembers: "Ausgeschlossene Mitglieder",
        prerequisites: "Voraussetzungen", followups: "Folgeaufgaben", rotationSchedule: "Rotationsplan",
      };
      const proposedFields = Object.keys(actualFieldChanges).map((field) => proposalFieldLabels[field] ?? field);
      const proposedFieldSummary = proposedFields.length > 0 ? ` (${proposedFields.join(", ")})` : "";
      const [result] = await db.insert(taskChangeProposals).values({
        householdId: input.householdId,
        taskId: input.taskId,
        proposedByMemberId: input.memberId,
        proposalType: "update",
        payload,
        note: input.note || null,
      });

      const recipients = Array.from(new Set(Array.isArray(task.assignedTo) ? task.assignedTo : []));
      for (const recipientId of recipients) {
        if (recipientId === input.memberId) continue;
        await createNotification({
          householdId: input.householdId,
          memberId: recipientId,
          type: "general",
          title: "Änderungsvorschlag für Aufgabe",
          message: `${member.memberName} hat eine Änderung für „${task.name}“ vorgeschlagen.`,
          relatedTaskId: task.id,
        });
      }
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "change_proposed",
        description: `${member.memberName} hat eine Änderung für „${task.name}“ vorgeschlagen${proposedFieldSummary}.`,
        relatedItemId: task.id,
        metadata: {
          proposalId: Number(result.insertId),
          fields: Object.keys(payload),
          fieldChanges: proposedChangeDetails.metadata.fieldChanges,
          proposalPayload: payload,
          changeSummary: proposedChangeDetails.changes,
        },
      });
      return { id: Number(result.insertId), success: true };
    }),

  /** Offene Vorschläge einer Aufgabe einschließlich der Person, die sie eingereicht hat. */
  listTaskChangeProposals: publicProcedure
    .input(z.object({ householdId: z.number(), taskId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const { taskChangeProposals, householdMembers } = await import("../../drizzle/schema");
      return db.select({
        id: taskChangeProposals.id,
        proposalType: taskChangeProposals.proposalType,
        payload: taskChangeProposals.payload,
        note: taskChangeProposals.note,
        status: taskChangeProposals.status,
        createdAt: taskChangeProposals.createdAt,
        proposedByMemberId: taskChangeProposals.proposedByMemberId,
        proposedByMemberName: householdMembers.memberName,
      })
        .from(taskChangeProposals)
        .innerJoin(householdMembers, eq(taskChangeProposals.proposedByMemberId, householdMembers.id))
        .where(and(
          eq(taskChangeProposals.householdId, input.householdId),
          eq(taskChangeProposals.taskId, input.taskId),
          eq(taskChangeProposals.status, "pending"),
        ))
        .orderBy(asc(taskChangeProposals.createdAt));
    }),

  /** Antragstellende können eigene, noch nicht entschiedene Vorschläge zurückziehen. */
  withdrawTaskChangeProposal: publicProcedure
    .input(z.object({
      householdId: z.number(),
      taskId: z.number(),
      proposalId: z.number(),
      memberId: z.number(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const task = await getTaskById(input.taskId);
      const member = await getHouseholdMemberById(input.memberId);
      if (!task || task.householdId !== input.householdId || !member || member.householdId !== input.householdId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Aufgabe oder Mitglied nicht gefunden" });
      }
      const { taskChangeProposals } = await import("../../drizzle/schema");
      const proposals = await db.select().from(taskChangeProposals).where(and(
        eq(taskChangeProposals.id, input.proposalId),
        eq(taskChangeProposals.householdId, input.householdId),
        eq(taskChangeProposals.taskId, input.taskId),
        eq(taskChangeProposals.proposedByMemberId, input.memberId),
        eq(taskChangeProposals.status, "pending"),
      )).limit(1);
      const proposal = proposals[0];
      if (!proposal || !canWithdrawTaskProposal(proposal, input.memberId)) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Offener eigener Änderungsvorschlag nicht gefunden" });
      }

      await db.update(taskChangeProposals).set({
        status: "withdrawn",
        reviewNote: "Vom Antragsteller zurückgezogen.",
        reviewedAt: new Date(),
      }).where(eq(taskChangeProposals.id, proposal.id));

      const withdrawnPayload = (proposal.payload ?? {}) as Record<string, unknown>;
      const withdrawnDueDate = typeof withdrawnPayload.dueDate === "string"
        ? new Date(`${withdrawnPayload.dueDate}${typeof withdrawnPayload.dueTime === "string" ? `T${withdrawnPayload.dueTime}` : "T00:00"}`)
        : undefined;
      const withdrawnChangeDetails = await buildUpdateChanges(task, withdrawnPayload, withdrawnDueDate, input.householdId);

      const recipients = Array.from(new Set(Array.isArray(task.assignedTo) ? task.assignedTo : []));
      for (const recipientId of recipients) {
        if (recipientId === input.memberId) continue;
        await createNotification({
          householdId: input.householdId,
          memberId: recipientId,
          type: "general",
          title: "Änderungsvorschlag zurückgezogen",
          message: `${member.memberName} hat einen Änderungsvorschlag für „${task.name}“ zurückgezogen.`,
          relatedTaskId: task.id,
        });
      }
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: "change_proposal_withdrawn",
        description: `${member.memberName} hat einen Änderungsvorschlag für „${task.name}“ zurückgezogen.`,
        relatedItemId: task.id,
        metadata: {
          proposalId: proposal.id,
          proposedByMemberId: input.memberId,
          fieldChanges: withdrawnChangeDetails.metadata.fieldChanges,
          proposalPayload: withdrawnPayload,
          changeSummary: withdrawnChangeDetails.changes,
        },
      });
      return { success: true };
    }),

  /** Verantwortliche Mitglieder nehmen einen Änderungsvorschlag an oder lehnen ihn ab. */
  reviewTaskChangeProposal: publicProcedure
    .input(z.object({
      householdId: z.number(),
      taskId: z.number(),
      proposalId: z.number(),
      memberId: z.number(),
      decision: z.enum(["approved", "rejected"]),
      reviewNote: z.string().trim().max(2_000).optional(),
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const task = await getTaskById(input.taskId);
      if (!task || task.householdId !== input.householdId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Aufgabe nicht gefunden" });
      }
      if (!canReviewTaskProposal(task.assignedTo, input.memberId)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Nur verantwortliche Mitglieder dürfen Vorschläge entscheiden." });
      }
      const reviewer = await getHouseholdMemberById(input.memberId);
      if (!reviewer || reviewer.householdId !== input.householdId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Mitglied gehört nicht zu diesem Haushalt." });
      }
      const { taskChangeProposals } = await import("../../drizzle/schema");
      const proposals = await db.select().from(taskChangeProposals).where(and(
        eq(taskChangeProposals.id, input.proposalId),
        eq(taskChangeProposals.householdId, input.householdId),
        eq(taskChangeProposals.taskId, input.taskId),
        eq(taskChangeProposals.status, "pending"),
      )).limit(1);
      const proposal = proposals[0];
      if (!proposal) throw new TRPCError({ code: "NOT_FOUND", message: "Offener Änderungsvorschlag nicht gefunden" });

      if (input.decision === "approved" && proposal.proposalType === "update") {
        const payload = (proposal.payload ?? {}) as Record<string, unknown>;
        const updates: Record<string, unknown> = {};
        const updateFields = [
          "name", "description", "assignedTo", "frequency", "customFrequencyDays", "repeatInterval", "repeatUnit",
          "irregularRecurrence", "monthlyRecurrenceMode", "monthlyWeekday", "monthlyOccurrence", "enableRotation",
          "requiredPersons", "durationDays", "durationMinutes", "projectIds", "sharedHouseholdIds", "nonResponsiblePermission",
        ];
        for (const field of updateFields) {
          if (payload[field] !== undefined) updates[field] = payload[field];
        }
        if (payload.dueDate !== undefined || payload.dueTime !== undefined) {
          const currentDueDate = getTaskDueDateParts(task.dueDate);
          const currentDate = currentDueDate?.date ?? null;
          const date = payload.dueDate !== undefined ? payload.dueDate : currentDate;
          const currentTime = currentDueDate?.time ?? "00:00";
          const time = typeof payload.dueTime === "string" && payload.dueTime ? payload.dueTime : currentTime;
          updates.dueDate = date ? new Date(`${date}T${time}:00`) : null;
          if (date) updates.dueDateRaw = `${date} ${time}:00`;
        }
        if (Object.keys(updates).length > 0) await updateTask(input.taskId, updates);

        if (Array.isArray(payload.categoryIds)) {
          const { taskCategoryAssignments } = await import("../../drizzle/schema");
          await db.delete(taskCategoryAssignments).where(eq(taskCategoryAssignments.taskId, input.taskId));
          if (payload.categoryIds.length > 0) {
            await db.insert(taskCategoryAssignments).values(payload.categoryIds.map((categoryId) => ({ taskId: input.taskId, categoryId: Number(categoryId) })));
          }
        }

        if (Array.isArray(payload.excludedMembers)) {
          await db.delete(taskRotationExclusions).where(eq(taskRotationExclusions.taskId, input.taskId));
          if (payload.excludedMembers.length > 0) {
            await createTaskRotationExclusions(input.taskId, payload.excludedMembers.map(Number));
          }
        }

        if (Array.isArray(payload.prerequisites) || Array.isArray(payload.followups)) {
          const { taskDependencies } = await import("../../drizzle/schema");
          const prerequisites = Array.isArray(payload.prerequisites) ? payload.prerequisites.map(Number) : [];
          const followups = Array.isArray(payload.followups) ? payload.followups.map(Number) : [];
          const linkedIds = [...prerequisites, ...followups];
          const householdTasks = await getTasks(input.householdId);
          if (linkedIds.some((id) => !Number.isInteger(id) || id === input.taskId || !householdTasks.some((candidate) => candidate.id === id))) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Ungültige Aufgaben-Abhängigkeit im Vorschlag." });
          }
          const allEdges = await db.select({
            taskId: taskDependencies.taskId,
            dependsOnTaskId: taskDependencies.dependsOnTaskId,
            dependencyType: taskDependencies.dependencyType,
          }).from(taskDependencies);
          const edgesWithoutTask = allEdges.filter((edge) => edge.taskId !== input.taskId && edge.dependsOnTaskId !== input.taskId) as TaskDependencyEdge[];
          if (prerequisites.some((id) => wouldCreatePrerequisiteCycle(input.taskId, id, edgesWithoutTask)) || followups.some((id) => wouldCreatePrerequisiteCycle(id, input.taskId, edgesWithoutTask))) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Der Vorschlag würde einen Aufgabenzyklus erzeugen." });
          }
          await db.delete(taskDependencies).where(eq(taskDependencies.taskId, input.taskId));
          await db.delete(taskDependencies).where(eq(taskDependencies.dependsOnTaskId, input.taskId));
          const dependencyRows = [
            ...prerequisites.flatMap((dependsOnTaskId) => [
              { taskId: input.taskId, dependsOnTaskId, dependencyType: "prerequisite" as const },
              { taskId: dependsOnTaskId, dependsOnTaskId: input.taskId, dependencyType: "followup" as const },
            ]),
            ...followups.flatMap((dependsOnTaskId) => [
              { taskId: input.taskId, dependsOnTaskId, dependencyType: "followup" as const },
              { taskId: dependsOnTaskId, dependsOnTaskId: input.taskId, dependencyType: "prerequisite" as const },
            ]),
          ];
          if (dependencyRows.length > 0) await db.insert(taskDependencies).values(dependencyRows);
        }

        if (Array.isArray(payload.rotationSchedule)) {
          await setRotationSchedule(input.taskId, payload.rotationSchedule.map((occurrence: any) => ({
            occurrenceNumber: occurrence.occurrenceNumber,
            members: occurrence.members,
            notes: occurrence.notes,
            isSkipped: occurrence.isSkipped,
            isSpecial: occurrence.isSpecial,
            specialName: occurrence.specialName || undefined,
            occurrenceDate: occurrence.occurrenceDate ? new Date(occurrence.occurrenceDate) : undefined,
            specialDate: occurrence.specialDate ? new Date(occurrence.specialDate) : undefined,
          })));
        }
      }
      await db.update(taskChangeProposals).set({
        status: input.decision,
        reviewedByMemberId: input.memberId,
        reviewNote: input.reviewNote || null,
        reviewedAt: new Date(),
      }).where(eq(taskChangeProposals.id, input.proposalId));
      const reviewedPayload = (proposal.payload ?? {}) as Record<string, unknown>;
      const reviewedDueDate = typeof reviewedPayload.dueDate === "string"
        ? new Date(`${reviewedPayload.dueDate}${typeof reviewedPayload.dueTime === "string" ? `T${reviewedPayload.dueTime}` : "T00:00"}`)
        : undefined;
      const reviewedChangeDetails = await buildUpdateChanges(task, reviewedPayload, reviewedDueDate, input.householdId);
      const resultingTaskName = typeof reviewedPayload.name === "string" && reviewedPayload.name.trim()
        ? reviewedPayload.name.trim()
        : task.name;
      const reviewFieldLabels: Record<string, string> = {
        name: "Name", description: "Beschreibung", assignedTo: "Verantwortliche", frequency: "Wiederholung",
        dueDate: "Datum", dueTime: "Uhrzeit", categoryIds: "Kategorien", projectIds: "Projekte",
        prerequisites: "Voraussetzungen", followups: "Folgeaufgaben", rotationSchedule: "Rotationsplan",
      };
      const reviewFields = Object.keys(reviewedPayload).map((field) => reviewFieldLabels[field] ?? field);
      const reviewFieldSummary = reviewFields.length > 0 ? ` (${reviewFields.join(", ")})` : "";
      await createNotification({
        householdId: input.householdId,
        memberId: proposal.proposedByMemberId,
        type: "general",
        title: "Änderungsvorschlag entschieden",
        message: input.decision === "approved"
          ? `Dein Änderungsvorschlag für „${resultingTaskName}“ wurde angenommen.`
          : `Dein Änderungsvorschlag für „${task.name}“ wurde abgelehnt.`,
        relatedTaskId: task.id,
      });
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "task",
        action: input.decision === "approved" ? "change_proposal_approved" : "change_proposal_rejected",
        description: input.decision === "approved"
          ? `${reviewer.memberName} hat einen Änderungsvorschlag für „${resultingTaskName}“ angenommen${reviewFieldSummary}.`
          : `${reviewer.memberName} hat einen Änderungsvorschlag für „${task.name}“ abgelehnt${reviewFieldSummary}.`,
        relatedItemId: task.id,
        metadata: {
          proposalId: proposal.id,
          proposedByMemberId: proposal.proposedByMemberId,
          fieldChanges: reviewedChangeDetails.metadata.fieldChanges,
          proposalPayload: reviewedPayload,
          changeSummary: reviewedChangeDetails.changes,
        },
      });
      return { success: true };
    }),
});
