import { describe, expect, it } from "vitest";
import { calculateHarvestWindow } from "./gardenHarvest";

describe("calculateHarvestWindow", () => {
  it("berechnet erstes und letztes Erntefenster aus Pflanzdatum und Reifezeiten", () => {
    const window = calculateHarvestWindow({ plantedAt: new Date("2026-04-10T12:00:00Z"), harvestStartDays: 60, harvestEndDays: 95 });
    expect(window.firstHarvestAt?.toISOString().slice(0, 10)).toBe("2026-06-09");
    expect(window.lastHarvestAt?.toISOString().slice(0, 10)).toBe("2026-07-14");
  });

  it("nutzt für geplante Bepflanzungen das geplante Datum und verhindert ein umgekehrtes Fenster", () => {
    const window = calculateHarvestWindow({ plannedFor: new Date("2026-05-01T12:00:00Z"), harvestStartDays: 80, harvestEndDays: 40 });
    expect(window.firstHarvestAt?.toISOString().slice(0, 10)).toBe("2026-07-20");
    expect(window.lastHarvestAt?.toISOString().slice(0, 10)).toBe("2026-07-20");
  });

  it("liefert ohne Bepflanzungsdatum kein künstliches Erntefenster", () => {
    expect(calculateHarvestWindow({ harvestStartDays: 40, harvestEndDays: 60 })).toEqual({ firstHarvestAt: null, lastHarvestAt: null });
  });
});
