import { describe, expect, it, vi } from "vitest";
import { activityHistory, householdMembers, households, inventoryItems, shoppingItems } from "../drizzle/schema";
import { shoppingRouter } from "./routers/shopping";
import { runWithTransactionConnection, type DatabaseConnection } from "./dbTransactionContext";
import { getShoppingItems } from "./db";
import type { TrpcContext } from "./_core/context";
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: vi.fn(() => { throw new Error("Real DB forbidden"); }) }));
vi.mock("./storage", () => ({ storagePut: vi.fn(() => { throw new Error("Real storage forbidden"); }) }));
const actor = { id: 4, userId: 7, householdId: 3, isActive: true, memberName: "Mock" };
const context = { user: { id: 7, name: "Mock", role: "user" }, req: {}, res: {} } as TrpcContext;
function localDb(initial: any[] = []) {
  let rows = initial;
  const writes: any[] = [];
  const db: any = {
    select: () => { let table: any; const result = () => table === householdMembers ? [actor] : table === households ? [{ id: 3, language: "en" }] : table === shoppingItems ? rows : [];
      const b: any = { from: (t: any) => { table = t; return b; }, where: () => b, orderBy: () => b, limit: () => b, then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject) }; return b; },
    insert: (table: any) => ({ values: async (row: any) => { writes.push({ table, row }); if (table === shoppingItems) rows.push({ id: 21, ...row }); return [{ insertId: 21 }]; } }),
    update: (table: any) => ({ set: (patch: any) => ({ where: async () => { if (table !== shoppingItems) throw new Error("Unexpected update"); rows = rows.map(row => ({ ...row, ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) })); } }) }),
    delete: (table: any) => ({ where: async () => { if (table !== shoppingItems) throw new Error("Unexpected delete"); rows = []; } }),
  };
  return { db, writes };
}
function run<T>(mock: ReturnType<typeof localDb>, work: () => Promise<T>) { return runWithTransactionConnection(mock.db as DatabaseConnection, work, []); }
describe("Authorized actual shopping + DB canonical details", () => {
  it("retains long legacy text, task/project fields and explicit subsequent clear", async () => {
    const mock = localDb(); const long = "Unicode 木 VARBreite\n".repeat(5000);
    await run(mock, () => shoppingRouter.createCaller(context).add({ householdId: 3, memberId: 4, name: "Mock", details: "First", notes: long, taskId: 8, projectId: 9 }));
    expect(mock.writes.find(w => w.table === shoppingItems).row).toMatchObject({ details: `First\n\n${long}`, notes: null, taskId: 8, projectId: 9, addedBy: 4 });
    await run(mock, () => shoppingRouter.createCaller(context).update({ householdId: 3, memberId: 4, itemId: 21, details: "", notes: "legacy must not restore" }));
    expect((await run(mock, () => getShoppingItems(3)))[0]).toMatchObject({ details: "", notes: null });
  });
  it("actual regular completion preserves inventory + existing normal receipt details", async () => {
    const mock = localDb([{ id: 21, householdId: 3, name: "Mock", details: "First", notes: "Legacy", isCompleted: false }]);
    await run(mock, () => shoppingRouter.createCaller(context).completeShopping({ householdId: 3, memberId: 4, itemIds: [21], itemsToInventory: [{ itemId: 21, name: "Mock", categoryId: 2, ownershipType: "household" }] }));
    expect(mock.writes.find(w => w.table === inventoryItems).row.details).toBe("First\n\nLegacy");
    const log = mock.writes.find(w => w.table === activityHistory).row;
    expect(log.metadata.items[0].details).toBe("First\n\nLegacy");
    expect(log.metadata).not.toHaveProperty("betaIntegration");
  });
});
