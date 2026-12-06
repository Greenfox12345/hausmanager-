import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";
import { activityHistory, balanceEntries, balanceSettlements, householdMembers, households, type BalanceSettlement } from "../drizzle/schema";
import { calculateBalanceSettlementSuggestions } from "../shared/balanceSettlement";
import { formatBalanceSettlementActivityText, getSettlementErrorText, type SettlementErrorKey } from "../shared/balanceSettlementRecords";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import { getTransactionConnection, runWithTransactionConnection, type DatabaseConnection } from "./dbTransactionContext";
import { balanceRouter } from "./routers/balance";

const guard = vi.hoisted(() => ({ drizzle: vi.fn(() => { throw new Error("Echte Datenbank im Ausgleichstest verboten"); }) }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: guard.drizzle }));
const dialect = new MySqlDialect();
const ctx = { user: { id: 11 }, req: {}, res: {} } as TrpcContext;
const user2 = { ...ctx, user: { id: 22 } } as TrpcContext;
const guest = { ...ctx, user: null };
const demo = { ...ctx, user: { id: 0 }, isDemoUser: true, demoHouseholdId: 3, demoMemberId: 4 } as TrpcContext;
const uuid = "01234567-89ab-4cde-8f01-23456789abcd";
const payload = {
  householdId: 3, recordedByMemberId: 4, payerMemberId: 7, recipientMemberId: 4,
  amount: 18.5, occurredAt: new Date("2026-11-30T15:20:35.123Z"), requestId: uuid,
};
const remove = (settlementId: number, editorMemberId = 4) => ({ householdId: 3, settlementId, editorMemberId });
const access = { householdId: 3, memberId: 4 };
type Row = Record<string, any>;
type State = { settlements: Row[]; activities: Row[]; entries: Row[] };

/** Prüft echte Drizzle-Bedingungen einschließlich Haushalt, Aktionen und NULL-Filtern. */
function matches(row: Row, where?: SQL) {
  if (!where) return true;
  const compiled = dialect.sqlToQuery(where);
  let paramIndex = 0;
  const results: boolean[] = [];
  const regex = /`[^`]+`\.`([^`]+)` (= \?|in \(([?, ]+)\)|is null)/g;
  for (const match of compiled.sql.matchAll(regex)) {
    if (match[2] === "is null") results.push(row[match[1]] == null);
    else if (match[2] === "= ?") results.push(row[match[1]] === compiled.params[paramIndex++]);
    else {
      const count = (match[3].match(/\?/g) ?? []).length;
      results.push(compiled.params.slice(paramIndex, paramIndex + count).includes(row[match[1]]));
      paramIndex += count;
    }
  }
  if (!results.length || paramIndex !== compiled.params.length) throw new Error(`Unsupported predicate: ${compiled.sql}`);
  return results.every(Boolean);
}

/** Echte DB-Helfer, atomare Commits und FIFO-Haushaltssperren, niemals eine MySQL-Verbindung. */
function memoryDatabase(options: { failure?: "transfer" | "createdHistory" | "deletedHistory"; language?: string; staleUUIDRead?: boolean } = {}) {
  let state: State = { settlements: [], activities: [], entries: [{ id: 60, householdId: 3, memberId: 4, entryType: "payment", amount: "60.00", minutes: null }] };
  const members: Row[] = [
    { id: 4, householdId: 3, memberName: "Ada", userId: 11, isActive: true },
    { id: 7, householdId: 3, memberName: "Ben", userId: 22, isActive: true },
    { id: 8, householdId: 3, memberName: "Inaktiv", userId: 33, isActive: false },
    { id: 9, householdId: 99, memberName: "Fremd", userId: 44, isActive: true },
    { id: 10, householdId: 3, memberName: "Cora", userId: 55, isActive: true },
    { id: 12, householdId: 3, memberName: "Ohne Konto", userId: null, isActive: true },
  ];
  const householdRows = [{ id: 3, language: options.language ?? "de" }, { id: 99, language: "en" }];
  const locks: string[] = [];
  const rollback = vi.fn();
  const write = vi.fn();
  const selectLimit = vi.fn();
  let lockTail = Promise.resolve();
  const makeConnection = (getState: () => State, acquire?: () => Promise<void>) => {
    const rows = (table: unknown) => table === households ? householdRows : table === householdMembers ? members
      : table === balanceSettlements ? getState().settlements : table === activityHistory ? getState().activities
      : table === balanceEntries ? getState().entries : [];
    return {
      select: (projection?: Record<string, any>) => ({ from: (table: unknown) => {
        let where: SQL | undefined;
        let ordering: SQL[] = [];
        const query = () => {
          let values = rows(table).filter(row => matches(row, where));
          if (ordering.length) values = [...values].sort((a, b) => {
            for (const expression of ordering) {
              const sql = dialect.sqlToQuery("toQuery" in expression ? expression : (expression as any).getSQL()).sql;
              const column = sql.match(/`[^`]+`\.`([^`]+)`/)?.[1];
              if (!column) continue;
              const left = a[column] instanceof Date ? a[column].getTime() : a[column];
              const right = b[column] instanceof Date ? b[column].getTime() : b[column];
              if (left !== right) return (left < right ? -1 : 1) * (sql.includes("desc") ? -1 : 1);
            }
            return 0;
          });
          return projection ? values.map(row => Object.fromEntries(Object.entries(projection).map(([name, column]) => [name, row[column.name]]))) : values.map(row => ({ ...row }));
        };
        const chain: any = {
          where: (condition: SQL) => { where = condition; return chain; },
          orderBy: (...expressions: SQL[]) => { ordering = expressions; return chain; },
          limit: async (limit: number) => {
            selectLimit(table, limit);
            return table === balanceSettlements && options.staleUUIDRead ? [] : query().slice(0, limit);
          },
          for: async (mode: string) => {
            locks.push(table === households ? `household:${mode}` : `settlement:${mode}`);
            if (table === households && acquire) await acquire();
            return query();
          },
          then: (resolve: (value: Row[]) => unknown, reject?: (error: unknown) => unknown) => Promise.resolve().then(query).then(resolve, reject),
        };
        return chain;
      } }),
      insert: (table: unknown) => ({ values: async (draft: Row) => {
        if ((options.failure === "transfer" && table === balanceSettlements)
          || (options.failure === "createdHistory" && draft.action === "balance_settlement_created")
          || (options.failure === "deletedHistory" && draft.action === "balance_settlement_deleted")) throw new Error("Simulierter Speicherfehler");
        if (table !== balanceSettlements && table !== activityHistory) throw new Error("Writes outside settlement/history forbidden");
        if (table === balanceSettlements && getState().settlements.some(row => row.requestId === draft.requestId)) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
        write(table);
        const target = table === balanceSettlements ? getState().settlements : getState().activities;
        const id = Math.max(0, ...target.map(row => row.id)) + 1;
        target.push({ ...draft, id, createdAt: draft.createdAt ?? new Date() });
        return [{ insertId: id }];
      } }),
      update: (table: unknown) => ({ set: (patch: Row) => ({ where: async (condition: SQL) => {
        if (table !== balanceSettlements) throw new Error("Only settlement cancellation may update rows");
        write(table);
        for (const row of rows(table)) if (matches(row, condition)) Object.assign(row, patch);
      } }) }),
      delete: () => { throw new Error("Physical deletion forbidden"); },
    };
  };
  const transaction = vi.fn(async (work: (tx: DatabaseConnection) => Promise<unknown>) => {
    let staged: State | undefined;
    let release: (() => void) | undefined;
    const acquire = async () => {
      const previous = lockTail;
      lockTail = new Promise<void>(resolve => { release = resolve; });
      await previous;
      staged = structuredClone(state);
    };
    const tx = makeConnection(() => staged ?? state, acquire);
    try {
      const result = await work(tx as unknown as DatabaseConnection);
      if (staged) state = staged;
      return result;
    } catch (error) { rollback(); throw error; }
    finally { release?.(); }
  });
  const base = { ...makeConnection(() => state), transaction } as unknown as DatabaseConnection;
  vi.spyOn(db, "getDb").mockImplementation(async () => getTransactionConnection() ?? base);
  return { state: () => state, members, householdRows, locks, rollback, transaction, write, selectLimit, base, options };
}

beforeEach(() => { vi.restoreAllMocks(); guard.drizzle.mockClear(); });

describe("Ausgleichszahlungen: echte Router und atomarer Mock", () => {
  it("speichert Transfer und vollständige History atomar, ohne Ausgaben/Arbeitszeit zu verändern", async () => {
    const memory = memoryDatabase();
    const before = structuredClone(memory.state().entries);
    expect(await balanceRouter.createCaller(ctx).createSettlement(payload)).toEqual({ success: true, settlementId: 1 });
    expect(memory.transaction).toHaveBeenCalledTimes(1);
    expect(memory.locks).toEqual(["household:update"]);
    const row = memory.state().settlements[0];
    expect(row).toMatchObject({ payerMemberName: "Ben", recipientMemberName: "Ada", amount: "18.50", description: "", deletedAt: null, requestId: uuid });
    const log = memory.state().activities[0];
    expect(log).toMatchObject({ activityType: "other", action: "balance_settlement_created", memberId: 4, relatedItemId: row.id });
    expect(log.metadata.settlement).toMatchObject({ settlementId: row.id, payerMemberId: 7, recipientMemberId: 4, amount: "18.50", description: "", occurredAt: payload.occurredAt.toISOString() });
    expect(log.description).toContain("Bereits erfolgte");
    expect(memory.state().entries).toEqual(before);
    expect(getTransactionConnection()).toBeUndefined();
    expect(guard.drizzle).not.toHaveBeenCalled();
  });

  it.each(["transfer", "createdHistory"] as const)("rollt bei %s-Fehler vollständig zurück", async failure => {
    const memory = memoryDatabase({ failure });
    await expect(balanceRouter.createCaller(ctx).createSettlement(payload)).rejects.toThrow("Simulierter Speicherfehler");
    expect(memory.state().settlements).toEqual([]);
    expect(memory.state().activities).toEqual([]);
    expect(memory.rollback).toHaveBeenCalledTimes(1);
    expect(getTransactionConnection()).toBeUndefined();
    expect(guard.drizzle).not.toHaveBeenCalled();
  });

  it("verwendet einen vorhandenen requestlokalen Transaktionskontext ohne verschachtelte Transaktion", async () => {
    const memory = memoryDatabase();
    await runWithTransactionConnection(memory.base, () => balanceRouter.createCaller(ctx).createSettlement(payload), []);
    expect(memory.transaction).not.toHaveBeenCalled();
    expect(memory.state().settlements).toHaveLength(1);
    expect(memory.state().activities).toHaveLength(1);
  });

  it("liefert bei wiederholter UUID mit gleichem Payload ursprüngliches Success und keine Doppelbuchung", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    const first = await caller.createSettlement({ ...payload, requestId: uuid.toUpperCase() });
    memory.members[0].memberName = "Ada umbenannt";
    expect(await caller.createSettlement({ ...payload, description: "" })).toEqual(first);
    expect(memory.state().settlements).toHaveLength(1);
    expect(memory.state().activities).toHaveLength(1);
  });

  it("behandelt Unique-Key-Races auch bei veralteter UUID-Lesesicht idempotent bzw. als CONFLICT", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement(payload);
    memory.options.staleUUIDRead = true;
    expect(await caller.createSettlement(payload)).toEqual({ success: true, settlementId: 1 });
    await expect(caller.createSettlement({ ...payload, amount: 20 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(memory.state().settlements).toHaveLength(1);
    expect(memory.state().activities).toHaveLength(1);
    expect(memory.locks).toContain("settlement:update");
  });

  it("serialisiert parallele identische Requests über die Haushaltssperre", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    const results = await Promise.all([caller.createSettlement(payload), caller.createSettlement(payload), caller.createSettlement(payload)]);
    expect(results).toEqual(Array(3).fill({ success: true, settlementId: 1 }));
    expect(memory.state().settlements).toHaveLength(1);
    expect(memory.state().activities).toHaveLength(1);
    expect(memory.locks.filter(lock => lock === "household:update")).toHaveLength(3);
  });

  it.each([
    { amount: 19 }, { description: "anderer Kommentar" }, { payerMemberId: 10 }, { recipientMemberId: 10 },
    { occurredAt: new Date("2026-11-30T15:20:35.124Z") },
  ])("weist gleiche UUID mit geändertem Payload %j als CONFLICT zurück", async change => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement(payload);
    await expect(caller.createSettlement({ ...payload, ...change })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(memory.state().settlements).toHaveLength(1);
    expect(memory.state().activities).toHaveLength(1);
  });

  it("UUID-Konflikte umfassen andere Erfassende und andere Haushalte", async () => {
    const memory = memoryDatabase();
    await balanceRouter.createCaller(ctx).createSettlement(payload);
    await expect(balanceRouter.createCaller(user2).createSettlement({ ...payload, recordedByMemberId: 7 })).rejects.toMatchObject({ code: "CONFLICT" });
    const foreign = { ...ctx, user: { id: 44 } } as TrpcContext;
    await expect(balanceRouter.createCaller(foreign).createSettlement({ ...payload, householdId: 99, recordedByMemberId: 9 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(memory.state().settlements).toHaveLength(1);
  });

  it("parallel veränderte Payloads erzeugen genau einen Erfolg", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    const results = await Promise.allSettled([caller.createSettlement(payload), caller.createSettlement({ ...payload, amount: 19 })]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(result => result.status === "rejected")).toHaveLength(1);
    expect(memory.state().settlements).toHaveLength(1);
    expect(memory.state().activities).toHaveLength(1);
  });

  it.each([
    { payerMemberId: 4 }, { payerMemberId: 8 }, { payerMemberId: 9 }, { payerMemberId: 999 },
    { recipientMemberId: 8 }, { recipientMemberId: 9 }, { recipientMemberId: 999 },
  ])("weist gleiche, inaktive oder haushaltsfremde Beteiligte %j zurück", async change => {
    const memory = memoryDatabase();
    await expect(balanceRouter.createCaller(ctx).createSettlement({ ...payload, ...change })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(memory.write).not.toHaveBeenCalled();
  });

  it.each([guest, { ...ctx, user: { id: 999 } } as TrpcContext, { ...ctx, user: { id: 0 } } as TrpcContext])("verhindert anonymen oder gefälschten User-Zugriff", async actor => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(actor);
    await expect(caller.createSettlement(payload)).rejects.toMatchObject({ code: actor.user ? "FORBIDDEN" : "UNAUTHORIZED" });
    await expect(caller.settlements(access)).rejects.toMatchObject({ code: actor.user ? "FORBIDDEN" : "UNAUTHORIZED" });
    await expect(caller.removeSettlement(remove(1))).rejects.toMatchObject({ code: actor.user ? "FORBIDDEN" : "UNAUTHORIZED" });
    expect(memory.write).not.toHaveBeenCalled();
  });

  it("prüft User->recordedBy/memberId/editor bei allen neuen Verfahren", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement(payload);
    await expect(caller.createSettlement({ ...payload, recordedByMemberId: 7 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.settlements({ ...access, memberId: 7 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.removeSettlement(remove(1, 7))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.settlements({ householdId: 99, memberId: 4 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(memory.state().settlements[0].deletedAt).toBeNull();
  });

  it("Demo akzeptiert ausschließlich exaktes Haushalt-/Mitgliedspaar im Kontext", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(demo);
    await caller.createSettlement(payload);
    expect(await caller.settlements(access)).toHaveLength(1);
    await expect(caller.createSettlement({ ...payload, recordedByMemberId: 7 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.settlements({ ...access, memberId: 7 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.removeSettlement(remove(1, 7))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(balanceRouter.createCaller({ ...demo, demoHouseholdId: 99 }).settlements(access)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(balanceRouter.createCaller({ ...demo, demoMemberId: undefined }).settlements(access)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await caller.removeSettlement(remove(1));
    expect(memory.state().settlements[0].deletedAt).toBeInstanceOf(Date);
  });

  it("erfassende Person darf zwei ANDERE aktive Mitglieder auswählen", async () => {
    const memory = memoryDatabase();
    await balanceRouter.createCaller(ctx).createSettlement({ ...payload, recipientMemberId: 10 });
    expect(memory.state().settlements[0]).toMatchObject({ recordedByMemberId: 4, payerMemberId: 7, recipientMemberId: 10 });
  });

  it.each([
    { amount: 0 }, { amount: -1 }, { amount: 0.001 }, { amount: 1.234 }, { amount: 9999999.01 }, { amount: Infinity },
    { amount: NaN }, { description: "x".repeat(2001) }, { occurredAt: "ungueltig" }, { occurredAt: new Date(NaN) },
    { occurredAt: null }, { occurredAt: "0999-01-01" }, { requestId: "not-uuid" }, { payerMemberId: 0 }, { householdId: 3.5 },
    { recordedByMemberId: -1 }, { payerMemberId: 7.1 },
  ])("validiert ungültige Werte %j ohne Schreibzugriff", async change => {
    const memory = memoryDatabase({ language: "en" });
    await expect(balanceRouter.createCaller(ctx).createSettlement({ ...payload, ...change } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(memory.write).not.toHaveBeenCalled();
    expect(memory.transaction).not.toHaveBeenCalled();
  });

  it.each([0.01, 0.29, 1.01, 9999999])("akzeptiert gültige Betraggrenze %s und speichert kanonisch zwei Dezimalstellen", async amount => {
    const memory = memoryDatabase();
    await balanceRouter.createCaller(ctx).createSettlement({ ...payload, amount, description: " \nKommentar  ", occurredAt: payload.occurredAt.toISOString() });
    expect(memory.state().settlements[0]).toMatchObject({ amount: amount.toFixed(2), description: " \nKommentar  " });
    expect(memory.state().settlements[0].occurredAt).toEqual(payload.occurredAt);
  });

  it("nimmt leeren Kommentar an und übersetzt Validierungsfehler nach Haushaltssprache", async () => {
    const memory = memoryDatabase({ language: "fr" });
    await expect(balanceRouter.createCaller(ctx).createSettlement({ ...payload, amount: 1.234 })).rejects.toMatchObject({ message: getSettlementErrorText("fr", "amount") });
    await balanceRouter.createCaller(ctx).createSettlement({ ...payload, description: "" });
    expect(memory.state().activities[0].description).toContain("déjà effectué");
  });

  it("Listenzugriffe buchen nichts und verknüpfen nur Ausgleichsaktionen trotz gleicher Balance-Entry-ID", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement(payload);
    const settlementId = memory.state().settlements[0].id;
    memory.state().activities.push({ id: 900, householdId: 3, relatedItemId: settlementId, action: "balance_entry_created", createdAt: new Date() });
    memory.state().activities.push({ id: 901, householdId: 99, relatedItemId: settlementId, action: "balance_settlement_created", createdAt: new Date() });
    memory.state().settlements.push({ ...memory.state().settlements[0], id: 999, householdId: 99 });
    const writes = memory.write.mock.calls.length;
    const listed = await caller.settlements(access);
    expect(listed).toHaveLength(1);
    expect(listed[0].historyActivityId).toBe(1);
    expect(listed[0]).toMatchObject({ amount: "18.50", requestId: uuid });
    expect(memory.write).toHaveBeenCalledTimes(writes);
  });

  it("storniert mit Momentaufnahme und belässt UUID, Ausgaben und Arbeitszeit unverändert", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement({ ...payload, description: "Bargeld" });
    const entries = structuredClone(memory.state().entries);
    memory.members[0].memberName = "Neuer Name";
    expect(await caller.removeSettlement(remove(1))).toEqual({ success: true });
    const row = memory.state().settlements[0];
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(row.requestId).toBe(uuid);
    const history = memory.state().activities[1];
    expect(history.action).toBe("balance_settlement_deleted");
    expect(history.metadata.settlement).toMatchObject({ settlementId: 1, payerMemberName: "Ben", recipientMemberName: "Ada", amount: "18.50", description: "Bargeld", occurredAt: payload.occurredAt.toISOString(), deletedAt: row.deletedAt.toISOString() });
    expect(await caller.settlements(access)).toEqual([]);
    expect(memory.state().entries).toEqual(entries);
    expect(await caller.createSettlement({ ...payload, description: "Bargeld" })).toEqual({ success: true, settlementId: 1 });
    expect(memory.state().settlements[0].deletedAt).toBeInstanceOf(Date);
    expect(memory.state().activities).toHaveLength(2);
  });

  it("Storno ist wiederholbar und parallel ohne doppelte History, auch nach fünf Tagen", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement(payload);
    await Promise.all([caller.removeSettlement(remove(1)), caller.removeSettlement(remove(1))]);
    memory.state().settlements[0].createdAt = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    expect(await caller.removeSettlement(remove(1))).toEqual({ success: true });
    expect(memory.state().activities).toHaveLength(2);
  });

  it("nur erfassende Person darf stornieren und aktives Storno endet nach fünf Tagen", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement(payload);
    await expect(balanceRouter.createCaller(user2).removeSettlement(remove(1, 7))).rejects.toMatchObject({ code: "FORBIDDEN", message: getSettlementErrorText("de", "recorderOnly") });
    memory.state().settlements[0].createdAt = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000 - 1000);
    await expect(caller.removeSettlement(remove(1))).rejects.toMatchObject({ code: "FORBIDDEN", message: getSettlementErrorText("de", "expired") });
    await expect(caller.removeSettlement(remove(999))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(memory.state().settlements[0].deletedAt).toBeNull();
    expect(memory.state().activities).toHaveLength(1);
  });

  it("rollt Storno bei Historyfehler zurück", async () => {
    const memory = memoryDatabase({ failure: "deletedHistory" });
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement(payload);
    await expect(caller.removeSettlement(remove(1))).rejects.toThrow("Simulierter Speicherfehler");
    expect(memory.state().settlements[0].deletedAt).toBeNull();
    expect(memory.state().activities).toHaveLength(1);
    expect(memory.rollback).toHaveBeenCalledTimes(1);
  });

  it("settlementSuggestions berücksichtigt alle Transfers ohne Limit und liest ohne Buchungen", async () => {
    const memory = memoryDatabase();
    const caller = balanceRouter.createCaller(ctx);
    await caller.createSettlement({ ...payload, amount: 0.01 });
    const first = memory.state().settlements[0];
    memory.state().settlements = Array.from({ length: 250 }, (_, index) => ({ ...first, id: index + 1, requestId: `seed-${index}` }));
    const writes = memory.write.mock.calls.length;
    memory.selectLimit.mockClear();
    const result = await runWithTransactionConnection(memory.base, () => caller.settlementSuggestions(access), []);
    expect(result).toEqual({ totalPaymentCents: 6000, participantCount: 4, suggestions: [
      { payerMemberId: 7, payerMemberName: "Ben", recipientMemberId: 4, recipientMemberName: "Ada", amountCents: 1250 },
      { payerMemberId: 10, payerMemberName: "Cora", recipientMemberId: 4, recipientMemberName: "Ada", amountCents: 1500 },
      { payerMemberId: 12, payerMemberName: "Ohne Konto", recipientMemberId: 4, recipientMemberName: "Ada", amountCents: 1500 },
    ] });
    expect(memory.write).toHaveBeenCalledTimes(writes);
    expect(memory.selectLimit.mock.calls.filter(([table]) => table === balanceSettlements)).toEqual([]);
  });
});

const participants = [{ id: 1, memberName: "Ada", isActive: true }, { id: 2, memberName: "Ben", isActive: true }];
const expense = [{ memberId: 1, entryType: "payment" as const, amount: "60.00" }];
const transfer = (amount: unknown, extras: Partial<BalanceSettlement> = {}) => ({ payerMemberId: 2, recipientMemberId: 1, amount, ...extras });

describe("Centgenaue Vorschläge mit erfolgten Ausgleichszahlungen", () => {
  it.each([
    [10, 2, 1, 2000], [30, null, null, 0], [40, 1, 2, 1000],
  ])("Teilzahlung/Ausgleich/Überzahlung %s", (amount, payer, recipient, remaining) => {
    const result = calculateBalanceSettlementSuggestions(expense, participants, [transfer(amount)]);
    expect(result.totalPaymentCents).toBe(6000);
    expect(result.participantCount).toBe(2);
    expect(result.suggestions).toEqual(remaining ? [{ payerMemberId: payer, payerMemberName: payer === 1 ? "Ada" : "Ben", recipientMemberId: recipient, recipientMemberName: recipient === 1 ? "Ada" : "Ben", amountCents: remaining }] : []);
  });

  it("erzeugt Rückzahlung ohne Gesamtausgaben, Arbeitszeiten werden nie umgerechnet", () => {
    const result = calculateBalanceSettlementSuggestions([{ memberId: 1, entryType: "work" }], participants, [transfer("8.50")]);
    expect(result).toEqual({ totalPaymentCents: 0, participantCount: 2, suggestions: [{ payerMemberId: 1, payerMemberName: "Ada", recipientMemberId: 2, recipientMemberName: "Ben", amountCents: 850 }] });
  });

  it("mehrere Teilzahlungen und gegenläufige Zahlungen werden netto verrechnet", () => {
    const result = calculateBalanceSettlementSuggestions(expense, participants, [transfer(10), transfer(15), transfer(5, { payerMemberId: 1, recipientMemberId: 2 })]);
    expect(result.suggestions[0].amountCents).toBe(1000);
    expect(result.totalPaymentCents).toBe(6000);
  });

  it("ignoriert stornierte, ungültige, gleiche und fremde/inaktive Beteiligte beidseitig", () => {
    const result = calculateBalanceSettlementSuggestions(expense, participants.concat({ id: 3, memberName: "Inaktiv", isActive: false }), [
      transfer(999, { deletedAt: new Date() }), transfer(999, { payerMemberId: 1 }), transfer(999, { payerMemberId: 3 }),
      transfer(999, { recipientMemberId: 3 }), transfer(999, { payerMemberId: 999 }), transfer(NaN), transfer(-1), transfer(Infinity),
      transfer(1.234), transfer(9999999.01),
    ]);
    expect(result).toEqual(calculateBalanceSettlementSuggestions(expense, participants));
  });

  it("behält die stabile ID-basierte Restcentverteilung bei", () => {
    const three = participants.concat({ id: 3, memberName: "Cora", isActive: true });
    const result = calculateBalanceSettlementSuggestions([{ memberId: 1, entryType: "payment", amount: "10.00" }], three.reverse(), [transfer("3.33")]);
    expect(result).toEqual({ totalPaymentCents: 1000, participantCount: 3, suggestions: [{ payerMemberId: 3, payerMemberName: "Cora", recipientMemberId: 1, recipientMemberName: "Ada", amountCents: 333 }] });
  });
});

describe("Gemeinsame Ausgleichstexte", () => {
  it.each(["de", "en", "es", "fr", "zh", "tr", "ar"])("übersetzt History und alle Fehler für %s", language => {
    const input = { language, payerMemberName: "Ada", recipientMemberName: "Ben", amount: "12.50", description: "Kommentar" };
    const created = formatBalanceSettlementActivityText({ ...input, event: "created" });
    const deleted = formatBalanceSettlementActivityText({ ...input, event: "deleted" });
    expect(created).toContain("Ada");
    expect(created).toContain("Ben");
    expect(created).toContain("Kommentar");
    expect(deleted).not.toEqual(created);
    const keys: SettlementErrorKey[] = ["unauthorized", "forbidden", "invalidInput", "invalidMembers", "amount", "date", "description", "requestId", "conflict", "notFound", "recorderOnly", "expired", "database"];
    for (const key of keys) {
      expect(getSettlementErrorText(language, key)).toBeTruthy();
      if (language !== "de") expect(getSettlementErrorText(language, key)).not.toBe(getSettlementErrorText("de", key));
    }
  });

  it("normalisiert Sprachvarianten sicher und fällt auf Deutsch zurück", () => {
    expect(getSettlementErrorText("en-GB", "amount")).toBe(getSettlementErrorText("en", "amount"));
    expect(getSettlementErrorText("EN_gb", "amount")).toBe(getSettlementErrorText("en", "amount"));
    expect(getSettlementErrorText("constructor", "amount")).toBe(getSettlementErrorText("de", "amount"));
  });
});
