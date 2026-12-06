import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { householdMembers } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import { requireOwnActiveMember } from "./betaAccess";
import { getDb, getUserBetaEnabled } from "./db";

/** Regular APIs have no Beta requirement. Keep only the existing verified demo tenant path. */
export async function requireActivityActor(ctx: TrpcContext, input: { householdId: number; memberId?: number }) {
  if (!ctx.isDemoUser) return requireOwnActiveMember(ctx, input);
  if (!ctx.user || ctx.demoHouseholdId !== input.householdId || !ctx.demoMemberId ||
      (input.memberId !== undefined && input.memberId !== ctx.demoMemberId)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  const [member] = await db.select().from(householdMembers).where(and(
    eq(householdMembers.id, ctx.demoMemberId),
    eq(householdMembers.householdId, input.householdId),
    eq(householdMembers.isActive, true),
  )).limit(1);
  if (!member || member.id !== ctx.demoMemberId || member.householdId !== input.householdId || member.isActive !== true) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return member;
}

/** Membership must already be freshly proven by the normal reader; unknown/error closes only additions. */
export async function getActivityBetaVisibility(ctx: TrpcContext): Promise<boolean> {
  if (!ctx.user || ctx.isDemoUser || !Number.isSafeInteger(ctx.user.id) || ctx.user.id <= 0) return false;
  try { return await getUserBetaEnabled(ctx.user.id) === true; }
  catch { return false; }
}
