export type WarehouseTrendMovement = {
  movementType: "initial" | "inbound" | "outbound" | "transfer" | "correction";
  quantity: string | number;
  createdAt: Date | string;
  unitId?: number | null;
  unitName?: string | null;
  unitSymbol?: string | null;
};

export type WarehouseTrendUnit = {
  unitId: number | null;
  unitName?: string | null;
  unitSymbol?: string | null;
  currentQuantity: string | number;
};

export type WarehouseStockTrendDay = {
  key: string;
  label: string;
  stock: number;
  delta: number;
  inbound: number;
  outbound: number;
  transfer: number;
  correction: number;
};

function atLocalDayStart(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function localDayKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function warehouseTrendUnitKey(unitId: number | null | undefined): string {
  return unitId === null || unitId === undefined ? "without-unit" : `unit-${unitId}`;
}

export function warehouseTrendUnitLabel(unit: Pick<WarehouseTrendUnit, "unitName" | "unitSymbol">, withoutUnitLabel: string): string {
  return unit.unitSymbol || unit.unitName || withoutUnitLabel;
}

function movementSeries(movement: WarehouseTrendMovement): Pick<WarehouseStockTrendDay, "inbound" | "outbound" | "transfer" | "correction"> {
  const quantity = Number(movement.quantity);
  if (!Number.isFinite(quantity)) return { inbound: 0, outbound: 0, transfer: 0, correction: 0 };
  switch (movement.movementType) {
    case "inbound":
    case "initial":
      return { inbound: Math.abs(quantity), outbound: 0, transfer: 0, correction: 0 };
    case "outbound":
      return { inbound: 0, outbound: -Math.abs(quantity), transfer: 0, correction: 0 };
    case "correction":
      return { inbound: 0, outbound: 0, transfer: 0, correction: quantity };
    case "transfer":
      return { inbound: 0, outbound: 0, transfer: Math.abs(quantity), correction: 0 };
  }
}

/**
 * Reconstructs the daily household stock total for one unit. The current live total
 * is rolled back by the recorded deltas to create the opening balance for the period.
 * Transfers are intentionally neutral because the chart totals all household locations.
 */
export function buildWarehouseStockTrend(
  movements: WarehouseTrendMovement[],
  currentQuantity: string | number,
  selectedUnitId: number | null,
  locale: string,
  days = 30,
  referenceDate = new Date(),
): WarehouseStockTrendDay[] {
  const today = atLocalDayStart(referenceDate);
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1));
  const formatter = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit" });
  const dailySeries = new Map<string, Pick<WarehouseStockTrendDay, "inbound" | "outbound" | "transfer" | "correction">>();
  const selectedKey = warehouseTrendUnitKey(selectedUnitId);

  for (const movement of movements) {
    if (warehouseTrendUnitKey(movement.unitId) !== selectedKey) continue;
    const date = new Date(movement.createdAt);
    if (Number.isNaN(date.valueOf()) || date < start || date > referenceDate) continue;
    const key = localDayKey(date);
    const previous = dailySeries.get(key) ?? { inbound: 0, outbound: 0, transfer: 0, correction: 0 };
    const series = movementSeries(movement);
    dailySeries.set(key, {
      inbound: previous.inbound + series.inbound,
      outbound: previous.outbound + series.outbound,
      transfer: previous.transfer + series.transfer,
      correction: previous.correction + series.correction,
    });
  }

  const totalDelta = Array.from(dailySeries.values()).reduce((sum, day) => sum + day.inbound + day.outbound + day.correction, 0);
  let runningStock = Number(currentQuantity) - totalDelta;
  if (!Number.isFinite(runningStock)) runningStock = 0;
  const series: WarehouseStockTrendDay[] = [];

  for (let index = 0; index < days; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = localDayKey(date);
    const movementsForDay = dailySeries.get(key) ?? { inbound: 0, outbound: 0, transfer: 0, correction: 0 };
    const delta = movementsForDay.inbound + movementsForDay.outbound + movementsForDay.correction;
    runningStock += delta;
    series.push({
      key,
      label: formatter.format(date),
      stock: Number(runningStock.toFixed(3)),
      delta: Number(delta.toFixed(3)),
      inbound: Number(movementsForDay.inbound.toFixed(3)),
      outbound: Number(movementsForDay.outbound.toFixed(3)),
      transfer: Number(movementsForDay.transfer.toFixed(3)),
      correction: Number(movementsForDay.correction.toFixed(3)),
    });
  }

  return series;
}

export function hasWarehouseStockTrendData(days: WarehouseStockTrendDay[]): boolean {
  return days.some((day) => day.stock !== 0 || day.delta !== 0 || day.transfer !== 0);
}
