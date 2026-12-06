import { requireActivityActor } from "../beta-integration.activities.access";
import { createAdditionalActivityLog } from "../beta-integration.activities.audit";
import { canDirectlyManageTask } from "../../shared/taskPermissions";
import { z } from "zod";
import { router, protectedProcedure } from "../_core/trpc";
import { TRPCError } from "@trpc/server";
import { getDb, createActivityLog, getHouseholdById } from "../db";
import { taskOccurrenceItems, inventoryItems, tasks, borrowRequests, householdMembers } from "../../drizzle/schema";
import { eq, and } from "drizzle-orm";
import { occurrenceItemAdded, occurrenceItemRemoved, occurrenceItemsRemoved, occurrenceItemBorrowUpdated } from "../activityTexts";

type OccLang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";
async function getOccLang(householdId: number): Promise<OccLang> {
  const hh = await getHouseholdById(householdId);
  const l = hh?.language ?? "de";
  return (l === "en" || l === "es" || l === "fr" || l === "zh" || l === "tr" || l === "ar") ? l as OccLang : "de";
}

/**
 * Task Occurrence Items Router
 * Manages inventory items linked to specific task occurrences
 */
async function requireMaterialTaskActor(ctx: Parameters<typeof requireActivityActor>[0], taskId: number, mutation = true) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!task) throw new TRPCError({ code: "NOT_FOUND" });
  const actor = await requireActivityActor(ctx, { householdId: task.householdId });
  if (mutation && !canDirectlyManageTask(task.assignedTo, actor.id)) throw new TRPCError({ code: "FORBIDDEN", message: "Task responsibility is required" });
  return { task, actor };
}

export const taskOccurrenceItemsRouter = router({
  /**
   * Get all items for a specific task (grouped by occurrence)
   */
  getTaskOccurrenceItems: protectedProcedure
    .input(
      z.object({
        taskId: z.number(),
      })
    )
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection failed" });

      await requireMaterialTaskActor(ctx, input.taskId, false);
      // Get all items for this task with inventory item details and borrow request status
      const items = await db
        .select({
          id: taskOccurrenceItems.id,
          taskId: taskOccurrenceItems.taskId,
          occurrenceNumber: taskOccurrenceItems.occurrenceNumber,
          inventoryItemId: taskOccurrenceItems.inventoryItemId,
          borrowStartDate: taskOccurrenceItems.borrowStartDate,
          borrowEndDate: taskOccurrenceItems.borrowEndDate,
          borrowStatus: taskOccurrenceItems.borrowStatus,
          borrowRequestId: taskOccurrenceItems.borrowRequestId,
          notes: taskOccurrenceItems.notes,
          createdAt: taskOccurrenceItems.createdAt,
          updatedAt: taskOccurrenceItems.updatedAt,
          // Inventory item details
          itemName: inventoryItems.name,
          itemDetails: inventoryItems.details,
          itemPhotoUrls: inventoryItems.photoUrls,
          itemCategoryId: inventoryItems.categoryId,
          // Borrow request status (the actual request status, not the item borrow status)
          requestStatus: borrowRequests.status,
        })
        .from(taskOccurrenceItems)
        .leftJoin(inventoryItems, eq(taskOccurrenceItems.inventoryItemId, inventoryItems.id))
        .leftJoin(borrowRequests, eq(taskOccurrenceItems.borrowRequestId, borrowRequests.id))
        .where(eq(taskOccurrenceItems.taskId, input.taskId))
        .orderBy(taskOccurrenceItems.occurrenceNumber);

      return items;
    }),

  /**
   * Add an item to a specific task occurrence
   */
  addItemToOccurrence: protectedProcedure
    .input(
      z.object({
        taskId: z.number(),
        occurrenceNumber: z.number(),
        inventoryItemId: z.number(),
        borrowStartDate: z.string().optional(), // ISO date string
        borrowEndDate: z.string().optional(), // ISO date string
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection failed" });

      // Verify task exists and user has access
      const [task] = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, input.taskId))
        .limit(1);

      if (!task) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
      }

      const { actor: member } = await requireMaterialTaskActor(ctx, input.taskId);
      // Verify inventory item exists
      const [item] = await db
        .select()
        .from(inventoryItems)
        .where(eq(inventoryItems.id, input.inventoryItemId))
        .limit(1);

      if (!item) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Inventory item not found" });
      }

      // Check if item is already added to this occurrence
      const [existing] = await db
        .select()
        .from(taskOccurrenceItems)
        .where(
          and(
            eq(taskOccurrenceItems.taskId, input.taskId),
            eq(taskOccurrenceItems.occurrenceNumber, input.occurrenceNumber),
            eq(taskOccurrenceItems.inventoryItemId, input.inventoryItemId)
          )
        )
        .limit(1);

      if (existing) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Item already added to this occurrence" });
      }

      // Add item to occurrence
      const [result] = await db.insert(taskOccurrenceItems).values({
        taskId: input.taskId,
        occurrenceNumber: input.occurrenceNumber,
        inventoryItemId: input.inventoryItemId,
        borrowStartDate: input.borrowStartDate ? new Date(input.borrowStartDate) : null,
        borrowEndDate: input.borrowEndDate ? new Date(input.borrowEndDate) : null,
        borrowStatus: "pending",
        notes: input.notes || null,
      });

      if (member) {
        // Create activity log entry
        const occAddLang = await getOccLang(task.householdId);
        await createActivityLog({
          householdId: task.householdId,
          memberId: member.id,
          activityType: "task",
          action: "item_added",
          description: occurrenceItemAdded(occAddLang, item.name, task.name),
          relatedItemId: input.taskId,
          metadata: {
            taskId: input.taskId,
            taskName: task.name,
            occurrenceNumber: input.occurrenceNumber,
            inventoryItemId: input.inventoryItemId,
            inventoryItemName: item.name,
          },
        });
      }

      return {
        success: true,
        itemId: result.insertId,
        message: "Item erfolgreich hinzugefügt",
      };
    }),

  /**
   * Remove all items from a task
   */
  removeAllTaskItems: protectedProcedure
    .input(
      z.object({
        taskId: z.number(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection failed" });

      const { task, actor } = await requireMaterialTaskActor(ctx, input.taskId);
      const previous = await db.select({ inventoryItemId: taskOccurrenceItems.inventoryItemId, occurrenceNumber: taskOccurrenceItems.occurrenceNumber }).from(taskOccurrenceItems).where(eq(taskOccurrenceItems.taskId, input.taskId));
      // Delete all items for this task
      await db.delete(taskOccurrenceItems).where(eq(taskOccurrenceItems.taskId, input.taskId));
      if (previous.length) { try { await createAdditionalActivityLog({ householdId: task.householdId, memberId: actor.id, activityType: "task", action: "items_removed", description: occurrenceItemsRemoved(await getOccLang(task.householdId), previous.length, task.name), relatedItemId: task.id, metadata: { taskId: task.id, removedItems: previous } }); } catch (error) { console.error("[Beta integration] Auxiliary material metadata unavailable", error); } }

      return {
        success: true,
        message: "Alle Items erfolgreich entfernt",
      };
    }),

  /**
   * Remove an item from a task occurrence
   */
  removeItemFromOccurrence: protectedProcedure
    .input(
      z.object({
        itemId: z.number(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection failed" });

      // Fetch item details before deletion for activity log
      const [occurrenceItem] = await db
        .select({
          taskId: taskOccurrenceItems.taskId,
          occurrenceNumber: taskOccurrenceItems.occurrenceNumber,
          inventoryItemId: taskOccurrenceItems.inventoryItemId,
          itemName: inventoryItems.name,
          taskName: tasks.name,
          householdId: tasks.householdId,
        })
        .from(taskOccurrenceItems)
        .leftJoin(inventoryItems, eq(taskOccurrenceItems.inventoryItemId, inventoryItems.id))
        .leftJoin(tasks, eq(taskOccurrenceItems.taskId, tasks.id))
        .where(eq(taskOccurrenceItems.id, input.itemId))
        .limit(1);

      if (!occurrenceItem) throw new TRPCError({ code: "NOT_FOUND" });
      const { actor: member } = await requireMaterialTaskActor(ctx, occurrenceItem.taskId);
      // Delete the item
      await db.delete(taskOccurrenceItems).where(eq(taskOccurrenceItems.id, input.itemId));

      // Create activity log entry
      if (occurrenceItem) {
        if (member) {
            const occRemLang = await getOccLang(occurrenceItem.householdId ?? 0);
            await createActivityLog({
              householdId: occurrenceItem.householdId ?? 0,
              memberId: member.id,
              activityType: "task",
              action: "item_removed",
              description: occurrenceItemRemoved(occRemLang, occurrenceItem.itemName ?? "?", occurrenceItem.taskName ?? "?"),
            relatedItemId: occurrenceItem.taskId,
            metadata: {
              taskId: occurrenceItem.taskId,
              taskName: occurrenceItem.taskName,
              occurrenceNumber: occurrenceItem.occurrenceNumber,
              inventoryItemId: occurrenceItem.inventoryItemId,
              inventoryItemName: occurrenceItem.itemName,
            },
          });
        }
      }

      return {
        success: true,
        message: "Item erfolgreich entfernt",
      };
    }),

  /**
   * Update borrow details for an occurrence item
   */
  updateOccurrenceItemBorrow: protectedProcedure
    .input(
      z.object({
        itemId: z.number(),
        borrowStartDate: z.string().optional(),
        borrowEndDate: z.string().optional(),
        borrowStatus: z.enum(["pending", "borrowed", "returned", "overdue"]).optional(),
        borrowRequestId: z.number().optional().nullable(),
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection failed" });

      const [existing] = await db.select().from(taskOccurrenceItems).where(eq(taskOccurrenceItems.id, input.itemId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND" });
      const { task, actor } = await requireMaterialTaskActor(ctx, existing.taskId);
      if (input.borrowRequestId != null) {
        const [request] = await db.select().from(borrowRequests).where(eq(borrowRequests.id, input.borrowRequestId)).limit(1);
        if (!request || request.borrowerHouseholdId !== task.householdId || request.inventoryItemId !== existing.inventoryItemId) throw new TRPCError({ code: "FORBIDDEN" });
      }
      // Build update object
      const updateData: any = {};
      if (input.borrowStartDate !== undefined) {
        updateData.borrowStartDate = input.borrowStartDate ? new Date(input.borrowStartDate) : null;
      }
      if (input.borrowEndDate !== undefined) {
        updateData.borrowEndDate = input.borrowEndDate ? new Date(input.borrowEndDate) : null;
      }
      if (input.borrowStatus !== undefined) {
        updateData.borrowStatus = input.borrowStatus;
      }
      if (input.borrowRequestId !== undefined) {
        updateData.borrowRequestId = input.borrowRequestId;
      }
      if (input.notes !== undefined) {
        updateData.notes = input.notes;
      }

      // Update the item
      await db
        .update(taskOccurrenceItems)
        .set(updateData)
        .where(eq(taskOccurrenceItems.id, input.itemId));

      if (Object.keys(updateData).length) { try { await createAdditionalActivityLog({ householdId: task.householdId, memberId: actor.id, activityType: "task", action: "item_borrow_updated", description: occurrenceItemBorrowUpdated(await getOccLang(task.householdId), `#${existing.inventoryItemId}`, task.name), relatedItemId: task.id, metadata: { taskId: task.id, occurrenceNumber: existing.occurrenceNumber, inventoryItemId: existing.inventoryItemId, before: { borrowStartDate: existing.borrowStartDate, borrowEndDate: existing.borrowEndDate, borrowStatus: existing.borrowStatus, borrowRequestId: existing.borrowRequestId, notes: existing.notes }, after: updateData } }); } catch (error) { console.error("[Beta integration] Auxiliary material metadata unavailable", error); } }
      return {
        success: true,
        message: "Ausleih-Details aktualisiert",
      };
    }),
});
