import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activityHistory,
  balanceEntries,
  type HouseholdMember,
  type Task,
} from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import {
  getTransactionConnection,
  type DatabaseConnection,
} from "./dbTransactionContext";
import { notifyTaskCompleted } from "./notificationHelpers";
import { tasksRouter } from "./routers/tasks";
import { isTaskRecurring } from "./routers/taskCompletion";

// Ausschließlich lokale Funktionen; das echte DB-Modul wird nie geladen.
vi.mock("./db", () => {
  const names = [
    "getTasks",
    "getTaskById",
    "createTask",
    "updateTask",
    "deleteTask",
    "createActivityLog",
    "getHouseholdMembers",
    "getHouseholdMemberById",
    "createTaskRotationExclusions",
    "getDb",
    "getHouseholdById",
    "getAllHouseholds",
    "getRotationSchedule",
    "setRotationSchedule",
    "extendRotationSchedule",
    "shiftRotationSchedule",
    "deleteRotationOccurrence",
    "skipRotationOccurrence",
    "moveRotationOccurrence",
    "calcOccurrenceNumber",
    "upsertOccurrenceNoteByDate",
    "getSkippedOccurrenceNumbers",
    "getRealRotationSchedule",
    "dateToWallClockString",
    "getLinkedShoppingItems",
    "deleteShoppingItem",
    "addInventoryItem",
  ];
  return Object.fromEntries(names.map(name => [name, vi.fn()]));
});
vi.mock("./notificationHelpers", () => ({
  notifyTaskAssigned: vi.fn(),
  notifyTaskCompleted: vi.fn(),
  notifyCommentAdded: vi.fn(),
  createNotification: vi.fn(),
}));
vi.mock("./routers/taskCompletion", () => ({
  isTaskRecurring: vi.fn(() => false),
  handleRecurringCompletion: vi.fn(),
  advanceByInterval: vi.fn(),
}));

const now = new Date("2026-11-23T12:00:00Z");
const members: HouseholdMember[] = [4, 7].map(id => ({
  id,
  householdId: 3,
  memberName: id === 4 ? "Ada" : "Ben",
  isActive: true,
  userId: null,
  passwordHash: null,
  photoUrl: null,
  lastActivityViewedAt: null,
  createdAt: now,
  updatedAt: now,
}));
const task = {
  id: 21,
  householdId: 3,
  name: "Gartenhaus",
  assignedTo: [4],
  frequency: "once",
  dueDate: null,
  projectIds: [],
  variableInputNames: [],
  createdBy: 7,
} as unknown as Task;
const payment = {
  entryType: "payment" as const,
  amount: 18.5,
  memberId: 4,
  description: "Holz",
};
const work = {
  entryType: "work" as const,
  minutes: 90,
  memberId: 7,
  description: "Aufbau",
};
const payload = {
  taskId: 21,
  householdId: 3,
  memberId: 4,
  comment: "Lieferung geprüft.\n  Schrauben fehlen noch!",
  balanceEfforts: [payment, work],
};
const caller = () =>
  tasksRouter.createCaller({ user: null, req: {}, res: {} } as TrpcContext);

type Mutation = "completeTask" | "addMilestone";
type Effect = {
  kind: "update" | "activity" | "balance" | "balanceLog";
  row: Record<string, unknown>;
};

function mockedTransaction(failBalanceLog = false) {
  const staged: Effect[] = [];
  const committed: Effect[] = [];
  const rollback = vi.fn();
  const failure = new Error("Bilanz-Log fehlgeschlagen");
  const tx = {
    transaction: vi.fn(() => {
      throw new Error("Unerlaubte verschachtelte Transaktion");
    }),
    insert: vi.fn((table: unknown) => ({
      values: vi.fn(async (row: Record<string, unknown>) => {
        expect(getTransactionConnection()).toBe(tx);
        if (table === activityHistory && failBalanceLog) throw failure;
        staged.push({
          kind: table === balanceEntries ? "balance" : "balanceLog",
          row,
        });
        return [
          {
            insertId:
              101 + staged.filter(({ kind }) => kind === "balance").length,
          },
        ];
      }),
    })),
  };
  const transaction = vi.fn(
    async (callback: (tx: DatabaseConnection) => Promise<unknown>) => {
      try {
        const result = await callback(tx as unknown as DatabaseConnection);
        committed.push(...staged);
        return result;
      } catch (error) {
        rollback();
        staged.length = 0;
        throw error;
      }
    }
  );
  const baseDb = { transaction } as unknown as DatabaseConnection;
  vi.mocked(db.getDb).mockImplementation(
    async () => getTransactionConnection() ?? baseDb
  );
  vi.mocked(db.updateTask).mockImplementation(async (_id, row) => {
    expect(getTransactionConnection()).toBe(tx);
    staged.push({ kind: "update", row: row as Record<string, unknown> });
  });
  vi.mocked(db.createActivityLog).mockImplementation(async row => {
    expect(getTransactionConnection()).toBe(tx);
    staged.push({
      kind: "activity",
      row: row as unknown as Record<string, unknown>,
    });
    return 701;
  });
  vi.mocked(notifyTaskCompleted).mockImplementation(async () => {
    expect(getTransactionConnection()).toBeUndefined();
    expect(committed.length).toBeGreaterThan(0);
  });
  return { transaction, tx, staged, committed, rollback, failure };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.getTasks).mockResolvedValue([task]);
  vi.mocked(db.getHouseholdMembers).mockResolvedValue(members);
  vi.mocked(db.getHouseholdMemberById).mockResolvedValue(members[0]);
  vi.mocked(db.getHouseholdById).mockResolvedValue({
    language: "de",
  } as NonNullable<Awaited<ReturnType<typeof db.getHouseholdById>>>);
  vi.mocked(db.getLinkedShoppingItems).mockResolvedValue([]);
  // Rücksetzen darf die Kontrollbedingung des Recurring-Mocks nicht verändern.
  vi.mocked(isTaskRecurring).mockReturnValue(false);
  vi.mocked(db.getDb).mockImplementation(async () => {
    throw new Error("Unerwarteter DB-Zugriff");
  });
});

describe.each(["completeTask", "addMilestone"] as Mutation[])(
  "Tasks-Router %s mit Bilanzaufwand",
  mutation => {
    it.each([
      ["partielle Zahlung", { ...payment, amount: undefined }],
      ["Minuten nicht ganzzahlig", { ...work, minutes: 1.5 }],
      ["Betrag zu groß", { ...payment, amount: 9999999.01 }],
      ["Zweck leer", { ...work, description: "  " }],
    ])(
      "validiert %s vor DB-Zugriff und jeder Taskmutation",
      async (_label, row) => {
        await expect(
          caller()[mutation]({ ...payload, balanceEfforts: [payment, row] })
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
        expect(db.getDb).not.toHaveBeenCalled();
        expect(db.getTasks).not.toHaveBeenCalled();
        expect(db.updateTask).not.toHaveBeenCalled();
        expect(db.createActivityLog).not.toHaveBeenCalled();
      }
    );

    it("prüft auch eine später ausgewählte unbekannte Person vor Taskmutation oder Abschlusslog", async () => {
      const { transaction, tx, committed, rollback } = mockedTransaction();
      vi.mocked(db.getHouseholdMembers).mockResolvedValue([members[0]]);
      await expect(caller()[mutation](payload)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(rollback).toHaveBeenCalledTimes(1);
      expect(db.updateTask).not.toHaveBeenCalled();
      expect(db.createActivityLog).not.toHaveBeenCalled();
      expect(tx.insert).not.toHaveBeenCalled();
      expect(committed).toEqual([]);
      expect(notifyTaskCompleted).not.toHaveBeenCalled();
    });

    it("speichert Herkunftslog, Posten und Bilanzlogs in einer einzigen gemeinsamen Transaktion", async () => {
      const { transaction, tx, committed } = mockedTransaction();
      expect(await caller()[mutation](payload)).toMatchObject({
        success: true,
      });
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(tx.transaction).not.toHaveBeenCalled();
      const activity = committed.find(({ kind }) => kind === "activity");
      expect(activity?.row).toMatchObject({
        action: mutation === "completeTask" ? "completed" : "milestone",
        comment: payload.comment,
      });
      const entries = committed.filter(({ kind }) => kind === "balance");
      const logs = committed.filter(({ kind }) => kind === "balanceLog");
      expect(entries).toHaveLength(2);
      expect(logs).toHaveLength(2);
      expect(
        entries.map(({ row }) => [
          row.memberId,
          row.entryType,
          row.amount,
          row.minutes,
        ])
      ).toEqual([
        [4, "payment", "18.50", null],
        [7, "work", null, 90],
      ]);
      for (const { row } of entries) {
        expect(row).toMatchObject({
          sourceType: mutation === "completeTask" ? "task" : "milestone",
          sourceId: 21,
          sourceLabel: "Gartenhaus",
          sourceActivityId: 701,
          completionComment: payload.comment,
        });
      }
      for (const { row } of logs)
        expect(row).toMatchObject({
          metadata: { balance: { sourceActivityId: 701 } },
          comment: payload.comment,
        });
      expect(notifyTaskCompleted).toHaveBeenCalledTimes(
        mutation === "completeTask" ? 1 : 0
      );
    });

    it("rollt bei Bilanz-Logfehler auch Taskmutation und Abschluss-/Zwischenziellog zurück", async () => {
      const { transaction, committed, staged, rollback, failure } =
        mockedTransaction(true);
      await expect(caller()[mutation](payload)).rejects.toThrow(
        failure.message
      );
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(rollback).toHaveBeenCalledTimes(1);
      expect(committed).toEqual([]);
      expect(staged).toEqual([]);
      expect(notifyTaskCompleted).not.toHaveBeenCalled();
      expect(getTransactionConnection()).toBeUndefined();
    });
  }
);
