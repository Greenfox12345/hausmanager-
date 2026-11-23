import { describe, expect, it } from "vitest";
import {
  buildTaskBalanceEntries,
  getBalanceTaskLink,
} from "../shared/balanceTaskContext";

type BuilderInput = Parameters<typeof buildTaskBalanceEntries>[0];

function context(overrides: Partial<BuilderInput> = {}): BuilderInput {
  return {
    householdId: 3,
    recordedByMemberId: 4,
    task: { id: 21, name: "Gartenhaus aufbauen" },
    sourceType: "task",
    comment: "Lieferung geprüft.\n  Schrauben fehlen noch!",
    sourceActivityId: 701,
    occurredAt: new Date("2026-11-23T12:00:00.000Z"),
    efforts: [
      {
        entryType: "payment",
        amount: 18.5,
        minutes: 999,
        memberId: 4,
        description: "  Holz  ",
      },
      {
        entryType: "work",
        minutes: 90,
        amount: 999,
        memberId: 7,
        description: "Aufbau",
      },
    ],
    members: [
      { id: 4, memberName: "Ada", isActive: true },
      { id: 7, memberName: "Ben", isActive: true },
      { id: 9, memberName: "Ehemalig", isActive: false },
    ],
    ...overrides,
  };
}

describe("Kontextbuilder für aufgabenbezogene Bilanzposten", () => {
  it.each(["task", "milestone"] as const)(
    "erstellt getrennte Posten mit vollständigen Snapshots für %s",
    sourceType => {
      const input = context({ sourceType });
      expect(buildTaskBalanceEntries(input)).toEqual([
        {
          householdId: 3,
          recordedByMemberId: 4,
          memberId: 4,
          memberName: "Ada",
          entryType: "payment",
          amount: "18.50",
          minutes: null,
          description: "Holz",
          sourceType,
          sourceId: 21,
          sourceLabel: "Gartenhaus aufbauen",
          completionComment: input.comment,
          sourceActivityId: 701,
          occurredAt: input.occurredAt,
        },
        {
          householdId: 3,
          recordedByMemberId: 4,
          memberId: 7,
          memberName: "Ben",
          entryType: "work",
          amount: null,
          minutes: 90,
          description: "Aufbau",
          sourceType,
          sourceId: 21,
          sourceLabel: "Gartenhaus aufbauen",
          completionComment: input.comment,
          sourceActivityId: 701,
          occurredAt: input.occurredAt,
        },
      ]);
    }
  );

  it("trennt Aufwandszweck und unveränderten mehrzeiligen Abschlusskommentar", () => {
    const input = context();
    const before = structuredClone(input);
    const entries = buildTaskBalanceEntries(input);
    expect(
      entries.every(entry => entry.completionComment === input.comment)
    ).toBe(true);
    expect(entries.map(entry => entry.description)).toEqual(["Holz", "Aufbau"]);
    expect(input).toEqual(before);
  });

  it("bewahrt Namen, Aufgabe, IDs und Kommentar nach späteren Änderungen an den Quellen", () => {
    const input = context();
    const entries = buildTaskBalanceEntries(input);
    input.task.name = "Umbenannte Aufgabe";
    input.task.id = 999;
    input.members[0].memberName = "Neuer Name";
    input.members[0].id = 888;
    input.comment = "Neuer Kommentar";
    input.efforts[0].description = "Geänderter Zweck";
    expect(entries[0]).toMatchObject({
      memberId: 4,
      memberName: "Ada",
      sourceId: 21,
      sourceLabel: "Gartenhaus aufbauen",
      description: "Holz",
      completionComment: "Lieferung geprüft.\n  Schrauben fehlen noch!",
      sourceActivityId: 701,
    });
    entries[0].description = "Nachträglich korrigierter Aufwandszweck";
    expect(entries[0].completionComment).toBe(
      "Lieferung geprüft.\n  Schrauben fehlen noch!"
    );
    expect(entries[1].description).toBe("Aufbau");
  });

  it("fasst payment und work auch für dieselbe Person nicht zusammen", () => {
    const input = context();
    input.efforts[1].memberId = 4;
    const entries = buildTaskBalanceEntries(input);
    expect(entries).toHaveLength(2);
    expect(
      entries.map(({ memberId, entryType, amount, minutes }) => ({
        memberId,
        entryType,
        amount,
        minutes,
      }))
    ).toEqual([
      { memberId: 4, entryType: "payment", amount: "18.50", minutes: null },
      { memberId: 4, entryType: "work", amount: null, minutes: 90 },
    ]);
  });

  it("verwendet ohne ausgewählte Person das erfassende aktive Mitglied", () => {
    const input = context();
    input.efforts[1].memberId = undefined;
    expect(buildTaskBalanceEntries(input)[1]).toMatchObject({
      memberId: 4,
      memberName: "Ada",
      recordedByMemberId: 4,
    });
  });

  it.each([9, 999])("lehnt inaktive oder unbekannte Person %s ab", memberId => {
    const input = context();
    input.efforts[1].memberId = memberId;
    expect(() => buildTaskBalanceEntries(input)).toThrow(
      "kein aktives Mitglied"
    );
  });

  it("lehnt auch ein inaktives erfassendes Mitglied als Fallback ab", () => {
    const input = context({ recordedByMemberId: 9 });
    input.efforts[0].memberId = undefined;
    expect(() => buildTaskBalanceEntries(input)).toThrow(
      "kein aktives Mitglied"
    );
  });

  it.each([undefined, ""])(
    "speichert fehlenden/leeren Kommentar %j als null",
    comment => {
      expect(
        buildTaskBalanceEntries(context({ comment }))[0].completionComment
      ).toBeNull();
    }
  );

  it.each([" \n\t ", "  Fertig.\n  Schrauben geprüft.  "])(
    "bewahrt den tatsächlich gesendeten Kommentar %j einschließlich Rand-Leerzeichen",
    comment => {
      expect(
        buildTaskBalanceEntries(context({ comment }))[0].completionComment
      ).toBe(comment);
    }
  );

  it("begrenzt nur den Aufgaben-Namenssnapshot auf die Spaltenlänge", () => {
    const input = context({ task: { id: 21, name: "x".repeat(1001) } });
    expect(buildTaskBalanceEntries(input)[0].sourceLabel).toBe(
      "x".repeat(1000)
    );
    expect(input.task.name).toHaveLength(1001);
  });

  it.each([
    [0.01, "0.01"],
    [9999999, "9999999.00"],
  ] as const)(
    "formatiert Betrag %s als Dezimalstring %s",
    (amount, expected) => {
      const input = context();
      input.efforts[0].amount = amount;
      expect(buildTaskBalanceEntries(input)[0].amount).toBe(expected);
    }
  );

  it("liefert für keine Aufwände keine Posten", () => {
    expect(
      buildTaskBalanceEntries(context({ efforts: [], members: [] }))
    ).toEqual([]);
  });
});

describe("Sichere Aufgabenlinks von Bilanzposten", () => {
  it.each(["task", "milestone"])(
    "verlinkt %s ausschließlich auf die interne Aufgabenroute",
    sourceType => {
      expect(getBalanceTaskLink({ sourceType, sourceId: 21 })).toBe(
        "/tasks?taskId=21"
      );
      expect(getBalanceTaskLink({ sourceType, sourceId: 1 })).toBe(
        "/tasks?taskId=1"
      );
    }
  );

  it.each([
    "manual",
    "shopping",
    "",
    "TASK",
    "https://example.invalid",
    "javascript:alert(1)",
  ])("erzeugt für Quelltyp %j trotz ID keinen Aufgabenlink", sourceType => {
    expect(getBalanceTaskLink({ sourceType, sourceId: 21 })).toBeNull();
  });

  it.each([undefined, null, 0, -1, 1.5, NaN, Infinity, -Infinity])(
    "erzeugt für ungültige ID %s keinen Link",
    sourceId => {
      for (const sourceType of ["task", "milestone"]) {
        expect(getBalanceTaskLink({ sourceType, sourceId })).toBeNull();
      }
    }
  );

  it.each([
    "21",
    "21&redirect=https://example.invalid",
    "javascript:alert(1)",
    {},
    [],
  ])(
    "konvertiert fremde Laufzeitwerte %j nicht still in eine Aufgaben-ID",
    sourceId => {
      expect(
        getBalanceTaskLink({
          sourceType: "task",
          sourceId: sourceId as unknown as number,
        })
      ).toBeNull();
    }
  );
});
