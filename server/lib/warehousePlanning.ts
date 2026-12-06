import { formatQuantity } from "./warehouse";

export function calculateReorderSuggestion(input: { minimumStock: string | number | null; currentQuantity: string | number | null; consumedQuantity: string | number | null; periodDays?: number; coverageDays?: number }) {
  const periodDays = input.periodDays ?? 90;
  const coverageDays = input.coverageDays ?? 14;
  const minimumStock = formatQuantity(input.minimumStock);
  const currentQuantity = formatQuantity(input.currentQuantity);
  const consumedQuantity = Math.abs(formatQuantity(input.consumedQuantity));
  const averageDailyConsumption = periodDays > 0 ? consumedQuantity / periodDays : 0;
  const shortage = Math.max(0, minimumStock - currentQuantity);
  const suggestedQuantity = Math.max(shortage, Math.ceil(averageDailyConsumption * coverageDays * 1000) / 1000);
  return { averageDailyConsumption, shortage, suggestedQuantity };
}

export function calculateReorderForecast(input: { currentQuantity: string | number | null; consumedQuantity: string | number | null; periodDays?: number; now?: Date }) {
  const currentQuantity = formatQuantity(input.currentQuantity);
  const periodDays = input.periodDays ?? 90;
  const averageDailyConsumption = periodDays > 0 ? Math.abs(formatQuantity(input.consumedQuantity)) / periodDays : 0;
  const daysUntilReorder = averageDailyConsumption > 0 ? Math.floor(currentQuantity / averageDailyConsumption) : null;
  const projectedReorderAt = daysUntilReorder === null ? null : new Date((input.now ?? new Date()).getTime() + daysUntilReorder * 24 * 60 * 60 * 1000);
  return { averageDailyConsumption, daysUntilReorder, projectedReorderAt };
}
