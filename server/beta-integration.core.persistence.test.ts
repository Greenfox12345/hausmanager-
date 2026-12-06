import { describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/mysql2";
import { getTableConfig, MySqlDialect } from "drizzle-orm/mysql-core";
import * as schema from "../drizzle/schema";
import { getDb, getUserBetaEnabled, getUserById, legacyUserColumns, getMemberStatistics, upsertUser, betaActivityVisibilityCondition } from "./db";
import { runWithTransactionConnection, type DatabaseConnection } from "./dbTransactionContext";

vi.mock("drizzle-orm/mysql2", () => ({ drizzle: vi.fn(() => { throw new Error("Echte DB verboten"); }) }));
const dialect = new MySqlDialect();
function inTx<T>(mock: unknown, work: () => Promise<T>) {
  return runWithTransactionConnection(mock as DatabaseConnection, work, []);
}
function selectMock(rows: unknown[]) {
  const builder: any = {
    from: vi.fn(() => builder), where: vi.fn(() => builder), limit: vi.fn(() => builder),
    for: vi.fn(() => Promise.resolve(rows)), then: (resolve: (value: unknown[]) => unknown) => Promise.resolve(rows).then(resolve),
  };
  return { select: vi.fn(() => builder), builder };
}

describe("Core: persönliches Beta und kompatible normale Benutzerleser", () => {
  it("verbindet datenbankfreie Tests nie mit DATABASE_URL", async () => {
    expect(await getDb()).toBeNull();
    expect(drizzle).not.toHaveBeenCalled();
  });
  it("behält vorhandene AsyncLocalStorage-Verbindung und schachtelt helper darin", async () => {
    const tx = selectMock([{ id: 7 }]);
    await inTx(tx, async () => {
      expect(await getDb()).toBe(tx);
      await getUserById(7);
      expect(tx.select).toHaveBeenCalledWith(legacyUserColumns);
      expect(Object.keys(tx.select.mock.calls[0][0])).not.toContain("betaEnabled");
    });
    expect(drizzle).not.toHaveBeenCalled();
    expect(await getDb()).toBeNull();
  });
  it.each([[[]], [[{ betaEnabled: false }]], [[{ betaEnabled: null }]], [[{ betaEnabled: undefined }]], [[{ betaEnabled: 1 }]], [[{ betaEnabled: "true" }]]])("fehlend/unechtes true bleibt aus: %j", async rows => {
    expect(await inTx(selectMock(rows), () => getUserBetaEnabled(7))).toBe(false);
  });
  it("liest frisch scalar und fordert auf Wunsch FOR UPDATE an", async () => {
    const tx = selectMock([{ betaEnabled: true }]);
    expect(await inTx(tx, () => getUserBetaEnabled(7, { forUpdate: true }))).toBe(true);
    expect(tx.select).toHaveBeenCalledWith({ betaEnabled: schema.users.betaEnabled });
    expect(tx.builder.for).toHaveBeenCalledWith("update");
    const query = dialect.sqlToQuery(tx.builder.where.mock.calls[0][0]);
    expect(query.sql).toContain("`users`.`id` = ?");
    expect(query.params).toEqual([7]);
    const second = selectMock([{ betaEnabled: false }]);
    expect(await inTx(second, () => getUserBetaEnabled(7))).toBe(false);
  });
  it.each([0, -1, NaN, Infinity, 1.5])("synthetische/ungültige Identität %s bleibt aus ohne Lesen", async id => {
    const tx = selectMock([{ betaEnabled: true }]);
    expect(await inTx(tx, () => getUserBetaEnabled(id))).toBe(false);
    expect(tx.select).not.toHaveBeenCalled();
  });
  it("Persistenzfehler wird nicht als erfolgreiche Freigabe ersetzt", async () => {
    const failure = new Error("Spalte fehlt");
    await expect(inTx({ select: () => { throw failure; } }, () => getUserBetaEnabled(7))).rejects.toBe(failure);
  });
  it("OAuth-upsert nennt nur vorhandene Spalten und setzt persönliche Beta niemals zurück", async () => {
    const execute = vi.fn(async (_query: any) => [{}]);
    await inTx({ execute }, () => upsertUser({ openId: "oauth", name: "Alex", betaEnabled: true }));
    const query = dialect.sqlToQuery(execute.mock.calls[0][0]);
    expect(query.sql).toContain("INSERT INTO users");
    expect(query.sql).toContain("ON DUPLICATE KEY UPDATE");
    expect(query.sql).not.toContain("betaEnabled");
    expect(query.params).toContain("Alex");
  });
});

describe("Core: Statistikleser", () => {
  it("SQL-Sichtbarkeitsprädikat filtert neue Zusätze, nicht normale Inventar-/Bilanzereignisse", () => {
    const blocked = dialect.sqlToQuery(betaActivityVisibilityCondition(false));
    expect(blocked.sql).toContain("LEFT(`activity_history`.`action`, 10) = 'warehouse_'");
    expect(blocked.sql).toContain("betaIntegration.feature");
    expect(blocked.sql).toContain("COALESCE");
    expect(blocked.params).toContain("stock_lot");
    expect(blocked.params).toContain("planting");
    expect(blocked.sql).not.toContain("betaEnabled");
    expect(dialect.sqlToQuery(betaActivityVisibilityCondition(true)).sql).toBe("1 = 1");
  });

  it("filtert jeden Datensatz nach Haushalt und zählt nur derzeit erledigte Aufgaben", async () => {
    const queries: Array<{ table: unknown; where: any; order: unknown[] }> = [];
    const select = vi.fn(() => {
      const q: any = { table: null, where: null, order: [] };
      queries.push(q);
      const b: any = { from: (table: unknown) => { q.table = table; return b; }, where: (where: unknown) => { q.where = where; return b; }, orderBy: (...order: unknown[]) => { q.order = order; return b; }, then: (resolve: (rows: unknown[]) => unknown) => Promise.resolve(q.table === schema.householdMembers ? [{ id: 1, memberName: "Alex", photoUrl: null }] : q.table === schema.tasks ? [{ completedBy: 1 }] : [{ memberId: null, createdAt: new Date() }]).then(resolve) };
      return b;
    });
    expect(await inTx({ select }, () => getMemberStatistics(4))).toEqual([{ memberId: 1, memberName: "Alex", photoUrl: null, completedTaskCount: 1, activityCount: 0, lastActivityAt: null }]);
    expect(queries).toHaveLength(3);
    for (const query of queries) {
      const sql = dialect.sqlToQuery(query.where);
      expect(sql.sql).toContain("householdId");
      expect(sql.params[0]).toBe(4);
    }
    const taskQuery = dialect.sqlToQuery(queries[1].where);
    expect(taskQuery.sql).toContain("isCompleted");
    expect(taskQuery.params[1]).toBe(true);
    expect(queries[2].order).toHaveLength(1);
  });
});

describe("Core: additives Schema ohne Zielrückschritte", () => {
  const newTables = [schema.gardenBeds, schema.gardenPlants, schema.gardenPlantings, schema.gardenCompanionRules, schema.gardenCareTasks, schema.gardenSeasonalCareRules, schema.warehouseLocations, schema.inventoryItemBarcodes, schema.inventoryWarehouseStock, schema.inventoryStockMovements, schema.warehouseSuppliers, schema.warehouseSupplierItems, schema.warehouseSupplierPrices, schema.warehouseLots, schema.warehouseLotMovements, schema.warehouseInventorySessions, schema.warehouseInventoryEntries, schema.warehouseMemberPermissions];
  it("enthält genau 18 neue Tabellen mit sämtlichen kurzen FK-Namen", () => {
    expect(new Set(newTables.map(table => getTableConfig(table).name)).size).toBe(18);
    for (const table of newTables) for (const fk of getTableConfig(table).foreignKeys) expect(fk.getName().length).toBeLessThanOrEqual(64);
  });
  it("Beta und Lagerrolle sind strikt AUS/viewer; alle drei Flächenarten bleiben", () => {
    expect(schema.users.betaEnabled.default).toBe(false);
    expect(schema.users.betaEnabled.notNull).toBe(true);
    expect(schema.warehouseMemberPermissions.role.default).toBe("viewer");
    expect(schema.gardenPlantings.footprintKind.enumValues).toEqual(["plant", "area", "field"]);
    expect(schema.gardenPlantings.footprintAreaCm2.name).toBe("footprintAreaCm2");
    expect(schema.gardenPlants.minimumAreaCm2.name).toBe("minimumAreaCm2");
    expect(getTableConfig(schema.inventoryStockMovements).indexes.some(index => index.config.name === "stock_movement_reversal_of_unique" && index.config.unique)).toBe(true);
  });
  it("erhält Belege/Bilanz/Ausgleiche/Proposal/Datumstermin- und Detailsdefinitionen", () => {
    expect(schema.balanceEntries.photoUrls).toBeDefined();
    expect(schema.balanceEntries.sourceActivityId).toBeDefined();
    expect(schema.balanceSettlements.requestId.isUnique).toBe(true);
    expect(schema.balanceSettlements.occurredAt.getSQLType()).toBe("datetime(3)");
    expect(schema.taskChangeProposals.payload).toBeDefined();
    expect(schema.taskVariableInputs.value).toBeDefined();
    expect(schema.taskRotationOccurrenceNotes.occurrenceDate).toBeDefined();
    expect(schema.planInstanceShoppingItems.details.name).toBe("notes");
    expect(schema.shoppingItems.details.getSQLType()).toBe("mediumtext");
    expect(schema.inventoryItems.details.getSQLType()).toBe("mediumtext");
  });
  it("JSON-array-defaults sind Runtime-defaults ohne SQL-array-default", () => {
    for (const column of [schema.shoppingItems.photoUrls, schema.inventoryItems.photoUrls, schema.planTemplates.tags]) {
      expect(column.default).toBeUndefined();
      expect(column.defaultFn?.()).toEqual([]);
    }
  });
});
