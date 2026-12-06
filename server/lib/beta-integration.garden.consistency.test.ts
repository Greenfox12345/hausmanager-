import { describe, expect, it } from "vitest";
import { plantingUpdateValues, photoBuffer } from "./beta-integration.garden.consistency";
import { calculateHarvestWindow } from "./gardenHarvest";
import { standardText, standardDescription, preserveStandardDescription, displayStandardPlant, canonicalStandardName } from "./beta-integration.garden.standards";
import { gardenEncyclopediaProfiles } from "./gardenEncyclopediaProfiles";
import { gardenCompanionReferences } from "./gardenCompanionReference";
const languages = ["de", "en", "es", "fr", "tr", "zh", "ar"] as const;
describe("Garden data preservation and new defaults", () => {
  it.each(["positionX", "positionY", "rotationDegrees", "notes"])("%s never clears historical manual harvest dates", key => {
    const historical = { status: "planned", firstHarvestAt: new Date("2020-05-01"), expectedHarvestAt: new Date("2020-06-02"), footprintAreaCm2: 777 };
    const update = plantingUpdateValues(historical, { [key]: key === "notes" ? "Synthetic" : 45 });
    expect(update).not.toHaveProperty("firstHarvestAt"); expect(update).not.toHaveProperty("expectedHarvestAt");
    expect({ ...historical, ...update }.footprintAreaCm2).toBe(777);
  });
  it("effective partial side updates canonicalize area, historical area-only edits stay intact", () => {
    expect(plantingUpdateValues({ footprintWidthCm: 20, footprintHeightCm: 30 }, { footprintWidthCm: 40, footprintAreaCm2: 5 })).toMatchObject({ footprintAreaCm2: 1200 });
    expect(plantingUpdateValues({ footprintAreaCm2: 800 }, { notes: "Synthetic" })).toEqual({ notes: "Synthetic" });
  });
  it.each(["positionX", "positionY", "rotationDegrees", "footprintWidthCm", "footprintHeightCm", "footprintAreaCm2"])("planted %s is immutable on API", key => {
    expect(() => plantingUpdateValues({ status: "planted" }, { [key]: 45 })).toThrow();
  });
  it("status paths set date once, recalculate using planned date on revert without deleting history", () => {
    const now = new Date("2026-04-15T12:00:00Z");
    const previous = { status: "planned", plantedAt: null, plannedFor: new Date("2026-04-01T12:00:00Z"), harvestStartDays: 10, harvestEndDays: 20 };
    const planted = plantingUpdateValues(previous, { status: "planted" }, now);
    expect(planted.plantedAt).toEqual(now); expect(planted.firstHarvestAt.toISOString()).toBe("2026-04-25T12:00:00.000Z");
    const replanned = plantingUpdateValues({ ...previous, ...planted }, { status: "planned" });
    expect(replanned).not.toHaveProperty("plantedAt"); expect(replanned.firstHarvestAt.toISOString()).toBe("2026-04-11T12:00:00.000Z");
  });
  it("UTC harvest addition preserves time across DST and invalid dates fail closed", () => {
    expect(calculateHarvestWindow({ plantedAt: new Date("2026-03-28T23:00:00Z"), harvestStartDays: 2 }).firstHarvestAt?.toISOString()).toBe("2026-03-30T23:00:00.000Z");
    expect(calculateHarvestWindow({ plantedAt: new Date("invalid"), harvestStartDays: 2 })).toEqual({ firstHarvestAt: null, lastHarvestAt: null });
  });
  it.each(languages)("new standard names, notes and families are available in %s", language => {
    for (const profile of gardenEncyclopediaProfiles) {
      const row = { name: profile.name, description: standardDescription(profile.name, "de") };
      expect(displayStandardPlant(row, language).name).toBe(standardText(profile.name, language));
      expect(standardText(profile.notes, language).length).toBeGreaterThan(language === "zh" ? 8 : 20);
      if (language !== "de") { expect(standardText(profile.notes, language)).not.toBe(profile.notes); expect(standardText(profile.family, language)).not.toBe(profile.family); }
      expect(canonicalStandardName(row)).toBe(profile.name);
    }
    for (const rule of gardenCompanionReferences) if (language !== "de") expect(standardText(rule.note, language)).not.toBe(rule.note);
  });
  it.each(languages)("existing user content is untouched in %s", language => {
    const user = { name: "Meine Tomate", description: "Meine eigenen Worte" };
    expect(displayStandardPlant(user, language)).toEqual(user);
  });
  it("new standard canonical identity survives user rename and description editing", () => {
    const description = preserveStandardDescription(standardDescription("Tomate", "de"), "User description");
    const row = { name: "User rename", description };
    expect(canonicalStandardName(row)).toBe("Tomate");
    expect(displayStandardPlant(row, "en")).toEqual({ name: "User rename", description: "User description" });
  });
  it("rejects malformed, signatureless and MIME-mismatched photos", () => {
    for (const data of ["bad", "aGVsbG8=", "!!!!", "data:image/png;base64,aGVsbG8="]) expect(() => photoBuffer(data, "image/jpeg")).toThrow();
  });
});
