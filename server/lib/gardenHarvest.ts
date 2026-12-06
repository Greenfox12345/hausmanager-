export type HarvestWindowInput = {
  plantedAt?: Date | null;
  plannedFor?: Date | null;
  harvestStartDays?: number | null;
  harvestEndDays?: number | null;
};

export type HarvestWindow = {
  firstHarvestAt: Date | null;
  lastHarvestAt: Date | null;
};

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Calculates a harvest window from the available planting date and relative maturity information. */
export function calculateHarvestWindow(input: HarvestWindowInput): HarvestWindow {
  const baseDate = input.plantedAt ?? input.plannedFor ?? null;
  if (!baseDate || !Number.isFinite(baseDate.getTime())) return { firstHarvestAt: null, lastHarvestAt: null };

  const startDays = input.harvestStartDays ?? null;
  const endDays = input.harvestEndDays ?? null;
  const firstHarvestAt = startDays === null ? null : addDays(baseDate, startDays);
  const lastHarvestAt = endDays === null ? null : addDays(baseDate, Math.max(endDays, startDays ?? endDays));
  return { firstHarvestAt, lastHarvestAt };
}
