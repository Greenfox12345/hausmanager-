// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { ActivityIntegrationDetails } from "./beta-integration.activities.details";
import { filterActivitiesForBeta } from "@shared/betaActivityVisibility";

describe("Structured History additions", () => {
  it("renders all before/after, location and lot corrections without technical English/raw JSON", async () => {
    const i18n = createInstance();
    await i18n.init({ lng: "mock", resources: { mock: { inventory: { warehouse: { quantityReconciliation: { title: "LOC_TITLE", quantityBefore: "LOC_BEFORE", quantityAfter: "LOC_AFTER", locationCorrection: "LOC_LOCATION {{location}} {{delta}}", lotCorrection: "LOC_LOT {{lot}} {{delta}}" } } } } } });
    const markup = renderToStaticMarkup(<ActivityIntegrationDetails action="warehouse_regular_quantity_reconciled" t={i18n.t} metadata={{ quantityBefore: "10.000", quantityAfter: "4.000", corrections: [{ warehouseLocationId: 5, delta: "-6.000", lots: [{ lotId: 9, delta: "-2.000" }] }], secret: "must not render" }} />);
    for (const value of ["LOC_TITLE", "LOC_BEFORE", "LOC_AFTER", "LOC_LOCATION", "LOC_LOT", "10.000", "4.000", "-6.000", "-2.000"]) expect(markup).toContain(value);
    expect(markup).not.toContain("must not render"); expect(markup).not.toContain("Regular inventory quantity");
  });
  it("OFF hides new events/details but preserves normal calendar, prerequisites, balance and settlement", () => {
    const activities = [{ action: "updated", metadata: { calendar: { title: "normal" }, taskDetails: { prerequisites: [1] }, balance: { id: 4 }, settlement: { id: 5 }, betaDetails: { quantity: 10 } } }, { action: "garden_bed_updated", metadata: { betaIntegration: { version: 1, feature: "garden" } } }];
    const result = filterActivitiesForBeta(activities, false);
    expect(result).toHaveLength(1);
    expect(result[0].metadata).toMatchObject({ calendar: { title: "normal" }, taskDetails: { prerequisites: [1] }, balance: { id: 4 }, settlement: { id: 5 } });
    expect(result[0].metadata).not.toHaveProperty("betaDetails");
    expect(filterActivitiesForBeta(activities, true)).toEqual(activities);
    expect(activities[0].metadata).toHaveProperty("betaDetails");
  });
});
