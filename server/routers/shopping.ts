import { createAdditionalActivityLog } from "../beta-integration.activities.audit";
import { requireActivityActor } from "../beta-integration.activities.access";
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import {
  getShoppingItems,
  getTaskById,
  createShoppingItem,
  updateShoppingItem,
  deleteShoppingItem,
  getShoppingCategories,
  createShoppingCategory,
  updateShoppingCategory,
  deleteShoppingCategory,
  createActivityLog,
  linkItemsToTask,
  unlinkItemsFromTask,
  addInventoryItem,
  getHouseholdById,
  getDb,
} from "../db";
import { itemUnits, shoppingItems } from "../../drizzle/schema";
import { and, eq, inArray } from "drizzle-orm";
import {
  shoppingItemAdded,
  shoppingItemUpdated,
  shoppingItemDeleted,
  shoppingItemCompletionChanged,
  shoppingBatchCompleted,
  shoppingCategoryAdded,
  shoppingCategoryUpdated,
  shoppingCategoryDeleted,
  shoppingTaskLinked,
  shoppingTaskUnlinked,
} from "../activityTexts";
import { mergeShoppingDetails } from "../../shared/shoppingDetails";
import { TRPCError } from "@trpc/server";
import { withTaskBalanceTransaction } from "../balanceTaskEfforts";
import {
  collectShoppingReceiptPhotos,
  prepareShoppingBalanceEfforts,
  saveShoppingBalanceEfforts,
  shoppingBalanceEffortsSchema,
} from "../balanceShoppingEfforts";

type Lang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";

async function getHouseholdLang(householdId: number): Promise<Lang> {
  const hh = await getHouseholdById(householdId);
  const l = hh?.language ?? "de";
  return (l === "en" || l === "es" || l === "fr" || l === "zh" || l === "tr" || l === "ar") ? (l as Lang) : "de";
}

export function isValidShoppingCreator(member: { householdId: number; isActive: boolean } | undefined, householdId: number): boolean {
  return !!member && member.householdId === householdId && member.isActive === true;
}

export const shoppingRouter = router({
  // Get all shopping items for a household
  list: publicProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      return await getShoppingItems(input.householdId);
    }),

  // Add new shopping item
  add: publicProcedure
   .input(
     z.object({
       householdId: z.number(),
       memberId: z.number(),
       name: z.string().min(1),
       categoryId: z.number().nullable().optional(),
       details: z.string().optional(),
       photoUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
       notes: z.string().optional(),
       neededBy: z.number().nullable().optional(), // Unix-Timestamp (ms)
       quantity: z.number().nullable().optional(),
       unitId: z.number().nullable().optional(),
        taskId: z.number().nullable().optional(),
        projectId: z.number().nullable().optional(),
     })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const itemId = await createShoppingItem({
        householdId: input.householdId,
        name: input.name,
        categoryId: input.categoryId,
        details: input.details,
        photoUrls: input.photoUrls,
        notes: input.notes,
       neededBy: input.neededBy,
       quantity: input.quantity,
       unitId: input.unitId,
        taskId: input.taskId,
        projectId: input.projectId,
       addedBy: input.memberId,
      });

      const lang = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "added",
        description: shoppingItemAdded(lang, input.name),
        relatedItemId: itemId,
        metadata: { betaDetails: { itemId, name: input.name, categoryId: input.categoryId ?? null, details: input.details ?? null, notes: input.notes ?? null, neededBy: input.neededBy ?? null, quantity: input.quantity ?? null, unitId: input.unitId ?? null, taskId: input.taskId ?? null, projectId: input.projectId ?? null } },
      });

      return { itemId };
    }),

  // Update shopping item
  update: publicProcedure
   .input(
     z.object({
       itemId: z.number(),
       householdId: z.number(),
       memberId: z.number(),
       name: z.string().optional(),
       categoryId: z.number().nullable().optional(),
       details: z.string().optional(),
       photoUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
       notes: z.string().optional(),
       neededBy: z.number().nullable().optional(), // Unix-Timestamp (ms)
       quantity: z.number().nullable().optional(),
       unitId: z.number().nullable().optional(),
        taskId: z.number().nullable().optional(),
        projectId: z.number().nullable().optional(),
     })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const { itemId, householdId, memberId, ...updates } = input;

      // Fetch current item name for a meaningful log entry
      const items = await getShoppingItems(householdId);
      const item = items.find((i) => i.id === itemId);
      if (!item) throw new TRPCError({ code: "NOT_FOUND" });
      const itemName = item.name;

      await updateShoppingItem(itemId, updates);

      const lang = await getHouseholdLang(householdId);
      await createActivityLog({
        householdId,
        memberId,
        activityType: "shopping",
        action: "updated",
        description: shoppingItemUpdated(lang, itemName),
        relatedItemId: itemId,
        metadata: { betaDetails: { itemId, previousValues: { name: item?.name, details: item?.details, quantity: item?.quantity, categoryId: item?.categoryId, neededBy: item?.neededBy, unitId: item?.unitId, taskId: item?.taskId, projectId: item?.projectId }, changedFields: Object.keys(updates), newValues: updates } },
      });

      return { success: true };
    }),

  // Toggle item completion
  toggleComplete: publicProcedure
    .input(
      z.object({
        itemId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        isCompleted: z.boolean(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const items = await getShoppingItems(input.householdId);
      const item = items.find((item) => item.id === input.itemId);
      if (!item) throw new TRPCError({ code: "NOT_FOUND" });
      if (item.isCompleted === input.isCompleted) return { success: true };
      const itemName = item.name;

      await updateShoppingItem(input.itemId, {
        isCompleted: input.isCompleted,
        completedBy: input.isCompleted ? input.memberId : null,
        completedAt: input.isCompleted ? new Date() : null,
      });

      const lang = await getHouseholdLang(input.householdId);
      await createAdditionalActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: input.isCompleted ? "completed" : "reopened",
        description: shoppingItemCompletionChanged(lang, itemName, input.isCompleted),
        relatedItemId: input.itemId,
        metadata: { itemId: input.itemId, itemName, isCompleted: input.isCompleted },
      });

      return { success: true };
    }),

  // Delete shopping item
  delete: publicProcedure
    .input(
      z.object({
        itemId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        itemName: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      // Fetch item name before deletion
      const items = await getShoppingItems(input.householdId);
      const item = items.find((i) => i.id === input.itemId);
      if (!item) throw new TRPCError({ code: "NOT_FOUND" });
      const itemName = item.name;

      await deleteShoppingItem(input.itemId);

      const lang = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "deleted",
        description: shoppingItemDeleted(lang, itemName),
        relatedItemId: input.itemId,
        metadata: { betaDetails: { itemId: input.itemId, deletedItem: item ?? null } },
      });

      return { success: true };
    }),

  // Complete shopping with comment and photos
  completeShopping: publicProcedure
    .input(
      z.object({
        householdId: z.number(),
        memberId: z.number(),
        itemIds: z.array(z.number().int().positive()).min(1).refine(
          ids => new Set(ids).size === ids.length,
          "Ein Einkaufsartikel darf nur einmal abgeschlossen werden."
        ),
        comment: z.string().optional(),
        photoUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
        balanceEfforts: shoppingBalanceEffortsSchema,
        itemsToInventory: z.array(z.object({
          itemId: z.number(),
          name: z.string(),
          categoryId: z.number(),
          details: z.string().optional(),
          photoUrls: z.array(z.object({ url: z.string(), filename: z.string() })).optional(),
          ownershipType: z.enum(["personal", "household"]),
          ownerIds: z.array(z.number()).optional(),
          quantity: z.number().nullable().optional(),
          unitId: z.number().nullable().optional(),
        })).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => withTaskBalanceTransaction(!!input.balanceEfforts?.length, async () => {
      await requireActivityActor(ctx, input);
      const db = await getDb();
      // Die gesperrte aktuelle Auswahl verhindert doppelte Aufwände bei zwei
      // gleichzeitig eingereichten Abschlüssen desselben Einkaufs.
      const items = input.balanceEfforts?.length && db
        ? await db.select().from(shoppingItems)
          .where(and(eq(shoppingItems.householdId, input.householdId), inArray(shoppingItems.id, input.itemIds)))
          .orderBy(shoppingItems.id).for("update")
        : await getShoppingItems(input.householdId);
      if (items.filter(item => input.itemIds.includes(item.id)).length !== input.itemIds.length) {
        throw new TRPCError({ code: "CONFLICT", message: "Mindestens ein Einkaufsartikel wurde bereits abgeschlossen oder ist nicht mehr in diesem Haushalt vorhanden." });
      }
      const inventoryIds = input.itemsToInventory?.map(item => item.itemId) ?? [];
      if (new Set(inventoryIds).size !== inventoryIds.length || inventoryIds.some(id => !input.itemIds.includes(id))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Bitte jeden ausgewählten Einkaufsartikel höchstens einmal ins Inventar übernehmen." });
      }
      const unitIds = Array.from(new Set(items.filter((item) => input.itemIds.includes(item.id) && item.unitId).map((item) => item.unitId!)));
      const units = db && unitIds.length > 0
        ? await db.select({ id: itemUnits.id, name: itemUnits.name, symbol: itemUnits.symbol }).from(itemUnits).where(and(eq(itemUnits.householdId, input.householdId), inArray(itemUnits.id, unitIds)))
        : [];
      const unitNames = new Map(units.map((unit) => [unit.id, unit.symbol || unit.name]));
      const completedItems = items
        .filter((item) => input.itemIds.includes(item.id))
        .map((item) => ({ name: item.name, quantity: item.quantity ?? null, unit: item.unitId ? unitNames.get(item.unitId) ?? null : null, details: mergeShoppingDetails(item.details, item.notes) }));
      const preparedEfforts = await prepareShoppingBalanceEfforts({
        householdId: input.householdId,
        memberId: input.memberId,
        itemIds: input.itemIds,
        items: completedItems,
        comment: input.comment,
        efforts: input.balanceEfforts,
      });

      // Transfer items to inventory if requested
      if (input.itemsToInventory && input.itemsToInventory.length > 0) {
        for (const invItem of input.itemsToInventory) {
          const sourceItem = items.find((item) => item.id === invItem.itemId);
          await addInventoryItem({
            householdId: input.householdId,
            memberId: input.memberId,
            name: invItem.name,
            categoryId: invItem.categoryId,
            details: invItem.details ?? mergeShoppingDetails(sourceItem?.details, sourceItem?.notes),
            photoUrls: invItem.photoUrls,
            ownershipType: invItem.ownershipType,
            ownerIds: invItem.ownerIds,
            quantity: invItem.quantity,
            unitId: invItem.unitId,
          });
        }
      }

      // Delete completed items
      for (const itemId of input.itemIds) {
        await deleteShoppingItem(itemId);
      }

      const lang = await getHouseholdLang(input.householdId);
      const description = shoppingBatchCompleted(lang, input.itemIds.length);

      const sourceActivityId = await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "completed_batch",
        description,
        comment: input.comment,
        photoUrls: collectShoppingReceiptPhotos(input.photoUrls, input.balanceEfforts),
        metadata: {
          itemCount: input.itemIds.length,
          items: completedItems,
          inventoryCount: input.itemsToInventory?.length || 0,
          ...(preparedEfforts.length ? { balanceEfforts: preparedEfforts } : {}),
        },
      });
      await saveShoppingBalanceEfforts(preparedEfforts, sourceActivityId, completedItems, lang);

      return { success: true };
    })),

  // Category management
  listCategories: publicProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input }) => {
      return await getShoppingCategories(input.householdId);
    }),

  createCategory: publicProcedure
    .input(
      z.object({
        householdId: z.number(),
        memberId: z.number(),
        name: z.string().min(1),
        color: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const categoryId = await createShoppingCategory({
        householdId: input.householdId,
        name: input.name,
        color: input.color,
      });

      const lang = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "added",
        description: shoppingCategoryAdded(lang, input.name),
        relatedItemId: categoryId,
        metadata: { betaDetails: { categoryId, name: input.name, color: input.color ?? null } },
      });

      return { categoryId };
    }),

  renameCategory: publicProcedure
    .input(
      z.object({
        categoryId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
        oldName: z.string().optional(),
        name: z.string().min(1),
        color: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      // Fetch old name if not provided
      const cats = await getShoppingCategories(input.householdId);
      const category = cats.find(c => c.id === input.categoryId);
      if (!category) throw new TRPCError({ code: "NOT_FOUND" });
      const oldName = category.name;

      await updateShoppingCategory(input.categoryId, {
        name: input.name,
        color: input.color,
      });

      const lang = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "updated",
        description: shoppingCategoryUpdated(lang, oldName, input.name),
        relatedItemId: input.categoryId,
        metadata: { betaDetails: { categoryId: input.categoryId, previousName: oldName, name: input.name, color: input.color ?? null } },
      });

      return { success: true };
    }),

  deleteCategory: publicProcedure
    .input(
      z.object({
        categoryId: z.number(),
        householdId: z.number(),
        memberId: z.number(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      // Fetch category name before deletion
      const cats = await getShoppingCategories(input.householdId);
      const cat = cats.find((c) => c.id === input.categoryId);
      if (!cat) throw new TRPCError({ code: "NOT_FOUND" });
      const catName = cat.name;

      await deleteShoppingCategory(input.categoryId);

      const lang = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "deleted",
        description: shoppingCategoryDeleted(lang, catName),
        relatedItemId: input.categoryId,
        metadata: { betaDetails: { categoryId: input.categoryId, deletedCategory: cat ?? null } },
      });

      return { success: true };
    }),

  // Link shopping items to a task
  linkItemsToTask: publicProcedure
    .input(
      z.object({
        itemIds: z.array(z.number()),
        taskId: z.number(),
        taskName: z.string().optional(),
        householdId: z.number(),
        memberId: z.number(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const task = await getTaskById(input.taskId);
      if (!task || task.householdId !== input.householdId) throw new TRPCError({ code: "NOT_FOUND" });
      const items = await getShoppingItems(input.householdId);
      if (input.itemIds.some(id => !items.some(item => item.id === id))) throw new TRPCError({ code: "NOT_FOUND" });
      await linkItemsToTask(input.itemIds, input.taskId);

      const lang = await getHouseholdLang(input.householdId);
      const taskName = task.name;
      const linkedNames = items.filter((i) => input.itemIds.includes(i.id)).map((i) => i.name);
      const itemLabel = linkedNames.length > 0 ? linkedNames.join(", ") : `${input.itemIds.length}`;

      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "linked",
        description: shoppingTaskLinked(lang, itemLabel, taskName),
        relatedItemId: input.taskId,
        metadata: { betaDetails: { taskId: input.taskId, taskName, itemIds: input.itemIds, itemNames: linkedNames } },
      });

      return { success: true };
    }),

  // Unlink shopping items from a task
  unlinkItemsFromTask: publicProcedure
    .input(
      z.object({
        itemIds: z.array(z.number()),
        taskName: z.string().optional(),
        householdId: z.number(),
        memberId: z.number(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const items = await getShoppingItems(input.householdId);
      if (input.itemIds.some(id => !items.some(item => item.id === id))) throw new TRPCError({ code: "NOT_FOUND" });
      await unlinkItemsFromTask(input.itemIds);

      const lang = await getHouseholdLang(input.householdId);
      const taskName = input.taskName ?? "–";
      const unlinkedNames = items.filter((i) => input.itemIds.includes(i.id)).map((i) => i.name);
      const itemLabel = unlinkedNames.length > 0 ? unlinkedNames.join(", ") : `${input.itemIds.length}`;

      await createActivityLog({
        householdId: input.householdId,
        memberId: input.memberId,
        activityType: "shopping",
        action: "unlinked",
        description: shoppingTaskUnlinked(lang, itemLabel, taskName),
        metadata: { betaDetails: { taskName, itemIds: input.itemIds, itemNames: unlinkedNames } },
      });

      return { success: true };
    }),

  // Get shopping items linked to a specific task
  getLinkedItems: publicProcedure
    .input(z.object({ taskId: z.number() }))
    .query(async ({ input }) => {
      const { getLinkedShoppingItems } = await import("../db");
      return await getLinkedShoppingItems(input.taskId);
    }),
});
