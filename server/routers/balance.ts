import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { activityHistory, balanceEntries, balanceSettlements } from "../../drizzle/schema";
import { canModifyBalanceEntry } from "../../shared/balanceRules";
import { summarizeBalanceEntries } from "../../shared/balanceSummary";
import { calculateBalanceSettlementSuggestions } from "../../shared/balanceSettlement";
import { formatBalanceActivityText } from "../../shared/balanceActivityText";
import { attachBalanceHistoryLinks } from "../../shared/balanceHistoryLinks";
import { createActivityLog, getDb, getHouseholdById, getHouseholdMemberById, getHouseholdMembers } from "../db";
import { publicProcedure, router } from "../_core/trpc";
import { settlementProcedures } from "../balanceSettlements";

const entryTypeSchema = z.enum(["payment", "work"]);
const sourceTypeSchema = z.enum(["manual", "task", "milestone", "shopping"]);
type Lang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";

async function getHouseholdLang(householdId: number): Promise<Lang> {
  const household = await getHouseholdById(householdId);
  const language = household?.language ?? "de";
  return language === "en" || language === "es" || language === "fr" || language === "zh" || language === "tr" || language === "ar"
    ? language
    : "de";
}

function validateEffort(entryType: "payment" | "work", amount?: number | null, minutes?: number | null) {
  if (entryType === "payment" && (!amount || amount <= 0)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Für eine Zahlung ist ein Betrag größer als 0 erforderlich." });
  }
  if (entryType === "work" && (!minutes || !Number.isInteger(minutes) || minutes <= 0)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Für Arbeitszeit sind volle Minuten größer als 0 erforderlich." });
  }
}

async function assertActiveMember(householdId: number, memberId: number) {
  const member = await getHouseholdMemberById(memberId);
  if (!member || member.householdId !== householdId || !member.isActive) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Mitglied gehört nicht zu diesem Haushalt." });
  }
  return member;
}

export const balanceRouter = router({
  ...settlementProcedures,

  list: publicProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number(), limit: z.number().int().min(1).max(200).default(100) }))
    .query(async ({ input }) => {
      await assertActiveMember(input.householdId, input.memberId);
      const db = await getDb();
      if (!db) throw new Error("Datenbank nicht verfügbar");
      const entries = await db.select().from(balanceEntries)
        .where(eq(balanceEntries.householdId, input.householdId))
        .orderBy(desc(balanceEntries.occurredAt), desc(balanceEntries.id))
        .limit(input.limit);
      if (entries.length === 0) return entries;
      const activities = await db.select({ id: activityHistory.id, relatedItemId: activityHistory.relatedItemId })
        .from(activityHistory)
        .where(and(
          eq(activityHistory.householdId, input.householdId),
          inArray(activityHistory.relatedItemId, entries.map((entry) => entry.id)),
          inArray(activityHistory.action, ["balance_entry_created", "balance_entry_updated"]),
        ))
        .orderBy(desc(activityHistory.createdAt), desc(activityHistory.id));
      return attachBalanceHistoryLinks(entries, activities);
    }),

  summary: publicProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number() }))
    .query(async ({ input }) => {
      await assertActiveMember(input.householdId, input.memberId);
      const db = await getDb();
      if (!db) throw new Error("Datenbank nicht verfügbar");
      const [entries, members] = await Promise.all([
        db.select().from(balanceEntries).where(eq(balanceEntries.householdId, input.householdId)),
        getHouseholdMembers(input.householdId),
      ]);
      return summarizeBalanceEntries(entries, members);
    }),

  settlementSuggestions: publicProcedure
    .input(z.object({ householdId: z.number(), memberId: z.number() }))
    .query(async ({ input }) => {
      await assertActiveMember(input.householdId, input.memberId);
      const db = await getDb();
      if (!db) throw new Error("Datenbank nicht verfügbar");
      const [entries, members, settlements] = await Promise.all([
        db.select().from(balanceEntries).where(eq(balanceEntries.householdId, input.householdId)),
        getHouseholdMembers(input.householdId),
        // Kein Listenlimit: sämtliche nicht stornierten Ausgleichszahlungen zählen.
        db.select().from(balanceSettlements).where(and(
          eq(balanceSettlements.householdId, input.householdId), isNull(balanceSettlements.deletedAt),
        )),
      ]);
      return calculateBalanceSettlementSuggestions(entries, members, settlements);
    }),

  create: publicProcedure
    .input(z.object({
      householdId: z.number(),
      recordedByMemberId: z.number(),
      memberId: z.number().optional(),
      entryType: entryTypeSchema,
      amount: z.number().positive().max(9999999).optional(),
      minutes: z.number().int().positive().max(24 * 60).optional(),
      description: z.string().trim().min(1).max(2000),
      sourceType: sourceTypeSchema.default("manual"),
      sourceId: z.number().int().positive().optional(),
      sourceLabel: z.string().trim().min(1).max(1000).optional(),
      sourceItems: z.array(z.object({ name: z.string().trim().min(1).max(500), quantity: z.string().max(80).nullable().optional() })).max(50).optional(),
      occurredAt: z.coerce.date().optional(),
    }))
    .mutation(async ({ input }) => {
      await assertActiveMember(input.householdId, input.recordedByMemberId);
      const responsibleMember = await assertActiveMember(input.householdId, input.memberId ?? input.recordedByMemberId);
      validateEffort(input.entryType, input.amount, input.minutes);
      const db = await getDb();
      if (!db) throw new Error("Datenbank nicht verfügbar");
      const [created] = await db.insert(balanceEntries).values({
        householdId: input.householdId,
        memberId: responsibleMember.id,
        memberName: responsibleMember.memberName,
        recordedByMemberId: input.recordedByMemberId,
        entryType: input.entryType,
        amount: input.entryType === "payment" ? String(input.amount) : null,
        minutes: input.entryType === "work" ? input.minutes : null,
        description: input.description,
        sourceType: input.sourceType,
        sourceId: input.sourceId ?? null,
        sourceLabel: input.sourceLabel ?? null,
        occurredAt: input.occurredAt ?? new Date(),
      });
      const entryId = Number((created as any).insertId);
      const language = await getHouseholdLang(input.householdId);
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.recordedByMemberId,
        activityType: "other",
        action: "balance_entry_created",
        description: formatBalanceActivityText({ language, event: "created", memberName: responsibleMember.memberName, entryType: input.entryType, amount: input.amount, minutes: input.minutes, description: input.description, sourceType: input.sourceType, sourceLabel: input.sourceLabel }),
        relatedItemId: entryId,
        metadata: { balance: { entryId, memberName: responsibleMember.memberName, entryType: input.entryType, amount: input.amount ?? null, minutes: input.minutes ?? null, description: input.description, sourceType: input.sourceType, sourceId: input.sourceId ?? null, sourceLabel: input.sourceLabel ?? null, sourceItems: input.sourceItems ?? [] } },
      });
      return { success: true, entryId };
    }),

  update: publicProcedure
    .input(z.object({
      householdId: z.number(), entryId: z.number(), editorMemberId: z.number(), memberId: z.number().optional(),
      amount: z.number().positive().max(9999999).optional(), minutes: z.number().int().positive().max(24 * 60).optional(),
      description: z.string().trim().min(1).max(2000).optional(), occurredAt: z.coerce.date().optional(),
    }))
    .mutation(async ({ input }) => {
      await assertActiveMember(input.householdId, input.editorMemberId);
      const db = await getDb();
      if (!db) throw new Error("Datenbank nicht verfügbar");
      const entry = (await db.select().from(balanceEntries).where(and(eq(balanceEntries.id, input.entryId), eq(balanceEntries.householdId, input.householdId))).limit(1))[0];
      if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Bilanzaufwand nicht gefunden." });
      if (entry.recordedByMemberId !== input.editorMemberId) throw new TRPCError({ code: "FORBIDDEN", message: "Nur die erfassende Person kann diesen Bilanzaufwand ändern." });
      if (!canModifyBalanceEntry(entry.createdAt)) throw new TRPCError({ code: "FORBIDDEN", message: "Bilanzaufwände können nur fünf Tage lang geändert werden." });
      validateEffort(entry.entryType, input.amount ?? Number(entry.amount), input.minutes ?? entry.minutes);
      const responsibleMember = input.memberId !== undefined
        ? await assertActiveMember(input.householdId, input.memberId)
        : null;
      await db.update(balanceEntries).set({
        ...(responsibleMember ? { memberId: responsibleMember.id, memberName: responsibleMember.memberName } : {}),
        ...(input.amount !== undefined && entry.entryType === "payment" ? { amount: String(input.amount) } : {}),
        ...(input.minutes !== undefined && entry.entryType === "work" ? { minutes: input.minutes } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.occurredAt !== undefined ? { occurredAt: input.occurredAt } : {}),
      }).where(eq(balanceEntries.id, input.entryId));
      const language = await getHouseholdLang(input.householdId);
      // Der Abschlusskontext bleibt unverändert, auch wenn Person oder Aufwandszweck geändert werden.
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.editorMemberId,
        activityType: "other",
        action: "balance_entry_updated",
        description: formatBalanceActivityText({ language, event: "updated", memberName: responsibleMember?.memberName ?? entry.memberName, entryType: entry.entryType, amount: input.amount ?? entry.amount, minutes: input.minutes ?? entry.minutes, description: input.description ?? entry.description, sourceType: entry.sourceType, sourceLabel: entry.sourceLabel }),
        relatedItemId: input.entryId,
        photoUrls: entry.photoUrls ?? [],
        metadata: {
          balance: {
            entryId: input.entryId,
            memberName: responsibleMember?.memberName ?? entry.memberName,
            entryType: entry.entryType,
            amount: input.amount ?? entry.amount,
            minutes: input.minutes ?? entry.minutes,
            description: input.description ?? entry.description,
            sourceType: entry.sourceType,
            sourceId: entry.sourceId,
            sourceLabel: entry.sourceLabel ?? null,
            completionComment: entry.completionComment ?? null,
            sourceActivityId: entry.sourceActivityId ?? null,
            photoUrls: entry.photoUrls ?? [],
          },
        },
      });
      return { success: true };
    }),

  remove: publicProcedure
    .input(z.object({ householdId: z.number(), entryId: z.number(), editorMemberId: z.number() }))
    .mutation(async ({ input }) => {
      await assertActiveMember(input.householdId, input.editorMemberId);
      const db = await getDb();
      if (!db) throw new Error("Datenbank nicht verfügbar");
      const entry = (await db.select().from(balanceEntries).where(and(eq(balanceEntries.id, input.entryId), eq(balanceEntries.householdId, input.householdId))).limit(1))[0];
      if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Bilanzaufwand nicht gefunden." });
      if (entry.recordedByMemberId !== input.editorMemberId) throw new TRPCError({ code: "FORBIDDEN", message: "Nur die erfassende Person kann diesen Bilanzaufwand löschen." });
      if (!canModifyBalanceEntry(entry.createdAt)) throw new TRPCError({ code: "FORBIDDEN", message: "Bilanzaufwände können nur fünf Tage lang gelöscht werden." });
      await db.delete(balanceEntries).where(eq(balanceEntries.id, input.entryId));
      const language = await getHouseholdLang(input.householdId);
      // Die Momentaufnahme muss nach dem Löschen des Bilanzpostens im Verlauf erhalten bleiben.
      await createActivityLog({
        householdId: input.householdId,
        memberId: input.editorMemberId,
        activityType: "other",
        action: "balance_entry_deleted",
        description: formatBalanceActivityText({ language, event: "deleted", memberName: entry.memberName, entryType: entry.entryType, amount: entry.amount, minutes: entry.minutes, description: entry.description, sourceType: entry.sourceType, sourceLabel: entry.sourceLabel }),
        relatedItemId: input.entryId,
        photoUrls: entry.photoUrls ?? [],
        metadata: {
          balance: {
            entryId: input.entryId,
            memberName: entry.memberName,
            entryType: entry.entryType,
            amount: entry.amount,
            minutes: entry.minutes,
            description: entry.description,
            sourceType: entry.sourceType,
            sourceId: entry.sourceId,
            sourceLabel: entry.sourceLabel ?? null,
            completionComment: entry.completionComment ?? null,
            sourceActivityId: entry.sourceActivityId ?? null,
            photoUrls: entry.photoUrls ?? [],
          },
        },
      });
      return { success: true };
    }),
});
