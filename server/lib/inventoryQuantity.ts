import { and, eq, inArray, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type { DatabaseConnection } from "../dbTransactionContext";
import {
  inventoryItems, inventoryWarehouseStock, inventoryStockMovements,
  warehouseLocations, warehouseLots, warehouseLotMovements, activityHistory,
} from "../../drizzle/schema";

export type QuantityValue = number | string;
export type QuantityIdentity = { householdId: number; inventoryItemId: number; actorMemberId: number };
export type QuantityResult = {
  quantity: string | null;
  locations: Array<{ warehouseLocationId: number; quantity: string }>;
  initialized: boolean;
  corrections: Array<{ warehouseLocationId: number; delta: string; movementId: number; lots: Array<{ lotId: number; delta: string }> }>;
};
const MAX_MILLI = 9_999_999_999;

function invalid(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}
function conflict(message: string): never {
  throw new TRPCError({ code: "CONFLICT", message });
}
function validateIdentity(input: QuantityIdentity) {
  for (const value of [input.householdId, input.inventoryItemId, input.actorMemberId]) {
    if (!Number.isSafeInteger(value) || value <= 0) invalid("Ungültige bestätigte Bestandsidentität");
  }
}
/** Integer arithmetic: no silent rounding, negative stock or DECIMAL(10,3) overflow. */
export function quantityToMilli(value: QuantityValue, allowNegative = false): number {
  if (typeof value === "number" && !Number.isFinite(value)) invalid("Bestand muss endlich sein");
  const text = String(value);
  if (!/^-?\d+(?:\.\d{1,3})?$/.test(text)) invalid("Bestand benötigt höchstens drei Nachkommastellen");
  const negative = text.startsWith("-");
  const [whole, fraction = ""] = text.replace(/^-/, "").split(".");
  const magnitude = Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
  if (!Number.isSafeInteger(magnitude) || magnitude > MAX_MILLI || (negative && !allowNegative && magnitude !== 0)) invalid("Bestand außerhalb des zulässigen Bereichs");
  return negative ? -magnitude : magnitude;
}
export function milliToQuantity(value: number): string {
  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX_MILLI) invalid("Bestandsüberlauf");
  const abs = Math.abs(value);
  return `${value < 0 ? "-" : ""}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, "0")}`;
}

async function lockItem(tx: DatabaseConnection, input: QuantityIdentity) {
  validateIdentity(input);
  const [item] = await tx.select({ id: inventoryItems.id, quantity: inventoryItems.quantity })
    .from(inventoryItems).where(and(eq(inventoryItems.id, input.inventoryItemId), eq(inventoryItems.householdId, input.householdId)))
    .limit(1).for("update");
  if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Inventarartikel nicht im bestätigten Haushalt" });
  return item;
}
async function lockStock(tx: DatabaseConnection, input: QuantityIdentity) {
  return tx.select().from(inventoryWarehouseStock)
    .where(and(eq(inventoryWarehouseStock.householdId, input.householdId), eq(inventoryWarehouseStock.inventoryItemId, input.inventoryItemId)))
    .orderBy(inventoryWarehouseStock.warehouseLocationId).for("update");
}
async function lockLots(tx: DatabaseConnection, input: QuantityIdentity) {
  return tx.select().from(warehouseLots)
    .where(and(eq(warehouseLots.householdId, input.householdId), eq(warehouseLots.inventoryItemId, input.inventoryItemId)))
    .orderBy(warehouseLots.id).for("update");
}
function sumStock(stock: Array<{ quantity: string }>) {
  const value = stock.reduce((sum, row) => sum + quantityToMilli(row.quantity), 0);
  if (value > MAX_MILLI) conflict("Gesamtbestand außerhalb DECIMAL(10,3)");
  return value;
}
function confirmAggregate(quantity: string | null, stock: Array<{ quantity: string }>) {
  if (quantity === null || quantityToMilli(quantity) !== sumStock(stock)) conflict("Gesamt- und Ortsbestand widersprechen sich; zunächst transparent abgleichen");
}
async function confirmLocations(tx: DatabaseConnection, input: QuantityIdentity, ids: number[], requireActive = true) {
  const sorted = Array.from(new Set(ids)).sort((a, b) => a - b);
  if (sorted.some(id => !Number.isSafeInteger(id) || id <= 0)) invalid("Ungültiger Lagerort");
  if (!sorted.length) return;
  const locations = await tx.select({ id: warehouseLocations.id, isArchived: warehouseLocations.isArchived })
    .from(warehouseLocations).where(and(eq(warehouseLocations.householdId, input.householdId), inArray(warehouseLocations.id, sorted)))
    .orderBy(warehouseLocations.id).for("update");
  if (locations.length !== sorted.length || (requireActive && locations.some(row => row.isArchived))) invalid("Lagerort fehlt, ist fremd oder archiviert");
}
function result(quantity: string | null, stock: Array<{ warehouseLocationId: number; quantity: string }>, initialized = false): QuantityResult {
  return { quantity, locations: stock.map(row => ({ warehouseLocationId: row.warehouseLocationId, quantity: row.quantity })), initialized, corrections: [] };
}

/** Explicit only. All callers lock actor/user before item → locations → stock → lots. */
export async function ensureWarehouseItemBaseline(tx: DatabaseConnection, input: QuantityIdentity & { baselineLocationId: number; initialQuantity?: QuantityValue }): Promise<QuantityResult> {
  const item = await lockItem(tx, input);
  await confirmLocations(tx, input, [input.baselineLocationId]);
  const stock = await lockStock(tx, input);
  if (stock.length) {
    confirmAggregate(item.quantity, stock);
    return result(item.quantity, stock);
  }
  const quantity = item.quantity === null
    ? input.initialQuantity === undefined ? conflict("Unbekannten Altbestand ausdrücklich bestätigen") : milliToQuantity(quantityToMilli(input.initialQuantity))
    : milliToQuantity(quantityToMilli(item.quantity));
  if (item.quantity !== null && input.initialQuantity !== undefined && quantityToMilli(input.initialQuantity) !== quantityToMilli(item.quantity)) conflict("Bekannter Altbestand darf bei Initialisierung nicht ersetzt werden");
  await tx.insert(inventoryWarehouseStock).values({ householdId: input.householdId, inventoryItemId: input.inventoryItemId, warehouseLocationId: input.baselineLocationId, quantity, updatedBy: input.actorMemberId });
  await tx.insert(inventoryStockMovements).values({ householdId: input.householdId, inventoryItemId: input.inventoryItemId, movementType: "initial", quantity, targetLocationId: input.baselineLocationId, createdBy: input.actorMemberId, note: "Explicit legacy inventory baseline" });
  if (item.quantity === null) await tx.update(inventoryItems).set({ quantity }).where(eq(inventoryItems.id, input.inventoryItemId));
  return result(quantity, [{ warehouseLocationId: input.baselineLocationId, quantity }], true);
}

/** Warehouse owns movement/lot ledgers in the same tx. Update lot balances BEFORE this check. */
export async function applyWarehouseQuantityDeltas(tx: DatabaseConnection, input: QuantityIdentity & { deltas: Array<{ warehouseLocationId: number; delta: QuantityValue }> }): Promise<QuantityResult> {
  const deltas = new Map<number, number>();
  for (const delta of input.deltas) deltas.set(delta.warehouseLocationId, (deltas.get(delta.warehouseLocationId) ?? 0) + quantityToMilli(delta.delta, true));
  const item = await lockItem(tx, input);
  await confirmLocations(tx, input, Array.from(deltas.keys()));
  const stock = await lockStock(tx, input);
  if (!stock.length) conflict("Ausdrückliche Altbestandszuordnung vor erster Lagerbuchung erforderlich");
  confirmAggregate(item.quantity, stock);
  const next = new Map(stock.map(row => [row.warehouseLocationId, quantityToMilli(row.quantity)]));
  for (const [id, delta] of Array.from(deltas.entries())) {
    const quantity = (next.get(id) ?? 0) + delta;
    if (quantity < 0 || quantity > MAX_MILLI) invalid("Ortsbestand würde negativ oder zu groß");
    next.set(id, quantity);
  }
  const lots = await lockLots(tx, input);
  const allocated = new Map<number, number>();
  for (const lot of lots) allocated.set(lot.warehouseLocationId, (allocated.get(lot.warehouseLocationId) ?? 0) + quantityToMilli(lot.quantity));
  for (const [id, quantity] of Array.from(allocated.entries())) if (quantity > (next.get(id) ?? 0)) conflict("Chargenledger muss innerhalb derselben Transaktion zuerst angepasst werden");
  const total = Array.from(next.values()).reduce((sum, value) => sum + value, 0);
  if (total > MAX_MILLI) invalid("Gesamtbestandsüberlauf");
  for (const id of Array.from(deltas.keys()).sort((a, b) => a - b)) {
    const quantity = milliToQuantity(next.get(id)!);
    const row = stock.find(value => value.warehouseLocationId === id);
    if (row) await tx.update(inventoryWarehouseStock).set({ quantity, updatedBy: input.actorMemberId }).where(eq(inventoryWarehouseStock.id, row.id));
    else await tx.insert(inventoryWarehouseStock).values({ householdId: input.householdId, inventoryItemId: input.inventoryItemId, warehouseLocationId: id, quantity, updatedBy: input.actorMemberId });
  }
  const quantity = milliToQuantity(total);
  await tx.update(inventoryItems).set({ quantity }).where(eq(inventoryItems.id, input.inventoryItemId));
  return result(quantity, Array.from(next.entries()).sort(([a], [b]) => a - b).map(([warehouseLocationId, value]) => ({ warehouseLocationId, quantity: milliToQuantity(value) })));
}

/** Metadata probe, not a feature read/initialization. Normal CRUD works with unapplied tables. */
async function warehouseSchemaAvailable(tx: DatabaseConnection): Promise<boolean> {
  const [rows] = await tx.execute(sql`SELECT COUNT(*) AS tableCount FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('inventory_warehouse_stock', 'inventory_stock_movements', 'warehouse_lots', 'warehouse_lot_movements')`);
  const count = Number((rows as unknown as Array<{ tableCount: number }>)[0]?.tableCount);
  if (count === 0) return false;
  if (count !== 4) conflict("Lagerschema nur teilweise verfügbar; keine inkonsistente Mengenänderung");
  return true;
}

/** Normal absolute edit stays Beta-independent; corrections are transparent and auditable. */
export async function reconcileRegularInventoryQuantity(tx: DatabaseConnection, input: QuantityIdentity & { quantity: QuantityValue | null }): Promise<QuantityResult> {
  const absolute = input.quantity === null ? null : quantityToMilli(input.quantity);
  const item = await lockItem(tx, input);
  if (!await warehouseSchemaAvailable(tx)) {
    const quantity = absolute === null ? null : milliToQuantity(absolute);
    await tx.update(inventoryItems).set({ quantity }).where(eq(inventoryItems.id, input.inventoryItemId));
    return result(quantity, []);
  }
  // Item lock serializes all shared quantity writers; locations/stock are deterministic.
  const stock = await lockStock(tx, input);
  if (!stock.length) {
    const quantity = absolute === null ? null : milliToQuantity(absolute);
    await tx.update(inventoryItems).set({ quantity }).where(eq(inventoryItems.id, input.inventoryItemId));
    return result(quantity, []);
  }
  if (absolute === null) conflict("Bekannten Lagerbestand nicht als unbekannt verbergen; stattdessen eine tatsächliche Menge eingeben");
  const lots = await lockLots(tx, input);
  const current = sumStock(stock);
  let remaining = absolute - current;
  const output = result(milliToQuantity(absolute), stock);
  const lotTotals = new Map<number, number>();
  for (const lot of lots) lotTotals.set(lot.warehouseLocationId, (lotTotals.get(lot.warehouseLocationId) ?? 0) + quantityToMilli(lot.quantity));
  if (lots.some(lot => !stock.some(row => row.warehouseLocationId === lot.warehouseLocationId))) conflict("Charge ohne zugeordneten Ortsbestand");
  for (const row of stock) if ((lotTotals.get(row.warehouseLocationId) ?? 0) > quantityToMilli(row.quantity)) conflict("Chargenmenge überschreitet Ortsbestand");
  for (const row of stock) {
    if (!remaining) break;
    const currentLocal = quantityToMilli(row.quantity);
    const delta = remaining > 0 ? remaining : -Math.min(currentLocal, -remaining);
    if (!delta) continue;
    const nextLocal = currentLocal + delta;
    if (nextLocal > MAX_MILLI) invalid("Ortsbestandsüberlauf");
    const [movement] = await tx.insert(inventoryStockMovements).values({ householdId: input.householdId, inventoryItemId: input.inventoryItemId, movementType: "correction", quantity: milliToQuantity(delta), sourceLocationId: delta < 0 ? row.warehouseLocationId : null, targetLocationId: delta > 0 ? row.warehouseLocationId : null, createdBy: input.actorMemberId, note: "Regular inventory absolute quantity reconciliation" });
    const correction: QuantityResult["corrections"][number] = { warehouseLocationId: row.warehouseLocationId, delta: milliToQuantity(delta), movementId: Number(movement.insertId), lots: [] };
    let allocatedReduction = Math.max(0, -delta - (currentLocal - (lotTotals.get(row.warehouseLocationId) ?? 0)));
    // Unallocated units first, then explicit deterministic lot-ID order; retain every historic lot.
    for (const lot of lots.filter(value => value.warehouseLocationId === row.warehouseLocationId)) {
      if (!allocatedReduction) break;
      const existing = quantityToMilli(lot.quantity);
      const reduction = Math.min(existing, allocatedReduction);
      if (!reduction) continue;
      const quantity = milliToQuantity(existing - reduction);
      await tx.update(warehouseLots).set({ quantity, status: existing === reduction && lot.status === "active" ? "depleted" : lot.status }).where(eq(warehouseLots.id, lot.id));
      await tx.insert(warehouseLotMovements).values({ warehouseLotId: lot.id, stockMovementId: correction.movementId, quantityDelta: milliToQuantity(-reduction) });
      correction.lots.push({ lotId: lot.id, delta: milliToQuantity(-reduction) });
      allocatedReduction -= reduction;
    }
    await tx.update(inventoryWarehouseStock).set({ quantity: milliToQuantity(nextLocal), updatedBy: input.actorMemberId }).where(eq(inventoryWarehouseStock.id, row.id));
    row.quantity = milliToQuantity(nextLocal);
    output.corrections.push(correction);
    remaining -= delta;
  }
  if (remaining) conflict("Menge konnte nicht konsistent abgeglichen werden");
  await tx.update(inventoryItems).set({ quantity: output.quantity }).where(eq(inventoryItems.id, input.inventoryItemId));
  if (output.corrections.length) await tx.insert(activityHistory).values({ householdId: input.householdId, memberId: input.actorMemberId, activityType: "inventory", action: "warehouse_regular_quantity_reconciled", description: "Regular inventory quantity reconciled with warehouse stock", relatedItemId: input.inventoryItemId, metadata: { betaIntegration: { version: 1, feature: "warehouse" }, quantityBefore: item.quantity, quantityAfter: output.quantity, corrections: output.corrections } });
  output.locations = stock.map(row => ({ warehouseLocationId: row.warehouseLocationId, quantity: row.quantity }));
  return output;
}
