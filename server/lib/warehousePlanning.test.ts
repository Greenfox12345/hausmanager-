import { describe, expect, it } from "vitest";
import { calculateReorderForecast, calculateReorderSuggestion } from "./warehousePlanning";

describe("Lagerplanung", () => {
  it("berücksichtigt Mindestbestandslücke und Verbrauchsreserve bei Bestellvorschlägen", () => {
    expect(calculateReorderSuggestion({ minimumStock: "5", currentQuantity: "2", consumedQuantity: "45", periodDays: 90, coverageDays: 14 })).toEqual({ averageDailyConsumption: 0.5, shortage: 3, suggestedQuantity: 7 });
  });

  it("prognostiziert den Nachkauftermin aus dem bisherigen Verbrauch", () => {
    const result = calculateReorderForecast({ currentQuantity: "12", consumedQuantity: "30", periodDays: 10, now: new Date("2026-08-01T00:00:00Z") });
    expect(result.averageDailyConsumption).toBe(3);
    expect(result.daysUntilReorder).toBe(4);
    expect(result.projectedReorderAt?.toISOString()).toBe("2026-08-05T00:00:00.000Z");
  });

  it("lässt einen Nachkauftermin offen, wenn keine Verbrauchsdaten vorliegen", () => {
    expect(calculateReorderForecast({ currentQuantity: "12", consumedQuantity: "0" })).toMatchObject({ averageDailyConsumption: 0, daysUntilReorder: null, projectedReorderAt: null });
  });
});
