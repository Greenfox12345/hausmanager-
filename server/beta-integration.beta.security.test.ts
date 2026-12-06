import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { users, householdMembers, activityHistory } from "../drizzle/schema";
import { getDb, legacyUserColumns } from "./db";
import { runWithTransactionConnection, type DatabaseConnection } from "./dbTransactionContext";
import { requirePersonalBeta, requireOwnActiveMember, requireBetaMember } from "./betaAccess";
import { userProfileRouter } from "./routers/userProfile";
import { userAuthRouter } from "./routers/userAuth";
import { authRouter } from "./routers/auth";
import type { TrpcContext } from "./_core/context";

vi.mock("drizzle-orm/mysql2", () => ({ drizzle: vi.fn(() => { throw new Error("Real DB forbidden"); }) }));
vi.mock("./storage", () => ({ storagePut: vi.fn(async () => ({ key: "mock", url: "/mock/photo.jpg" })) }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "mock-hash"), compare: vi.fn(async () => true) } }));
vi.mock("./db", async importOriginal => ({ ...await importOriginal<typeof import("./db")>(),
  getMemberStatistics: vi.fn(async () => [{ memberId: 3 }]),
  getHouseholdMembers: vi.fn(async () => [{ id: 3, memberName: "Mock" }]),
  getActivityHistory: vi.fn(async (_h: number, _l: number, _o: number, _t: unknown, beta: boolean) => ({ activities: [], total: beta ? 7 : 2 })),
}));
const dialect = new MySqlDialect();
function ctx(id: number | null = 7, role: "admin" | "user" = "user"): TrpcContext {
  return { req: { headers: {} } as any, res: {} as any,
    user: id === null ? null : { id, role, name: "Mock", email: "mock@example.invalid" } as any };
}
function inTx<T>(db: any, work: () => Promise<T>) { return runWithTransactionConnection(db as DatabaseConnection, work, []); }
function mockDb(options: { beta?: unknown; member?: any; betaError?: boolean; failMemberWrite?: boolean; missingUser?: boolean } = {}) {
  let state = { beta: options.beta ?? false, userPhoto: "/old", memberPhoto: "/old" };
  const queries: any[] = [];
  const writes: any[] = [];
  const locks: string[] = [];
  const member = options.member === undefined ? { id: 3, householdId: 4, userId: 7, isActive: true, memberName: "Mock" } : options.member;
  const db: any = {
    select: vi.fn((projection?: any) => {
      const q: any = { projection };
      queries.push(q);
      const result = () => {
        if (q.table === householdMembers) return member ? [member] : [];
        if (q.table === activityHistory) return [{ id: 9, householdId: 4, action: "updated", metadata: { betaDetails: { extra: true }, balance: { preserved: true } } }];
        if (projection?.betaEnabled) { if (options.betaError) throw new Error("missing beta column"); return [{ betaEnabled: state.beta }]; }
        if (options.missingUser) return [];
        return [{ id: 7, email: "mock@example.invalid", name: "Mock", profileImageUrl: state.userPhoto, passwordHash: "hash" }];
      };
      const b: any = { from: (table: any) => { q.table = table; return b; }, where: (where: any) => { q.where = where; return b; },
        limit: () => b, for: (mode: string) => { locks.push(q.table === users ? "user" : "member"); return Promise.resolve().then(result); },
        then: (resolve: any, reject: any) => Promise.resolve().then(result).then(resolve, reject) };
      return b;
    }),
    update: vi.fn((table: any) => {
      const write: any = { table }; writes.push(write);
      return { set: (value: any) => { write.value = value; return { where: async (predicate: any) => {
        write.where = predicate;
        if (table === householdMembers) { if (options.failMemberWrite) throw new Error("member write failed"); state.memberPhoto = value.photoUrl; }
        if (table === users && "profileImageUrl" in value) state.userPhoto = value.profileImageUrl;
        if (table === users && "betaEnabled" in value) state.beta = value.betaEnabled;
      } }; } };
    }),
    execute: vi.fn(async () => [{ insertId: 12 }]),
    transaction: vi.fn(async (work: any) => { const old = { ...state }; try { return await work(db); } catch (e) { state = old; throw e; } }),
    delete: vi.fn(() => { throw new Error("No deletes permitted"); }),
  };
  return { db, queries, writes, locks, state: () => state };
}
beforeEach(() => vi.clearAllMocks());

describe("Beta guards: authoritative fresh own identity", () => {
  it.each([null, 0, -1, NaN, 1.5])("rejects absent/synthetic identity %s without reading", async id => {
    const mock = mockDb({ beta: true });
    await expect(inTx(mock.db, () => requireBetaMember(ctx(id), { householdId: 4 }))).rejects.toMatchObject({ code: id === null ? "UNAUTHORIZED" : "FORBIDDEN" });
    expect(mock.db.select).not.toHaveBeenCalled();
  });
  it("rejects demo even with positive forged context ID", async () => {
    await expect(requirePersonalBeta({ ...ctx(), isDemoUser: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each([false, null, undefined, 1, "true"])("no admin or context flag bypass for %s", async beta => {
    const mock = mockDb({ beta }); const context = ctx(7, "admin"); context.user!.betaEnabled = true;
    await expect(inTx(mock.db, () => requireBetaMember(context, { householdId: 4 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.queries).toHaveLength(1);
  });
  it("storage/read error remains closed", async () => {
    const mock = mockDb({ betaError: true });
    await expect(inTx(mock.db, () => requireBetaMember(ctx(), { householdId: 4 }))).rejects.toThrow("missing beta column");
    expect(mock.queries).toHaveLength(1);
  });
  it("Beta-independent member proof permits OFF and requires every SQL predicate", async () => {
    const mock = mockDb();
    expect((await inTx(mock.db, () => requireOwnActiveMember(ctx(), { householdId: 4, memberId: 3 }))).id).toBe(3);
    const query = dialect.sqlToQuery(mock.queries[0].where);
    expect(query.sql).toContain("`household_members`.`userId` = ?");
    expect(query.sql).toContain("`household_members`.`isActive` = ?");
    expect(query.params).toEqual([4, 7, true, 3]);
    expect(mock.queries[0].projection).toBeUndefined();
  });
  it.each([
    { id: 5, householdId: 4, userId: 8, isActive: true },
    { id: 3, householdId: 5, userId: 7, isActive: true },
    { id: 3, householdId: 4, userId: null, isActive: true },
    { id: 3, householdId: 4, userId: 7, isActive: false },
    { id: 5, householdId: 4, userId: 7, isActive: true },
    null,
  ])("rejects invalid/fake member %j", async member => {
    const mock = mockDb({ beta: true, member });
    await expect(inTx(mock.db, () => requireBetaMember(ctx(), { householdId: 4, memberId: 3 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each([0, -1, 1.5, Infinity])("invalid household/member %s never reaches member DB", async id => {
    const mock = mockDb();
    await expect(inTx(mock.db, () => requireOwnActiveMember(ctx(), { householdId: id }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.queries).toHaveLength(0);
  });
  it("fresh personal read and deterministic user/member lock order", async () => {
    const mock = mockDb({ beta: true });
    await inTx(mock.db, async () => {
      expect(await getDb()).toBe(mock.db);
      await requireBetaMember(ctx(), { householdId: 4 }, { forUpdate: true });
      expect(mock.locks).toEqual(["user", "member"]);
      mock.state().beta = false;
      await expect(requireBetaMember(ctx(), { householdId: 4 }, { forUpdate: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
    expect(mock.writes).toHaveLength(0);
  });
});

describe("Own profile persistence and atomic Beta-independent photos", () => {
  it("unavailable Beta storage preserves normal profile with false availability", async () => {
    const mock = mockDb({ betaError: true });
    const profile = await inTx(mock.db, () => userProfileRouter.createCaller(ctx()).getProfile({ authGeneration: 42 }));
    expect(profile).toMatchObject({ id: 7, name: "Mock", betaEnabled: false, betaAvailable: false, authGeneration: 42 });
  });
  it.each([false, true])("sets only own preference %s and confirms canonical value", async betaEnabled => {
    const mock = mockDb({ beta: true });
    expect(await inTx(mock.db, () => userProfileRouter.createCaller(ctx()).setBetaEnabled({ betaEnabled }))).toEqual({ userId: 7, betaEnabled });
    expect(mock.writes).toHaveLength(1);
    expect(mock.writes[0].value).toEqual({ betaEnabled });
    expect(dialect.sqlToQuery(mock.writes[0].where).params).toEqual([7]);
    expect(mock.db.delete).not.toHaveBeenCalled();
    expect(mock.state().userPhoto).toBe("/old");
  });
  it("cannot target another user and never reports success on missing preference storage", async () => {
    const mock = mockDb({ betaError: true });
    await expect(inTx(mock.db, () => userProfileRouter.createCaller(ctx()).setBetaEnabled({ betaEnabled: true, userId: 8 } as any))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(inTx(mock.db, () => userProfileRouter.createCaller(ctx()).setBetaEnabled({ betaEnabled: true }))).rejects.toThrow("missing beta column");
    expect(mock.writes).toHaveLength(0);
  });
  it.each(["upload", "delete"])("%s synchronizes only own user/member rows even with Beta OFF", async action => {
    const mock = mockDb();
    await inTx(mock.db, () => action === "upload" ? userProfileRouter.createCaller(ctx()).uploadProfileImage({ imageData: "bW9jaw==", mimeType: "image/jpeg" }) : userProfileRouter.createCaller(ctx()).deleteProfileImage());
    expect(mock.writes).toHaveLength(2);
    expect(mock.state().userPhoto).toBe(mock.state().memberPhoto);
    expect(dialect.sqlToQuery(mock.writes[1].where).sql).toBe("`household_members`.`userId` = ?");
    expect(dialect.sqlToQuery(mock.writes[1].where).params).toEqual([7]);
    expect(mock.db.delete).not.toHaveBeenCalled();
  });
  it("second photo write failure rolls back both rows in the router transaction", async () => {
    const mock = mockDb({ failMemberWrite: true });
    // getDb is mocked to root here to exercise the actual router transaction, not nested ALS.
    const dbModule = await import("./db");
    const spy = vi.spyOn(dbModule, "getDb").mockResolvedValue(mock.db);
    try {
      await expect(userProfileRouter.createCaller(ctx()).deleteProfileImage()).rejects.toThrow("member write failed");
      expect(mock.db.transaction).toHaveBeenCalledOnce();
      expect(mock.state()).toMatchObject({ userPhoto: "/old", memberPhoto: "/old" });
    } finally { spy.mockRestore(); }
  });
  it.each([{ imageData: "bW9jaw==", mimeType: "image/gif" }, { imageData: "data:image/png;base64,bW9jaw==", mimeType: "image/jpeg" }, { imageData: "bad!", mimeType: "image/jpeg" }, { imageData: Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64"), mimeType: "image/png" }])("rejects invalid upload before storage", async input => {
    const mock = mockDb();
    const { storagePut } = await import("./storage");
    await expect(inTx(mock.db, () => userProfileRouter.createCaller(ctx()).uploadProfileImage(input as any))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(storagePut).not.toHaveBeenCalled(); expect(mock.writes).toHaveLength(0);
  });
  it("storage failure writes no profile rows", async () => {
    const mock = mockDb(); const { storagePut } = await import("./storage");
    vi.mocked(storagePut).mockRejectedValueOnce(new Error("mock storage failure"));
    await expect(inTx(mock.db, () => userProfileRouter.createCaller(ctx()).uploadProfileImage({ imageData: "bW9jaw==", mimeType: "image/jpeg" }))).rejects.toThrow("mock storage failure");
    expect(mock.writes).toHaveLength(0);
  });
});

describe("Normal authentication compatibility and selective history", () => {
  it("registration inserts only existing columns, no implicit Beta defaults", async () => {
    const mock = mockDb({ missingUser: true });
    await inTx(mock.db, () => userAuthRouter.createCaller(ctx()).register({ email: "mock@example.invalid", name: "Mock", password: "mock-password" }));
    expect(mock.db.select).toHaveBeenCalledWith(legacyUserColumns);
    const query = dialect.sqlToQuery(mock.db.execute.mock.calls[0][0]);
    expect(query.sql).toContain("INSERT INTO users (email, passwordHash, name, loginMethod)");
    expect(query.sql).not.toContain("betaEnabled"); expect(query.params).toContain("mock-hash");
  });
  it("login uses legacy projection and does not update personal Beta", async () => {
    const mock = mockDb();
    await inTx(mock.db, () => userAuthRouter.createCaller(ctx()).login({ email: "mock@example.invalid", password: "mock-password" }));
    expect(mock.db.select).toHaveBeenCalledWith(legacyUserColumns);
    expect(mock.writes[0].value).not.toHaveProperty("betaEnabled");
  });
  it("statistics blocked before helper on OFF/fake membership", async () => {
    const { getMemberStatistics } = await import("./db");
    const mock = mockDb();
    await expect(inTx(mock.db, () => authRouter.createCaller(ctx()).getMemberStatistics({ householdId: 4, memberId: 3 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(getMemberStatistics).not.toHaveBeenCalled();
    const allowed = mockDb({ beta: true });
    await inTx(allowed.db, () => authRouter.createCaller(ctx()).getMemberStatistics({ householdId: 4, memberId: 3 }));
    expect(getMemberStatistics).toHaveBeenCalledWith(4);
  });
  it.each([false, true])("normal history passes fresh Beta+membership %s before pagination", async beta => {
    const { getActivityHistory } = await import("./db");
    const mock = mockDb({ beta });
    expect((await inTx(mock.db, () => authRouter.createCaller(ctx()).getActivityHistory({ householdId: 4, limit: 10, offset: 20, activityType: "task" }))).total).toBe(beta ? 7 : 2);
    expect(getActivityHistory).toHaveBeenCalledWith(4, 10, 20, "task", beta);
  });
  it("direct activity ID is tenant/visibility filtered and only betaDetails removed", async () => {
    const mock = mockDb();
    const result = await inTx(mock.db, () => authRouter.createCaller(ctx()).getActivityHistory({ householdId: 4, activityId: 9 }));
    const activityQuery = mock.queries.find(q => q.table === activityHistory);
    const query = dialect.sqlToQuery(activityQuery.where);
    expect(query.params.slice(0, 2)).toEqual([9, 4]);
    expect(query.sql).toContain("betaIntegration.feature");
    expect(result.activities[0].metadata).toEqual({ balance: { preserved: true } });
    expect(result.total).toBe(1);
  });
  it.each([false, true])("client request %s can only restrict fresh server visibility", async requested => {
    const { getActivityHistory } = await import("./db");
    for (const beta of [false, true]) {
      const mock = mockDb({ beta });
      const result = await inTx(mock.db, () => authRouter.createCaller(ctx()).getActivityHistory({ householdId: 4, betaDetailsRequested: requested }));
      expect(result.total).toBe(beta && requested ? 7 : 2);
      expect(getActivityHistory).toHaveBeenLastCalledWith(4, 30, 0, undefined, beta && requested);
    }
  });
  it("client false hides direct activity details during UI-loading even when server Beta is ON", async () => {
    const mock = mockDb({ beta: true });
    const result = await inTx(mock.db, () => authRouter.createCaller(ctx()).getActivityHistory({ householdId: 4, activityId: 9, betaDetailsRequested: false }));
    expect(result.activities[0].metadata).toEqual({ balance: { preserved: true } });
    expect(dialect.sqlToQuery(mock.queries.find(q => q.table === activityHistory).where).sql).toContain("betaIntegration.feature");
  });
  it.each(["members", "member-info", "history"])("normal %s has own active proof, remains usable with Beta OFF", async action => {
    const mock = mockDb();
    const caller = authRouter.createCaller(ctx());
    const result = await inTx(mock.db, () => action === "members" ? caller.getHouseholdMembers({ householdId: 4 }) : action === "member-info" ? caller.getMemberInfo({ memberId: 3 }) : caller.getActivityHistory({ householdId: 4, betaDetailsRequested: false }));
    expect(result).toBeTruthy();
    const memberQuery = mock.queries.filter(q => q.table === householdMembers).at(-1)!;
    expect(dialect.sqlToQuery(memberQuery.where).sql).toContain("`household_members`.`isActive`");
    if (action !== "history") expect(mock.queries.some(q => q.projection?.betaEnabled)).toBe(false);
    expect(mock.writes).toHaveLength(0);
  });
  it.each(["members", "history"])("normal %s rejects absent/foreign/inactive actors before household data", async action => {
    const { getHouseholdMembers, getActivityHistory } = await import("./db");
    for (const member of [null, { id: 3, householdId: 4, userId: 8, isActive: true }, { id: 3, householdId: 4, userId: 7, isActive: false }]) {
      vi.mocked(getHouseholdMembers).mockClear(); vi.mocked(getActivityHistory).mockClear();
      const mock = mockDb({ beta: true, member });
      await expect(inTx(mock.db, () => action === "members" ? authRouter.createCaller(ctx()).getHouseholdMembers({ householdId: 4 }) : authRouter.createCaller(ctx()).getActivityHistory({ householdId: 4 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(getHouseholdMembers).not.toHaveBeenCalled(); expect(getActivityHistory).not.toHaveBeenCalled();
      expect(mock.queries.some(q => q.projection?.betaEnabled)).toBe(false);
    }
  });
  it("normal household details preserve only the existing verified demo tenant, no Beta bypass", async () => {
    const mock = mockDb({ member: { id: 3, householdId: 4, userId: null, isActive: true } });
    const demo = { ...ctx(0), isDemoUser: true, demoHouseholdId: 4, demoMemberId: 3 };
    expect(await inTx(mock.db, () => authRouter.createCaller(demo).getHouseholdMembers({ householdId: 4 }))).toHaveLength(1);
    await expect(inTx(mock.db, () => authRouter.createCaller(demo).getHouseholdMembers({ householdId: 5 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mock.queries.some(q => q.projection?.betaEnabled)).toBe(false);
  });
});
