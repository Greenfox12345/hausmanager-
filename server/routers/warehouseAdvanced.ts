import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import {
  householdMembers,
  households,
  activityHistory,
  inventoryItems,
  inventoryStockMovements,
  inventoryWarehouseStock,
  itemUnits,
  shoppingItems,
  warehouseInventoryEntries,
  warehouseInventorySessions,
  warehouseLocations,
  warehouseLotMovements,
  warehouseLots,
  warehouseMemberPermissions,
  warehouseSupplierItems,
  warehouseSupplierPrices,
  warehouseSuppliers,
} from "../../drizzle/schema";
import { createActivityLog, getDb, getHouseholdById } from "../db";
import { router } from "../_core/trpc";
import { formatQuantity, getStockDeltas, isLowStock } from "../lib/warehouse";
import { calculateReorderForecast, calculateReorderSuggestion } from "../lib/warehousePlanning";
import { hasWarehouseAccess, effectiveWarehouseRole, type WarehouseRole } from "../lib/warehousePermissions";
import { warehouseProcedure, warehouseWrite } from "../lib/beta-integration.warehouse.access";
import { bookWarehouseMovement } from "../lib/beta-integration.warehouse.stock";
import { quantityToMilli, milliToQuantity } from "../lib/inventoryQuantity";
import { warehouseAdvancedActivity, type WarehouseAdvancedAction, type WarehouseAdvancedEntity } from "../activityTexts";

const roleSchema = z.enum(["viewer", "operator", "manager"]);
const sessionStatusSchema = z.enum(["planned", "active", "completed", "archived"]);

type WarehouseLang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";

async function logWarehouseAdvancedActivity(params: { householdId: number; memberId: number; entity: WarehouseAdvancedEntity; objectName: string; action: WarehouseAdvancedAction; relatedItemId?: number; metadata?: Record<string, unknown> }) {
  const language = ((await getHouseholdById(params.householdId))?.language ?? "de") as WarehouseLang;
  await createActivityLog({
    householdId: params.householdId,
    memberId: params.memberId,
    activityType: "inventory",
    action: `warehouse_${params.entity}_${params.action}`,
    description: warehouseAdvancedActivity(language, params.entity, params.objectName, params.action),
    relatedItemId: params.relatedItemId,
    metadata: { betaIntegration: { version: 1, feature: "warehouse" }, entity: params.entity, action: params.action, ...params.metadata },
  });
}

async function requireMember(db: any, householdId: number, memberId: number) {
  const [member] = await db
    .select({ id: householdMembers.id, memberName: householdMembers.memberName })
    .from(householdMembers)
    .where(and(eq(householdMembers.id, memberId), eq(householdMembers.householdId, householdId), eq(householdMembers.isActive, true)))
    .limit(1);
  if (!member) throw new TRPCError({ code: "FORBIDDEN", message: "Mitglied gehört nicht zu diesem Haushalt." });
  return member;
}

function requireWarehouseAccess(ctx: { warehouseRole: WarehouseRole }, minimum: WarehouseRole) {
  if (!hasWarehouseAccess(ctx.warehouseRole, minimum)) throw new TRPCError({ code: "FORBIDDEN" });
}

async function requireItem(db: any, householdId: number, itemId: number) {
  const [item] = await db
    .select({ id: inventoryItems.id, name: inventoryItems.name, unitId: inventoryItems.unitId })
    .from(inventoryItems)
    .where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.householdId, householdId)))
    .limit(1);
  if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Inventarartikel wurde nicht gefunden." });
  return item;
}

async function requireLocation(db: any, householdId: number, locationId: number) {
  const [location] = await db
    .select({ id: warehouseLocations.id, name: warehouseLocations.name, isArchived: warehouseLocations.isArchived })
    .from(warehouseLocations)
    .where(and(eq(warehouseLocations.id, locationId), eq(warehouseLocations.householdId, householdId)))
    .limit(1);
  if (!location) throw new TRPCError({ code: "NOT_FOUND", message: "Lagerort wurde nicht gefunden." });
  if (location.isArchived) throw new TRPCError({ code: "BAD_REQUEST", message: "Archivierte Lagerorte können nicht bebucht werden." });
  return location;
}

async function requireSupplierItem(db: any, householdId: number, supplierItemId: number, itemId?: number) {
  const [link] = await db.select({ id: warehouseSupplierItems.id, itemId: inventoryItems.id, itemName: inventoryItems.name, supplierName: warehouseSuppliers.name }).from(warehouseSupplierItems)
    .innerJoin(warehouseSuppliers, and(and(eq(warehouseSupplierItems.supplierId, warehouseSuppliers.id), eq(warehouseSuppliers.householdId, householdId)), eq(warehouseSuppliers.householdId, householdId)))
    .innerJoin(inventoryItems, and(and(eq(warehouseSupplierItems.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, householdId)), eq(inventoryItems.householdId, householdId)))
    .where(and(eq(warehouseSupplierItems.id, supplierItemId), eq(warehouseSupplierItems.householdId, householdId))).limit(1);
  if (!link || (itemId !== undefined && link.itemId !== itemId)) throw new TRPCError({ code: "NOT_FOUND", message: "Own supplier/item association required" });
  return link;
}

function plusDays(days: number) {
  const result = new Date();
  result.setDate(result.getDate() + days);
  return result;
}

export const warehouseAdvancedRouter = router({
  bootstrapManager: warehouseProcedure
    .input(z.object({ householdId: z.number().int().positive(), memberId: z.number().int().positive().optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb(); if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [household] = await db.select({ createdBy: households.createdBy }).from(households).where(eq(households.id, input.householdId)).limit(1);
      if (household?.createdBy !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Only the authenticated household creator may initialize management" });
      const permissions = await db.select({ id: warehouseMemberPermissions.id }).from(warehouseMemberPermissions).where(eq(warehouseMemberPermissions.householdId, input.householdId)).limit(1);
      if (permissions.length) throw new TRPCError({ code: "CONFLICT", message: "Explicit warehouse permissions already exist" });
      await db.insert(warehouseMemberPermissions).values({ householdId: input.householdId, memberId: ctx.warehouseMember.id, role: "manager", updatedBy: ctx.warehouseMember.id });
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: ctx.warehouseMember.id, entity: "permission", objectName: ctx.warehouseMember.memberName, action: "granted", metadata: { targetMemberId: ctx.warehouseMember.id, role: "manager", bootstrap: true } });
      return { role: "manager" as const };
    }),
  getDashboardInsights: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "viewer");

      const [household] = await db.select({ createdBy: households.createdBy }).from(households).where(eq(households.id, input.householdId)).limit(1);
      const anyPermissions = await db.select({ id: warehouseMemberPermissions.id }).from(warehouseMemberPermissions).where(eq(warehouseMemberPermissions.householdId, input.householdId)).limit(1);
      const bootstrapEligible = household?.createdBy === ctx.user.id && anyPermissions.length === 0;
      const lowStock = await db
        .select({ itemId: inventoryItems.id, itemName: inventoryItems.name, locationId: warehouseLocations.id, locationName: warehouseLocations.name, quantity: inventoryWarehouseStock.quantity, minimumStock: inventoryWarehouseStock.minimumStock, unitId: inventoryItems.unitId, unitSymbol: itemUnits.symbol, unitName: itemUnits.name })
        .from(inventoryWarehouseStock)
        .innerJoin(inventoryItems, and(eq(inventoryWarehouseStock.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .innerJoin(warehouseLocations, and(eq(inventoryWarehouseStock.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(and(eq(inventoryWarehouseStock.householdId, input.householdId), eq(warehouseLocations.isArchived, false), sql`${inventoryWarehouseStock.minimumStock} IS NOT NULL AND ${inventoryWarehouseStock.quantity} <= ${inventoryWarehouseStock.minimumStock}`));
      const lowItems = lowStock.filter((item) => isLowStock(item.quantity, item.minimumStock));

      const expiringLots = await db
        .select({ lotId: warehouseLots.id, itemId: inventoryItems.id, itemName: inventoryItems.name, locationName: warehouseLocations.name, quantity: warehouseLots.quantity, batchNumber: warehouseLots.batchNumber, expiresAt: warehouseLots.expiresAt, unitSymbol: itemUnits.symbol, unitName: itemUnits.name })
        .from(warehouseLots)
        .innerJoin(inventoryItems, and(eq(warehouseLots.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .innerJoin(warehouseLocations, and(eq(warehouseLots.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(and(eq(warehouseLots.householdId, input.householdId), eq(warehouseLots.status, "active"), lte(warehouseLots.expiresAt, plusDays(30))))
        .orderBy(asc(warehouseLots.expiresAt));

      const inventoryDifferences = await db
        .select({ sessionId: warehouseInventorySessions.id, sessionName: warehouseInventorySessions.name, entryId: warehouseInventoryEntries.id, itemId: inventoryItems.id, itemName: inventoryItems.name, locationName: warehouseLocations.name, expectedQuantity: warehouseInventoryEntries.expectedQuantity, countedQuantity: warehouseInventoryEntries.countedQuantity })
        .from(warehouseInventoryEntries)
        .innerJoin(warehouseInventorySessions, eq(warehouseInventoryEntries.sessionId, warehouseInventorySessions.id))
        .innerJoin(inventoryItems, and(eq(warehouseInventoryEntries.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .innerJoin(warehouseLocations, and(eq(warehouseInventoryEntries.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId)))
        .where(and(eq(warehouseInventorySessions.householdId, input.householdId), eq(warehouseInventorySessions.status, "active"), sql`${warehouseInventoryEntries.countedQuantity} IS NOT NULL AND ${warehouseInventoryEntries.countedQuantity} <> ${warehouseInventoryEntries.expectedQuantity}`));

      const after = new Date();
      after.setDate(after.getDate() - 90);
      const outboundRows = await db
        .select({ itemId: inventoryStockMovements.inventoryItemId, quantity: inventoryStockMovements.quantity, createdAt: inventoryStockMovements.createdAt })
        .from(inventoryStockMovements)
        .where(and(eq(inventoryStockMovements.householdId, input.householdId), eq(inventoryStockMovements.movementType, "outbound"), gte(inventoryStockMovements.createdAt, after), lte(inventoryStockMovements.createdAt, new Date()), sql`${inventoryStockMovements.reversalOfMovementId} IS NULL`, sql`NOT EXISTS (SELECT 1 FROM inventory_stock_movements r WHERE r.reversalOfMovementId = ${inventoryStockMovements.id})`));
      const consumption = new Map<number, number>();
      outboundRows.forEach((row) => consumption.set(row.itemId, (consumption.get(row.itemId) ?? 0) + Math.abs(formatQuantity(row.quantity))));

      const seen = new Set<number>();
      const reorderSuggestions = lowItems.map(item => { const consumedQuantity = seen.has(item.itemId) ? 0 : consumption.get(item.itemId) ?? 0; seen.add(item.itemId); return { ...item, ...calculateReorderSuggestion({ minimumStock: item.minimumStock, currentQuantity: item.quantity, consumedQuantity }) }; });

      const stockTotals = await db
        .select({ itemId: inventoryItems.id, itemName: inventoryItems.name, quantity: sql<string>`COALESCE(SUM(${inventoryWarehouseStock.quantity}), 0)`, unitSymbol: itemUnits.symbol, unitName: itemUnits.name })
        .from(inventoryWarehouseStock)
        .innerJoin(inventoryItems, and(eq(inventoryWarehouseStock.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(eq(inventoryWarehouseStock.householdId, input.householdId))
        .groupBy(inventoryItems.id, inventoryItems.name, itemUnits.symbol, itemUnits.name);
      const forecasts = stockTotals
        .map((item) => ({ ...item, ...calculateReorderForecast({ currentQuantity: item.quantity, consumedQuantity: consumption.get(item.itemId) ?? 0 }) }))
        .filter((item) => item.averageDailyConsumption > 0)
        .sort((a, b) => (a.daysUntilReorder ?? Infinity) - (b.daysUntilReorder ?? Infinity));

      return {
        effectiveRole: ctx.warehouseRole,
        bootstrapEligible,
        alerts: [
          ...lowItems.map((item) => ({ kind: "low_stock" as const, itemId: item.itemId, title: item.itemName, detail: `${item.locationName}: ${item.quantity}/${item.minimumStock}` })),
          ...expiringLots.map((lot) => ({ kind: "expiry" as const, itemId: lot.itemId, lotId: lot.lotId, title: lot.itemName, detail: `${lot.locationName}: ${lot.expiresAt?.toLocaleDateString() ?? ""}` })),
          ...inventoryDifferences.map((entry) => ({ kind: "inventory_difference" as const, itemId: entry.itemId, sessionId: entry.sessionId, entryId: entry.entryId, title: entry.itemName, detail: `${entry.sessionName} · ${entry.locationName}: ${entry.expectedQuantity} → ${entry.countedQuantity}` })),
        ],
        reorderSuggestions,
        forecasts,
      };
    }),

  addReorderSuggestionsToShopping: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), suggestions: z.array(z.object({ itemId: z.number(), quantity: z.number().positive() })).min(1).max(100) }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "operator");
      for (const suggestion of input.suggestions) quantityToMilli(suggestion.quantity);
      const itemIds = Array.from(new Set(input.suggestions.map((item) => item.itemId)));
      const items = await db.select({ id: inventoryItems.id, name: inventoryItems.name, unitId: inventoryItems.unitId, details: inventoryItems.details }).from(inventoryItems).where(and(eq(inventoryItems.householdId, input.householdId), inArray(inventoryItems.id, itemIds)));
      if (items.length !== itemIds.length) throw new TRPCError({ code: "NOT_FOUND", message: "Mindestens ein vorgeschlagener Artikel wurde nicht gefunden." });
      let added = 0;
      await warehouseWrite(async (tx: any) => {
        for (const suggestion of input.suggestions.filter((row, index, all) => all.findIndex(other => other.itemId === row.itemId) === index)) {
          const item = items.find((candidate) => candidate.id === suggestion.itemId)!;
          const [pending] = await tx.select({ id: shoppingItems.id }).from(shoppingItems).where(and(eq(shoppingItems.householdId, input.householdId), eq(shoppingItems.name, item.name), eq(shoppingItems.isCompleted, false))).limit(1);
          if (!pending) { added++; await tx.insert(shoppingItems).values({ householdId: input.householdId, name: item.name, quantity: milliToQuantity(quantityToMilli(suggestion.quantity)), unitId: item.unitId, details: item.details, addedBy: ctx.warehouseMember.id }); }
        }
      });
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "reorder", objectName: `${input.suggestions.length}`, action: "transferred", metadata: { suggestions: input.suggestions.map(suggestion => ({ itemId: suggestion.itemId, itemName: items.find(item => item.id === suggestion.itemId)?.name ?? String(suggestion.itemId), quantity: suggestion.quantity })), shoppingItemCount: added } });
      return { added };
    }),

  listSuppliers: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "viewer");
      return db.select().from(warehouseSuppliers).where(eq(warehouseSuppliers.householdId, input.householdId)).orderBy(asc(warehouseSuppliers.name));
    }),

  createSupplier: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), name: z.string().trim().min(1).max(160), contactName: z.string().trim().max(160).optional(), email: z.string().trim().email().optional().or(z.literal("")), phone: z.string().trim().max(60).optional(), website: z.string().trim().url().optional().or(z.literal("")), notes: z.string().trim().max(2000).optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "manager");
      const [result] = await db.insert(warehouseSuppliers).values({ householdId: input.householdId, name: input.name, contactName: input.contactName || null, email: input.email || null, phone: input.phone || null, website: input.website || null, notes: input.notes || null, createdBy: input.memberId });
      const supplierId = Number(result.insertId);
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "supplier", objectName: input.name, action: "created", relatedItemId: supplierId, metadata: { supplierId, name: input.name, contactName: input.contactName || null, email: input.email || null, phone: input.phone || null, website: input.website || null, notes: input.notes || null } });
      return { id: supplierId };
    }),

  listSupplierItems: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number().optional() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "viewer");
      return db
        .select({ id: warehouseSupplierItems.id, supplierId: warehouseSuppliers.id, supplierName: warehouseSuppliers.name, itemId: inventoryItems.id, itemName: inventoryItems.name, supplierSku: warehouseSupplierItems.supplierSku, productUrl: warehouseSupplierItems.productUrl, isPreferred: warehouseSupplierItems.isPreferred })
        .from(warehouseSupplierItems)
        .innerJoin(warehouseSuppliers, and(eq(warehouseSupplierItems.supplierId, warehouseSuppliers.id), eq(warehouseSuppliers.householdId, input.householdId)))
        .innerJoin(inventoryItems, and(eq(warehouseSupplierItems.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .where(input.itemId ? and(eq(warehouseSupplierItems.householdId, input.householdId), eq(warehouseSupplierItems.inventoryItemId, input.itemId)) : eq(warehouseSupplierItems.householdId, input.householdId))
        .orderBy(desc(warehouseSupplierItems.isPreferred), asc(warehouseSuppliers.name));
    }),

  linkSupplierItem: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), supplierId: z.number(), itemId: z.number(), supplierSku: z.string().trim().max(128).optional(), productUrl: z.string().trim().url().optional().or(z.literal("")), isPreferred: z.boolean().optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "manager");
      const item = await requireItem(db, input.householdId, input.itemId);
      const [supplier] = await db.select({ id: warehouseSuppliers.id, name: warehouseSuppliers.name }).from(warehouseSuppliers).where(and(eq(warehouseSuppliers.id, input.supplierId), eq(warehouseSuppliers.householdId, input.householdId))).limit(1);
      if (!supplier) throw new TRPCError({ code: "NOT_FOUND", message: "Lieferant wurde nicht gefunden." });
      if (input.isPreferred) await db.update(warehouseSupplierItems).set({ isPreferred: false }).where(and(eq(warehouseSupplierItems.householdId, input.householdId), eq(warehouseSupplierItems.inventoryItemId, input.itemId)));
      const [existing] = await db.select({ id: warehouseSupplierItems.id }).from(warehouseSupplierItems).where(and(eq(warehouseSupplierItems.supplierId, input.supplierId), eq(warehouseSupplierItems.inventoryItemId, input.itemId))).limit(1);
      if (existing) {
        await db.update(warehouseSupplierItems).set({ supplierSku: input.supplierSku || null, productUrl: input.productUrl || null, isPreferred: input.isPreferred ?? false }).where(eq(warehouseSupplierItems.id, existing.id));
        await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "supplier_link", objectName: `${supplier.name} · ${item.name}`, action: "updated", relatedItemId: input.itemId, metadata: { supplierItemId: existing.id, supplierId: supplier.id, supplierName: supplier.name, itemId: item.id, itemName: item.name, supplierSku: input.supplierSku || null, productUrl: input.productUrl || null, isPreferred: input.isPreferred ?? false } });
        return { id: existing.id };
      }
      const [result] = await db.insert(warehouseSupplierItems).values({ householdId: input.householdId, supplierId: input.supplierId, inventoryItemId: input.itemId, supplierSku: input.supplierSku || null, productUrl: input.productUrl || null, isPreferred: input.isPreferred ?? false });
      const supplierItemId = Number(result.insertId);
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "supplier_link", objectName: `${supplier.name} · ${item.name}`, action: "created", relatedItemId: input.itemId, metadata: { supplierItemId, supplierId: supplier.id, supplierName: supplier.name, itemId: item.id, itemName: item.name, supplierSku: input.supplierSku || null, productUrl: input.productUrl || null, isPreferred: input.isPreferred ?? false } });
      return { id: supplierItemId };
    }),

  addSupplierPrice: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), supplierItemId: z.number(), price: z.number().positive().max(9_999_999_999.99).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.0001, "Maximum two decimal places"), currency: z.string().trim().regex(/^[A-Za-z]{3}$/).default("EUR"), purchasedAt: z.coerce.date().optional(), note: z.string().trim().max(1000).optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "operator");
      const supplierItem = await requireSupplierItem(db, input.householdId, input.supplierItemId);
      const [result] = await db.insert(warehouseSupplierPrices).values({ supplierItemId: input.supplierItemId, price: String(input.price), currency: input.currency.toUpperCase(), purchasedAt: input.purchasedAt ?? new Date(), note: input.note || null, createdBy: input.memberId });
      const priceId = Number(result.insertId);
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "supplier_price", objectName: `${supplierItem.supplierName} · ${supplierItem.itemName}`, action: "created", relatedItemId: supplierItem.itemId, metadata: { priceId, supplierItemId: input.supplierItemId, supplierName: supplierItem.supplierName, itemId: supplierItem.itemId, itemName: supplierItem.itemName, price: input.price, currency: input.currency.toUpperCase(), purchasedAt: (input.purchasedAt ?? new Date()).toISOString(), note: input.note ?? null } });
      return { id: priceId };
    }),

  listSupplierPrices: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), supplierItemId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "viewer");
      await requireSupplierItem(db, input.householdId, input.supplierItemId);
      return db.select().from(warehouseSupplierPrices).where(eq(warehouseSupplierPrices.supplierItemId, input.supplierItemId)).orderBy(desc(warehouseSupplierPrices.purchasedAt));
    }),

  listLots: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number().optional(), includeInactive: z.boolean().optional() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "viewer");
      return db
        .select({ id: warehouseLots.id, itemId: inventoryItems.id, itemName: inventoryItems.name, locationId: warehouseLocations.id, locationName: warehouseLocations.name, quantity: warehouseLots.quantity, batchNumber: warehouseLots.batchNumber, receivedAt: warehouseLots.receivedAt, expiresAt: warehouseLots.expiresAt, status: warehouseLots.status, note: warehouseLots.note, supplierItemId: warehouseLots.supplierItemId, unitSymbol: itemUnits.symbol, unitName: itemUnits.name })
        .from(warehouseLots)
        .innerJoin(inventoryItems, and(eq(warehouseLots.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId)))
        .innerJoin(warehouseLocations, and(eq(warehouseLots.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId)))
        .leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id))
        .where(and(eq(warehouseLots.householdId, input.householdId), input.itemId ? eq(warehouseLots.inventoryItemId, input.itemId) : undefined, input.includeInactive ? undefined : eq(warehouseLots.status, "active")))
        .orderBy(asc(warehouseLots.expiresAt), asc(warehouseLots.receivedAt));
    }),

  receiveLot: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), itemId: z.number(), locationId: z.number(), quantity: z.number().positive(), batchNumber: z.string().trim().max(128).optional(), expiresAt: z.coerce.date().optional(), supplierItemId: z.number().optional(), note: z.string().trim().max(1000).optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "operator");
      const item = await requireItem(db, input.householdId, input.itemId);
      const location = await requireLocation(db, input.householdId, input.locationId);
      if (input.supplierItemId) await requireSupplierItem(db, input.householdId, input.supplierItemId, input.itemId);
      const result = await bookWarehouseMovement(db, { ...input, memberId: ctx.warehouseMember.id, movementType: "inbound", targetLocationId: input.locationId, receivedLot: { batchNumber: input.batchNumber, expiresAt: input.expiresAt, supplierItemId: input.supplierItemId } });
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: ctx.warehouseMember.id, entity: "stock_lot", objectName: input.batchNumber || item.name, action: "created", relatedItemId: input.itemId, metadata: { lotId: result.lotId, itemId: input.itemId, locationId: input.locationId, quantity: input.quantity } });
      return { id: result.lotId! };
    }),

  consumeLot: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), lotId: z.number(), quantity: z.number().positive(), note: z.string().trim().max(1000).optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "operator");
      const [lot] = await db.select({ id: warehouseLots.id, itemId: warehouseLots.inventoryItemId, locationId: warehouseLots.warehouseLocationId, quantity: warehouseLots.quantity, status: warehouseLots.status }).from(warehouseLots).where(and(eq(warehouseLots.id, input.lotId), eq(warehouseLots.householdId, input.householdId))).limit(1);
      if (!lot || lot.status !== "active") throw new TRPCError({ code: "NOT_FOUND", message: "Aktive Charge wurde nicht gefunden." });
      if (quantityToMilli(lot.quantity) < quantityToMilli(input.quantity)) throw new TRPCError({ code: "BAD_REQUEST", message: "Die Chargenmenge reicht nicht aus." });
      const item = await requireItem(db, input.householdId, lot.itemId);
      const location = await requireLocation(db, input.householdId, lot.locationId);
      const result = await bookWarehouseMovement(db, { ...input, memberId: ctx.warehouseMember.id, itemId: lot.itemId, movementType: "outbound", sourceLocationId: lot.locationId, lotId: lot.id });
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: ctx.warehouseMember.id, entity: "stock_lot", objectName: item.name, action: "consumed", relatedItemId: lot.itemId, metadata: { lotId: lot.id, quantity: input.quantity, movementId: result.movementId } });
      return { success: true };
    }),

  listInventorySessions: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "viewer");
      return db.select().from(warehouseInventorySessions).where(eq(warehouseInventorySessions.householdId, input.householdId)).orderBy(desc(warehouseInventorySessions.createdAt));
    }),

  startInventorySession: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), name: z.string().trim().min(1).max(160) }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "operator");
      let sessionId = 0;
      await warehouseWrite(async (tx: any) => {
        const [session] = await tx.insert(warehouseInventorySessions).values({ householdId: input.householdId, name: input.name, status: "active", startedAt: new Date(), createdBy: input.memberId });
        sessionId = Number(session.insertId);
        const stockRows = await tx.select({ itemId: inventoryWarehouseStock.inventoryItemId, locationId: inventoryWarehouseStock.warehouseLocationId, quantity: inventoryWarehouseStock.quantity }).from(inventoryWarehouseStock).innerJoin(warehouseLocations, and(eq(inventoryWarehouseStock.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId))).where(and(eq(inventoryWarehouseStock.householdId, input.householdId), eq(warehouseLocations.isArchived, false)));
        if (stockRows.length) await tx.insert(warehouseInventoryEntries).values(stockRows.map((stock: any) => ({ sessionId, inventoryItemId: stock.itemId, warehouseLocationId: stock.locationId, expectedQuantity: stock.quantity })));
      });
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "inventory_session", objectName: input.name, action: "created", relatedItemId: sessionId, metadata: { sessionId, name: input.name, status: "active" } });
      return { id: sessionId };
    }),

  getInventorySession: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), sessionId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "viewer");
      const [session] = await db.select().from(warehouseInventorySessions).where(and(eq(warehouseInventorySessions.id, input.sessionId), eq(warehouseInventorySessions.householdId, input.householdId))).limit(1);
      if (!session) throw new TRPCError({ code: "NOT_FOUND", message: "Inventur wurde nicht gefunden." });
      const entries = await db.select({ id: warehouseInventoryEntries.id, itemId: inventoryItems.id, itemName: inventoryItems.name, locationId: warehouseLocations.id, locationName: warehouseLocations.name, expectedQuantity: warehouseInventoryEntries.expectedQuantity, countedQuantity: warehouseInventoryEntries.countedQuantity, note: warehouseInventoryEntries.note, unitSymbol: itemUnits.symbol, unitName: itemUnits.name }).from(warehouseInventoryEntries).innerJoin(inventoryItems, and(eq(warehouseInventoryEntries.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId))).innerJoin(warehouseLocations, and(eq(warehouseInventoryEntries.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId))).leftJoin(itemUnits, eq(inventoryItems.unitId, itemUnits.id)).where(eq(warehouseInventoryEntries.sessionId, input.sessionId)).orderBy(asc(warehouseLocations.name), asc(inventoryItems.name));
      const corrections = await db.select({ metadata: activityHistory.metadata }).from(activityHistory).where(and(eq(activityHistory.householdId, input.householdId), eq(activityHistory.action, "warehouse_inventory_correction_updated")));
      return { session, entries: entries.map(entry => ({ ...entry, correctionApplied: corrections.some(row => row.metadata?.entryId === entry.id) })) };
    }),

  setInventoryCount: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), entryId: z.number(), countedQuantity: z.number().min(0).optional(), increment: z.number().positive().optional(), expectedCountedQuantity: z.number().nonnegative().nullable().optional(), note: z.string().trim().max(1000).optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "operator");
      const [entry] = await db.select({ id: warehouseInventoryEntries.id, sessionId: warehouseInventoryEntries.sessionId, sessionName: warehouseInventorySessions.name, sessionStatus: warehouseInventorySessions.status, itemId: warehouseInventoryEntries.inventoryItemId, itemName: inventoryItems.name, locationId: warehouseInventoryEntries.warehouseLocationId, locationName: warehouseLocations.name, expectedQuantity: warehouseInventoryEntries.expectedQuantity, previousCountedQuantity: warehouseInventoryEntries.countedQuantity, previousNote: warehouseInventoryEntries.note }).from(warehouseInventoryEntries).innerJoin(warehouseInventorySessions, eq(warehouseInventoryEntries.sessionId, warehouseInventorySessions.id)).innerJoin(inventoryItems, and(eq(warehouseInventoryEntries.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId))).innerJoin(warehouseLocations, and(eq(warehouseInventoryEntries.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId))).where(and(eq(warehouseInventoryEntries.id, input.entryId), eq(warehouseInventorySessions.householdId, input.householdId))).limit(1);
      if (!entry || entry.sessionStatus !== "active") throw new TRPCError({ code: "BAD_REQUEST", message: "Die Inventur ist nicht aktiv." });
      const appliedCorrections = await db.select({ metadata: activityHistory.metadata }).from(activityHistory).where(and(eq(activityHistory.householdId, input.householdId), eq(activityHistory.action, "warehouse_inventory_correction_updated")));
      if (appliedCorrections.some(row => row.metadata?.entryId === input.entryId)) throw new TRPCError({ code: "CONFLICT", message: "Inventory correction already applied; restart inventory for another count" });
      const [locked] = await db.select().from(warehouseInventoryEntries).where(eq(warehouseInventoryEntries.id, input.entryId)).limit(1).for("update");
      if (input.increment === undefined && input.countedQuantity === undefined || input.increment !== undefined && input.countedQuantity !== undefined) throw new TRPCError({ code: "BAD_REQUEST" });
      if (input.expectedCountedQuantity !== undefined && (locked.countedQuantity === null ? null : quantityToMilli(locked.countedQuantity)) !== (input.expectedCountedQuantity === null ? null : quantityToMilli(input.expectedCountedQuantity))) throw new TRPCError({ code: "CONFLICT", message: "Count changed on another device" });
      const countedQuantity = input.increment !== undefined ? milliToQuantity(quantityToMilli(locked.countedQuantity ?? "0") + quantityToMilli(input.increment)) : milliToQuantity(quantityToMilli(input.countedQuantity!));
      await requireLocation(db, input.householdId, entry.locationId);
      await db.update(warehouseInventoryEntries).set({ countedQuantity, countedBy: input.memberId, countedAt: new Date(), note: input.note || null }).where(eq(warehouseInventoryEntries.id, input.entryId));
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "inventory_count", objectName: `${entry.itemName} · ${entry.locationName}`, action: "updated", relatedItemId: entry.itemId, metadata: { entryId: input.entryId, sessionId: entry.sessionId, sessionName: entry.sessionName, itemId: entry.itemId, itemName: entry.itemName, locationId: entry.locationId, locationName: entry.locationName, expectedQuantity: entry.expectedQuantity, previousCountedQuantity: entry.previousCountedQuantity, countedQuantity: input.countedQuantity, previousNote: entry.previousNote, note: input.note ?? null } });
      return { success: true, countedQuantity };
    }),

  applyInventoryCorrection: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), entryId: z.number(), note: z.string().trim().max(1000).optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "manager");
      const [entry] = await db.select({ entryId: warehouseInventoryEntries.id, sessionId: warehouseInventoryEntries.sessionId, sessionName: warehouseInventorySessions.name, itemId: warehouseInventoryEntries.inventoryItemId, itemName: inventoryItems.name, locationId: warehouseInventoryEntries.warehouseLocationId, locationName: warehouseLocations.name, expectedQuantity: warehouseInventoryEntries.expectedQuantity, countedQuantity: warehouseInventoryEntries.countedQuantity, sessionStatus: warehouseInventorySessions.status }).from(warehouseInventoryEntries).innerJoin(warehouseInventorySessions, eq(warehouseInventoryEntries.sessionId, warehouseInventorySessions.id)).innerJoin(inventoryItems, and(eq(warehouseInventoryEntries.inventoryItemId, inventoryItems.id), eq(inventoryItems.householdId, input.householdId))).innerJoin(warehouseLocations, and(eq(warehouseInventoryEntries.warehouseLocationId, warehouseLocations.id), eq(warehouseLocations.householdId, input.householdId))).where(and(eq(warehouseInventoryEntries.id, input.entryId), eq(warehouseInventorySessions.householdId, input.householdId))).limit(1);
      if (!entry || entry.sessionStatus !== "active" || entry.countedQuantity === null) throw new TRPCError({ code: "BAD_REQUEST", message: "Eine aktive Inventur mit gezählter Menge ist erforderlich." });
      await db.select({ id: inventoryItems.id }).from(inventoryItems).where(and(eq(inventoryItems.id, entry.itemId), eq(inventoryItems.householdId, input.householdId))).limit(1).for("update");
      const [current] = await db.select({ quantity: inventoryWarehouseStock.quantity }).from(inventoryWarehouseStock).where(and(eq(inventoryWarehouseStock.householdId, input.householdId), eq(inventoryWarehouseStock.inventoryItemId, entry.itemId), eq(inventoryWarehouseStock.warehouseLocationId, entry.locationId))).limit(1).for("update");
      const applied = await db.select({ metadata: activityHistory.metadata }).from(activityHistory).where(and(eq(activityHistory.householdId, input.householdId), eq(activityHistory.action, "warehouse_inventory_correction_updated")));
      if (applied.some(row => row.metadata?.entryId === input.entryId)) return { success: true, existed: true };
      if (!current || quantityToMilli(current.quantity) !== quantityToMilli(entry.expectedQuantity)) throw new TRPCError({ code: "CONFLICT", message: "Stock changed since inventory snapshot; recount required" });
      const newer = await db.select({ id: inventoryStockMovements.id }).from(inventoryStockMovements).innerJoin(warehouseInventorySessions, eq(warehouseInventorySessions.id, entry.sessionId)).where(and(eq(inventoryStockMovements.householdId, input.householdId), eq(inventoryStockMovements.inventoryItemId, entry.itemId), sql`(${inventoryStockMovements.sourceLocationId} = ${entry.locationId} OR ${inventoryStockMovements.targetLocationId} = ${entry.locationId})`, gte(inventoryStockMovements.createdAt, warehouseInventorySessions.startedAt!))).limit(1);
      if (newer.length) throw new TRPCError({ code: "CONFLICT", message: "Movement after snapshot; restart inventory before correcting" });
      const delta = (quantityToMilli(entry.countedQuantity) - quantityToMilli(current.quantity)) / 1000;
      if (delta) await bookWarehouseMovement(db, { householdId: input.householdId, memberId: ctx.warehouseMember.id, itemId: entry.itemId, movementType: "correction", quantity: Math.abs(delta), correctionDelta: delta, targetLocationId: entry.locationId, note: input.note });
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: ctx.warehouseMember.id, entity: "inventory_correction", objectName: `${entry.itemName} · ${entry.locationName}`, action: "updated", relatedItemId: entry.itemId, metadata: { entryId: input.entryId, sessionId: entry.sessionId, expectedQuantity: entry.expectedQuantity, countedQuantity: entry.countedQuantity, delta } });
      return { success: true };
    }),

  completeInventorySession: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), sessionId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "manager");
      const [session] = await db.select({ id: warehouseInventorySessions.id, name: warehouseInventorySessions.name, status: warehouseInventorySessions.status, startedAt: warehouseInventorySessions.startedAt }).from(warehouseInventorySessions).where(and(eq(warehouseInventorySessions.id, input.sessionId), eq(warehouseInventorySessions.householdId, input.householdId))).limit(1);
      if (!session) throw new TRPCError({ code: "NOT_FOUND", message: "Inventur wurde nicht gefunden." });
      if (session.status === "completed") return { success: true, existed: true };
      if (session.status !== "active") throw new TRPCError({ code: "CONFLICT", message: "Only active inventory sessions can complete" });
      const unfinished = await db.select({ id: warehouseInventoryEntries.id }).from(warehouseInventoryEntries).where(and(eq(warehouseInventoryEntries.sessionId, session.id), sql`${warehouseInventoryEntries.countedQuantity} IS NULL`)).limit(1);
      if (unfinished.length) throw new TRPCError({ code: "CONFLICT", message: "Count all positions before completion" });
      await db.update(warehouseInventorySessions).set({ status: "completed", completedAt: new Date() }).where(and(eq(warehouseInventorySessions.id, input.sessionId), eq(warehouseInventorySessions.householdId, input.householdId)));
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "inventory_session", objectName: session.name, action: "completed", relatedItemId: input.sessionId, metadata: { sessionId: input.sessionId, previousStatus: session.status, status: "completed", startedAt: session.startedAt?.toISOString() ?? null } });
      return { success: true };
    }),

  listMemberPermissions: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      requireWarehouseAccess(ctx, "manager");
      return db.select({ memberId: householdMembers.id, memberName: householdMembers.memberName, role: warehouseMemberPermissions.role }).from(householdMembers).leftJoin(warehouseMemberPermissions, and(eq(warehouseMemberPermissions.memberId, householdMembers.id), eq(warehouseMemberPermissions.householdId, input.householdId))).where(and(eq(householdMembers.householdId, input.householdId), eq(householdMembers.isActive, true))).orderBy(asc(householdMembers.memberName));
    }),

  setMemberPermission: warehouseProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), targetMemberId: z.number(), role: roleSchema }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
      requireWarehouseAccess(ctx, "manager");
      if (input.role !== "manager") {
        const managers = await db.select({ memberId: warehouseMemberPermissions.memberId }).from(warehouseMemberPermissions).innerJoin(householdMembers, and(eq(warehouseMemberPermissions.memberId, householdMembers.id), eq(householdMembers.householdId, input.householdId), eq(householdMembers.isActive, true))).where(and(eq(warehouseMemberPermissions.householdId, input.householdId), eq(warehouseMemberPermissions.role, "manager")));
        if (managers.length === 1 && managers[0].memberId === input.targetMemberId) throw new TRPCError({ code: "CONFLICT", message: "Retain one active warehouse manager" });
      }
      const targetMember = await requireMember(db, input.householdId, input.targetMemberId);
      const [existing] = await db.select({ id: warehouseMemberPermissions.id, role: warehouseMemberPermissions.role }).from(warehouseMemberPermissions).where(and(eq(warehouseMemberPermissions.householdId, input.householdId), eq(warehouseMemberPermissions.memberId, input.targetMemberId))).limit(1);
      if (existing) await db.update(warehouseMemberPermissions).set({ role: input.role, updatedBy: input.memberId }).where(eq(warehouseMemberPermissions.id, existing.id));
      else await db.insert(warehouseMemberPermissions).values({ householdId: input.householdId, memberId: input.targetMemberId, role: input.role, updatedBy: input.memberId });
      await logWarehouseAdvancedActivity({ householdId: input.householdId, memberId: input.memberId, entity: "permission", objectName: targetMember.memberName, action: "granted", relatedItemId: input.targetMemberId, metadata: { targetMemberId: input.targetMemberId, targetMemberName: targetMember.memberName, previousRole: existing?.role ?? null, role: input.role } });
      return { success: true };
    }),
});
