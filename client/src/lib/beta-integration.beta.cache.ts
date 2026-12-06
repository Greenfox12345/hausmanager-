import type { Query, QueryClient } from "@tanstack/react-query";

export interface BetaSnapshot {
  userId: number | null;
  householdId: number | null;
  memberId: number | null;
  generation: number;
}
let nextGeneration = 0;
export function newAuthGeneration() { return ++nextGeneration; }
function pathOf(query: Query) {
  const head = query.queryKey[0];
  return Array.isArray(head) ? head.join(".") : typeof head === "string" ? head : "";
}
export function isBetaQuery(query: Query) {
  const path = pathOf(query);
  return path === "warehouse" || path.startsWith("warehouse.") ||
    path === "warehouseAdvanced" || path.startsWith("warehouseAdvanced.") ||
    path === "garden" || path.startsWith("garden.") ||
    path === "household.getMemberStatistics";
}
export function isPersonalProofQuery(query: Query) {
  const path = pathOf(query);
  return path.startsWith("userAuth.") || path.startsWith("userProfile.") ||
    path.startsWith("planBag.") || path === "householdManagement.listUserHouseholds" || path === "auth.me" ||
    path === "householdManagement.getCurrentMember" || path === "beta-integration.beta.membership";
}
/** cancelQueries signals abort synchronously; remove immediately, never remove a new generation later. */
export function clearBetaQueries(client: QueryClient, personal = false, membership = true) {
  const filters = { predicate: (query: Query) => isBetaQuery(query) || (membership && pathOf(query) === "beta-integration.beta.membership") || (personal && isPersonalProofQuery(query)) };
  void client.cancelQueries(filters).catch(() => undefined);
  client.removeQueries(filters);
}
export function positiveId(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value > 0; }
