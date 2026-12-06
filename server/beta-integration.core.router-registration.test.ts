import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { getTableName } from "drizzle-orm";
import { appRouter } from "./routers";
import { balanceRouter } from "./routers/balance";
import { gardenRouter } from "./routers/garden";
import { warehouseRouter } from "./routers/warehouse";
import { warehouseAdvancedRouter } from "./routers/warehouseAdvanced";

const state = vi.hoisted(() => ({ beta: false, betaFailure: false, member: { id: 3, householdId: 12, userId: 1, isActive: true }, tables: [] as string[], betaReads: vi.fn(), writes: vi.fn(), inventoryReads: vi.fn(async (_id: number) => [{ id: 9, name: "Synthetic item" }]), storage: vi.fn(() => { throw new Error("Real storage forbidden"); }) }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: vi.fn(() => { throw new Error("Real connection forbidden"); }) }));
vi.mock("./storage", () => ({ storagePut: state.storage, storageGet: state.storage, storageDelete: state.storage }));
vi.mock("./db", async importOriginal => {
  const original = await importOriginal<typeof import("./db")>();
  const database: any = { select: () => {
    let tableName = "";
    const query: any = { from: (table: any) => { tableName = getTableName(table); state.tables.push(tableName); return query; }, where: () => query, limit: () => query, orderBy: () => query, for: () => query, then: (resolve: any, reject: any) => Promise.resolve(tableName === "household_members" ? [state.member] : []).then(resolve, reject) };
    return query;
  }, insert: state.writes, update: state.writes, delete: state.writes, execute: state.writes, transaction: state.writes };
  return { ...original, getDb: async () => database, getUserBetaEnabled: async (id: number) => { state.betaReads(id); if (state.betaFailure) throw new Error("Preference unavailable"); return state.beta; }, getInventoryItems: state.inventoryReads, getHouseholdMemberById: async () => state.member };
});

function caller(userId: number | null = 1, admin = false) {
  return appRouter.createCaller({ user: userId === null ? null : { id: userId, name: "Synthetic user", role: admin ? "admin" : "user" } } as TrpcContext);
}
const inputs = { householdId: 12, memberId: 3 };
const featureCalls = [
  { name: "warehouse", call: (c: ReturnType<typeof caller>) => c.warehouse.listLocations(inputs) },
  { name: "warehouseAdvanced", call: (c: ReturnType<typeof caller>) => c.warehouseAdvanced.getDashboardInsights(inputs) },
  { name: "garden", call: (c: ReturnType<typeof caller>) => c.garden.overview(inputs) },
];

beforeEach(() => { Object.assign(state, { beta: false, betaFailure: false, member: { id: 3, householdId: 12, userId: 1, isActive: true }, tables: [] }); state.betaReads.mockClear(); state.writes.mockClear(); state.storage.mockClear(); state.inventoryReads.mockClear(); });

describe("Core: tatsächliche additive AppRouteranschlüsse", () => {
  it("enthält alle bestehenden Schlüssel sowie exakt die drei neuen Module", () => {
    expect(Object.keys(appRouter._def.record).sort()).toEqual(["system", "auth", "userAuth", "userProfile", "householdManagement", "storage", "household", "shopping", "tasks", "upload", "projects", "planProjects", "notifications", "activities", "inventory", "inventoryAvailability", "borrow", "calendar", "taskOccurrenceItems", "neighborhood", "planTemplates", "planBag", "demo", "units", "balance", "admin", "warehouse", "warehouseAdvanced", "garden"].sort());
    expect(appRouter._def.procedures["balance.list"]).toBe(balanceRouter._def.procedures.list);
    expect(balanceRouter._def.procedures.settlements).toBeDefined();
    expect(appRouter._def.procedures["balance.settlements"]).toBe(balanceRouter._def.procedures.settlements);
    expect(appRouter._def.procedures["warehouse.listLocations"]).toBe(warehouseRouter._def.procedures.listLocations);
    expect(appRouter._def.procedures["warehouseAdvanced.getDashboardInsights"]).toBe(warehouseAdvancedRouter._def.procedures.getDashboardInsights);
    expect(appRouter._def.procedures["garden.overview"]).toBe(gardenRouter._def.procedures.overview);
  });
  it.each(featureCalls)("$name bleibt für nicht angemeldete Personen gesperrt", async ({ call }) => {
    await expect(call(caller(null))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(state.tables).toEqual([]); expect(state.betaReads).not.toHaveBeenCalled();
  });
  it.each(featureCalls)("$name bleibt bei AUS auch für Admin ohne Featurezugriff gesperrt", async ({ call }) => {
    await expect(call(caller(1, true))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state.tables).toEqual([]); expect(state.writes).not.toHaveBeenCalled(); expect(state.storage).not.toHaveBeenCalled();
  });
  it.each(featureCalls)("$name bleibt bei fehlerhafter Präferenz fail-closed", async ({ call }) => {
    state.betaFailure = true;
    await expect(call(caller())).rejects.toThrow("Preference unavailable");
    expect(state.tables).toEqual([]); expect(state.writes).not.toHaveBeenCalled();
  });
  it.each(featureCalls)("$name prüft nach EIN aktive eigene statt fremder Mitgliedschaft", async ({ call }) => {
    state.beta = true; state.member.userId = 2;
    await expect(call(caller())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state.tables).toEqual(["household_members"]); expect(state.writes).not.toHaveBeenCalled();
  });
  it("reguläres Inventar und vorhandene Bilanz bleiben ohne Beta lesbar", async () => {
    const c = caller();
    expect(await c.inventory.list({ householdId: 12 })).toEqual([{ id: 9, name: "Synthetic item" }]);
    expect(await c.balance.list(inputs)).toEqual([]);
    expect(state.betaReads).not.toHaveBeenCalled(); expect(state.writes).not.toHaveBeenCalled();
    expect(state.tables).toEqual(["balance_entries"]);
  });
});
