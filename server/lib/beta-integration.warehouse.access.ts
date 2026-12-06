import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { households } from "../../drizzle/schema";
import { protectedProcedure } from "../_core/trpc";
import { requireBetaMember } from "../betaAccess";
import { getDb } from "../db";
import { runWithTransactionConnection, type DatabaseConnection } from "../dbTransactionContext";
import { getWarehouseRole } from "./warehousePermissions";

/** Authorization precedes every feature read. Writes repeat the fresh guard in their own tx. */
export const warehouseProcedure = protectedProcedure.use(async ({ ctx, getRawInput, type, next }) => {
  const input = await getRawInput() as { householdId: number; memberId?: number };
  const member = await requireBetaMember(ctx, input);
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
  if (type !== "mutation") {
    const role = await getWarehouseRole(db, member);
    return next({ ctx: { ...ctx, warehouseMember: member, warehouseRole: role } });
  }
  return db.transaction(async rawTx => {
    const tx = rawTx as unknown as DatabaseConnection;
    return runWithTransactionConnection(tx, async () => {
      const actor = await requireBetaMember(ctx, input, { forUpdate: true });
      // Household mutex also serializes bootstrap, primary barcode and count/session changes.
      const [household] = await tx.select({ id: households.id }).from(households).where(eq(households.id, input.householdId)).limit(1).for("update");
      if (!household) throw new TRPCError({ code: "NOT_FOUND" });
      const role = await getWarehouseRole(tx, actor);
      const result = await next({ ctx: { ...ctx, warehouseMember: actor, warehouseRole: role } });
      if (!result.ok) throw result.error; // tRPC errors must roll back, not commit partial writes.
      return result;
    }, []);
  });
});

/** Resolvers already run in the guarded transaction; no nested tx or global swap. */
export async function warehouseWrite<T>(work: (tx: DatabaseConnection) => Promise<T>): Promise<T> {
  const tx = await getDb();
  if (!tx) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return work(tx);
}
