import { describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import * as schema from "../drizzle/schema";
import { applyWarehouseQuantityDeltas, ensureWarehouseItemBaseline, reconcileRegularInventoryQuantity, quantityToMilli, milliToQuantity } from "./lib/inventoryQuantity";
import type { DatabaseConnection } from "./dbTransactionContext";

const identity = { householdId: 1, inventoryItemId: 2, actorMemberId: 3 };
const dialect = new MySqlDialect();
function mockDb(options: { quantity?: string | null; stock?: any[]; lots?: any[]; tableCount?: number; locations?: any[] } = {}) {
  const item = { id: 2, quantity: options.quantity === undefined ? "10.000" : options.quantity };
  const stock = (options.stock ?? []).map(row => ({ householdId: 1, inventoryItemId: 2, ...row }));
  const lots = (options.lots ?? []).map(row => ({ householdId: 1, inventoryItemId: 2, status: "active", ...row }));
  const inserts: Array<{ table: unknown; values: any }> = [];
  const updates: Array<{ table: unknown; values: any; where: any }> = [];
  const reads: Array<{ table: unknown; where: any; locked: boolean; order: unknown[] }> = [];
  const db: any = {
    execute: vi.fn(async () => [[{ tableCount: options.tableCount ?? 4 }]]),
    select: vi.fn(() => {
      const query = { table: null as unknown, where: null as any, locked: false, order: [] as unknown[] };
      reads.push(query);
      const rows = () => query.table === schema.inventoryItems ? [item] : query.table === schema.inventoryWarehouseStock ? stock : query.table === schema.warehouseLots ? lots : options.locations ?? [{ id: 5, isArchived: false }, { id: 6, isArchived: false }];
      const builder: any = {
        from: (table: unknown) => { query.table = table; return builder; },
        where: (where: unknown) => { query.where = where; return builder; },
        limit: () => builder,
        orderBy: (...order: unknown[]) => { query.order = order; return builder; },
        for: () => { query.locked = true; return Promise.resolve(rows()); },
        then: (resolve: (value: any[]) => unknown) => Promise.resolve(rows()).then(resolve),
      };
      return builder;
    }),
    insert: vi.fn((table: unknown) => ({ values: vi.fn(async (values: any) => {
      inserts.push({ table, values });
      if (table === schema.inventoryWarehouseStock) stock.push({ id: 99, ...values });
      return [{ insertId: inserts.length + 100 }];
    }) })),
    update: vi.fn((table: unknown) => ({ set: (values: any) => ({ where: async (where: any) => { updates.push({ table, values, where }); if (table === schema.inventoryItems) item.quantity = values.quantity; return [{}]; } }) })),
  };
  return { tx: db as DatabaseConnection, db, item, stock, lots, inserts, updates, reads };
}
function stockRow(id: number, location: number, quantity: string) { return { id, warehouseLocationId: location, quantity }; }

describe("Core-Mengenvertrag: exakte Decimalgrenzen", () => {
  it.each([0, 1, 1.001, "9999999.999", "0001.010"])("akzeptiert %s ohne Rundung", value => {
    expect(quantityToMilli(milliToQuantity(quantityToMilli(value)))).toBe(quantityToMilli(value));
  });
  it.each([-1, NaN, Infinity, "1.0001", "10000000", "1e3", "", " 1", "0.1234"])("lehnt %s ab", value => {
    expect(() => quantityToMilli(value)).toThrow();
  });
  it("erhält Vorzeichen nur für explizite Deltas", () => {
    expect(quantityToMilli("-0.125", true)).toBe(-125);
    expect(milliToQuantity(-125)).toBe("-0.125");
  });
});

describe("Core-Mengenvertrag: Altbestand und atomare Deltas", () => {
  it("bekannter Altbestand 10 plus erster Lagerzugang 3 bleibt 13", async () => {
    const m = mockDb({ locations: [{ id: 5, isArchived: false }] });
    const baseline = await ensureWarehouseItemBaseline(m.tx, { ...identity, baselineLocationId: 5 });
    expect(baseline.quantity).toBe("10.000");
    expect(baseline.initialized).toBe(true);
    const next = await applyWarehouseQuantityDeltas(m.tx, { ...identity, deltas: [{ warehouseLocationId: 5, delta: 3 }] });
    expect(next.quantity).toBe("13.000");
    expect(m.item.quantity).toBe("13.000");
    expect(m.inserts.find(row => row.table === schema.inventoryStockMovements)?.values.quantity).toBe("10.000");
  });
  it("unbekannt ist kein Nullbestand; bekannte Menge darf nicht durch Initialinput ersetzt werden", async () => {
    const m = mockDb({ quantity: null, locations: [{ id: 5, isArchived: false }] });
    await expect(ensureWarehouseItemBaseline(m.tx, { ...identity, baselineLocationId: 5 })).rejects.toThrow("Unbekannten");
    expect(m.inserts).toHaveLength(0);
    const known = mockDb({ locations: [{ id: 5, isArchived: false }] });
    await expect(ensureWarehouseItemBaseline(known.tx, { ...identity, baselineLocationId: 5, initialQuantity: 0 })).rejects.toThrow("Altbestand");
    expect(known.inserts).toHaveLength(0);
    const confirmed = await ensureWarehouseItemBaseline(m.tx, { ...identity, baselineLocationId: 5, initialQuantity: 0 });
    expect(confirmed.quantity).toBe("0.000");
  });
  it("bestehende Baseline wird nicht doppelt initialisiert", async () => {
    const m = mockDb({ stock: [stockRow(8, 5, "10.000")], locations: [{ id: 5, isArchived: false }] });
    expect((await ensureWarehouseItemBaseline(m.tx, { ...identity, baselineLocationId: 5 })).initialized).toBe(false);
    expect(m.inserts).toHaveLength(0);
  });
  it("Transfer ändert Gesamtmenge nicht und hält deterministische Sperren/Tenantbindung", async () => {
    const m = mockDb({ stock: [stockRow(8, 5, "10.000")] });
    const next = await applyWarehouseQuantityDeltas(m.tx, { ...identity, deltas: [{ warehouseLocationId: 6, delta: "2.125" }, { warehouseLocationId: 5, delta: "-2.125" }] });
    expect(next.quantity).toBe("10.000");
    expect(next.locations).toEqual([{ warehouseLocationId: 5, quantity: "7.875" }, { warehouseLocationId: 6, quantity: "2.125" }]);
    expect(m.reads.map(read => read.table)).toEqual([schema.inventoryItems, schema.warehouseLocations, schema.inventoryWarehouseStock, schema.warehouseLots]);
    for (const read of m.reads) {
      expect(read.locked).toBe(true);
      const query = dialect.sqlToQuery(read.where);
      expect(query.sql).toContain("householdId");
      expect(query.params).toContain(1);
    }
    expect(m.updates[0].table).toBe(schema.inventoryWarehouseStock);
  });
  it("verhindert negativen Bestand/Überlauf und fehlende oder fremde Orte vor Writes", async () => {
    const m = mockDb({ stock: [stockRow(8, 5, "10.000")], locations: [{ id: 5, isArchived: false }] });
    await expect(applyWarehouseQuantityDeltas(m.tx, { ...identity, deltas: [{ warehouseLocationId: 5, delta: -11 }] })).rejects.toThrow("negativ");
    expect(m.updates).toHaveLength(0);
    await expect(applyWarehouseQuantityDeltas(m.tx, { ...identity, deltas: [{ warehouseLocationId: 5, delta: "9999999.999" }] })).rejects.toThrow();
    expect(m.updates).toHaveLength(0);
    const foreign = mockDb({ stock: [stockRow(8, 5, "10.000")], locations: [] });
    await expect(applyWarehouseQuantityDeltas(foreign.tx, { ...identity, deltas: [{ warehouseLocationId: 5, delta: 1 }] })).rejects.toThrow("Lagerort");
    expect(foreign.updates).toHaveLength(0);
  });
  it("Charge muss zur nächsten Ortsmenge passen; keine zweite Aggregatroutine", async () => {
    const m = mockDb({ stock: [stockRow(8, 5, "10.000")], lots: [{ id: 7, warehouseLocationId: 5, quantity: "9.000" }], locations: [{ id: 5, isArchived: false }] });
    await expect(applyWarehouseQuantityDeltas(m.tx, { ...identity, deltas: [{ warehouseLocationId: 5, delta: -2 }] })).rejects.toThrow("Chargenledger");
    expect(m.updates).toHaveLength(0);
  });
});

describe("Core-Mengenvertrag: normale Menge bleibt ohne Beta erreichbar", () => {
  it("unapplied Lagertabellen: nur normalen Bestand schreiben, keine Lagerdaten lesen/initialisieren", async () => {
    const m = mockDb({ tableCount: 0 });
    expect(await reconcileRegularInventoryQuantity(m.tx, { ...identity, quantity: 7 })).toMatchObject({ quantity: "7.000", locations: [], corrections: [] });
    expect(m.reads.map(row => row.table)).toEqual([schema.inventoryItems]);
    expect(m.inserts).toHaveLength(0);
  });
  it("vorhandenes Schema aber regulärer Artikel: keine automatische Initialisierung", async () => {
    const m = mockDb();
    expect(await reconcileRegularInventoryQuantity(m.tx, { ...identity, quantity: null })).toMatchObject({ quantity: null, locations: [] });
    expect(m.inserts).toHaveLength(0);
  });
  it("teilweise Schema-Verfügbarkeit bleibt konsistent geschlossen statt stillem Lost Update", async () => {
    const m = mockDb({ tableCount: 2 });
    await expect(reconcileRegularInventoryQuantity(m.tx, { ...identity, quantity: 7 })).rejects.toThrow("teilweise");
    expect(m.updates).toHaveLength(0);
  });
  it("AUS-Absolutedit reduziert unzugeordneten Bestand zuerst, dann Chargen transparent ohne Löschung", async () => {
    const m = mockDb({ stock: [stockRow(8, 5, "10.000")], lots: [{ id: 7, warehouseLocationId: 5, quantity: "8.000" }] });
    const next = await reconcileRegularInventoryQuantity(m.tx, { ...identity, quantity: 6 });
    expect(next.quantity).toBe("6.000");
    expect(next.locations[0].quantity).toBe("6.000");
    expect(next.corrections[0]).toMatchObject({ warehouseLocationId: 5, delta: "-4.000", lots: [{ lotId: 7, delta: "-2.000" }] });
    expect(m.updates.find(row => row.table === schema.warehouseLots)?.values.quantity).toBe("6.000");
    expect(m.inserts.find(row => row.table === schema.warehouseLotMovements)?.values.quantityDelta).toBe("-2.000");
    expect(m.inserts.find(row => row.table === schema.activityHistory)?.values.metadata.corrections).toEqual(next.corrections);
    expect(m.db.delete).toBeUndefined();
  });
  it("AUS-Erhöhung macht transparente unzugeordnete Mehrmenge; keine erfundene Charge", async () => {
    const m = mockDb({ stock: [stockRow(8, 5, "10.000")], lots: [{ id: 7, warehouseLocationId: 5, quantity: "8.000" }] });
    expect((await reconcileRegularInventoryQuantity(m.tx, { ...identity, quantity: 13 })).corrections[0].delta).toBe("3.000");
    expect(m.updates.filter(row => row.table === schema.warehouseLots)).toHaveLength(0);
  });
  it("Auditfehler lässt sich durch den aufrufenden gemeinsamen tx vollständig zurückrollen", async () => {
    const m = mockDb({ stock: [stockRow(8, 5, "10.000")] });
    const original = m.db.insert;
    m.db.insert = (table: unknown) => table === schema.activityHistory ? { values: async () => { throw new Error("Auditfehler"); } } : original(table);
    const committed: unknown[] = [];
    const staged = m.updates;
    async function transaction() {
      try { const next = await reconcileRegularInventoryQuantity(m.tx, { ...identity, quantity: 7 }); committed.push(...staged); return next; }
      catch (error) { staged.length = 0; m.inserts.length = 0; throw error; }
    }
    await expect(transaction()).rejects.toThrow("Auditfehler");
    expect(committed).toHaveLength(0);
    expect(staged).toHaveLength(0);
  });
});
