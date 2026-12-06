import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { activityHistory, householdMembers, calendarEvents, tasks, planTemplateInstances, planInstanceShoppingItems, householdConnections, users, notificationPreferences, notifications } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import { getDb, createShoppingItem, createActivityLog, getShoppingItems, updateShoppingItem, getCalendarEventById, getTaskById, getRotationSchedule, skipRotationOccurrence, getUserBetaEnabled } from "./db";
import { shoppingRouter } from "./routers/shopping";
import { calendarRouter } from "./routers/calendar";
import { activitiesRouter } from "./routers/activities";
import { tasksRouter } from "./routers/tasks";
import { planTemplatesRouter } from "./routers/planTemplates";
import { neighborhoodRouter } from "./routers/neighborhood";
import { createNotification } from "./notificationHelpers";
import { borrowRouter } from "./routers/borrow";
import { notificationsRouter } from "./routers/notifications";

vi.mock("drizzle-orm/mysql2", () => ({ drizzle: vi.fn(() => { throw new Error("No real DB"); }) }));
vi.mock("./storage", () => ({ storagePut: vi.fn(() => { throw new Error("No real storage"); }) }));
vi.mock("./db", async original => ({ ...await original<typeof import("./db")>(),
  getBorrowRequestById: vi.fn(async () => ({ id: 12, inventoryItemId: 25, borrowerHouseholdId: 4, borrowerMemberId: 3, status: "approved", startDate: new Date("2029-04-05"), endDate: new Date("2029-04-06") })),
  getInventoryItemById: vi.fn(async () => ({ id: 25, name: "Mock tool" })),
  getHouseholdMemberById: vi.fn(async () => own), updateBorrowRequestStatus: vi.fn(async () => undefined),
  getBorrowGuidelineByItemId: vi.fn(async () => undefined), createBorrowReturnPhoto: vi.fn(),
  getDb: vi.fn(), createShoppingItem: vi.fn(async () => 12), createActivityLog: vi.fn(async () => 55), updateShoppingItem: vi.fn(async () => undefined),
  getShoppingItems: vi.fn(async () => [{ id: 12, name: "Mock item", isCompleted: false, details: "kept" }]),
  getHouseholdById: vi.fn(async () => ({ id: 4, name: "Mock household", language: "en" })),
  getCalendarEventById: vi.fn(async () => ({ id: 12, householdId: 99 })),
  getTaskById: vi.fn(async () => ({ id: 12, householdId: 4, name: "Mock task", assignedTo: [3], dueDate: new Date("2030-01-01") })),
  getRotationSchedule: vi.fn(async () => [{ occurrenceNumber: 1, occurrenceDate: new Date("2029-04-05"), specialDate: null }]),
  skipRotationOccurrence: vi.fn(async () => ({ isSkipped: true })),
  getUserBetaEnabled: vi.fn(async () => false),
}));
const dialect = new MySqlDialect();
const own = { id: 3, userId: 7, householdId: 4, isActive: true, memberName: "Mock actor", createdAt: new Date("2029-01-01"), lastActivityViewedAt: null };
function ctx(userId: number | null = 7): TrpcContext { return { req: { headers: {} } as any, res: {} as any, user: userId === null ? null : { id: userId, name: "Mock", role: "user" } as any }; }
function mockDb(member: any = own, results: Map<any, any[]> = new Map()) {
  const queries: any[] = [];
  const writes: any[] = [];
  let affectedRows = 1;
  const db: any = {
    select: vi.fn((projection?: any) => {
      const q: any = { projection }; queries.push(q);
      const b: any = { from: (table: any) => { q.table = table; return b; }, where: (where: any) => { q.where = where; return b; },
        limit: (limit: any) => { q.limit = limit; return b; }, orderBy: () => b,
        then: (resolve: any, reject: any) => Promise.resolve(q.table === householdMembers ? q.projection?.id && results.has(householdMembers) ? results.get(householdMembers) : member ? [member] : [] : results.get(q.table) ?? []).then(resolve, reject) };
      return b;
    }),
    update: vi.fn((table: any) => ({ set: (value: any) => ({ where: async (predicate: any) => { writes.push({ table, value, predicate }); return [{ affectedRows }]; } }) })),
    insert: vi.fn((table: any) => ({ values: async (value: any) => { writes.push({ table, value }); return [{ insertId: 33 }]; } })),
    delete: vi.fn((table: any) => ({ where: async (predicate: any) => { writes.push({ table, predicate }); return [{ affectedRows }]; } })),
  };
  vi.mocked(getDb).mockResolvedValue(db);
  return { db, queries, writes, race: () => { affectedRows = 0; } };
}
beforeEach(() => { vi.clearAllMocks(); vi.mocked(createActivityLog).mockResolvedValue(55); vi.mocked(getUserBetaEnabled).mockResolvedValue(false); });

describe("Actual shopping creator router", () => {
  it("allows Beta OFF only own active actor and preserves newer task/project/details inputs", async () => {
    const m = mockDb();
    expect(await shoppingRouter.createCaller(ctx()).add({ householdId: 4, memberId: 3, name: "Mock", details: "", notes: "legacy", taskId: 20, projectId: 30 })).toEqual({ itemId: 12 });
    expect(createShoppingItem).toHaveBeenCalledWith(expect.objectContaining({ addedBy: 3, details: "", notes: "legacy", taskId: 20, projectId: 30 }));
    expect(getUserBetaEnabled).not.toHaveBeenCalled();
    expect(dialect.sqlToQuery(m.queries[0].where).params).toEqual([4, 7, true, 3]);
    expect(vi.mocked(createActivityLog).mock.calls[0][0].metadata).toHaveProperty("betaDetails");
    expect(vi.mocked(createActivityLog).mock.calls[0][0].metadata).not.toHaveProperty("betaIntegration");
  });
  it.each([null, { ...own, isActive: false }, { ...own, householdId: 99 }, { ...own, userId: 8 }, { ...own, id: 9 }])("rejects foreign/inactive/absent creator before insert %j", async member => {
    mockDb(member);
    await expect(shoppingRouter.createCaller(ctx()).add({ householdId: 4, memberId: 3, name: "Mock" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(createShoppingItem).not.toHaveBeenCalled(); expect(createActivityLog).not.toHaveBeenCalled();
  });
  it("rejects anonymous before even selecting and suppresses duplicate toggles", async () => {
    const m = mockDb();
    await expect(shoppingRouter.createCaller(ctx(null)).add({ householdId: 4, memberId: 3, name: "Mock" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(m.db.select).not.toHaveBeenCalled();
    await shoppingRouter.createCaller(ctx()).toggleComplete({ householdId: 4, memberId: 3, itemId: 12, isCompleted: false });
    expect(updateShoppingItem).not.toHaveBeenCalled(); expect(createActivityLog).not.toHaveBeenCalled();
  });
  it("new toggle event marked and audit failure does not undo successful normal mutation", async () => {
    mockDb(); vi.mocked(createActivityLog).mockRejectedValueOnce(new Error("mock audit failure"));
    await expect(shoppingRouter.createCaller(ctx()).toggleComplete({ householdId: 4, memberId: 3, itemId: 12, isCompleted: true })).resolves.toEqual({ success: true });
    expect(updateShoppingItem).toHaveBeenCalledOnce();
    expect(vi.mocked(createActivityLog).mock.calls[0][0].metadata).toMatchObject({ betaIntegration: { version: 1, feature: "activity-details" } });
  });
});

describe("Scoped parent actions and date-stable rotation", () => {
  it("calendar foreign tenant rejected before write", async () => {
    const m = mockDb();
    await expect(calendarRouter.createCaller(ctx()).updateEvent({ id: 12, householdId: 4, memberId: 3, title: "Mock" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(m.writes).toHaveLength(0); expect(createActivityLog).not.toHaveBeenCalled();
  });
  it("shopping transfer validates every selected instance child before any insert", async () => {
    const m = mockDb(own, new Map([[planTemplateInstances, [{ id: 10, householdId: 4, label: "Mock" }]], [planInstanceShoppingItems, []]]));
    await expect(planTemplatesRouter.createCaller(ctx()).transferItems({ instanceId: 10, householdId: 4, memberId: 3, items: [{ instanceItemId: 99, name: "Mock" }] })).rejects.toThrow("another instance");
    expect(m.writes).toHaveLength(0);
  });
  it("non-responsible rotation actor remains in proposal path", async () => {
    mockDb({ ...own, id: 5 });
    await expect(tasksRouter.createCaller(ctx()).skipRotationOccurrence({ taskId: 12, occurrenceNumber: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(skipRotationOccurrence).not.toHaveBeenCalled();
  });
  it("rotation logs stored occurrenceDate, never later dueDate and preserves normal success", async () => {
    mockDb();
    await tasksRouter.createCaller(ctx()).skipRotationOccurrence({ taskId: 12, occurrenceNumber: 1, householdId: 4, memberId: 3 });
    expect(skipRotationOccurrence).toHaveBeenCalledOnce();
    const log = vi.mocked(createActivityLog).mock.calls[0][0];
    expect(log.description).toContain("2029-04-05"); expect(log.description).not.toContain("2030-01-01");
    expect(log.metadata).toMatchObject({ betaIntegration: { version: 1, feature: "activity-details" } });
  });
  it("pending race cannot produce false success/audit", async () => {
    const m = mockDb(own, new Map([[householdConnections, [{ id: 11, status: "pending", targetHouseholdId: 4, requestingHouseholdId: 8 }]]])); m.race();
    await expect(neighborhoodRouter.createCaller(ctx()).acceptInvitation({ connectionId: 11 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(createActivityLog).not.toHaveBeenCalled();
  });
});

describe("Actual activities and notification contracts", () => {
  it.each([false, true])("visibility %s in SQL before limit with fresh own actor and detail reduction", async beta => {
    const m = mockDb(own, new Map([[activityHistory, [{ id: 12, action: "updated", metadata: { balance: { kept: true }, betaDetails: { added: true } } }]]]));
    vi.mocked(getUserBetaEnabled).mockResolvedValue(beta);
    const result = await activitiesRouter.createCaller(ctx()).getNewSinceLastVisit({ householdId: 4, memberId: 3, limit: 1 });
    expect(getUserBetaEnabled).toHaveBeenCalledWith(7);
    const q = m.queries.find(q => q.table === activityHistory); expect(q.limit).toBe(1);
    if (!beta) { expect(dialect.sqlToQuery(q.where).sql).toContain("betaIntegration.feature"); expect(result.activities[0].metadata).toEqual({ balance: { kept: true } }); }
    else expect(result.activities[0].metadata).toHaveProperty("betaDetails");
  });
  it("deactivated/foreign actor cannot mark another member's visit", async () => {
    const m = mockDb({ ...own, userId: 8 });
    await expect(activitiesRouter.createCaller(ctx()).markActivitiesViewed({ householdId: 4, memberId: 3, readThrough: new Date() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.writes).toHaveLength(0);
  });
  it("preference disable suppresses insert; dedupe lookup kept", async () => {
    let m = mockDb(own, new Map([[notificationPreferences, [{ enabled: false }]]]));
    await createNotification({ householdId: 4, memberId: 3, type: "task_due", title: "Mock", message: "Mock", dedupeKey: "same" });
    expect(m.writes).toHaveLength(0);
    m = mockDb(own, new Map([[notifications, [{ id: 44 }]]]));
    await createNotification({ householdId: 4, memberId: 3, type: "task_due", title: "Mock", message: "Mock", dedupeKey: "same" });
    expect(m.writes).toHaveLength(0);
    expect(dialect.sqlToQuery(m.queries.find(q => q.table === notifications).where).params).toEqual([4, 3, "same"]);
  });
});


describe("Actual selective borrow and notification deltas", () => {
  it("pickup is approved + own active actor, and new log retains correct name argument order", async () => {
    mockDb();
    await borrowRouter.createCaller(ctx()).markBorrowed({ requestId: 12 });
    const log = vi.mocked(createActivityLog).mock.calls[0][0];
    expect(log.memberId).toBe(3); expect(log.description).toContain("Mock actor"); expect(log.description).toContain("Mock tool");
    expect(log.metadata).toHaveProperty("betaIntegration");
  });
  it("foreign returner cannot create photos or change status", async () => {
    mockDb(); const dbModule = await import("./db");
    await expect(borrowRouter.createCaller(ctx()).completeReturn({ requestId: 12, returnerId: 9, checklistCompleted: {}, photos: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(dbModule.createBorrowReturnPhoto).not.toHaveBeenCalled(); expect(dbModule.updateBorrowRequestStatus).not.toHaveBeenCalled();
  });
  it("notification recipient is not the log actor and remains in same active household", async () => {
    mockDb(own, new Map([[householdMembers, [{ ...own, id: 9, userId: 8 }]]]));
    await notificationsRouter.createCaller(ctx()).create({ householdId: 4, memberId: 9, type: "general", title: "Mock", message: "Mock" });
    const log = vi.mocked(createActivityLog).mock.calls[0][0];
    expect(log.memberId).toBe(3); expect(log.metadata).toMatchObject({ recipientMemberId: 9 });
  });
  it("AppOpen keeps disabled and DND early returns instead of manufacturing events", async () => {
    let m = mockDb(own, new Map([[notificationPreferences, [{ enableTaskDue: false, taskDueReminderDays: 3 }]]]));
    expect(await notificationsRouter.createCaller(ctx()).checkDueTasksOnAppOpen({ householdId: 4, memberId: 3 })).toEqual({ created: 0, skipped: "disabled" });
    expect(m.writes).toHaveLength(0);
    m = mockDb(own, new Map([[notificationPreferences, [{ enableTaskDue: true, dndStartTime: "00:00", dndEndTime: "23:59" }]]]));
    expect(await notificationsRouter.createCaller(ctx()).checkDueTasksOnAppOpen({ householdId: 4, memberId: 3 })).toEqual({ created: 0, skipped: "quiet-hours" });
    expect(m.writes).toHaveLength(0);
  });
});
