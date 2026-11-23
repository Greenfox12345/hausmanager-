import { describe, expect, it } from "vitest";
import {
  getValidBalanceEfforts,
  parseBalanceAmount,
  type BalanceEffortDraftInput,
} from "../shared/balanceEffortDrafts";

const payment: BalanceEffortDraftInput = {
  entryType: "payment",
  amount: 18.5,
  memberId: 4,
  description: "Holz",
};
const work: BalanceEffortDraftInput = {
  entryType: "work",
  minutes: 90,
  memberId: 7,
  description: "Aufbau",
};

describe("Betragsparser für Bilanzaufwände", () => {
  it.each([
    ["18,50", 18.5],
    ["18.50", 18.5],
    [" 18,5 ", 18.5],
    ["18", 18],
    [",01", 0.01],
    [".01", 0.01],
    ["0,01", 0.01],
    ["9999999", 9999999],
    ["00018,50", 18.5],
    ["0", 0],
  ])("liest %j vollständig als %s", (text, expected) => {
    expect(parseBalanceAmount(text)).toBe(expected);
  });

  it.each([
    "",
    " ",
    ".",
    ",",
    "18 EUR",
    "18abc",
    "1,2,3",
    "1.2.3",
    "1.234,56",
    "1,234.56",
    "1 234,56",
    "18,501",
    "18.501",
    "-18",
    "+18",
    "1e3",
    "0x10",
    "NaN",
    "Infinity",
    "1\n2",
    "9".repeat(400),
  ])("verwirft %j statt einen gültigen Teilbetrag zu übernehmen", text => {
    expect(parseBalanceAmount(text)).toBeUndefined();
  });
});

describe("Mehrfacherfassung von Bilanzaufwänden", () => {
  it("behält vollständige Zeilen verschiedener Personen und trennt Geld von Arbeit", () => {
    expect(getValidBalanceEfforts([payment, work])).toEqual([payment, work]);
  });

  it("behält mehrere Aufwände derselben Person ohne Zusammenfassen", () => {
    const secondPayment = { ...payment, amount: 5, description: "Schrauben" };
    const sameMemberWork = { ...work, memberId: payment.memberId };
    expect(
      getValidBalanceEfforts([payment, secondPayment, sameMemberWork])
    ).toEqual([payment, secondPayment, sameMemberWork]);
  });

  it("ignoriert nur ungültige Zeilen und lässt gültige Aufwände unverändert", () => {
    const input = [
      { ...payment, amount: 0, description: "" },
      work,
      { ...payment, memberId: undefined },
      payment,
    ];
    const before = structuredClone(input);
    expect(getValidBalanceEfforts(input)).toEqual([work, payment]);
    expect(input).toEqual(before);
  });

  it.each([0.01, 9999999])(
    "akzeptiert die inklusive Betragsgrenze %s",
    amount => {
      const row = { ...payment, amount };
      expect(getValidBalanceEfforts([row])).toEqual([row]);
    }
  );

  it.each([undefined, NaN, Infinity, -Infinity, -1, 0, 0.009, 9999999.01])(
    "verwirft Betrag %s ohne gültige Arbeitszeilen zu verlieren",
    amount => {
      expect(getValidBalanceEfforts([{ ...payment, amount }, work])).toEqual([
        work,
      ]);
    }
  );

  it.each([1, 1440])("akzeptiert die inklusive Minutengrenze %s", minutes => {
    const row = { ...work, minutes };
    expect(getValidBalanceEfforts([row])).toEqual([row]);
  });

  it.each([undefined, NaN, Infinity, -Infinity, -1, 0, 0.5, 1.5, 1441])(
    "verwirft nicht ganzzahlige oder außerhalb liegende Minuten %s",
    minutes => {
      expect(getValidBalanceEfforts([payment, { ...work, minutes }])).toEqual([
        payment,
      ]);
    }
  );

  it.each([undefined, NaN, Infinity, -Infinity, -1, 0, 0.5])(
    "verwirft ungültige Mitglieds-ID %s",
    memberId => {
      expect(getValidBalanceEfforts([{ ...payment, memberId }, work])).toEqual([
        work,
      ]);
    }
  );

  it.each(["", " \n\t ", "x".repeat(2001)])(
    "verwirft leeren oder zu langen Aufwandszweck (Länge %s)",
    description => {
      expect(
        getValidBalanceEfforts([{ ...payment, description }, work])
      ).toEqual([work]);
    }
  );

  it("prüft getrimmten Zweck, ohne den ursprünglichen Zeilentext zu verändern", () => {
    const row = { ...payment, description: `  ${"x".repeat(2000)}  ` };
    expect(getValidBalanceEfforts([row])).toEqual([row]);
    expect(row.description.startsWith("  ")).toBe(true);
  });

  it("verlangt das zum Typ gehörende Feld statt Geld und Minuten auszutauschen", () => {
    expect(
      getValidBalanceEfforts([
        { ...payment, amount: undefined, minutes: 90 },
        { ...work, minutes: undefined, amount: 18.5 },
      ])
    ).toEqual([]);
  });
});
