// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildWarehouseStockTrend, hasWarehouseStockTrendData, warehouseTrendUnitKey, warehouseTrendUnitLabel } from "./warehouseMovementTrend";

describe("warehouse stock trend", () => {
  const reference = new Date("2026-08-13T12:00:00");

  it("reconstructs the daily stock total from current quantity and quantity deltas", () => {
    const trend = buildWarehouseStockTrend([
      { movementType: "inbound", quantity: "5", unitId: 1, createdAt: new Date("2026-08-12T10:00:00") },
      { movementType: "outbound", quantity: "2", unitId: 1, createdAt: new Date("2026-08-13T09:00:00") },
      { movementType: "correction", quantity: "-1", unitId: 1, createdAt: new Date("2026-08-13T11:00:00") },
      { movementType: "transfer", quantity: "7", unitId: 1, createdAt: new Date("2026-08-13T12:00:00") },
      { movementType: "inbound", quantity: "100", unitId: 2, createdAt: new Date("2026-08-12T10:00:00") },
    ], "12", 1, "de-DE", 3, reference);

    expect(trend).toHaveLength(3);
    expect(trend[0]).toMatchObject({ key: "2026-08-11", stock: 10, delta: 0 });
    expect(trend[1]).toMatchObject({ key: "2026-08-12", stock: 15, delta: 5, inbound: 5, outbound: 0 });
    expect(trend[2]).toMatchObject({ key: "2026-08-13", stock: 12, delta: -3, outbound: -2, correction: -1, transfer: 7 });
  });

  it("keeps units separate and supports items without an assigned unit", () => {
    expect(warehouseTrendUnitKey(null)).toBe("without-unit");
    expect(warehouseTrendUnitLabel({ unitName: "Kilogramm", unitSymbol: "kg" }, "Ohne Einheit")).toBe("kg");
    expect(hasWarehouseStockTrendData([{ key: "2026-08-13", label: "13.08", stock: 0, delta: 0, inbound: 0, outbound: 0, transfer: 0, correction: 0 }])).toBe(false);
  });
});
