import { router, publicProcedure } from "../_core/trpc";
import { z } from "zod";
import { betaActivityVisibilityCondition, getActivityHistory, getActivityHistoryByTaskId, getDb } from "../db";
import { activityHistory, householdMembers } from "../../drizzle/schema";
import { and, desc, eq, gt, ne } from "drizzle-orm";
import { getActivityBaseline, normalizeReadThrough } from "../../shared/activityVisitRules";
import { reduceActivityForBeta } from "../../shared/betaActivityVisibility";
import { getActivityBetaVisibility, requireActivityActor } from "../beta-integration.activities.access";

export const activitiesRouter = router({
  list: publicProcedure
    .input(z.object({ householdId: z.number(), limit: z.number().int().min(1).max(100).optional().default(50) }))
    .query(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      return getActivityHistory(input.householdId, input.limit, undefined, undefined, await getActivityBetaVisibility(ctx));
    }),
  getByTaskId: publicProcedure
    .input(z.object({ taskId: z.number(), householdId: z.number() }))
    .query(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      return getActivityHistoryByTaskId(input.taskId, input.householdId, await getActivityBetaVisibility(ctx));
    }),
  /** Capture readThrough before reading so concurrent activity is not accidentally acknowledged. */
  getNewSinceLastVisit: publicProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), limit: z.number().min(1).max(50).optional().default(20) }))
    .query(async ({ input, ctx }) => {
      const member = await requireActivityActor(ctx, input);
      const verifiedBeta = await getActivityBetaVisibility(ctx);
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      const readThrough = new Date();
      const since = getActivityBaseline(member.lastActivityViewedAt, member.createdAt);
      const activities = await db.select().from(activityHistory).where(and(
        eq(activityHistory.householdId, input.householdId),
        ne(activityHistory.memberId, member.id),
        gt(activityHistory.createdAt, since),
        betaActivityVisibilityCondition(verifiedBeta),
      )).orderBy(desc(activityHistory.createdAt)).limit(input.limit);
      return { activities: activities.map(activity => reduceActivityForBeta(activity, verifiedBeta)).filter((activity): activity is NonNullable<typeof activity> => activity !== null), since, readThrough };
    }),
  markActivitiesViewed: publicProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), readThrough: z.date() }))
    .mutation(async ({ input, ctx }) => {
      const member = await requireActivityActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      await db.update(householdMembers).set({ lastActivityViewedAt: normalizeReadThrough(input.readThrough) }).where(and(
        eq(householdMembers.id, member.id), eq(householdMembers.householdId, input.householdId), eq(householdMembers.isActive, true),
      ));
      return { success: true };
    }),
  deleteById: publicProcedure
    .input(z.object({ activityId: z.number(), householdId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await requireActivityActor(ctx, input);
      const db = await getDb();
      if (!db) throw new Error("Database not available");
      await db.delete(activityHistory).where(and(eq(activityHistory.id, input.activityId), eq(activityHistory.householdId, input.householdId)));
      return { success: true };
    }),
});
