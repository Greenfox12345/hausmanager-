export type BetaActivityFeature = "warehouse" | "garden" | "activity-details";
export type BetaActivityLike = { action?: string; activityType?: string; metadata?: unknown };
export const WAREHOUSE_ACTIVITY_ENTITIES = ["location", "barcode", "minimum_stock", "stock_lot", "inventory_session", "inventory_count", "inventory_correction", "supplier", "supplier_link", "supplier_price", "reorder", "permission"] as const;
export const GARDEN_ACTIVITY_ENTITIES = ["bed", "plant", "planting", "companion_rule", "care_task", "encyclopedia"] as const;

/** JSON driver/string compatibility, no mutation of persisted or cached records. */
export function parseActivityMetadata(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try { return parseActivityMetadata(JSON.parse(value)); } catch { return null; }
  }
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
export function getBetaActivityFeature(activity: BetaActivityLike): BetaActivityFeature | null {
  const metadata = parseActivityMetadata(activity.metadata);
  const marker = parseActivityMetadata(metadata?.betaIntegration);
  if (marker?.version === 1 && (marker.feature === "warehouse" || marker.feature === "garden" || marker.feature === "activity-details")) return marker.feature;
  // Source records created before the marker contract remain classified safely.
  if (activity.action?.startsWith("warehouse_")) return "warehouse";
  if (activity.action?.startsWith("garden_")) return "garden";
  if (activity.activityType === "inventory" && WAREHOUSE_ACTIVITY_ENTITIES.some(entity => entity === metadata?.entity)) return "warehouse";
  if (activity.activityType === "other" && GARDEN_ACTIVITY_ENTITIES.some(entity => entity === metadata?.entity)) return "garden";
  return null;
}
export function isBetaOnlyActivity(activity: BetaActivityLike): boolean {
  return getBetaActivityFeature(activity) !== null;
}
/** Caller supplies a freshly verified decision; this pure helper never authorizes. */
export function reduceActivityForBeta<T extends BetaActivityLike>(activity: T, verifiedBetaEnabled: boolean): T | null {
  if (verifiedBetaEnabled === true) return activity;
  if (isBetaOnlyActivity(activity)) return null;
  const metadata = parseActivityMetadata(activity.metadata);
  if (!metadata || !("betaDetails" in metadata)) return activity;
  const { betaDetails: _hidden, ...normalMetadata } = metadata;
  return { ...activity, metadata: normalMetadata };
}
/** Apply before pagination/counts. Normal logs, balance/settlement/task details are retained. */
export function filterActivitiesForBeta<T extends BetaActivityLike>(activities: readonly T[], verifiedBetaEnabled: boolean): T[] {
  return activities.map(activity => reduceActivityForBeta(activity, verifiedBetaEnabled)).filter((activity): activity is T => activity !== null);
}
