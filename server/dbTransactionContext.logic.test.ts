import { beforeEach, describe, expect, it, vi } from "vitest";
import { activityHistory, balanceEntries } from "../drizzle/schema";
import {
  saveTaskBalanceEfforts,
  withTaskBalanceTransaction,
} from "./balanceTaskEfforts";
import {
  afterTaskCommit,
  getTransactionConnection,
  runWithTransactionConnection,
  type DatabaseConnection,
} from "./dbTransactionContext";
import { getDb } from "./db";

vi.mock("./db", () => ({
  getDb: vi.fn(),
  getHouseholdMembers: vi.fn(),
  getHouseholdMemberById: vi.fn(),
}));

function connection(label: string): DatabaseConnection {
  return { label } as unknown as DatabaseConnection;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getDb).mockImplementation(async () => {
    throw new Error("Unerwarteter DB-Zugriff");
  });
  expect(getTransactionConnection()).toBeUndefined();
});

describe("Request-lokaler DB-Transaktionskontext", () => {
  it("bindet die Verbindung über await und entfernt sie nach Erfolg", async () => {
    const tx = connection("eins");
    const result = await runWithTransactionConnection(tx, async () => {
      expect(getTransactionConnection()).toBe(tx);
      await Promise.resolve();
      expect(getTransactionConnection()).toBe(tx);
      return 42;
    }, []);
    expect(result).toBe(42);
    expect(getTransactionConnection()).toBeUndefined();
  });

  it("entfernt den Scope auch nach einer Exception", async () => {
    const failure = new Error("Abbruch");
    await expect(
      runWithTransactionConnection(
        connection("eins"),
        async () => {
          await Promise.resolve();
          throw failure;
        },
        []
      )
    ).rejects.toBe(failure);
    expect(getTransactionConnection()).toBeUndefined();
  });

  it("stellt nach einem verschachtelten Scope die äußere Verbindung wieder her", async () => {
    const outer = connection("außen");
    const inner = connection("innen");
    await runWithTransactionConnection(outer, async () => {
      await runWithTransactionConnection(inner, async () => {
        await Promise.resolve();
        expect(getTransactionConnection()).toBe(inner);
      }, []);
      expect(getTransactionConnection()).toBe(outer);
    }, []);
    expect(getTransactionConnection()).toBeUndefined();
  });

  it("isoliert zwei garantiert überlappende parallele Anfragen und ihre After-Commit-Queues", async () => {
    const txA = connection("A");
    const txB = connection("B");
    const aStarted = deferred();
    const bStarted = deferred();
    const release = deferred();
    const queueA: Array<() => Promise<void>> = [];
    const queueB: Array<() => Promise<void>> = [];
    const notifyA = vi.fn(async () => {});
    const notifyB = vi.fn(async () => {});
    const requestA = runWithTransactionConnection(
      txA,
      async () => {
        await afterTaskCommit(notifyA);
        aStarted.resolve();
        await bStarted.promise;
        expect(getTransactionConnection()).toBe(txA);
        await release.promise;
        expect(getTransactionConnection()).toBe(txA);
        return "A";
      },
      queueA
    );
    const requestB = runWithTransactionConnection(
      txB,
      async () => {
        await aStarted.promise;
        await afterTaskCommit(notifyB);
        bStarted.resolve();
        expect(getTransactionConnection()).toBe(txB);
        await release.promise;
        expect(getTransactionConnection()).toBe(txB);
        return "B";
      },
      queueB
    );
    await Promise.all([aStarted.promise, bStarted.promise]);
    expect(getTransactionConnection()).toBeUndefined();
    expect(queueA).toEqual([notifyA]);
    expect(queueB).toEqual([notifyB]);
    expect(notifyA).not.toHaveBeenCalled();
    expect(notifyB).not.toHaveBeenCalled();
    release.resolve();
    expect(await Promise.all([requestA, requestB])).toEqual(["A", "B"]);
    expect(getTransactionConnection()).toBeUndefined();
  });

  it("führt After-Commit außerhalb einer Transaktion unmittelbar aus und wartet darauf", async () => {
    const finished = deferred();
    const work = vi.fn(async () => {
      await finished.promise;
    });
    const pending = afterTaskCommit(work);
    expect(work).toHaveBeenCalledTimes(1);
    finished.resolve();
    await pending;
  });
});

describe("Gemeinsame Task-/Bilanztransaktion", () => {
  it("öffnet ohne Aufwände keine DB-Verbindung und gibt das Arbeitsergebnis weiter", async () => {
    const work = vi.fn(async () => ({ success: true }));
    expect(await withTaskBalanceTransaction(false, work)).toEqual({
      success: true,
    });
    expect(work).toHaveBeenCalledTimes(1);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("verwendet eine bestehende Transaktion ohne nested transaction oder getDb", async () => {
    const tx = connection("vorhanden");
    await runWithTransactionConnection(tx, async () => {
      const work = vi.fn(async () => {
        expect(getTransactionConnection()).toBe(tx);
        return "fertig";
      });
      expect(await withTaskBalanceTransaction(true, work)).toBe("fertig");
      expect(work).toHaveBeenCalledTimes(1);
    }, []);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("führt Benachrichtigungen erst nach Commit und außerhalb des DB-Scopes in Reihenfolge aus", async () => {
    const events: string[] = [];
    const tx = connection("tx");
    const transaction = vi.fn(
      async (callback: (tx: DatabaseConnection) => Promise<unknown>) => {
        events.push("begin");
        const result = await callback(tx);
        expect(getTransactionConnection()).toBeUndefined();
        events.push("commit");
        return result;
      }
    );
    vi.mocked(getDb).mockResolvedValue({
      transaction,
    } as unknown as DatabaseConnection);
    const result = await withTaskBalanceTransaction(true, async () => {
      expect(getTransactionConnection()).toBe(tx);
      events.push("task mutation");
      await afterTaskCommit(async () => {
        expect(getTransactionConnection()).toBeUndefined();
        events.push("notify 1");
      });
      await afterTaskCommit(async () => {
        events.push("notify 2");
      });
      expect(events).toEqual(["begin", "task mutation"]);
      return { activityId: 701 };
    });
    expect(result).toEqual({ activityId: 701 });
    expect(events).toEqual([
      "begin",
      "task mutation",
      "commit",
      "notify 1",
      "notify 2",
    ]);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(getDb).toHaveBeenCalledTimes(1);
  });

  it("rollt Taskmutation und Posten beim Logfehler zurück und versendet keine Benachrichtigung", async () => {
    const staged: unknown[] = [];
    const committed: unknown[] = [];
    const failure = new Error("Bilanz-Log fehlgeschlagen");
    const notify = vi.fn(async () => {});
    const rollback = vi.fn();
    const tx = {
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (row: unknown) => {
          if (table === activityHistory) throw failure;
          staged.push({ table, row });
          return [{ insertId: 101 }];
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
    // Der getDb-Mock bildet nur das Scope-Routing ab; keine echte DB wird importiert/verwendet.
    vi.mocked(getDb).mockImplementation(
      async () => getTransactionConnection() ?? baseDb
    );
    const entry = {
      householdId: 3,
      recordedByMemberId: 4,
      memberId: 7,
      memberName: "Ben",
      entryType: "work" as const,
      amount: null,
      minutes: 90,
      description: "Aufbau",
      sourceType: "task" as const,
      sourceId: 21,
      sourceLabel: "Gartenhaus",
      completionComment: "Fertig",
      sourceActivityId: 0,
      occurredAt: new Date(),
    };
    await expect(
      withTaskBalanceTransaction(true, async () => {
        staged.push({ taskId: 21, isCompleted: true });
        staged.push({ action: "completed", activityId: 701 });
        await afterTaskCommit(notify);
        await saveTaskBalanceEfforts([entry], 701, "de");
      })
    ).rejects.toBe(failure);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.insert.mock.calls.map(([table]) => table)).toEqual([
      balanceEntries,
      activityHistory,
    ]);
    expect(rollback).toHaveBeenCalledTimes(1);
    expect(committed).toEqual([]);
    expect(staged).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
    expect(getTransactionConnection()).toBeUndefined();
  });

  it("lässt auch bei einem Commitfehler die Benachrichtigungsqueue unberührt", async () => {
    const failure = new Error("Commit fehlgeschlagen");
    const notify = vi.fn(async () => {});
    const tx = connection("tx");
    const transaction = vi.fn(
      async (callback: (tx: DatabaseConnection) => Promise<unknown>) => {
        await callback(tx);
        throw failure;
      }
    );
    vi.mocked(getDb).mockResolvedValue({
      transaction,
    } as unknown as DatabaseConnection);
    await expect(
      withTaskBalanceTransaction(true, async () => {
        await afterTaskCommit(notify);
      })
    ).rejects.toBe(failure);
    expect(notify).not.toHaveBeenCalled();
    expect(getTransactionConnection()).toBeUndefined();
  });

  it("behandelt Benachrichtigungsfehler nach Commit nicht als fehlgeschlagene Speicherung", async () => {
    const error = new Error("Push-Dienst nicht erreichbar");
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      const later = vi.fn(async () => {});
      const transaction = vi.fn(
        async (callback: (tx: DatabaseConnection) => Promise<unknown>) =>
          callback(connection("tx"))
      );
      vi.mocked(getDb).mockResolvedValue({
        transaction,
      } as unknown as DatabaseConnection);
      expect(
        await withTaskBalanceTransaction(true, async () => {
          await afterTaskCommit(async () => {
            throw error;
          });
          await afterTaskCommit(later);
          return "gespeichert";
        })
      ).toBe("gespeichert");
      expect(consoleError).toHaveBeenCalledWith(
        "Benachrichtigung nach Abschluss fehlgeschlagen:",
        error
      );
      expect(later).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("führt bei nicht verfügbarer DB weder Mutation noch Benachrichtigung aus", async () => {
    const work = vi.fn(async () => {});
    vi.mocked(getDb).mockResolvedValue(null);
    await expect(withTaskBalanceTransaction(true, work)).rejects.toThrow(
      "Datenbank nicht verfügbar"
    );
    expect(work).not.toHaveBeenCalled();
    expect(getTransactionConnection()).toBeUndefined();
  });
});
