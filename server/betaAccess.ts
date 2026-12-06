import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { householdMembers } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import { getDb, getUserBetaEnabled } from "./db";

type AccessContext = Pick<TrpcContext, "user" | "isDemoUser">;
export type VerifiedPersonalUser = NonNullable<TrpcContext["user"]> & { betaEnabled: true };
export type VerifiedOwnActiveMember = typeof householdMembers.$inferSelect & { userId: number; isActive: true };
export type BetaReadOptions = { forUpdate?: boolean };

function realUser(ctx: AccessContext) {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
  if (ctx.isDemoUser || !Number.isSafeInteger(ctx.user.id) || ctx.user.id <= 0) {
    throw new TRPCError({ code: "FORBIDDEN", message: "A real personal account is required" });
  }
  return ctx.user;
}

/** Always read the authoritative scalar preference; never trust a context/JWT flag or role. */
export async function requirePersonalBeta(ctx: AccessContext, options: BetaReadOptions = {}): Promise<VerifiedPersonalUser> {
  const user = realUser(ctx);
  if (await getUserBetaEnabled(user.id, options) !== true) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Personal Beta access is disabled" });
  }
  return { ...user, betaEnabled: true };
}

/** Beta-independent actor proof. The requested member ID is never an impersonation option. */
export async function requireOwnActiveMember(
  ctx: AccessContext,
  input: { householdId: number; memberId?: number },
  options: BetaReadOptions = {}
): Promise<VerifiedOwnActiveMember> {
  const user = realUser(ctx);
  if (!Number.isSafeInteger(input.householdId) || input.householdId <= 0 ||
      (input.memberId !== undefined && (!Number.isSafeInteger(input.memberId) || input.memberId <= 0))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Invalid household/member identity" });
  }
  const db = await getDb(); // preserves the caller's AsyncLocalStorage transaction
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
  const query = db.select().from(householdMembers).where(and(
    eq(householdMembers.householdId, input.householdId),
    eq(householdMembers.userId, user.id),
    eq(householdMembers.isActive, true),
    input.memberId !== undefined ? eq(householdMembers.id, input.memberId) : undefined
  )).limit(1);
  const [member] = options.forUpdate ? await query.for("update") : await query;
  if (!member || member.userId !== user.id || member.householdId !== input.householdId ||
      member.isActive !== true || (input.memberId !== undefined && member.id !== input.memberId)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Own active household membership is required" });
  }
  return member as VerifiedOwnActiveMember;
}

/** Lock ordering for transactional writes: personal user first, then own member, then feature objects. */
export async function requireBetaMember(
  ctx: AccessContext,
  input: { householdId: number; memberId?: number },
  options: BetaReadOptions = {}
): Promise<VerifiedOwnActiveMember> {
  await requirePersonalBeta(ctx, options);
  return requireOwnActiveMember(ctx, input, options);
}
