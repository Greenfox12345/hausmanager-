import { describe, expect, it } from "vitest";
import { gardenCompanionReferences } from "./gardenCompanionReference";

describe("quellenkonsolidierte Mischkulturregeln", () => {
  it("enthält einen ausgewogenen, vollständigen Satz aus positiven und zu meidenden Kombinationen", () => {
    expect(gardenCompanionReferences.length).toBeGreaterThanOrEqual(70);
    expect(gardenCompanionReferences.some((rule) => rule.relation === "beneficial")).toBe(true);
    expect(gardenCompanionReferences.some((rule) => rule.relation === "avoid")).toBe(true);
    for (const rule of gardenCompanionReferences) {
      expect(rule.sourceName).not.toBe(rule.targetName);
      expect(rule.note).toContain("Quellenabgleich");
    }
  });

  it("enthält besonders häufig bestätigte Kernkombinationen", () => {
    expect(gardenCompanionReferences).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceName: "Tomate", targetName: "Salat", relation: "beneficial" }),
      expect.objectContaining({ sourceName: "Möhre", targetName: "Zwiebel", relation: "beneficial" }),
      expect.objectContaining({ sourceName: "Tomate", targetName: "Kartoffel", relation: "avoid" }),
      expect.objectContaining({ sourceName: "Buschbohne", targetName: "Zwiebel", relation: "avoid" }),
      expect.objectContaining({ sourceName: "Gurke", targetName: "Dill", relation: "beneficial" }),
      expect.objectContaining({ sourceName: "Erdbeere", targetName: "Knoblauch", relation: "beneficial" }),
    ]));
  });
});
