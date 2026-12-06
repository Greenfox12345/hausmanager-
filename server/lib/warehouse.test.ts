import { describe, expect, it } from "vitest";
import { createInternalBarcode, getStockDeltas, inferBarcodeType, isLowStock, normalizeBarcode } from "./warehouse";

describe("warehouse barcode helpers", () => {
  it("preserves leading zeroes while removing whitespace from scanned codes", () => {
    expect(normalizeBarcode("  0 123 456 789 012  ")).toBe("0123456789012");
  });

  it("identifies common retail barcode lengths", () => {
    expect(inferBarcodeType("4006381333931")).toBe("ean13");
    expect(inferBarcodeType("96385074")).toBe("ean8");
    expect(inferBarcodeType("036000291452")).toBe("upca");
    expect(inferBarcodeType("12345678901234")).toBe("gtin");
  });

  it("keeps custom labels usable as generic codes", () => {
    expect(inferBarcodeType("HH12-INV34")).toBe("other");
  });

  it("creates a stable internal code per household item", () => {
    expect(createInternalBarcode(12, 34)).toBe("HH12-INV34");
  });

  it("calculates signed stock deltas for all movement types", () => {
    expect(getStockDeltas({ movementType: "inbound", quantity: 5, targetLocationId: 2 })).toEqual([{ locationId: 2, delta: 5 }]);
    expect(getStockDeltas({ movementType: "outbound", quantity: 3, sourceLocationId: 2 })).toEqual([{ locationId: 2, delta: -3 }]);
    expect(getStockDeltas({ movementType: "transfer", quantity: 2, sourceLocationId: 2, targetLocationId: 4 })).toEqual([
      { locationId: 2, delta: -2 },
      { locationId: 4, delta: 2 },
    ]);
    expect(getStockDeltas({ movementType: "correction", quantity: 0, targetLocationId: 4, correctionDelta: -1.5 })).toEqual([{ locationId: 4, delta: -1.5 }]);
  });

  it("flags stock at or below its configured minimum, but not above it", () => {
    expect(isLowStock("3", "4")).toBe(true);
    expect(isLowStock("4", "4")).toBe(true);
    expect(isLowStock("4.001", "4")).toBe(false);
    expect(isLowStock("0", null)).toBe(false);
  });
});
