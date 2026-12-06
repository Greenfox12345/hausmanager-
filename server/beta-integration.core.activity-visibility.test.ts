import { describe, expect, it } from "vitest";
import { filterActivitiesForBeta, getBetaActivityFeature, reduceActivityForBeta } from "../shared/betaActivityVisibility";

describe("Einheitliche neue Beta-Verlaufszusätze", () => {
  it.each(["warehouse", "garden", "activity-details"] as const)("klassifiziert neuen Marker %s auch bei JSON-Treiberwert", feature => {
    expect(getBetaActivityFeature({ metadata: JSON.stringify({ betaIntegration: { version: 1, feature } }) })).toBe(feature);
  });
  it("klassifiziert Quellaktionen und Entitäten ohne Marker sicher", () => {
    expect(getBetaActivityFeature({ action: "garden_planting_updated" })).toBe("garden");
    expect(getBetaActivityFeature({ action: "warehouse_inbound" })).toBe("warehouse");
    expect(getBetaActivityFeature({ activityType: "inventory", action: "created", metadata: { entity: "stock_lot" } })).toBe("warehouse");
    expect(getBetaActivityFeature({ activityType: "other", action: "created", metadata: { entity: "bed" } })).toBe("garden");
  });
  it.each(["added", "updated", "deleted", "visibility_updated"])("normale Inventaraktion %s bleibt sichtbar", action => {
    const row = { action, activityType: "inventory", metadata: { itemId: 1 } };
    expect(reduceActivityForBeta(row, false)).toBe(row);
  });
  it("reduziert nur neue Details; erhält Bilanz, Belege, Ausgleiche und Abhängigkeiten ohne Mutation", () => {
    const metadata = { balance: { id: 3 }, settlement: { id: 8 }, photoUrls: ["receipt"], prerequisites: [1], betaDetails: { actor: 9 } };
    const row = { action: "completed", activityType: "task", metadata };
    const normal = reduceActivityForBeta(row, false);
    expect(normal?.metadata).toEqual({ balance: { id: 3 }, settlement: { id: 8 }, photoUrls: ["receipt"], prerequisites: [1] });
    expect(row.metadata.betaDetails).toEqual({ actor: 9 });
    expect(reduceActivityForBeta(row, true)).toBe(row);
  });
  it("filtert vor Pagination/Zählung und löscht keine Eingabedaten", () => {
    const rows = [{ id: 1, action: "warehouse_inbound" }, { id: 2, action: "added" }, { id: 3, action: "garden_bed_created" }, { id: 4, action: "settlement_recorded" }];
    const normal = filterActivitiesForBeta(rows, false);
    expect(normal.map(row => row.id)).toEqual([2, 4]);
    expect(normal.slice(0, 1)[0].id).toBe(2);
    expect(filterActivitiesForBeta(rows, true)).toHaveLength(4);
    expect(rows).toHaveLength(4);
  });
  it("fehlerhafte Metadaten erfinden keine Klassifikation; eindeutiger Präfix bleibt gesperrt", () => {
    expect(getBetaActivityFeature({ action: "added", metadata: "invalid" })).toBeNull();
    expect(getBetaActivityFeature({ action: "garden_seeded", metadata: "invalid" })).toBe("garden");
  });
});
