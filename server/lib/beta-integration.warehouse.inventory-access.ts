import { TRPCError } from "@trpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { householdMembers, inventoryItems, itemUnits, shoppingCategories, inventoryStockMovements } from "../../drizzle/schema";
import { protectedProcedure } from "../_core/trpc";
import { requireOwnActiveMember } from "../betaAccess";
import { getDb } from "../db";
import { runWithTransactionConnection, type DatabaseConnection } from "../dbTransactionContext";

export const inventoryWriteProcedure = protectedProcedure.use(async ({ ctx, getRawInput, next }) => {
  const input = await getRawInput() as { householdId?: number; memberId?: number; itemId?: number };
  const db = await getDb(); if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  let householdId = input.householdId;
  if (householdId === undefined && input.itemId !== undefined) {
    const [item] = await db.select({ householdId: inventoryItems.householdId }).from(inventoryItems).where(eq(inventoryItems.id, input.itemId)).limit(1);
    if (!item) throw new TRPCError({ code: "NOT_FOUND" });
    householdId = item.householdId;
  }
  if (!householdId) throw new TRPCError({ code: "FORBIDDEN" });
  await requireOwnActiveMember(ctx, { householdId, memberId: input.memberId });
  return db.transaction(async rawTx => runWithTransactionConnection(rawTx as unknown as DatabaseConnection, async () => {
    const member = await requireOwnActiveMember(ctx, { householdId, memberId: input.memberId }, { forUpdate: true });
    const result = await next({ ctx: { ...ctx, inventoryMember: member } });
    if (!result.ok) throw result.error;
    return result;
  }, []));
});

export async function validateInventoryWrite(input: { householdId: number; itemId?: number; categoryId?: number; unitId?: number | null; ownerIds?: number[]; allowedHouseholdIds?: number[] }, connectedIds: number[] = []) {
  const db = await getDb(); if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  if (input.itemId !== undefined) {
    const [item] = await db.select({ id: inventoryItems.id, unitId: inventoryItems.unitId }).from(inventoryItems).where(and(eq(inventoryItems.id, input.itemId), eq(inventoryItems.householdId, input.householdId))).limit(1).for("update");
    if (!item) throw new TRPCError({ code: "NOT_FOUND" });
    if (input.unitId !== undefined && input.unitId !== item.unitId) {
      const [rows] = await db.execute(sql`SELECT COUNT(*) AS tableCount FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'inventory_stock_movements'`);
      if (Number((rows as unknown as Array<{ tableCount: number }>)[0]?.tableCount) > 0) {
        const movements = await db.select({ id: inventoryStockMovements.id }).from(inventoryStockMovements).where(eq(inventoryStockMovements.inventoryItemId, input.itemId)).limit(1);
        if (movements.length) throw new TRPCError({ code: "CONFLICT", message: "Unit conversion requires an explicit historical quantity conversion; existing warehouse history is retained" });
      }
    }
  }
  if (input.categoryId !== undefined) {
    const [category] = await db.select({ id: shoppingCategories.id }).from(shoppingCategories).where(and(eq(shoppingCategories.id, input.categoryId), eq(shoppingCategories.householdId, input.householdId))).limit(1);
    if (!category) throw new TRPCError({ code: "FORBIDDEN", message: "Own household category required" });
  }
  if (input.unitId != null) {
    const [unit] = await db.select({ id: itemUnits.id }).from(itemUnits).where(and(eq(itemUnits.id, input.unitId), eq(itemUnits.householdId, input.householdId))).limit(1);
    if (!unit) throw new TRPCError({ code: "FORBIDDEN", message: "Own household unit required" });
  }
  const owners = Array.from(new Set(input.ownerIds ?? []));
  if (owners.length) {
    const members = await db.select({ id: householdMembers.id }).from(householdMembers).where(and(eq(householdMembers.householdId, input.householdId), eq(householdMembers.isActive, true), inArray(householdMembers.id, owners)));
    if (members.length !== owners.length) throw new TRPCError({ code: "FORBIDDEN", message: "Active own household owners required" });
  }
  if (input.allowedHouseholdIds?.some(id => !connectedIds.includes(id))) throw new TRPCError({ code: "FORBIDDEN", message: "Selected visibility requires connected households" });
}
