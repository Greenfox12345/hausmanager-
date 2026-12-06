import { requireActivityActor } from "../beta-integration.activities.access";
import { createAdditionalActivityLog } from "../beta-integration.activities.audit";
import { z } from "zod";
import { router, protectedProcedure } from "../_core/trpc";
import { createActivityLog, getDb, getHouseholdById } from "../db";
import { householdConnections, households, householdMembers, sharedTasks } from "../../drizzle/schema";
import { eq, and, or, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { householdConnectionChanged, type HouseholdConnectionAction } from "../activityTexts";

type NeighborhoodLang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";

async function resolveConnectionActor(db: unknown, ctx: Parameters<typeof requireActivityActor>[0], householdId: number) {
  return requireActivityActor(ctx, { householdId });
}

async function logConnectionActivity(params: {
  householdId: number;
  memberId: number;
  otherHouseholdId: number;
  connectionId: number;
  action: HouseholdConnectionAction;
}) {
  try {
  const [household, otherHousehold] = await Promise.all([getHouseholdById(params.householdId), getHouseholdById(params.otherHouseholdId)]);
  const language = (household?.language ?? "de") as NeighborhoodLang;
  await createAdditionalActivityLog({
    householdId: params.householdId,
    memberId: params.memberId,
    activityType: "other",
    action: `household_connection_${params.action}`,
    description: householdConnectionChanged(language, household?.name ?? `#${params.householdId}`, otherHousehold?.name ?? `#${params.otherHouseholdId}`, params.action),
    relatedItemId: params.connectionId,
    metadata: { connectionId: params.connectionId, otherHouseholdId: params.otherHouseholdId, otherHouseholdName: otherHousehold?.name ?? null, changeType: `household_connection_${params.action}` },
  });
  } catch (error) { console.error("[Beta integration] Auxiliary audit metadata unavailable", error); }
}

export const neighborhoodRouter = router({
  /**
   * Send invitation to connect with another household
   */
  sendInvitation: protectedProcedure
    .input(z.object({
      targetHouseholdId: z.number(),
      householdId: z.number(),
      memberId: z.number(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { targetHouseholdId, householdId, memberId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
      const actor = await resolveConnectionActor(db, ctx, householdId);
      if (!actor || actor.id !== memberId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Nur ein Mitglied des Haushalts kann eine Verbindung anfragen." });
      }

      // Check if connection already exists
      const existing = await db.select().from(householdConnections)
        .where(
          or(
            and(
              eq(householdConnections.requestingHouseholdId, householdId),
              eq(householdConnections.targetHouseholdId, targetHouseholdId)
            ),
            and(
              eq(householdConnections.requestingHouseholdId, targetHouseholdId),
              eq(householdConnections.targetHouseholdId, householdId)
            )
          )
        );

      if (existing.length > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Eine Verbindung zwischen diesen Haushalten existiert bereits",
        });
      }

      const [connection] = await db.insert(householdConnections).values({
        requestingHouseholdId: householdId,
        targetHouseholdId,
        requestedBy: memberId,
        status: "pending",
      }).$returningId();

      await logConnectionActivity({ householdId, memberId: actor.id, otherHouseholdId: targetHouseholdId, connectionId: connection.id, action: "requested" });

      return connection;
    }),

  /**
   * Get all pending invitations for a household
   */
  getPendingInvitations: protectedProcedure
    .input(z.object({
      householdId: z.number(),
    }))
    .query(async ({ input }) => {
      const { householdId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });

      const invitations = await db.select({
        id: householdConnections.id,
        requestingHouseholdId: householdConnections.requestingHouseholdId,
        requestingHouseholdName: households.name,
        requesterName: householdMembers.memberName,
        createdAt: householdConnections.createdAt,
        status: householdConnections.status,
      })
        .from(householdConnections)
        .leftJoin(households, eq(householdConnections.requestingHouseholdId, households.id))
        .leftJoin(householdMembers, eq(householdConnections.requestedBy, householdMembers.id))
        .where(
          and(
            eq(householdConnections.targetHouseholdId, householdId),
            eq(householdConnections.status, "pending")
          )
        );

      return invitations;
    }),

  /**
   * Accept household invitation
   */
  acceptInvitation: protectedProcedure
    .input(z.object({
      connectionId: z.number(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { connectionId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
      const [connection] = await db.select().from(householdConnections).where(eq(householdConnections.id, connectionId)).limit(1);
      if (!connection || connection.status !== "pending") throw new TRPCError({ code: "NOT_FOUND", message: "Offene Verbindungsanfrage wurde nicht gefunden." });
      const actor = await resolveConnectionActor(db, ctx, connection.targetHouseholdId);
      if (!actor) throw new TRPCError({ code: "FORBIDDEN", message: "Nur ein Mitglied des Zielhaushalts kann die Anfrage annehmen." });

      const result = await db.update(householdConnections)
        .set({ status: "accepted" })
        .where(and(eq(householdConnections.id, connectionId), eq(householdConnections.status, "pending")));
      if (result[0].affectedRows !== 1) throw new TRPCError({ code: "CONFLICT", message: "Connection is no longer pending" });

      await logConnectionActivity({ householdId: connection.targetHouseholdId, memberId: actor.id, otherHouseholdId: connection.requestingHouseholdId, connectionId, action: "accepted" });

      return { success: true };
    }),

  /**
   * Reject household invitation
   */
  rejectInvitation: protectedProcedure
    .input(z.object({
      connectionId: z.number(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { connectionId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
      const [connection] = await db.select().from(householdConnections).where(eq(householdConnections.id, connectionId)).limit(1);
      if (!connection || connection.status !== "pending") throw new TRPCError({ code: "NOT_FOUND", message: "Offene Verbindungsanfrage wurde nicht gefunden." });
      const actor = await resolveConnectionActor(db, ctx, connection.targetHouseholdId);
      if (!actor) throw new TRPCError({ code: "FORBIDDEN", message: "Nur ein Mitglied des Zielhaushalts kann die Anfrage ablehnen." });

      const result = await db.update(householdConnections)
        .set({ status: "rejected" })
        .where(and(eq(householdConnections.id, connectionId), eq(householdConnections.status, "pending")));
      if (result[0].affectedRows !== 1) throw new TRPCError({ code: "CONFLICT", message: "Connection is no longer pending" });

      await logConnectionActivity({ householdId: connection.targetHouseholdId, memberId: actor.id, otherHouseholdId: connection.requestingHouseholdId, connectionId, action: "rejected" });

      return { success: true };
    }),

  /**
   * Get all connected households for a household
   */
  getConnectedHouseholds: protectedProcedure
    .input(z.object({
      householdId: z.number(),
    }))
    .query(async ({ input }) => {
      const { householdId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });

      // Get connections where this household is either requesting or target, and status is accepted
      const connections = await db.select({
        connectionId: householdConnections.id,
        requestingHouseholdId: householdConnections.requestingHouseholdId,
        targetHouseholdId: householdConnections.targetHouseholdId,
      })
        .from(householdConnections)
        .where(
          and(
            or(
              eq(householdConnections.requestingHouseholdId, householdId),
              eq(householdConnections.targetHouseholdId, householdId)
            ),
            eq(householdConnections.status, "accepted")
          )
        );

      // Get the household IDs that are connected (not including the current household)
      const connectedHouseholdIds = connections.map((conn: any) =>
        conn.requestingHouseholdId === householdId ? conn.targetHouseholdId : conn.requestingHouseholdId
      );

      if (connectedHouseholdIds.length === 0) {
        return [];
      }

      // Fetch household details
      const connectedHouseholds = await db.select({
        id: households.id,
        name: households.name,
        createdAt: households.createdAt,
      })
        .from(households)
        .where(inArray(households.id, connectedHouseholdIds));

      return connectedHouseholds;
    }),

  /**
   * Get all members from connected households (for task assignment)
   */
  getConnectedMembers: protectedProcedure
    .input(z.object({
      householdId: z.number(),
    }))
    .query(async ({ input }) => {
      const { householdId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });

      // Get connected household IDs
      const connections = await db.select({
        requestingHouseholdId: householdConnections.requestingHouseholdId,
        targetHouseholdId: householdConnections.targetHouseholdId,
      })
        .from(householdConnections)
        .where(
          and(
            or(
              eq(householdConnections.requestingHouseholdId, householdId),
              eq(householdConnections.targetHouseholdId, householdId)
            ),
            eq(householdConnections.status, "accepted")
          )
        );

      const connectedHouseholdIds = connections.map((conn: any) =>
        conn.requestingHouseholdId === householdId ? conn.targetHouseholdId : conn.requestingHouseholdId
      );

      if (connectedHouseholdIds.length === 0) {
        return [];
      }

      // Fetch members from connected households
      const members = await db.select({
        id: householdMembers.id,
        userId: householdMembers.userId,
        memberName: householdMembers.memberName,
        photoUrl: householdMembers.photoUrl,
        householdId: householdMembers.householdId,
        householdName: households.name,
      })
        .from(householdMembers)
        .leftJoin(households, eq(householdMembers.householdId, households.id))
        .where(
          and(
            inArray(householdMembers.householdId, connectedHouseholdIds),
            eq(householdMembers.isActive, true)
          )
        );

      return members;
    }),

  /**
   * Remove household connection
   */
  removeConnection: protectedProcedure
    .input(z.object({
      householdId: z.number(),
      targetHouseholdId: z.number(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { householdId, targetHouseholdId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });
      const actor = await resolveConnectionActor(db, ctx, householdId);
      if (!actor) throw new TRPCError({ code: "FORBIDDEN", message: "Nur ein Mitglied des Haushalts kann die Verbindung aufheben." });
      const [connection] = await db.select().from(householdConnections).where(
        or(
          and(eq(householdConnections.requestingHouseholdId, householdId), eq(householdConnections.targetHouseholdId, targetHouseholdId)),
          and(eq(householdConnections.requestingHouseholdId, targetHouseholdId), eq(householdConnections.targetHouseholdId, householdId)),
        )
      ).limit(1);
      if (!connection) throw new TRPCError({ code: "NOT_FOUND", message: "Haushaltsverbindung wurde nicht gefunden." });

      await db.delete(householdConnections)
        .where(
          or(
            and(
              eq(householdConnections.requestingHouseholdId, householdId),
              eq(householdConnections.targetHouseholdId, targetHouseholdId)
            ),
            and(
              eq(householdConnections.requestingHouseholdId, targetHouseholdId),
              eq(householdConnections.targetHouseholdId, householdId)
            )
          )
        );

      await logConnectionActivity({ householdId, memberId: actor.id, otherHouseholdId: targetHouseholdId, connectionId: connection.id, action: "removed" });

      return { success: true };
    }),

  /**
   * Search households by name or invite code
   */
  searchHouseholds: protectedProcedure
    .input(z.object({
      query: z.string(),
      currentHouseholdId: z.number(),
    }))
    .query(async ({ input }) => {
      const { query, currentHouseholdId } = input;
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database not available" });

      // Search by invite code only (privacy protection - no name search)
      const results = await db.select({
        id: households.id,
        name: households.name,
        inviteCode: households.inviteCode,
      })
        .from(households);

      // Filter results: exact match on inviteCode only, exclude current household
      return results.filter((h: any) => {
        if (h.id === currentHouseholdId) return false;
        const codeMatch = h.inviteCode?.toLowerCase() === query.toLowerCase();
        return codeMatch;
      });
    }),
});
