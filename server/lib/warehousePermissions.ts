import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { warehouseMemberPermissions } from "../../drizzle/schema";
import type { DatabaseConnection } from "../dbTransactionContext";
import type { VerifiedOwnActiveMember } from "../betaAccess";

export type WarehouseRole = "viewer" | "operator" | "manager";
export const warehouseRoleRank: Record<WarehouseRole, number> = { viewer: 0, operator: 1, manager: 2 };
export function effectiveWarehouseRole(role: unknown): WarehouseRole {
  return role === "operator" || role === "manager" ? role : "viewer";
}
export function hasWarehouseAccess(role: unknown, minimumRole: WarehouseRole) {
  return warehouseRoleRank[effectiveWarehouseRole(role)] >= warehouseRoleRank[minimumRole];
}
/** Only a centrally verified own actor is accepted; missing permission never grants management. */
export async function getWarehouseRole(db: DatabaseConnection, member: VerifiedOwnActiveMember): Promise<WarehouseRole> {
  const [permission] = await db.select({ role: warehouseMemberPermissions.role }).from(warehouseMemberPermissions)
    .where(and(eq(warehouseMemberPermissions.householdId, member.householdId), eq(warehouseMemberPermissions.memberId, member.id))).limit(1);
  return effectiveWarehouseRole(permission?.role);
}
export async function requireWarehouseRole(db: DatabaseConnection, member: VerifiedOwnActiveMember, minimum: WarehouseRole) {
  const role = await getWarehouseRole(db, member);
  if (!hasWarehouseAccess(role, minimum)) throw new TRPCError({ code: "FORBIDDEN", message: "Warehouse role does not permit this operation" });
  return role;
}
