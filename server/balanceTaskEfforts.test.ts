import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activityHistory,
  balanceEntries,
  type HouseholdMember,
} from "../drizzle/schema";
import {
  prepareTaskBalanceEfforts,
  saveTaskBalanceEfforts,
  taskBalanceEffortsSchema,
} from "./balanceTaskEfforts";
import { getDb, getHouseholdMembers } from "./db";

// Kein importActual: auch ein versehentlicher zusätzlicher DB-Helfer darf keine echte DB erreichen.
vi.mock("./db", () => ({
  getDb: vi.fn(),
  getHouseholdMembers: vi.fn(),
  getHouseholdMemberById: vi.fn(),
}));

const payment = {
  memberId: 4,
  entryType: "payment" as const,
  amount: 18.5,
  description: "Holz",
};
const work = {
  memberId: 7,
  entryType: "work" as const,
  minutes: 90,
  description: "Aufbau",
};
const occurredAt = new Date("2026-11-23T12:00:00.000Z");

function member(id: number, householdId = 3, isActive = true): HouseholdMember {
  return {
    id,
    householdId,
    memberName: id === 4 ? "Ada" : "Ben",
    isActive,
    userId: null,
    passwordHash: null,
    photoUrl: null,
    lastActivityViewedAt: null,
    createdAt: occurredAt,
    updatedAt: occurredAt,
  };
}

function preparation(
  overrides: Partial<Parameters<typeof prepareTaskBalanceEfforts>[0]> = {}
) {
  return {
    householdId: 3,
    memberId: 4,
    task: { id: 21, name: "Gartenhaus" },
    sourceType: "task" as const,
    comment: "Lieferung geprüft.\n  Schrauben fehlen!",
    efforts: [payment, work],
    ...overrides,
  };
}

function databaseMock() {
  const writes: { table: unknown; row: Record<string, unknown> }[] = [];
  let nextEntryId = 101;
  const insert = vi.fn((table: unknown) => ({
    values: vi.fn(async (row: Record<string, unknown>) => {
      writes.push({ table, row });
      return [{ insertId: table === balanceEntries ? nextEntryId++ : 900 }];
    }),
  }));
  const tx = { insert };
  const transaction = vi.fn(
    async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx)
  );
  const outsideInsert = vi.fn(() => {
    throw new Error("Schreiben außerhalb der Transaktion");
  });
  const db = { transaction, insert: outsideInsert };
  vi.mocked(getDb).mockResolvedValue(
    db as unknown as NonNullable<Awaited<ReturnType<typeof getDb>>>
  );
  return { writes, tx, transaction, outsideInsert };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getHouseholdMembers).mockResolvedValue([member(4), member(7)]);
  vi.mocked(getDb).mockImplementation(async () => {
    throw new Error("Unerwarteter DB-Zugriff");
  });
});

describe("Zod-Schema für Aufgaben-Bilanzaufwände", () => {
  it("akzeptiert optionale, leere und mehrere vollständige Aufwände", () => {
    expect(taskBalanceEffortsSchema.parse(undefined)).toBeUndefined();
    expect(taskBalanceEffortsSchema.parse([])).toEqual([]);
    expect(taskBalanceEffortsSchema.parse([payment, work])).toEqual([
      payment,
      work,
    ]);
  });

  it("trimmt nur den Aufwandszweck und lässt die Eingabe unverändert", () => {
    const input = [{ ...payment, description: "  Holz\n  und Schrauben  " }];
    const before = structuredClone(input);
    expect(taskBalanceEffortsSchema.parse(input)[0].description).toBe(
      "Holz\n  und Schrauben"
    );
    expect(input).toEqual(before);
  });

  it("akzeptiert alle inklusiven Betrags- und Minutengrenzen", () => {
    expect(
      taskBalanceEffortsSchema.safeParse([
        { ...payment, amount: 0.01 },
        { ...payment, amount: 9999999 },
        { ...work, minutes: 1 },
        { ...work, minutes: 1440 },
      ]).success
    ).toBe(true);
  });

  it("erlaubt fehlende Personen-ID als Fallback, nicht fehlende Typdaten", () => {
    expect(
      taskBalanceEffortsSchema.safeParse([{ ...payment, memberId: undefined }])
        .success
    ).toBe(true);
  });

  it.each([
    ["fehlender Betrag", { ...payment, amount: undefined }],
    ["fehlende Minuten", { ...work, minutes: undefined }],
    ["Typ fehlt", { memberId: 4, amount: 10, description: "Holz" }],
    ["falscher Typ", { ...payment, entryType: "shopping" }],
    ["Zweck fehlt", { ...payment, description: undefined }],
    ["Zweck leer", { ...payment, description: "" }],
    ["Zweck nur Whitespace", { ...payment, description: " \n\t " }],
    ["Zweck zu lang", { ...payment, description: "x".repeat(2001) }],
    ["ID null", { ...payment, memberId: null }],
    ["ID null/zero", { ...payment, memberId: 0 }],
    ["ID negativ", { ...payment, memberId: -1 }],
    ["ID gebrochen", { ...payment, memberId: 1.5 }],
    ["ID String", { ...payment, memberId: "4" }],
    ["Betrag null", { ...payment, amount: null }],
    ["Betrag null/zero", { ...payment, amount: 0 }],
    ["Betrag unter Grenze", { ...payment, amount: 0.009 }],
    ["Betrag negativ", { ...payment, amount: -1 }],
    ["Betrag über Grenze", { ...payment, amount: 9999999.01 }],
    ["Betrag mit Teil-Cent", { ...payment, amount: 1.005 }],
    ["Betrag mit drei Nachkommastellen", { ...payment, amount: 18.555 }],
    ["Betrag NaN", { ...payment, amount: NaN }],
    ["Betrag Infinity", { ...payment, amount: Infinity }],
    ["Betrag Komma-String", { ...payment, amount: "18,50" }],
    ["Minuten null", { ...work, minutes: null }],
    ["Minuten null/zero", { ...work, minutes: 0 }],
    ["Minuten negativ", { ...work, minutes: -1 }],
    ["Minuten gebrochen", { ...work, minutes: 1.5 }],
    ["Minuten über Grenze", { ...work, minutes: 1441 }],
    ["Minuten NaN", { ...work, minutes: NaN }],
    ["Minuten Infinity", { ...work, minutes: Infinity }],
    ["Minuten String", { ...work, minutes: "90" }],
    [
      "nur falsches Wertefeld",
      { entryType: "payment", minutes: 90, description: "Holz" },
    ],
    ["partielle leere Zeile", {}],
    ["Zeile null", null],
  ])(
    "weist die gesamte Eingabe bei %s zurück, auch neben einer gültigen Zeile",
    (_label, row) => {
      expect(taskBalanceEffortsSchema.safeParse([work, row]).success).toBe(
        false
      );
    }
  );

  it("liefert fehlende Pflichtfelder am exakten Zeilen-/Feldpfad", () => {
    const result = taskBalanceEffortsSchema.safeParse([
      { ...payment, amount: undefined },
      { ...work, minutes: undefined },
    ]);
    expect(result.success).toBe(false);
    if (result.success)
      throw new Error("Ungültige Teilzeilen wurden akzeptiert");
    expect(result.error.issues.map(issue => issue.path)).toEqual([
      [0, "amount"],
      [1, "minutes"],
    ]);
  });

  it("akzeptiert 50 Zeilen und Zwecklänge 2000, lehnt 51 Zeilen ab", () => {
    expect(
      taskBalanceEffortsSchema.safeParse(
        Array.from({ length: 50 }, () => payment)
      ).success
    ).toBe(true);
    expect(
      taskBalanceEffortsSchema.safeParse(
        Array.from({ length: 51 }, () => payment)
      ).success
    ).toBe(false);
    expect(
      taskBalanceEffortsSchema.safeParse([
        { ...payment, description: ` ${"x".repeat(2000)} ` },
      ]).success
    ).toBe(true);
  });
});

describe("Mitgliedsprüfung vor Aufwandsspeicherung", () => {
  it.each([undefined, []])(
    "benötigt ohne Aufwände %j weder Mitglieder noch DB",
    async efforts => {
      expect(await prepareTaskBalanceEfforts(preparation({ efforts }))).toEqual(
        []
      );
      expect(getHouseholdMembers).not.toHaveBeenCalled();
      expect(getDb).not.toHaveBeenCalled();
    }
  );

  it("prüft den Haushalt und erstellt Posten ohne dabei zu schreiben", async () => {
    const input = preparation();
    const before = structuredClone(input);
    const prepared = await prepareTaskBalanceEfforts(input);
    expect(getHouseholdMembers).toHaveBeenCalledTimes(1);
    expect(getHouseholdMembers).toHaveBeenCalledWith(3);
    expect(getDb).not.toHaveBeenCalled();
    expect(prepared).toHaveLength(2);
    expect(prepared[0]).toMatchObject({
      memberId: 4,
      memberName: "Ada",
      sourceId: 21,
      sourceActivityId: 0,
    });
    expect(prepared[1]).toMatchObject({
      memberId: 7,
      memberName: "Ben",
      recordedByMemberId: 4,
    });
    expect(input).toEqual(before);
  });

  it.each(["abwesend", "inaktiv"])(
    "weist erfassendes Mitglied %s vor DB-Zugriff zurück",
    async state => {
      vi.mocked(getHouseholdMembers).mockResolvedValue(
        state === "abwesend" ? [member(7)] : [member(4, 3, false), member(7)]
      );
      await expect(
        prepareTaskBalanceEfforts(preparation())
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(getDb).not.toHaveBeenCalled();
    }
  );

  it.each(["abwesend", "inaktiv"])(
    "weist ausgewähltes Mitglied %s trotz vorher gültiger Zeile zurück",
    async state => {
      vi.mocked(getHouseholdMembers).mockResolvedValue(
        state === "abwesend" ? [member(4)] : [member(4), member(7, 3, false)]
      );
      await expect(
        prepareTaskBalanceEfforts(preparation())
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(getDb).not.toHaveBeenCalled();
    }
  );

  it("verwendet ohne Personen-ID das bereits geprüfte aktive erfassende Mitglied", async () => {
    const prepared = await prepareTaskBalanceEfforts(
      preparation({ efforts: [{ ...work, memberId: undefined }] })
    );
    expect(prepared[0]).toMatchObject({
      memberId: 4,
      memberName: "Ada",
      entryType: "work",
    });
    expect(getDb).not.toHaveBeenCalled();
  });
});

describe("Transaktionale Aufwandsspeicherung samt Bilanz-Log", () => {
  it("öffnet ohne vorbereitete Posten keine DB-Verbindung", async () => {
    await saveTaskBalanceEfforts([], 701, "de");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("schreibt jeden Posten und zugehöriges Log nur in derselben Transaktion", async () => {
    const prepared = await prepareTaskBalanceEfforts(preparation());
    const before = structuredClone(prepared);
    const { writes, tx, transaction, outsideInsert } = databaseMock();
    await saveTaskBalanceEfforts(prepared, 701, "de");
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(outsideInsert).not.toHaveBeenCalled();
    expect(tx.insert).toHaveBeenCalledTimes(4);
    expect(writes.map(({ table }) => table)).toEqual([
      balanceEntries,
      activityHistory,
      balanceEntries,
      activityHistory,
    ]);
    for (let index = 0; index < prepared.length; index++) {
      const entry = writes[index * 2].row;
      const log = writes[index * 2 + 1].row;
      const entryId = 101 + index;
      expect(entry).toEqual({ ...prepared[index], sourceActivityId: 701 });
      expect(log).toMatchObject({
        householdId: 3,
        memberId: 4,
        activityType: "other",
        action: "balance_entry_created",
        relatedItemId: entryId,
        comment: preparation().comment,
        metadata: { balance: { ...entry, entryId, sourceActivityId: 701 } },
      });
      expect(log.description).toContain(prepared[index].description);
      expect(log.description).toContain(prepared[index].memberName);
      expect(log.description).toContain("Gartenhaus");
    }
    expect(writes[1].row.description).toContain("18,50");
    expect(writes[3].row.description).toContain("1 Std. 30 Min.");
    expect(prepared).toEqual(before);
  });

  it("bewahrt beim Zwischenziel Herkunft und Abschluss-ID im Posten und Log", async () => {
    const prepared = await prepareTaskBalanceEfforts(
      preparation({ sourceType: "milestone", efforts: [work] })
    );
    const { writes } = databaseMock();
    await saveTaskBalanceEfforts(prepared, 702, "en");
    expect(writes[0].row).toMatchObject({
      sourceType: "milestone",
      sourceId: 21,
      sourceActivityId: 702,
    });
    expect(writes[1].row).toMatchObject({
      metadata: {
        balance: {
          sourceType: "milestone",
          sourceId: 21,
          sourceActivityId: 702,
        },
      },
    });
    expect(writes[1].row.description).toContain("milestone: Gartenhaus");
    expect(writes[1].row.description).toContain("worked");
  });

  it("meldet eine nicht verfügbare DB statt Posten stillschweigend zu verlieren", async () => {
    const prepared = await prepareTaskBalanceEfforts(preparation());
    vi.mocked(getDb).mockResolvedValue(null);
    await expect(saveTaskBalanceEfforts(prepared, 701, "de")).rejects.toThrow(
      "Datenbank nicht verfügbar"
    );
  });

  it("reicht Fehler im Bilanz-Log zum Transaktionsmanager weiter und rollt den Posten im Mock zurück", async () => {
    const prepared = await prepareTaskBalanceEfforts(preparation());
    const failure = new Error("Bilanz-Log fehlgeschlagen");
    const staged: unknown[] = [];
    const committed: unknown[] = [];
    const rollback = vi.fn();
    const tx = {
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (row: unknown) => {
          if (table === activityHistory) throw failure;
          staged.push(row);
          return [{ insertId: 101 }];
        }),
      })),
    };
    const transaction = vi.fn(
      async (callback: (transaction: typeof tx) => Promise<void>) => {
        try {
          await callback(tx);
          committed.push(...staged);
        } catch (error) {
          staged.length = 0;
          rollback();
          throw error;
        }
      }
    );
    vi.mocked(getDb).mockResolvedValue({
      transaction,
    } as unknown as NonNullable<Awaited<ReturnType<typeof getDb>>>);
    await expect(saveTaskBalanceEfforts(prepared, 701, "de")).rejects.toBe(
      failure
    );
    expect(rollback).toHaveBeenCalledTimes(1);
    expect(committed).toEqual([]);
    expect(tx.insert).toHaveBeenCalledTimes(2);
  });
});

describe("Präzisionsprüfung auch bei direkten Helper-Aufrufen", () => {
  it.each([0.29, 12.5, 9999998.99])(
    "akzeptiert centgenauen Betrag %s ohne binären Rundungsfehler",
    amount => {
      expect(
        taskBalanceEffortsSchema.safeParse([{ ...payment, amount }]).success
      ).toBe(true);
    }
  );

  it.each([
    { ...payment, amount: 1.005 },
    { ...payment, amount: 0 },
    { ...work, minutes: 1.5 },
    { ...payment, description: "" },
  ])(
    "lehnt ungültigen direkten Aufruf vor der Mitgliedsabfrage ab: %j",
    async effort => {
      await expect(
        prepareTaskBalanceEfforts(preparation({ efforts: [effort] }))
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(getHouseholdMembers).not.toHaveBeenCalled();
      expect(getDb).not.toHaveBeenCalled();
    }
  );
});
