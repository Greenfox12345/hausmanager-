export const BARCODE_TYPES = ["internal", "ean13", "ean8", "upca", "upce", "gtin", "other"] as const;

export type BarcodeType = (typeof BARCODE_TYPES)[number];
export type StockMovementType = "inbound" | "outbound" | "transfer" | "correction";

type StockMovementInput = {
  movementType: StockMovementType;
  quantity: number;
  sourceLocationId?: number;
  targetLocationId?: number;
  correctionDelta?: number;
};

/** Removes surrounding whitespace while preserving leading zeroes in product codes. */
export function normalizeBarcode(value: string): string {
  return value.trim().replace(/\s+/g, "");
}

/** Identifies common retail code formats without rejecting custom labels. */
export function inferBarcodeType(value: string): BarcodeType {
  const code = normalizeBarcode(value);
  if (/^\d{13}$/.test(code)) return "ean13";
  if (/^\d{8}$/.test(code)) return "ean8";
  if (/^\d{12}$/.test(code)) return "upca";
  if (/^\d{6,8}$/.test(code)) return "upce";
  if (/^\d{14}$/.test(code)) return "gtin";
  return "other";
}

/** Creates a stable Code-128 compatible label value for one household item. */
export function createInternalBarcode(householdId: number, itemId: number): string {
  return `HH${householdId}-INV${itemId}`;
}

export function formatQuantity(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** A configured minimum is reached both at equality and when the quantity falls below it. */
export function isLowStock(quantity: unknown, minimumStock: unknown): boolean {
  if (minimumStock === null || minimumStock === undefined || minimumStock === "") return false;
  const minimum = Number(minimumStock);
  return Number.isFinite(minimum) && formatQuantity(quantity) <= minimum;
}

/** Returns the signed location changes to apply for one already validated movement. */
export function getStockDeltas(input: StockMovementInput): Array<{ locationId: number; delta: number }> {
  switch (input.movementType) {
    case "inbound":
      return [{ locationId: input.targetLocationId!, delta: input.quantity }];
    case "outbound":
      return [{ locationId: input.sourceLocationId!, delta: -input.quantity }];
    case "transfer":
      return [
        { locationId: input.sourceLocationId!, delta: -input.quantity },
        { locationId: input.targetLocationId!, delta: input.quantity },
      ];
    case "correction":
      return [{ locationId: input.targetLocationId!, delta: input.correctionDelta! }];
  }
}
