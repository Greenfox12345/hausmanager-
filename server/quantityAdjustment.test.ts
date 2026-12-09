import { describe, expect, it } from "vitest";
import { adjustQuantityByStep, getQuantityStep } from "../shared/quantityAdjustment";
import { quantityToMilli } from "./lib/inventoryQuantity";

describe("getQuantityStep", () => {
  it.each([
    [0, 1], [0.001, 1], [99.999, 1],
    [100, 50], [100.001, 50], [999.999, 50],
    [1000, 500], [1000.001, 500],
  ])("behält für %s die bestehende Schrittweite %s", (value, expected) => {
    expect(getQuantityStep(value)).toBe(expected);
  });
});

describe("adjustQuantityByStep", () => {
  it.each([
    [1.1, -1, 0.1], [1.2, -1, 0.2], [1.001, -1, 0.001],
    [0.1, 1, 1.1], [0.2, 1, 1.2], [0.001, 1, 1.001],
    ["3.000", 1, 4], ["1.100", -1, 0.1], ["1.200", -1, 0.2],
    ["1.001", -1, 0.001], ["0.125", 1, 1.125],
    [null, 1, 1], [null, -1, 0], [undefined, 1, 1], [undefined, -1, 0],
    [0, -1, 0], [0.001, -1, 0], [0.999, -1, 0], [1, -1, 0],
    [99.999, 1, 100.999], [100, -1, 50],
    ["100.125", 1, 150.125], [999.999, 1, 1049.999],
    [1000, -1, 500], ["1000.125", -1, 500.125],
  ] as const)("ändert %s in Richtung %s exakt auf %s", (value, direction, expected) => {
    const actual = adjustQuantityByStep(value, direction);
    expect(actual).toBe(expected);
    // Der echte Serverparser muss das Ergebnis ohne Rundung akzeptieren.
    expect(quantityToMilli(actual)).toBe(quantityToMilli(expected));
  });

  it.each([0, 1000, 99_000, 100_000, 999_000, 1_000_000])(
    "prüft alle 1000 Nachkommareste ab %s Millieinheiten in beiden Richtungen",
    baseMilli => {
      // 6 Bereiche × 1000 Werte × 2 Eingabeformen × 2 Richtungen = 24.000 Änderungen.
      // Die Erwartung wird unabhängig vom Helper ausschließlich ganzzahlig gebildet.
      for (let fraction = 0; fraction < 1000; fraction++) {
        const currentMilli = baseMilli + fraction;
        const decimal = `${Math.floor(currentMilli / 1000)}.${String(fraction).padStart(3, "0")}`;
        const stepMilli = currentMilli >= 1_000_000 ? 500_000
          : currentMilli >= 100_000 ? 50_000 : 1000;
        for (const value of [currentMilli / 1000, decimal]) {
          for (const direction of [-1, 1] as const) {
            const expectedMilli = Math.max(0, currentMilli + direction * stepMilli);
            const actual = adjustQuantityByStep(value, direction);
            expect(actual, `${value}, Richtung ${direction}`).toBe(expectedMilli / 1000);
            expect(quantityToMilli(actual)).toBe(expectedMilli);
          }
        }
      }
    },
  );

  it("erhält ein Tausendstel über wiederholte Richtungswechsel ohne Drift", () => {
    let current: number | string = "1.001";
    for (let cycle = 0; cycle < 50; cycle++) {
      current = adjustQuantityByStep(current, -1);
      expect(current).toBe(0.001);
      expect(quantityToMilli(current)).toBe(1);
      current = adjustQuantityByStep(current, 1);
      expect(current).toBe(1.001);
      expect(quantityToMilli(current)).toBe(1001);
    }
  });

  it.each([
    ["99.999", [100.999, 50.999, 51.999, 50.999]],
    ["999.999", [1049.999, 549.999, 599.999, 549.999]],
  ] as const)("bestimmt bei Wechseln ab %s die Schrittweite aus dem aktuellen Wert", (start, expectedValues) => {
    let current: number | string = start;
    for (const [index, expected] of expectedValues.entries()) {
      current = adjustQuantityByStep(current, index % 2 === 0 ? 1 : -1);
      expect(current).toBe(expected);
      expect(quantityToMilli(current)).toBe(quantityToMilli(expected));
    }
  });

  it.each([1.1234, "1.1234", 0.0001, "0.0001", 99.9999, "1000.1234"])(
    "lässt echte Überpräzision %s in beiden Richtungen für die Serverablehnung unverändert",
    value => {
      for (const direction of [-1, 1] as const) {
        const actual = adjustQuantityByStep(value, direction);
        expect(actual).toBe(Number(value));
        expect(() => quantityToMilli(actual)).toThrow("höchstens drei Nachkommastellen");
      }
    },
  );
});

describe("unveränderter serverseitiger Präzisions- und Überlaufvertrag", () => {
  it("lehnt weiterhin Gleitkomma-Reststellen statt stiller Rundung ab", () => {
    const unadjusted = 1.1 - 1;
    expect(unadjusted).not.toBe(0.1);
    expect(() => quantityToMilli(unadjusted)).toThrow("höchstens drei Nachkommastellen");
    expect(quantityToMilli(adjustQuantityByStep(1.1, -1))).toBe(100);
  });

  it.each([9_999_499.999, "9999499.999"])(
    "akzeptiert ab %s noch die DECIMAL(10,3)-Obergrenze, aber keinen weiteren Schritt",
    start => {
      const maximum = adjustQuantityByStep(start, 1);
      expect(maximum).toBe(9_999_999.999);
      expect(quantityToMilli(maximum)).toBe(9_999_999_999);
      const overflow = adjustQuantityByStep(maximum, 1);
      expect(overflow).toBe(10_000_499.999);
      expect(() => quantityToMilli(overflow)).toThrow("außerhalb des zulässigen Bereichs");
    },
  );

  it.each([10_000_000, "10000000.000", Number.MAX_SAFE_INTEGER])(
    "lehnt den direkten Überlauf %s weiterhin ab",
    value => {
      expect(() => quantityToMilli(value)).toThrow("außerhalb des zulässigen Bereichs");
    },
  );
});
