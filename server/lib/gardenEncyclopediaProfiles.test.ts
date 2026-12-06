import { describe, expect, it } from "vitest";
import { gardenEncyclopediaProfiles } from "./gardenEncyclopediaProfiles";

describe("zusätzliche Pflanzenenzyklopädieprofile", () => {
  it("enthält genau 50 eindeutige Profile mit vollständigen Anbaudaten", () => {
    expect(gardenEncyclopediaProfiles).toHaveLength(50);
    expect(new Set(gardenEncyclopediaProfiles.map((profile) => profile.name)).size).toBe(50);
    for (const profile of gardenEncyclopediaProfiles) {
      expect(profile.width).toBeGreaterThan(0);
      expect(profile.length).toBeGreaterThan(0);
      expect(profile.maturityStartDays).toBeGreaterThan(0);
      expect(profile.maturityEndDays).toBeGreaterThanOrEqual(profile.maturityStartDays);
      expect(profile.notes.length).toBeGreaterThan(20);
    }
  });

  it("ordnet Varianten ihren vorhandenen oder neu ergänzten Oberkategorien zu", () => {
    expect(gardenEncyclopediaProfiles.filter((profile) => profile.parentName).map((profile) => [profile.name, profile.parentName])).toEqual(expect.arrayContaining([
      ["Stabtomate", "Tomate"],
      ["Buschtomate", "Tomate"],
      ["Cocktailtomate", "Tomate"],
      ["Kopfsalat", "Salat"],
      ["Pflücksalat", "Salat"],
      ["Romana-Salat", "Salat"],
      ["Knollensellerie", "Sellerie"],
      ["Stangensellerie", "Sellerie"],
      ["Zuckererbse", "Erbse"],
    ]));
  });
});
