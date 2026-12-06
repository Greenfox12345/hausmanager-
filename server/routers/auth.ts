import { z } from "zod";
import bcrypt from "bcrypt";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import {
  createHousehold,
  getHouseholdByName,
  createHouseholdMember,
  getHouseholdMembers,
  getHouseholdMemberByName,
  getHouseholdMemberById,
  getAllHouseholds,
  getActivityHistory,
  getDb,
  getMemberStatistics,
  betaActivityVisibilityCondition,
} from "../db";
import { activityHistory } from "../../drizzle/schema";
import { and, eq } from "drizzle-orm";
import { requireBetaMember } from "../betaAccess";
import { reduceActivityForBeta } from "../../shared/betaActivityVisibility";
import { requireActivityActor } from "../beta-integration.activities.access";

const SALT_ROUNDS = 10;

export const authRouter = router({
  // Get all households for selection
  listHouseholds: publicProcedure.query(async () => {
    const households = await getAllHouseholds();
    return households.map(h => ({
      id: h.id,
      name: h.name,
      createdAt: h.createdAt,
    }));
  }),

  // Create new household
  createHousehold: publicProcedure
    .input(
      z.object({
        name: z.string().min(1),
        password: z.string().min(4),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (!ctx.user) {
        throw new Error("User must be authenticated");
      }

      // Check if household name already exists
      const existing = await getHouseholdByName(input.name);
      if (existing) {
        throw new Error("Household name already exists");
      }

      const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
      const householdId = await createHousehold(input.name, passwordHash, ctx.user.id);

      return { householdId, name: input.name };
    }),

  // Login to household
  loginHousehold: publicProcedure
    .input(
      z.object({
        name: z.string(),
        password: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      const household = await getHouseholdByName(input.name);
      if (!household) {
        throw new Error("Household not found");
      }

      if (!household.passwordHash) {
        throw new Error("Household has no password set");
      }
      const isValid = await bcrypt.compare(input.password, household.passwordHash);
      if (!isValid) {
        throw new Error("Invalid password");
      }

      return { 
        householdId: household.id, 
        name: household.name,
      };
    }),

  // Get household members
  getHouseholdMembers: publicProcedure
    .input(z.object({ householdId: z.number() }))
    .query(async ({ input, ctx }) => {
      // Ordinary details need an active own proof, never a Beta preference.
      // Reuse the normal actor contract to preserve the tenant-bound demo path.
      await requireActivityActor(ctx, input);
      const members = await getHouseholdMembers(input.householdId);
      return members.map(m => ({
        id: m.id,
        userId: m.userId,
        memberName: m.memberName,
        photoUrl: m.photoUrl,
        isActive: m.isActive,
      }));
    }),

  // Create household member
  createMember: publicProcedure
    .input(
      z.object({
        householdId: z.number(),
        memberName: z.string().min(1),
        password: z.string().min(4),
        photoUrl: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (!ctx.user) {
        throw new Error("User must be authenticated");
      }

      // Check if member name already exists in household
      const existing = await getHouseholdMemberByName(input.householdId, input.memberName);
      if (existing) {
        throw new Error("Member name already exists in this household");
      }

      const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
      const memberId = await createHouseholdMember({
        householdId: input.householdId,
        userId: ctx.user.id,
        memberName: input.memberName,
        passwordHash,
        photoUrl: input.photoUrl,
      });

      return { memberId, memberName: input.memberName };
    }),

  // Login as household member
  loginMember: publicProcedure
    .input(
      z.object({
        householdId: z.number(),
        memberName: z.string(),
        password: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      const member = await getHouseholdMemberByName(input.householdId, input.memberName);
      if (!member) {
        throw new Error("Member not found");
      }

      if (!member.passwordHash) {
        throw new Error("Member has no password set");
      }
      const isValid = await bcrypt.compare(input.password, member.passwordHash);
      if (!isValid) {
        throw new Error("Invalid password");
      }

      return {
        memberId: member.id,
        memberName: member.memberName,
        householdId: member.householdId,
        photoUrl: member.photoUrl,
      };
    }),

  // Get current member info
  getMemberInfo: publicProcedure
    .input(z.object({ memberId: z.number() }))
    .query(async ({ input, ctx }) => {
      const member = await getHouseholdMemberById(input.memberId);
      if (!member) {
        throw new Error("Member not found");
      }
      await requireActivityActor(ctx, { householdId: member.householdId, memberId: input.memberId });

      return {
        id: member.id,
        memberName: member.memberName,
        householdId: member.householdId,
        photoUrl: member.photoUrl,
        isActive: member.isActive,
      };
    }),

  // Add new member to household
  addMember: publicProcedure
    .input(
      z.object({
        householdId: z.number(),
        memberName: z.string().min(1),
        password: z.string().min(4),
      })
    )
    .mutation(async ({ input }) => {
      // Check if member name already exists in this household
      const existing = await getHouseholdMemberByName(input.householdId, input.memberName);
      if (existing) {
        throw new Error("Ein Mitglied mit diesem Namen existiert bereits in diesem Haushalt");
      }

      const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
      const memberId = await createHouseholdMember({
        householdId: input.householdId,
        userId: null, // Non-owner members don't have a user ID
        memberName: input.memberName,
        passwordHash,
      });

      return { memberId, memberName: input.memberName };
    }),

  getMemberStatistics: protectedProcedure
    .input(z.object({ householdId: z.number().int().positive(), memberId: z.number().int().positive().optional() }))
    .query(async ({ ctx, input }) => {
      await requireBetaMember(ctx, input);
      return getMemberStatistics(input.householdId);
    }),

  // Get activity history for household
  getActivityHistory: publicProcedure
    .input(z.object({ 
      householdId: z.number(),
      limit: z.number().optional(),
      offset: z.number().optional(),
      activityId: z.number().int().positive().optional(),
      betaDetailsRequested: z.boolean().optional(),
      activityType: z.enum(["shopping", "task", "project", "member", "inventory", "calendar", "borrow", "other"]).optional(),
    }))
    .query(async ({ input, ctx }) => {
      await requireActivityActor(ctx, { householdId: input.householdId });
      // This remains a normal API. Failed Beta/membership proof only hides new
      // additions; normal task/project/balance records keep their existing semantics.
      let verifiedBetaEnabled = false;
      try {
        await requireBetaMember(ctx, { householdId: input.householdId });
        // false is only an additional client-side revocation, never authorization.
        verifiedBetaEnabled = input.betaDetailsRequested !== false;
      } catch { /* fail closed for additional details, not for the normal history */ }
      const requestedActivityId = input.activityId;
      const specificActivity = requestedActivityId
        ? await (async () => {
            const db = await getDb();
            if (!db) throw new Error("Datenbank nicht verfügbar");
            const rows = await db.select().from(activityHistory).where(and(eq(activityHistory.id, requestedActivityId), eq(activityHistory.householdId, input.householdId), betaActivityVisibilityCondition(verifiedBetaEnabled))).limit(1);
            return rows.map(activity => reduceActivityForBeta(activity, verifiedBetaEnabled)).filter((activity): activity is NonNullable<typeof activity> => activity !== null);
          })()
        : null;
      const historyResult = specificActivity === null
        ? await getActivityHistory(input.householdId, input.limit || 30, input.offset || 0, input.activityType, verifiedBetaEnabled)
        : { activities: specificActivity, total: specificActivity.length };
      const { activities, total } = historyResult;
      
      // Get member names
      const members = await getHouseholdMembers(input.householdId);
      const memberMap = new Map(members.map(m => [m.id, m.memberName]));
      
      const enrichedActivities = activities.map((activity: any) => {
        const result: any = {
          ...activity,
          memberName: memberMap.get(activity.memberId) || "Unbekannt",
        };
        
        // Add assigned member names to task details if available
        if (activity.taskDetails && activity.taskDetails.assignedTo) {
          const assignedTo = activity.taskDetails.assignedTo;
          // assignedTo is a number[] array – resolve each ID to a name
          const ids: number[] = Array.isArray(assignedTo) ? assignedTo : [assignedTo];
          const names = ids
            .map((id: number) => memberMap.get(id))
            .filter(Boolean) as string[];
          result.taskDetails = {
            ...activity.taskDetails,
            assignedToNames: names, // array of names
            assignedToName: names.length > 0 ? names.join(", ") : null, // null = no assignment
          };
        }
        
        return result;
      });
      
      return { activities: enrichedActivities, total };
    }),
});
