import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { getTransactionConnection } from "../dbTransactionContext";
const state = vi.hoisted(() => ({ beta: true as boolean | undefined, database: true, userExists: true, failLock: false,
  member: { id: 3, userId: 1, householdId: 12, isActive: true } as any,
  tables: [] as string[], wheres: [] as any[], writes: [] as any[], guards: [] as any[], rows: {} as Record<string, any[]>, rolledBack: false, logs: [] as any[] }));
const storagePut = vi.hoisted(() => vi.fn(async () => ({ url: "mock://photo" })));
function builder() {
  let table = "";
  const result: any = {
    from: (t: any) => { table = getTableName(t); state.tables.push(table); return result; },
    where: (w: any) => { state.wheres.push({ table, ...new MySqlDialect().sqlToQuery(w) }); return result; },
    orderBy: () => result, limit: () => result, for: () => result, innerJoin: () => result, leftJoin: () => result, groupBy: () => result,
    then: (resolve: any, reject: any) => Promise.resolve(table === "household_members" ? [state.member] : table === "households" ? [{ id: 12 }] : (state.rows[table] ?? []).map(row => ({ ...row }))).then(resolve, reject),
  }; return result;
}
let txTail = Promise.resolve();
const db: any = {
  select: builder,
  insert: (table: any) => ({ values: async (v: any) => { state.writes.push({ table: getTableName(table), values: v });
    const id = 100 + state.writes.length;
    (state.rows[getTableName(table)] ??= []).push({ id, ...v }); return [{ insertId: id }]; } }),
  update: (table: any) => ({ set: (v: any) => ({ where: async (w: any) => { state.writes.push({ table: getTableName(table), values: v }); state.wheres.push(new MySqlDialect().sqlToQuery(w)); } }) }),
  delete: (table: any) => ({ where: async () => state.writes.push({ deleted: getTableName(table) }) }),
  transaction: async (work: any) => {
    const prior = txTail; let release!: () => void; txTail = new Promise<void>(resolve => release = resolve); await prior;
    const writes = state.writes.length;
    try { return await work(db); } catch (e) { state.rolledBack = true; state.writes.splice(writes); throw e; } finally { release(); }
  },
};
vi.mock("../db", () => ({ getDb: async () => state.database ? getTransactionConnection() ?? db : null,
  getUserBetaEnabled: async (_id: number, options: any) => { state.guards.push({ id: _id, ...options, tx: !!getTransactionConnection() }); return state.database && state.userExists && state.beta === true && !(state.failLock && options?.forUpdate); },
  getHouseholdById: async () => ({ language: "de" }), createActivityLog: async (log: any) => { state.logs.push(log); } }));
vi.mock("../storage", () => ({ storagePut }));
import { gardenRouter } from "./garden";
const common = { householdId: 12, memberId: 3 };
const cases: Array<[string, Record<string, unknown>]> = [
  ["overview", {}], ["listBeds", {}], ["listPlants", {}], ["seasonalPlan", {}], ["getPlantProfile", { plantId: 8 }], ["bedPlan", { bedId: 7 }],
  ["createBed", { name: "Synthetic bed", bedType: "ground" }], ["updateBed", { bedId: 7, isArchived: true }], ["seedStarterPlants", {}], ["syncReferenceCompanionRules", {}],
  ["createPlant", { name: "Synthetic plant" }], ["updatePlant", { plantId: 8, name: "Synthetic edit" }],
  ["uploadPlantPhoto", { plantId: 8, mimeType: "image/png", imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==" }],
  ["removePlantPhoto", { plantId: 8 }], ["addPlanting", { bedId: 7, plantId: 8 }], ["updatePlanting", { plantingId: 9, positionX: 10 }],
  ["updatePlantingIdentity", { plantingId: 9, plantId: 8, displayName: null }], ["deletePlanting", { plantingId: 9 }], ["updatePlantingStatus", { plantingId: 9, status: "planted" }],
  ["upsertCompanionRule", { sourcePlantId: 8, targetPlantId: 10, relation: "beneficial" }], ["deleteCompanionRule", { ruleId: 11 }],
  ["addCareTask", { taskType: "observe", title: "Synthetic care" }], ["completeCareTask", { taskId: 13, isCompleted: true }],
];
function caller(user: any = { id: 1, role: "user" }, isDemoUser = false) { return gardenRouter.createCaller({ user, isDemoUser } as never) as any; }
beforeEach(() => { Object.assign(state, { beta: true, database: true, userExists: true, failLock: false, member: { id: 3, userId: 1, householdId: 12, isActive: true }, tables: [], wheres: [], writes: [], guards: [], rows: {}, rolledBack: false, logs: [] }); storagePut.mockClear(); });
const denied = ["unauthenticated", "off", "unknown", "missingUser", "database", "foreignMember", "foreignHousehold", "inactive", "unbound", "synthetic", "adminOff", "demo"];
describe("All Garden APIs fail closed before feature side effects", () => {
  for (const [name, input] of cases) it.each(denied)(`${name}: %s`, async reason => {
    let user: any = { id: 1, role: "user" };
    if (reason === "unauthenticated") user = null;
    if (["off", "adminOff"].includes(reason)) state.beta = false;
    if (reason === "unknown") state.beta = undefined;
    if (reason === "missingUser") state.userExists = false;
    if (reason === "database") state.database = false;
    if (reason === "foreignMember") state.member.id = 4;
    if (reason === "foreignHousehold") state.member.householdId = 99;
    if (reason === "inactive") state.member.isActive = false;
    if (reason === "unbound") state.member.userId = null;
    if (reason === "synthetic") user.id = 0;
    if (reason === "adminOff") user.role = "admin";
    await expect(caller(user, reason === "demo")[name]({ ...common, ...input })).rejects.toBeDefined();
    expect(state.tables.filter(t => t.startsWith("garden_"))).toEqual([]);
    expect(state.writes).toEqual([]); expect(state.logs).toEqual([]); expect(storagePut).not.toHaveBeenCalled();
  });
  for (const [name, input] of cases.slice(6)) it(`${name}: revocation at locked tx check blocks writes`, async () => {
    state.failLock = true;
    await expect(caller()[name]({ ...common, ...input })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state.guards).toEqual(expect.arrayContaining([expect.objectContaining({ forUpdate: true, tx: true })]));
    expect(state.writes).toEqual([]); expect(storagePut).not.toHaveBeenCalled(); expect(state.rolledBack).toBe(true);
  });
  it("binds SQL member predicate to real user and own active household", async () => {
    await caller().listPlants(common);
    const where = state.wheres.find(w => w.table === "household_members");
    for (const key of ["userId", "householdId", "isActive", "id"]) expect(where.sql).toContain(key);
    expect(where.params).toEqual([12, 1, true, 3]);
  });
  it("two people in one household retain independent Beta", async () => {
    await caller().listPlants(common);
    state.beta = false; state.tables = [];
    await expect(caller({ id: 2 }) .listPlants(common)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state.tables).toEqual([]);
  });
  it("rejects care planting/bed mismatch before insert", async () => {
    state.rows.garden_plantings = [{ id: 9, householdId: 12, gardenBedId: 17, gardenPlantId: 8 }];
    await expect(caller().addCareTask({ ...common, plantingId: 9, bedId: 7, title: "Synthetic", taskType: "water" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(state.writes).toEqual([]);
  });
  it("rejects multi-level parent cycles before update", async () => {
    state.rows.garden_plants = [{ id: 8, parentPlantId: 10, householdId: 12, name: "Synthetic" }];
    await expect(caller().updatePlant({ ...common, plantId: 10, parentPlantId: 8 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(state.writes).toEqual([]);
  });
  it("scopes bed-plan join and every planting query to household", async () => {
    state.rows.garden_beds = [{ id: 7, householdId: 12 }];
    await caller().bedPlan({ ...common, bedId: 7 });
    const where = state.wheres.find(w => w.table === "garden_plantings");
    expect(where.sql).toContain("householdId"); expect(where.params).toEqual([7, 12]);
  });
  it("server admits only eight rotation steps", async () => {
    await expect(caller().updatePlanting({ ...common, plantingId: 9, rotationDegrees: 46 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(state.writes).toEqual([]);
  });
  it("invalid photo payload never reaches storage", async () => {
    state.rows.garden_plants = [{ id: 8, householdId: 12, name: "Synthetic" }];
    await expect(caller().uploadPlantPhoto({ ...common, plantId: 8, mimeType: "image/jpeg", imageData: "data:image/jpeg;base64,aGVsbG8=" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(storagePut).not.toHaveBeenCalled();
  });

  it("seed is idempotent under repeated and concurrent calls without overwriting custom profile/rule", async () => {
    state.rows.garden_plants = [{ id: 8, householdId: 12, name: "Tomate", careNotes: "User-owned unchanged" }];
    state.rows.garden_companion_rules = [{ id: 9, householdId: 12, sourcePlantId: 8, targetPlantId: 10, relation: "avoid", note: "User rule unchanged" }];
    // This query builder simulates row-lock serialization: second transaction sees first committed inserts.
    const result = await Promise.all([caller().seedStarterPlants(common), caller().seedStarterPlants(common)]);
    expect(result[0].created).toBeGreaterThan(0); expect(result[1].created).toBe(0);
    const count = state.writes.length; await caller().seedStarterPlants(common); expect(state.writes).toHaveLength(count);
    expect(state.rows.garden_plants[0].careNotes).toBe("User-owned unchanged");
    expect(state.rows.garden_companion_rules[0].note).toBe("User rule unchanged");
    expect(state.wheres.some(w => w.table === "households")).toBe(true);
  });
  it("sync never overwrites existing edited directed rule and repeat creates nothing", async () => {
    state.rows.garden_plants = [{ id: 8, name: "Tomate" }, { id: 10, name: "Salat" }];
    state.rows.garden_companion_rules = [{ id: 9, sourcePlantId: 8, targetPlantId: 10, relation: "avoid", note: "User note" }];
    expect(await caller().syncReferenceCompanionRules(common)).toEqual({ created: 0 });
    expect(state.writes).toEqual([]); expect(state.rows.garden_companion_rules[0].note).toBe("User note");
  });
});
