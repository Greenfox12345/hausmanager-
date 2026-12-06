import { describe, expect, it } from "vitest";
import { isValidShoppingCreator } from "./shopping";

describe("Erstellerzuordnung für Einkaufsartikel", () => {
  it("akzeptiert ein aktives Mitglied des ausgewählten Haushalts", () => {
    expect(isValidShoppingCreator({ householdId: 8, isActive: true }, 8)).toBe(true);
  });

  it("lehnt fehlende, inaktive und haushaltsfremde Mitglieder ab", () => {
    expect(isValidShoppingCreator(undefined, 8)).toBe(false);
    expect(isValidShoppingCreator({ householdId: 8, isActive: false }, 8)).toBe(false);
    expect(isValidShoppingCreator({ householdId: 9, isActive: true }, 8)).toBe(false);
  });
});
