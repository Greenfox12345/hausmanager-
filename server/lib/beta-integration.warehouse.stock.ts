import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { inventoryItems, inventoryWarehouseStock, inventoryStockMovements, warehouseLots, warehouseLotMovements, activityHistory, households } from "../../drizzle/schema";
import type { DatabaseConnection } from "../dbTransactionContext";
import { ensureWarehouseItemBaseline, applyWarehouseQuantityDeltas, quantityToMilli, milliToQuantity } from "./inventoryQuantity";
import { warehouseMovementText } from "./beta-integration.warehouse.movement-text";
import { getStockDeltas, normalizeBarcode } from "./warehouse";

type Movement = { householdId: number; memberId: number; itemId: number; movementType: "inbound" | "outbound" | "transfer" | "correction"; quantity: number; sourceLocationId?: number; targetLocationId?: number; correctionDelta?: number; initialQuantity?: number; barcodeValue?: string; note?: string; operationKey?: string; reversalOfMovementId?: number; lotId?: number; receivedLot?: { batchNumber?: string; expiresAt?: Date; supplierItemId?: number } };
export async function bookWarehouseMovement(tx: DatabaseConnection, input: Movement) {
  const identity = { householdId: input.householdId, inventoryItemId: input.itemId, actorMemberId: input.memberId };
  quantityToMilli(input.quantity);
  if (input.quantity <= 0) throw new TRPCError({ code: "BAD_REQUEST" });
  if (input.correctionDelta !== undefined) quantityToMilli(input.correctionDelta, true);
  // The household transaction mutex makes the request-key check/insert atomic.
  if (input.operationKey) {
    const all = await tx.select({ metadata: activityHistory.metadata }).from(activityHistory).where(and(eq(activityHistory.householdId, input.householdId), eq(activityHistory.action, "warehouse_movement")));
    const hit = all.find(row => row.metadata?.operationKey === input.operationKey && row.metadata?.actorMemberId === input.memberId);
    if (hit) {
      if (hit.metadata?.request !== JSON.stringify(input)) throw new TRPCError({ code: "CONFLICT", message: "Operation key already used for another booking" });
      return { success: true, movementId: Number(hit.metadata?.movementId), lotId: hit.metadata?.lotId as number | undefined, existed: true };
    }
  }
  await ensureWarehouseItemBaseline(tx, { ...identity, baselineLocationId: input.sourceLocationId ?? input.targetLocationId!, initialQuantity: input.initialQuantity });
  const changes = getStockDeltas(input).map(change => ({ warehouseLocationId: change.locationId, delta: change.delta }));
  const [movement] = await tx.insert(inventoryStockMovements).values({ householdId: input.householdId, inventoryItemId: input.itemId, movementType: input.movementType, quantity: milliToQuantity(quantityToMilli(input.movementType === "correction" ? input.correctionDelta! : input.quantity, true)), sourceLocationId: input.sourceLocationId ?? null, targetLocationId: input.targetLocationId ?? null, note: input.note ?? null, barcodeValue: input.barcodeValue ? normalizeBarcode(input.barcodeValue) : null, reversalOfMovementId: input.reversalOfMovementId ?? null, createdBy: input.memberId });
  const movementId = Number(movement.insertId);
  let lotId: number | undefined;
  const lots = await tx.select().from(warehouseLots).where(and(eq(warehouseLots.householdId, input.householdId), eq(warehouseLots.inventoryItemId, input.itemId))).orderBy(warehouseLots.id).for("update");
  const ledger = async (id: number, delta: number) => tx.insert(warehouseLotMovements).values({ warehouseLotId: id, stockMovementId: movementId, quantityDelta: milliToQuantity(delta) });
  if (input.reversalOfMovementId) {
    const entries = await tx.select().from(warehouseLotMovements).where(eq(warehouseLotMovements.stockMovementId, input.reversalOfMovementId)).orderBy(warehouseLotMovements.warehouseLotId).for("update");
    const deltas = new Map<number, number>();
    for (const entry of entries) deltas.set(entry.warehouseLotId, (deltas.get(entry.warehouseLotId) ?? 0) - quantityToMilli(entry.quantityDelta, true));
    for (const [id, delta] of Array.from(deltas.entries())) {
      const lot = lots.find(row => row.id === id);
      if (!lot) throw new TRPCError({ code: "CONFLICT", message: "Foreign or missing reversal lot" });
      const next = quantityToMilli(lot.quantity) + delta;
      if (next < 0) throw new TRPCError({ code: "CONFLICT", message: "Lot already consumed; reversal would lose allocated stock" });
      await tx.update(warehouseLots).set({ quantity: milliToQuantity(next), status: next === 0 ? "depleted" : lot.status === "depleted" ? "active" : lot.status }).where(eq(warehouseLots.id, id));
      await ledger(id, delta);
    }
  } else if (input.receivedLot) {
    const [created] = await tx.insert(warehouseLots).values({ householdId: input.householdId, inventoryItemId: input.itemId, warehouseLocationId: input.targetLocationId!, quantity: milliToQuantity(quantityToMilli(input.quantity)), batchNumber: input.receivedLot.batchNumber || null, expiresAt: input.receivedLot.expiresAt ?? null, supplierItemId: input.receivedLot.supplierItemId ?? null, note: input.note ?? null, createdBy: input.memberId });
    lotId = Number(created.insertId); await ledger(lotId, quantityToMilli(input.quantity));
  } else if (input.lotId) {
    const lot = lots.find(row => row.id === input.lotId);
    if (!lot || lot.warehouseLocationId !== input.sourceLocationId || lot.status !== "active") throw new TRPCError({ code: "NOT_FOUND", message: "Active own lot at the selected location required" });
    const next = quantityToMilli(lot.quantity) - quantityToMilli(input.quantity);
    if (next < 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Insufficient lot quantity" });
    await tx.update(warehouseLots).set({ quantity: milliToQuantity(next), status: next === 0 ? "depleted" : "active" }).where(eq(warehouseLots.id, lot.id));
    lotId = lot.id; await ledger(lot.id, -quantityToMilli(input.quantity));
  } else {
    // Free stock first; reduce or split dated lots deterministically only when required.
    const stock = await tx.select().from(inventoryWarehouseStock).where(and(eq(inventoryWarehouseStock.householdId, input.householdId), eq(inventoryWarehouseStock.inventoryItemId, input.itemId))).orderBy(inventoryWarehouseStock.warehouseLocationId).for("update");
    for (const change of changes.filter(row => row.delta < 0)) {
      const localLots = lots.filter(row => row.warehouseLocationId === change.warehouseLocationId);
      const current = quantityToMilli(stock.find(row => row.warehouseLocationId === change.warehouseLocationId)?.quantity ?? "0");
      const allocated = localLots.reduce((sum, lot) => sum + quantityToMilli(lot.quantity), 0);
      if (allocated > current) throw new TRPCError({ code: "CONFLICT", message: "Historic lot/stock conflict" });
      let reduce = Math.max(0, -quantityToMilli(change.delta, true) - (current - allocated));
      for (const lot of localLots) {
        const delta = Math.min(reduce, quantityToMilli(lot.quantity)); if (!delta) continue;
        const next = quantityToMilli(lot.quantity) - delta;
        await tx.update(warehouseLots).set({ quantity: milliToQuantity(next), status: next === 0 ? "depleted" : lot.status }).where(eq(warehouseLots.id, lot.id)); await ledger(lot.id, -delta);
        if (input.movementType === "transfer") {
          const [split] = await tx.insert(warehouseLots).values({ householdId: input.householdId, inventoryItemId: input.itemId, warehouseLocationId: input.targetLocationId!, supplierItemId: lot.supplierItemId, batchNumber: lot.batchNumber, quantity: milliToQuantity(delta), receivedAt: lot.receivedAt, expiresAt: lot.expiresAt, status: lot.status === "depleted" ? "active" : lot.status, note: lot.note, createdBy: input.memberId });
          await ledger(Number(split.insertId), delta);
        }
        reduce -= delta;
      }
    }
  }
  const quantities = await applyWarehouseQuantityDeltas(tx, { ...identity, deltas: changes });
  const [household] = await tx.select({ language: households.language }).from(households).where(eq(households.id, input.householdId)).limit(1);
  const [item] = await tx.select({ name: inventoryItems.name }).from(inventoryItems).where(and(eq(inventoryItems.id, input.itemId), eq(inventoryItems.householdId, input.householdId))).limit(1);
  await tx.insert(activityHistory).values({ householdId: input.householdId, memberId: input.memberId, activityType: "inventory", action: "warehouse_movement", relatedItemId: input.itemId, description: warehouseMovementText(household?.language, input.reversalOfMovementId ? "reversal" : input.movementType, item?.name ?? String(input.itemId)), metadata: { betaIntegration: { version: 1, feature: "warehouse" }, movementId, lotId, itemId: input.itemId, itemName: item?.name, actorMemberId: input.memberId, operationKey: input.operationKey, request: input.operationKey ? JSON.stringify(input) : undefined, movementType: input.movementType, quantity: input.movementType === "correction" ? input.correctionDelta : input.quantity, reversalOfMovementId: input.reversalOfMovementId, sourceLocationId: input.sourceLocationId, targetLocationId: input.targetLocationId } });
  return { success: true, movementId, lotId, quantity: quantities.quantity };
}
