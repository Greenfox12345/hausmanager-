import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { z } from "zod";
import {
  activityHistory,
  householdMembers,
  inventoryItemBarcodes,
  inventoryItems,
  inventoryStockMovements,
  inventoryWarehouseStock,
  itemUnits,
  warehouseLocations,
  warehouseMemberPermissions,
} from "../../drizzle/schema";
import { createActivityLog, getDb, getHouseholdById } from "../db";
import { router } from "../_core/trpc";
import { warehouseActivity, type WarehouseActivityAction, type WarehouseActivityEntity } from "../activityTexts";
import {
  BARCODE_TYPES,
  createInternalBarcode,
  formatQuantity,
  getStockDeltas,
  inferBarcodeType,
  isLowStock,
  normalizeBarcode,
} from "../lib/warehouse";
import { hasWarehouseAccess, type WarehouseRole } from "../lib/warehousePermissions";
import { warehouseProcedure, warehouseWrite } from "../lib/beta-integration.warehouse.access";
import { bookWarehouseMovement } from "../lib/beta-integration.warehouse.stock";
import { ensureWarehouseItemBaseline, quantityToMilli, milliToQuantity } from "../lib/inventoryQuantity";

const barcodeTypeSchema = z.enum(BARCODE_TYPES);
const movementTypeSchema = z.enum(["inbound", "outbound", "transfer", "correction"]);
const sourceWarehouseLocation = alias(warehouseLocations, "source_warehouse_location");
const targetWarehouseLocation = alias(warehouseLocations, "target_warehouse_location");
const reversalStockMovement = alias(inventoryStockMovements, "reversal_stock_movement");

function requireWarehouseRole(ctx: { warehouseRole: WarehouseRole }, minimum: WarehouseRole) {
  if (!hasWarehouseAccess(ctx.warehouseRole, minimum)) throw new TRPCError({ code: "FORBIDDEN" });
}

async function requireInventoryItem(db: any, householdId: number, itemId: number) {
  const [item] = await db
    .select({ id: inventoryItems.id, name: inventoryItems.name })
    .from(inventoryItems)
    .where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.householdId, householdId)))
    .limit(1);
  if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Inventarartikel wurde nicht gefunden." });
  return item;
}

async function requireLocation(db: any, householdId: number, locationId: number, allowArchived = false) {
  const [location] = await db
    .select({ id: warehouseLocations.id, name: warehouseLocations.name, isArchived: warehouseLocations.isArchived, parentLocationId: warehouseLocations.parentLocationId })
    .from(warehouseLocations)
    .where(and(eq(warehouseLocations.id, locationId), eq(warehouseLocations.householdId, householdId)))
    .limit(1);
  if (!location) throw new TRPCError({ code: "NOT_FOUND", message: "Lagerort wurde nicht gefunden." });
  if (location.isArchived && !allowArchived) throw new TRPCError({ code: "BAD_REQUEST", message: "Archivierte Lagerorte können nicht bebucht werden." });
  return location;
}

type WarehouseLang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";

async function logWarehouseActivity(params: {
  householdId: number;
  memberId: number;
  entity: WarehouseActivityEntity;
  action: WarehouseActivityAction;
  objectName: string;
  relatedItemId?: number;
  metadata?: Record<string, unknown>;
}) {
  const language = ((await getHouseholdById(params.householdId))?.language ?? "de") as WarehouseLang;
  await createActivityLog({
    householdId: params.householdId,
    memberId: params.memberId,
    activityType: "inventory",
    action: `warehouse_${params.entity}_${params.action}`,
    description: warehouseActivity(language, params.entity, params.objectName, params.action),
    relatedItemId: params.relatedItemId,
    metadata: { betaIntegration: { version: 1, feature: "warehouse" }, warehouseEntity: params.entity, warehouseAction: params.action, ...params.metadata },
  });
}

export const warehouseRouter = router({
  listLocations: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), includeArchived: z.boolean().optional() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      return db
        .select({ id: warehouseLocations.id, name: warehouseLocations.name, description: warehouseLocations.description, parentLocationId: warehouseLocations.parentLocationId, sortOrder: warehouseLocations.sortOrder, isArchived: warehouseLocations.isArchived, createdBy: warehouseLocations.createdBy, createdAt: warehouseLocations.createdAt, updatedAt: warehouseLocations.updatedAt })
        .from(warehouseLocations)
        .where(
          input.includeArchived
            ? eq(warehouseLocations.householdId, input.householdId)
            : and(eq(warehouseLocations.householdId, input.householdId), eq(warehouseLocations.isArchived, false))
        )
        .orderBy(asc(warehouseLocations.sortOrder), asc(warehouseLocations.name));
    }),

  createLocation: warehouseProcedure
    .input(z.object({
      householdId: z.number(),
      memberId: z.number(),
      name: z.string().trim().min(1).max(120),
      description: z.string().trim().max(1000).nullable().optional(),
      parentLocationId: z.number().nullable().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, "manager");
      if (input.parentLocationId) await requireLocation(db, input.householdId, input.parentLocationId);

      const locations = await db
        .select({ sortOrder: warehouseLocations.sortOrder })
        .from(warehouseLocations)
        .where(eq(warehouseLocations.householdId, input.householdId));
      const sortOrder = locations.length ? Math.max(...locations.map((location: any) => location.sortOrder)) + 1 : 0;
      const [result] = await db.insert(warehouseLocations).values({
        householdId: input.householdId,
        name: input.name,
        description: input.description ?? null,
        parentLocationId: input.parentLocationId ?? null,
        sortOrder,
        createdBy: input.memberId,
      });
      const id = Number(result.insertId);
      await logWarehouseActivity({ householdId: input.householdId, memberId: input.memberId, entity: "location", action: "created", objectName: input.name, relatedItemId: id, metadata: { locationId: id, description: input.description ?? null, parentLocationId: input.parentLocationId ?? null } });
      return { id };
    }),

  updateLocation: warehouseProcedure
    .input(z.object({
      householdId: z.number(),
      memberId: z.number(),
      locationId: z.number(),
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().max(1000).nullable().optional(),
      parentLocationId: z.number().nullable().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, "manager");
      const location = await requireLocation(db, input.householdId, input.locationId);
      if (input.parentLocationId) {
        if (input.parentLocationId === input.locationId) throw new TRPCError({ code: "BAD_REQUEST", message: "Ein Lagerort kann nicht sein eigener Elternort sein." });
        let ancestorId: number | null = input.parentLocationId;
        const visited = new Set<number>([input.locationId]);
        while (ancestorId !== null) {
          if (visited.has(ancestorId)) throw new TRPCError({ code: "BAD_REQUEST", message: "Warehouse hierarchy cycle" });
          visited.add(ancestorId);
          const ancestor = await requireLocation(db, input.householdId, ancestorId);
          ancestorId = ancestor.parentLocationId;
        }
      }
      const changes: Record<string, unknown> = {};
      if (input.name !== undefined) changes.name = input.name;
      if (input.description !== undefined) changes.description = input.description;
      if (input.parentLocationId !== undefined) changes.parentLocationId = input.parentLocationId;
      if (Object.keys(changes).length) {
        await db.update(warehouseLocations).set(changes).where(eq(warehouseLocations.id, input.locationId));
        await logWarehouseActivity({ householdId: input.householdId, memberId: input.memberId, entity: "location", action: "updated", objectName: input.name ?? location.name, relatedItemId: input.locationId, metadata: { locationId: input.locationId, changedFields: Object.keys(changes), previousValues: location, newValues: changes } });
      }
      return { success: true };
    }),

  archiveLocation: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), locationId: z.number(), archived: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, "manager");
      const location = await requireLocation(db, input.householdId, input.locationId, true);
      if (!input.archived && location.parentLocationId) await requireLocation(db, input.householdId, location.parentLocationId);
      if (input.archived) {
        const descendants = await db.select({ id: warehouseLocations.id }).from(warehouseLocations).where(and(eq(warehouseLocations.householdId, input.householdId), eq(warehouseLocations.parentLocationId, input.locationId), eq(warehouseLocations.isArchived, false)));
        if (descendants.length) throw new TRPCError({ code: "CONFLICT", message: "Archive active child locations first" });
      }
      await db.update(warehouseLocations).set({ isArchived: input.archived }).where(eq(warehouseLocations.id, input.locationId));
      await logWarehouseActivity({ householdId: input.householdId, memberId: input.memberId, entity: "location", action: input.archived ? "archived" : "restored", objectName: location.name, relatedItemId: input.locationId, metadata: { locationId: input.locationId, previousArchived: location.isArchived, isArchived: input.archived } });
      return { success: true };
    }),

  listItemStock: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      await requireInventoryItem(db, input.householdId, input.itemId);
      return db
        .select({
          id: inventoryWarehouseStock.id,
          quantity: inventoryWarehouseStock.quantity,
          minimumStock: inventoryWarehouseStock.minimumStock,
          locationId: warehouseLocations.id,
          locationName: warehouseLocations.name,
          locationArchived: warehouseLocations.isArchived,
          unitName: itemUnits.name,
          unitSymbol: itemUnits.symbol,
        })
        .from(inventoryWarehouseStock)
        .innerJoin(warehouseLocations, and(eq(inventoryWarehouseStock.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId)))
        .innerJoin(inventoryItems, and(eq(inventoryWarehouseStock.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(and(eq(inventoryWarehouseStock.householdId, input.householdId), eq(inventoryWarehouseStock.inventoryItemId, input.itemId)))
        .orderBy(asc(warehouseLocations.sortOrder), asc(warehouseLocations.name));
    }),

  listBarcodes: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      await requireInventoryItem(db, input.householdId, input.itemId);
      return db
        .select()
        .from(inventoryItemBarcodes)
        .where(and(eq(inventoryItemBarcodes.householdId, input.householdId), eq(inventoryItemBarcodes.inventoryItemId, input.itemId)))
        .orderBy(desc(inventoryItemBarcodes.isPrimary), asc(inventoryItemBarcodes.createdAt));
    }),

  createBarcode: warehouseProcedure
    .input(z.object({
      householdId: z.number(),
      memberId: z.number(),
      itemId: z.number(),
      code: z.string().trim().min(1).max(128),
      codeType: barcodeTypeSchema.optional(),
      isPrimary: z.boolean().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, "operator");
      const item = await requireInventoryItem(db, input.householdId, input.itemId);
      const code = normalizeBarcode(input.code);
      if (!code || !/^[\x20-\x7e]+$/.test(code)) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid normalized barcode" });
      const [existing] = await db
        .select({ id: inventoryItemBarcodes.id, itemId: inventoryItemBarcodes.inventoryItemId })
        .from(inventoryItemBarcodes)
        .where(and(eq(inventoryItemBarcodes.householdId, input.householdId), eq(inventoryItemBarcodes.code, code)))
        .limit(1);
      if (existing) {
        if (existing.itemId === input.itemId) return { id: existing.id, existed: true };
        throw new TRPCError({ code: "CONFLICT", message: "Dieser Barcode ist bereits einem anderen Artikel zugeordnet." });
      }
      if (input.isPrimary) {
        await db
          .update(inventoryItemBarcodes)
          .set({ isPrimary: false })
          .where(and(eq(inventoryItemBarcodes.householdId, input.householdId), eq(inventoryItemBarcodes.inventoryItemId, input.itemId)));
      }
      const [result] = await db.insert(inventoryItemBarcodes).values({
        householdId: input.householdId,
        inventoryItemId: input.itemId,
        code,
        codeType: input.codeType ?? inferBarcodeType(code),
        isPrimary: input.isPrimary ?? false,
        createdBy: input.memberId,
      });
      const id = Number(result.insertId);
      await logWarehouseActivity({ householdId: input.householdId, memberId: input.memberId, entity: "barcode", action: "created", objectName: code, relatedItemId: input.itemId, metadata: { barcodeId: id, itemId: input.itemId, itemName: item.name, code, codeType: input.codeType ?? inferBarcodeType(code), isPrimary: input.isPrimary ?? false } });
      return { id, existed: false };
    }),

  createInternalBarcode: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, "operator");
      const item = await requireInventoryItem(db, input.householdId, input.itemId);
      const code = createInternalBarcode(input.householdId, input.itemId);
      const [existing] = await db
        .select({ id: inventoryItemBarcodes.id, itemId: inventoryItemBarcodes.inventoryItemId })
        .from(inventoryItemBarcodes)
        .where(and(eq(inventoryItemBarcodes.householdId, input.householdId), eq(inventoryItemBarcodes.code, code)))
        .limit(1);
      if (existing) { if (existing.itemId !== input.itemId) throw new TRPCError({ code: "CONFLICT" }); return { id: existing.id, code, existed: true }; }
      const [result] = await db.insert(inventoryItemBarcodes).values({
        householdId: input.householdId,
        inventoryItemId: input.itemId,
        code,
        codeType: "internal",
        isPrimary: false,
        createdBy: input.memberId,
      });
      const id = Number(result.insertId);
      await logWarehouseActivity({ householdId: input.householdId, memberId: input.memberId, entity: "barcode", action: "created", objectName: code, relatedItemId: input.itemId, metadata: { barcodeId: id, itemId: input.itemId, itemName: item.name, code, codeType: "internal", isPrimary: false } });
      return { id, code, existed: false };
    }),

  deleteBarcode: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), barcodeId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, "manager");
      const [barcode] = await db.select().from(inventoryItemBarcodes).where(and(eq(inventoryItemBarcodes.id, input.barcodeId), eq(inventoryItemBarcodes.householdId, input.householdId))).limit(1);
      if (!barcode) throw new TRPCError({ code: "NOT_FOUND", message: "Barcode wurde nicht gefunden." });
      const item = await requireInventoryItem(db, input.householdId, barcode.inventoryItemId);
      await db
        .delete(inventoryItemBarcodes)
        .where(and(eq(inventoryItemBarcodes.id, input.barcodeId), eq(inventoryItemBarcodes.householdId, input.householdId)));
      await logWarehouseActivity({ householdId: input.householdId, memberId: input.memberId, entity: "barcode", action: "deleted", objectName: barcode.code, relatedItemId: barcode.inventoryItemId, metadata: { barcodeId: input.barcodeId, itemId: barcode.inventoryItemId, itemName: item.name, deletedBarcode: barcode } });
      return { success: true };
    }),

  resolveBarcode: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), code: z.string().trim().min(1).max(128) }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      const code = normalizeBarcode(input.code);
      if (!code || !/^[\x20-\x7e]+$/.test(code)) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid normalized barcode" });
      const [match] = await db
        .select({
          barcodeId: inventoryItemBarcodes.id,
          code: inventoryItemBarcodes.code,
          codeType: inventoryItemBarcodes.codeType,
          itemId: inventoryItems.id,
          itemName: inventoryItems.name,
          itemDetails: inventoryItems.details,
          quantity: inventoryItems.quantity,
          unitId: inventoryItems.unitId,
          unitName: itemUnits.name,
          unitSymbol: itemUnits.symbol,
        })
        .from(inventoryItemBarcodes)
        .innerJoin(inventoryItems, and(eq(inventoryItemBarcodes.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(and(eq(inventoryItemBarcodes.householdId, input.householdId), eq(inventoryItemBarcodes.code, code)))
        .limit(1);
      return match ?? null;
    }),

  setMinimumStock: warehouseProcedure
    .input(z.object({
      householdId: z.number(),
      memberId: z.number(),
      itemId: z.number(),
      locationId: z.number(),
      minimumStock: z.number().min(0).nullable(),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, "manager");
      const item = await requireInventoryItem(db, input.householdId, input.itemId);
      const location = await requireLocation(db, input.householdId, input.locationId);
      if (input.minimumStock !== null) quantityToMilli(input.minimumStock);
      await ensureWarehouseItemBaseline(db, { householdId: input.householdId, inventoryItemId: input.itemId, actorMemberId: ctx.warehouseMember.id, baselineLocationId: input.locationId });
      const [stock] = await db
        .select({ id: inventoryWarehouseStock.id, minimumStock: inventoryWarehouseStock.minimumStock })
        .from(inventoryWarehouseStock)
        .where(and(eq(inventoryWarehouseStock.inventoryItemId, input.itemId), eq(inventoryWarehouseStock.warehouseLocationId, input.locationId)))
        .limit(1);
      if (stock) {
        await db.update(inventoryWarehouseStock).set({ minimumStock: input.minimumStock === null ? null : String(input.minimumStock), updatedBy: input.memberId }).where(eq(inventoryWarehouseStock.id, stock.id));
      } else {
        await db.insert(inventoryWarehouseStock).values({
          householdId: input.householdId,
          inventoryItemId: input.itemId,
          warehouseLocationId: input.locationId,
          quantity: "0",
          minimumStock: input.minimumStock === null ? null : String(input.minimumStock),
          updatedBy: input.memberId,
        });
      }
      await logWarehouseActivity({ householdId: input.householdId, memberId: input.memberId, entity: "minimum_stock", action: "updated", objectName: `${item.name} · ${location.name}`, relatedItemId: input.itemId, metadata: { itemId: input.itemId, itemName: item.name, locationId: input.locationId, locationName: location.name, previousMinimumStock: stock?.minimumStock ?? null, minimumStock: input.minimumStock } });
      return { success: true };
    }),

  recordMovement: warehouseProcedure
    .input(z.object({
      householdId: z.number(),
      memberId: z.number(),
      itemId: z.number(),
      movementType: movementTypeSchema,
      quantity: z.number().positive().max(1_000_000),
      sourceLocationId: z.number().optional(),
      targetLocationId: z.number().optional(),
      correctionDelta: z.number().min(-1_000_000).max(1_000_000).optional(),
      barcodeValue: z.string().max(128).optional(),
      initialQuantity: z.number().nonnegative().optional(),
      operationKey: z.string().min(8).max(100).optional(),
      note: z.string().trim().max(1000).optional(),
    }).superRefine((value, ctx) => {
      if (value.movementType === "inbound" && !value.targetLocationId) ctx.addIssue({ code: "custom", message: "Für einen Zugang ist ein Ziel-Lagerort erforderlich.", path: ["targetLocationId"] });
      if (value.movementType === "outbound" && !value.sourceLocationId) ctx.addIssue({ code: "custom", message: "Für einen Abgang ist ein Quell-Lagerort erforderlich.", path: ["sourceLocationId"] });
      if (value.movementType === "transfer" && (!value.sourceLocationId || !value.targetLocationId || value.sourceLocationId === value.targetLocationId)) ctx.addIssue({ code: "custom", message: "Für eine Umlagerung werden zwei unterschiedliche Lagerorte benötigt.", path: ["targetLocationId"] });
      if (value.movementType === "correction" && (!value.targetLocationId || !value.correctionDelta || value.correctionDelta === 0)) ctx.addIssue({ code: "custom", message: "Für eine Korrektur ist ein Lagerort und eine Bestandsänderung erforderlich.", path: ["correctionDelta"] });
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseRole(ctx, input.movementType === "correction" ? "manager" : "operator");
      const item = await requireInventoryItem(db, input.householdId, input.itemId);
      if (input.sourceLocationId) await requireLocation(db, input.householdId, input.sourceLocationId);
      if (input.targetLocationId) await requireLocation(db, input.householdId, input.targetLocationId);

      const result = await bookWarehouseMovement(db, { ...input, memberId: ctx.warehouseMember.id });
      return result;
    }),

  reverseMovement: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), movementId: z.number(), note: z.string().trim().max(1000).optional() }))
    .mutation(async ({ input, ctx }) => {
      requireWarehouseRole(ctx, "manager");
      const db = await getDb(); if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [movement] = await db.select().from(inventoryStockMovements).where(and(eq(inventoryStockMovements.id, input.movementId), eq(inventoryStockMovements.householdId, input.householdId))).limit(1).for("update");
      if (!movement) throw new TRPCError({ code: "NOT_FOUND" });
      if (movement.reversalOfMovementId || movement.movementType === "initial") throw new TRPCError({ code: "BAD_REQUEST", message: "Counter-entries and initial allocations are not reversible" });
      const [prior] = await db.select({ id: inventoryStockMovements.id }).from(inventoryStockMovements).where(eq(inventoryStockMovements.reversalOfMovementId, movement.id)).limit(1);
      if (prior) return { success: true, reversalMovementId: prior.id, existed: true };
      const amount = quantityToMilli(movement.quantity, true) / 1000;
      const reversal = movement.movementType === "inbound" ? { movementType: "outbound" as const, sourceLocationId: movement.targetLocationId! }
        : movement.movementType === "outbound" ? { movementType: "inbound" as const, targetLocationId: movement.sourceLocationId! }
        : movement.movementType === "transfer" ? { movementType: "transfer" as const, sourceLocationId: movement.targetLocationId!, targetLocationId: movement.sourceLocationId! }
        : { movementType: "correction" as const, targetLocationId: movement.targetLocationId ?? movement.sourceLocationId!, correctionDelta: -amount };
      await requireInventoryItem(db, input.householdId, movement.inventoryItemId);
      if (reversal.sourceLocationId) await requireLocation(db, input.householdId, reversal.sourceLocationId);
      if (reversal.targetLocationId) await requireLocation(db, input.householdId, reversal.targetLocationId);
      const result = await bookWarehouseMovement(db, { householdId: input.householdId, memberId: ctx.warehouseMember.id, itemId: movement.inventoryItemId, quantity: Math.abs(amount), ...reversal, reversalOfMovementId: movement.id, note: input.note });
      return { success: true, reversalMovementId: result.movementId };
    }),

  listMovements: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number().optional(), limit: z.number().int().min(1).max(5000).default(30) }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      return db
        .select({
          id: inventoryStockMovements.id,
          movementType: inventoryStockMovements.movementType,
          quantity: inventoryStockMovements.quantity,
          sourceLocationId: inventoryStockMovements.sourceLocationId,
          targetLocationId: inventoryStockMovements.targetLocationId,
          barcodeValue: inventoryStockMovements.barcodeValue,
          note: inventoryStockMovements.note,
          createdAt: inventoryStockMovements.createdAt,
          itemId: inventoryItems.id,
          itemName: inventoryItems.name,
          unitId: inventoryItems.unitId,
          sourceLocationName: sourceWarehouseLocation.name,
          targetLocationName: targetWarehouseLocation.name,
          reversalOfMovementId: inventoryStockMovements.reversalOfMovementId,
          reversedByMovementId: reversalStockMovement.id,
        })
        .from(inventoryStockMovements)
        .innerJoin(inventoryItems, and(eq(inventoryStockMovements.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .leftJoin(sourceWarehouseLocation, and(eq(inventoryStockMovements.sourceLocationId, sourceWarehouseLocation.id), eq(sourceWarehouseLocation.householdId, input.householdId)))
        .leftJoin(targetWarehouseLocation, and(eq(inventoryStockMovements.targetLocationId, targetWarehouseLocation.id), eq(targetWarehouseLocation.householdId, input.householdId)))
        .leftJoin(reversalStockMovement, and(eq(reversalStockMovement.reversalOfMovementId, inventoryStockMovements.id), eq(reversalStockMovement.householdId, input.householdId)))
        .where(input.itemId ? and(eq(inventoryStockMovements.householdId, input.householdId), eq(inventoryStockMovements.inventoryItemId, input.itemId)) : eq(inventoryStockMovements.householdId, input.householdId))
        .orderBy(desc(inventoryStockMovements.createdAt))
        .limit(input.limit);
    }),

  exportMovements: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number().optional() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      return db
        .select({
          id: inventoryStockMovements.id,
          movementType: inventoryStockMovements.movementType,
          quantity: inventoryStockMovements.quantity,
          sourceLocationId: inventoryStockMovements.sourceLocationId,
          targetLocationId: inventoryStockMovements.targetLocationId,
          barcodeValue: inventoryStockMovements.barcodeValue,
          note: inventoryStockMovements.note,
          createdAt: inventoryStockMovements.createdAt,
          itemId: inventoryItems.id,
          itemName: inventoryItems.name,
          unitId: inventoryItems.unitId,
          unitName: itemUnits.name,
          unitSymbol: itemUnits.symbol,
          sourceLocationName: sourceWarehouseLocation.name,
          targetLocationName: targetWarehouseLocation.name,
          reversalOfMovementId: inventoryStockMovements.reversalOfMovementId,
          reversedByMovementId: reversalStockMovement.id,
        })
        .from(inventoryStockMovements)
        .innerJoin(inventoryItems, and(eq(inventoryStockMovements.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .leftJoin(itemUnits, and(eq(inventoryItems.unitId, itemUnits.id), eq(itemUnits.householdId, input.householdId)))
        .leftJoin(sourceWarehouseLocation, and(eq(inventoryStockMovements.sourceLocationId, sourceWarehouseLocation.id), eq(sourceWarehouseLocation.householdId, input.householdId)))
        .leftJoin(targetWarehouseLocation, and(eq(inventoryStockMovements.targetLocationId, targetWarehouseLocation.id), eq(targetWarehouseLocation.householdId, input.householdId)))
        .leftJoin(reversalStockMovement, and(eq(reversalStockMovement.reversalOfMovementId, inventoryStockMovements.id), eq(reversalStockMovement.householdId, input.householdId)))
        .where(input.itemId ? and(eq(inventoryStockMovements.householdId, input.householdId), eq(inventoryStockMovements.inventoryItemId, input.itemId)) : eq(inventoryStockMovements.householdId, input.householdId))
        .orderBy(desc(inventoryStockMovements.createdAt));
    }),

  getMovementTrend: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), days: z.number().int().min(1).max(90).default(30) }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - (input.days - 1));
      const movements = await db
        .select({
          id: inventoryStockMovements.id,
          movementType: inventoryStockMovements.movementType,
          quantity: inventoryStockMovements.quantity,
          createdAt: inventoryStockMovements.createdAt,
          unitId: inventoryItems.unitId,
          unitName: itemUnits.name,
          unitSymbol: itemUnits.symbol,
        })
        .from(inventoryStockMovements)
        .innerJoin(inventoryItems, and(eq(inventoryStockMovements.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(and(eq(inventoryStockMovements.householdId, input.householdId), gte(inventoryStockMovements.createdAt, start), lte(inventoryStockMovements.createdAt, new Date())))
        .orderBy(asc(inventoryStockMovements.createdAt));
      const units = await db
        .select({
          unitId: inventoryItems.unitId,
          unitName: itemUnits.name,
          unitSymbol: itemUnits.symbol,
          currentQuantity: sql<string>`COALESCE(SUM(${inventoryWarehouseStock.quantity}), 0)`,
        })
        .from(inventoryWarehouseStock)
        .innerJoin(inventoryItems, and(eq(inventoryWarehouseStock.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(eq(inventoryWarehouseStock.householdId, input.householdId))
        .groupBy(inventoryItems.unitId, itemUnits.name, itemUnits.symbol);
      return { movements, units };
    }),

  getLowStock: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseRole(ctx, "viewer");
      const stockEntries = await db
        .select({
          stockId: inventoryWarehouseStock.id,
          itemId: inventoryItems.id,
          itemName: inventoryItems.name,
          quantity: inventoryWarehouseStock.quantity,
          minimumStock: inventoryWarehouseStock.minimumStock,
          locationId: warehouseLocations.id,
          locationName: warehouseLocations.name,
          unitName: itemUnits.name,
          unitSymbol: itemUnits.symbol,
        })
        .from(inventoryWarehouseStock)
        .innerJoin(inventoryItems, and(eq(inventoryWarehouseStock.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .innerJoin(warehouseLocations, and(eq(inventoryWarehouseStock.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(and(eq(inventoryWarehouseStock.householdId, input.householdId), eq(warehouseLocations.isArchived, false), sql`${inventoryWarehouseStock.minimumStock} IS NOT NULL AND ${inventoryWarehouseStock.quantity} <= ${inventoryWarehouseStock.minimumStock}`))
        .orderBy(asc(inventoryItems.name), asc(warehouseLocations.name));
      return stockEntries.filter((entry) => isLowStock(entry.quantity, entry.minimumStock));
    }),
});
