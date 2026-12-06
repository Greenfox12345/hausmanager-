import { beforeEach, describe, expect, it, vi } from "vitest";
import { Column, Param, SQL, StringChunk } from "drizzle-orm";
import { activityHistory, balanceEntries, householdMembers, households, inventoryItems, itemUnits, shoppingItems } from "../drizzle/schema";
import { shoppingRouter } from "./routers/shopping";
import { balanceRouter } from "./routers/balance";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import { getTransactionConnection, runWithTransactionConnection, type DatabaseConnection } from "./dbTransactionContext";
import { collectShoppingReceiptPhotos } from "./balanceShoppingEfforts";
import { getValidBalanceEfforts } from "../shared/balanceEffortDrafts";

const guard = vi.hoisted(() => ({ drizzle: vi.fn(() => { throw new Error("Echte DB-Verbindung im Belegtest verboten"); }) }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: guard.drizzle }));
const user: NonNullable<TrpcContext["user"]> = {
  id: 9, openId: "local-shopping-fixture", name: "Ada", email: "ada@example.invalid",
  passwordHash: null, profileImageUrl: null, loginMethod: "email", role: "user", betaEnabled: false,
  createdAt: new Date("2026-11-23T12:00:00Z"), updatedAt: new Date("2026-11-23T12:00:00Z"), lastSignedIn: new Date("2026-11-23T12:00:00Z"),
};
const ownMember = { id: 4, userId: user.id, householdId: 3, isActive: true, memberName: "Ada" };
const household = { id: 3, name: "Lokaler Fixturehaushalt", language: "de", createdBy: user.id };
const ctx = { user, req: {}, res: {} } as TrpcContext;
const photoA = { url: "/manus-storage/beleg-a.jpg", filename: "Kassenzettel A.jpg" };
const photoB = { url: "https://example.invalid/beleg-b.jpg", filename: "Kassenzettel B.jpg" };
const inventoryPhoto = { url: "/manus-storage/inventar.jpg", filename: "Inventarfoto.jpg" };
const efforts = [
  { entryType: "payment" as const, memberId: 4, amount: 18.5, description: "Holz bezahlt", photoUrls: [photoA] },
  { entryType: "payment" as const, memberId: 7, amount: 12, description: "Schrauben bezahlt", photoUrls: [photoB] },
  { entryType: "work" as const, memberId: 7, minutes: 30, description: "Transport", photoUrls: [photoA] },
];
const source = { id: 21, householdId: 3, name: "Holz und Schrauben", details: "  Geprüfte Details  ", notes: null, unitId: 2, quantity: "1.000", photoUrls: null };
const payload = {
  householdId: 3, memberId: 4, itemIds: [21], comment: "Geprüft.\n  Alles da!", balanceEfforts: efforts,
  itemsToInventory: [{ itemId: 21, name: source.name, categoryId: 5, details: "", ownershipType: "household" as const, photoUrls: [inventoryPhoto] }],
};
type Row = Record<string, any>;
type Effect = { table: unknown; row: Row };

/** Reale Drizzle-WHEREs auswerten; unbekannte Bedingungen niemals freigeben. */
function matchesWhere(table: unknown, row: Row, condition: SQL | undefined): boolean {
  if (!condition) return true;
  const chunks = condition.queryChunks.filter(chunk => !(chunk instanceof StringChunk && chunk.value.join("") === ""));
  const text = (chunk: unknown) => chunk instanceof StringChunk ? chunk.value.join("").trim() : undefined;
  if (chunks.length === 3 && text(chunks[0]) === "(" && chunks[1] instanceof SQL && text(chunks[2]) === ")") {
    return matchesWhere(table, row, chunks[1]);
  }
  if (chunks.some(chunk => text(chunk) === "and")) {
    if (chunks.some(chunk => !(chunk instanceof SQL) && text(chunk) !== "and")) throw new Error("Unerwartete AND-Bedingung im lokalen MockDb");
    return chunks.filter((chunk): chunk is SQL => chunk instanceof SQL).every(chunk => matchesWhere(table, row, chunk));
  }
  if (chunks.length === 3 && chunks[0] instanceof Column) {
    const key = Object.keys(table as Row).find(key => (table as Row)[key] === chunks[0]);
    if (!key) throw new Error("WHERE-Spalte gehört nicht zur lokalen Fixture-Tabelle");
    if (text(chunks[1]) === "=" && chunks[2] instanceof Param) return row[key] === chunks[2].value;
    if (text(chunks[1]) === "in" && Array.isArray(chunks[2]) && chunks[2].every(value => value instanceof Param)) {
      return chunks[2].some(value => row[key] === value.value);
    }
  }
  throw new Error("Nicht unterstützte WHERE-Bedingung im lokalen MockDb");
}


/** Führt reale DB-Helfer am requestlokalen Mock aus; alle Schreibvorgänge werden erst am Commit sichtbar. */
function memoryTransaction(failureAt?: "balance" | "balanceLog" | "inventory" | "completion") {
  let rows = [{ ...source }];
  const committed: Effect[] = [];
  const rollback = vi.fn();
  const lock = vi.fn();
  const query = (table: unknown, pending: Effect[] = committed) => {
    const values = table === shoppingItems ? rows
      : table === households ? [household]
      : table === householdMembers ? [
          ownMember,
          { id: 7, userId: 10, householdId: 3, memberName: "Ben", isActive: true },
          { id: 8, userId: 11, householdId: 3, memberName: "Inaktiv", isActive: false },
        ]
      : table === itemUnits ? [{ id: 2, householdId: 3, name: "Stück", symbol: "Stk" }]
      : table === balanceEntries ? committed.filter(effect => effect.table === balanceEntries).map(effect => effect.row)
      : table === activityHistory ? pending.filter(effect => effect.table === activityHistory).map(effect => effect.row)
      : [];
    let condition: SQL | undefined;
    let count: number | undefined;
    const selected = () => values.filter(row => matchesWhere(table, row, condition)).slice(0, count);
    const chain: any = {
      where: (predicate: SQL) => { condition = predicate; return chain; },
      orderBy: () => chain,
      limit: (n: number) => { count = n; return chain; },
      for: async () => { lock(); return selected(); },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(selected()).then(resolve),
    };
    return chain;
  };
  const makeDb = (pending: Effect[]) => ({
    select: () => ({ from: (table: unknown) => query(table, pending) }),
    insert: (table: unknown) => ({ values: async (row: Record<string, any>) => {
      if ((failureAt === "balance" && table === balanceEntries)
        || (failureAt === "inventory" && table === inventoryItems)
        || (failureAt === "balanceLog" && row.action === "balance_entry_created")
        || (failureAt === "completion" && row.action === "completed_batch")) throw new Error(`Simulierter ${failureAt}-Fehler`);
      const id = 100 + pending.length;
      pending.push({ table, row: { ...row, id, createdAt: new Date() } });
      return [{ insertId: id }];
    } }),
    delete: (table: unknown) => ({ where: async () => {
      if (table === shoppingItems) rows = [];
      else if (table === balanceEntries) pending.push({ table: "removed", row: {} });
      else throw new Error("Unerwartetes DELETE");
    } }),
    update: () => ({ set: (patch: Record<string, any>) => ({ where: async () => { pending.push({ table: "updated", row: patch }); } }) }),
  });
  const transaction = vi.fn(async (work: (tx: DatabaseConnection) => Promise<unknown>) => {
    const before = [...rows];
    const staged: Effect[] = [];
    const tx = makeDb(staged);
    try { const result = await work(tx as unknown as DatabaseConnection); committed.push(...staged); return result; }
    catch (error) { rows = before; rollback(); throw error; }
  });
  const base = { ...makeDb(committed), transaction };
  vi.spyOn(db, "getDb").mockImplementation(async () => getTransactionConnection() ?? base as unknown as DatabaseConnection);
  return { committed, transaction, rollback, lock, base: base as unknown as DatabaseConnection, rows: () => rows };
}

beforeEach(() => { vi.restoreAllMocks(); guard.drizzle.mockClear(); });

describe("Einkaufsabschluss mit Aufwand-Belegfotos", () => {
  it("speichert drei Aufwände für zwei Personen mit eigenen Belegen atomar und getrennt vom Inventar", async () => {
    const memory = memoryTransaction();
    expect(await shoppingRouter.createCaller(ctx).completeShopping(payload)).toEqual({ success: true });
    expect(memory.transaction).toHaveBeenCalledTimes(1);
    expect(memory.lock).toHaveBeenCalledTimes(1);
    const entries = memory.committed.filter(effect => effect.table === balanceEntries);
    const completion = memory.committed.find(effect => effect.row.action === "completed_batch")!;
    const logs = memory.committed.filter(effect => effect.row.action === "balance_entry_created");
    expect(entries).toHaveLength(3);
    expect(entries.map(effect => effect.row.memberId)).toEqual([4, 7, 7]);
    expect(entries.map(effect => effect.row.photoUrls)).toEqual([[photoA], [photoB], [photoA]]);
    expect(entries.map(effect => [effect.row.amount, effect.row.minutes])).toEqual([["18.50", null], ["12.00", null], [null, 30]]);
    for (const { row } of entries) expect(row).toMatchObject({ sourceType: "shopping", sourceId: 21, sourceLabel: source.name, sourceActivityId: completion.row.id, completionComment: payload.comment });
    expect(completion.row.photoUrls).toEqual([photoA, photoB]);
    expect(logs.map(effect => effect.row.photoUrls)).toEqual([[photoA], [photoB], [photoA]]);
    expect(logs[1].row.metadata.balance).toMatchObject({ sourceActivityId: completion.row.id, photoUrls: [photoB], sourceItems: [{ name: source.name, quantity: "1.000", unit: "Stk", details: source.details }] });
    const inventory = memory.committed.find(effect => effect.table === inventoryItems)!;
    expect(inventory.row.photoUrls).toEqual([inventoryPhoto]);
    expect(inventory.row.details).toBeUndefined();
    expect(completion.row.metadata.items[0].details).toBe(source.details);
    expect(memory.rows()).toEqual([]);
    expect(guard.drizzle).not.toHaveBeenCalled();
  });

  it.each(["balance", "balanceLog", "inventory", "completion"] as const)("rollt bei %s-Fehler Einkauf, Inventar, Bilanz und Verlauf gemeinsam zurück", async failureAt => {
    const memory = memoryTransaction(failureAt);
    await expect(shoppingRouter.createCaller(ctx).completeShopping(payload)).rejects.toThrow("Simulierter");
    expect(memory.committed).toEqual([]);
    expect(memory.rows()).toHaveLength(1);
    expect(memory.rollback).toHaveBeenCalledTimes(1);
    expect(getTransactionConnection()).toBeUndefined();
    expect(guard.drizzle).not.toHaveBeenCalled();
  });

  it("weist denselben Einkauf nach erfolgreichem Abschluss ohne weitere Buchung zurück", async () => {
    const memory = memoryTransaction();
    const caller = shoppingRouter.createCaller(ctx);
    await caller.completeShopping(payload);
    const count = memory.committed.length;
    await expect(caller.completeShopping(payload)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(memory.committed).toHaveLength(count);
  });

  it.each([8, 999])("weist ungültige Person %s vor allen Schreibvorgängen zurück", async memberId => {
    const memory = memoryTransaction();
    await expect(shoppingRouter.createCaller(ctx).completeShopping({ ...payload, balanceEfforts: [{ ...efforts[0], memberId }] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(memory.committed).toEqual([]);
    expect(memory.rows()).toHaveLength(1);
  });

  it("weist eine ungültige erfassende Person zurück", async () => {
    const memory = memoryTransaction();
    await expect(shoppingRouter.createCaller(ctx).completeShopping({ ...payload, memberId: 999 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(memory.committed).toEqual([]);
  });

  it.each([
    { ...efforts[0], amount: undefined },
    { ...efforts[0], amount: 1.234 },
    { ...efforts[2], minutes: 1.5 },
    { ...efforts[0], photoUrls: Array(6).fill(photoA) },
    { ...efforts[0], photoUrls: [{ ...photoA, url: "javascript:alert(1)" }] },
    { ...efforts[0], photoUrls: [{ ...photoA, url: "data:image/png;base64,eA==" }] },
  ])("validiert unvollständige oder ungültige Aufwände vor DB-Zugriff", async effort => {
    const memory = memoryTransaction();
    await expect(shoppingRouter.createCaller(ctx).completeShopping({ ...payload, balanceEfforts: [effort] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(memory.transaction).not.toHaveBeenCalled();
    expect(memory.committed).toEqual([]);
  });

  it.each([[21, 21], []])("weist doppelte oder leere Artikel-ID-Auswahl zurück", async itemIds => {
    const memory = memoryTransaction();
    await expect(shoppingRouter.createCaller(ctx).completeShopping({ ...payload, itemIds })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(memory.committed).toEqual([]);
  });

  it("weist Inventarartikel außerhalb des abgeschlossenen Einkaufs zurück", async () => {
    const memory = memoryTransaction();
    await expect(shoppingRouter.createCaller(ctx).completeShopping({ ...payload, itemsToInventory: [{ ...payload.itemsToInventory[0], itemId: 99 }] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(memory.committed).toEqual([]);
  });

  it("behält bestehende Abschlüsse ohne Fotos und Aufwände kompatibel", async () => {
    const memory = memoryTransaction();
    const { balanceEfforts: _efforts, itemsToInventory: _inventory, ...input } = payload;
    await runWithTransactionConnection(memory.base, () => shoppingRouter.createCaller(ctx).completeShopping(input), []);
    expect(memory.committed.filter(effect => effect.table === balanceEntries)).toEqual([]);
    expect(memory.committed.find(effect => effect.row.action === "completed_batch")?.row.photoUrls).toEqual([]);
  });

  it("behält vollständige Aufwände ohne Belege kompatibel", async () => {
    const memory = memoryTransaction();
    const { photoUrls: _photos, ...effort } = efforts[0];
    await shoppingRouter.createCaller(ctx).completeShopping({ ...payload, balanceEfforts: [effort] });
    expect(memory.committed.find(effect => effect.table === balanceEntries)?.row.photoUrls).toEqual([]);
  });

  it("entfernte Fotos bleiben entfernt und derselbe Beleg wird im Sammelverlauf nicht verdoppelt", () => {
    const removed = { ...efforts[0], photoUrls: [] };
    expect(getValidBalanceEfforts([removed])[0].photoUrls).toEqual([]);
    expect(collectShoppingReceiptPhotos([photoA], efforts)).toEqual([photoA, photoB]);
  });

  it("liefert gespeicherte Belegreferenzen mit der Bilanzliste aus", async () => {
    const memory = memoryTransaction();
    await shoppingRouter.createCaller(ctx).completeShopping(payload);
    const list = await runWithTransactionConnection(memory.base, () => balanceRouter.createCaller(ctx).list({ householdId: 3, memberId: 4 }), []);
    expect(list[1].photoUrls).toEqual([photoB]);
    expect(list[1].historyActivityId).toBeTruthy();
  });

  it.each(["update", "remove"] as const)("erhält die Belege bei Bilanz-%s im Verlauf", async operation => {
    const memory = memoryTransaction();
    await shoppingRouter.createCaller(ctx).completeShopping(payload);
    const entry = memory.committed.find(effect => effect.table === balanceEntries)!.row;
    await runWithTransactionConnection(memory.base, () => balanceRouter.createCaller(ctx)[operation]({ householdId: 3, entryId: entry.id, editorMemberId: 4 }), []);
    const log = memory.committed.find(effect => effect.row.action === (operation === "update" ? "balance_entry_updated" : "balance_entry_deleted"))!;
    expect(log.row.photoUrls).toEqual([photoA]);
    expect(log.row.metadata.balance.photoUrls).toEqual([photoA]);
  });
});
