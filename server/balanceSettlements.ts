import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { activityHistory, balanceSettlements, householdMembers, households, type BalanceSettlement } from "../drizzle/schema";
import { canModifyBalanceEntry } from "../shared/balanceRules";
import { formatBalanceSettlementActivityText, getSettlementErrorText, type SettlementErrorKey } from "../shared/balanceSettlementRecords";
import type { TrpcContext } from "./_core/context";
import { publicProcedure } from "./_core/trpc";
import { withTaskBalanceTransaction } from "./balanceTaskEfforts";
import { createActivityLog, getDb, getHouseholdMemberById } from "./db";

const positiveId = z.number().int().positive();
const accessSchema = z.object({ householdId: positiveId, memberId: positiveId });
const createSchema = z.object({
  householdId: positiveId,
  recordedByMemberId: positiveId,
  payerMemberId: positiveId,
  recipientMemberId: positiveId,
  amount: z.number().finite().min(0.01).max(9999999)
    .refine(value => /^\d+(?:\.\d{1,2})?$/.test(String(value))),
  description: z.string().max(2000).optional(),
  occurredAt: z.union([z.date(), z.string().min(1), z.number().finite()]).pipe(z.coerce.date())
    // MySQL-DATETIME-Bereich; UTC-Zeitpunkte und Millisekundengenauigkeit erhalten.
    .refine(value => value.getUTCFullYear() >= 1000 && value.getUTCFullYear() <= 9999),
  requestId: z.string().uuid().transform(value => value.toLowerCase()),
});
const removeSchema = z.object({ householdId: positiveId, settlementId: positiveId, editorMemberId: positiveId });

type AccessInput = z.input<typeof accessSchema>;
type CreateInput = z.input<typeof createSchema>;
type RemoveInput = z.input<typeof removeSchema>;

function fail(language: string, key: SettlementErrorKey, code: TRPCError["code"]): never {
  throw new TRPCError({ code, message: getSettlementErrorText(language, key) });
}

/** Laufzeitvalidierung mit übersetzten Fehlern statt Zods englischer Standardausgabe. */
async function requestLanguage(ctx: TrpcContext, input: { householdId: number } | null | undefined) {
  if (!ctx.user) fail("de", "unauthorized", "UNAUTHORIZED");
  if (!input || !positiveId.safeParse(input.householdId).success) fail("de", "invalidInput", "BAD_REQUEST");
  const db = await getDb();
  if (!db) fail("de", "database", "INTERNAL_SERVER_ERROR");
  const [household] = await db.select({ language: households.language }).from(households)
    .where(eq(households.id, input.householdId)).limit(1);
  return household?.language ?? "de";
}

export async function assertSettlementActor(ctx: TrpcContext, householdId: number, memberId: number, language: string) {
  if (!ctx.user) fail(language, "unauthorized", "UNAUTHORIZED");
  const db = await getDb();
  if (!db) fail(language, "database", "INTERNAL_SERVER_ERROR");
  const [member] = await db.select().from(householdMembers).where(eq(householdMembers.id, memberId)).limit(1);
  if (!member || member.householdId !== householdId || !member.isActive) fail(language, "forbidden", "FORBIDDEN");
  if (ctx.isDemoUser) {
    if (ctx.demoHouseholdId !== householdId || ctx.demoMemberId !== memberId) fail(language, "forbidden", "FORBIDDEN");
  } else if (member.userId !== ctx.user.id) {
    fail(language, "forbidden", "FORBIDDEN");
  }
  return member;
}

function validated<S extends z.ZodType>(schema: S, input: unknown, language: string): z.output<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    const key: SettlementErrorKey = field === "amount" ? "amount" : field === "occurredAt" ? "date"
      : field === "description" ? "description" : field === "requestId" ? "requestId" : "invalidInput";
    fail(language, key, "BAD_REQUEST");
  }
  return parsed.data;
}

async function lockHousehold(householdId: number, language: string) {
  const db = await getDb();
  if (!db) fail(language, "database", "INTERNAL_SERVER_ERROR");
  const [household] = await db.select({ id: households.id }).from(households)
    .where(eq(households.id, householdId)).for("update");
  if (!household) fail(language, "forbidden", "FORBIDDEN");
  return db;
}

function samePayload(row: BalanceSettlement, input: z.output<typeof createSchema>) {
  return row.householdId === input.householdId
    && row.recordedByMemberId === input.recordedByMemberId
    && row.payerMemberId === input.payerMemberId
    && row.recipientMemberId === input.recipientMemberId
    && row.amount === input.amount.toFixed(2)
    && row.description === (input.description ?? "")
    && new Date(row.occurredAt).getTime() === input.occurredAt.getTime();
}

async function writeHistory(row: BalanceSettlement, event: "created" | "deleted", language: string) {
  await createActivityLog({
    householdId: row.householdId,
    memberId: row.recordedByMemberId,
    activityType: "other",
    action: event === "created" ? "balance_settlement_created" : "balance_settlement_deleted",
    relatedItemId: row.id,
    description: formatBalanceSettlementActivityText({ ...row, event, language }),
    // JSON-Momentaufnahmen erhalten Datum und Personen auch nach einem Storno unverändert.
    metadata: { settlement: { ...row, settlementId: row.id, occurredAt: row.occurredAt.toISOString(), createdAt: row.createdAt.toISOString(), deletedAt: row.deletedAt?.toISOString() ?? null } },
  });
}

function duplicateKey(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as { code?: string; errno?: number; cause?: unknown };
  return value.code === "ER_DUP_ENTRY" || value.errno === 1062 || (value.cause !== undefined && duplicateKey(value.cause));
}

export const settlementProcedures = {
  settlements: publicProcedure.input(z.custom<AccessInput>()).query(async ({ ctx, input }) => {
    const language = await requestLanguage(ctx, input);
    const data = validated(accessSchema, input, language);
    await assertSettlementActor(ctx, data.householdId, data.memberId, language);
    const db = await getDb();
    if (!db) fail(language, "database", "INTERNAL_SERVER_ERROR");
    const rows = await db.select().from(balanceSettlements)
      .where(and(eq(balanceSettlements.householdId, data.householdId), isNull(balanceSettlements.deletedAt)))
      .orderBy(desc(balanceSettlements.occurredAt), desc(balanceSettlements.id));
    if (!rows.length) return [];
    const activities = await db.select({ id: activityHistory.id, relatedItemId: activityHistory.relatedItemId })
      .from(activityHistory).where(and(
        eq(activityHistory.householdId, data.householdId),
        inArray(activityHistory.relatedItemId, rows.map(row => row.id)),
        inArray(activityHistory.action, ["balance_settlement_created", "balance_settlement_deleted"]),
      )).orderBy(desc(activityHistory.createdAt), desc(activityHistory.id));
    return rows.map(row => ({ ...row, historyActivityId: activities.find(activity => activity.relatedItemId === row.id)?.id ?? null }));
  }),

  createSettlement: publicProcedure.input(z.custom<CreateInput>()).mutation(async ({ ctx, input }) => {
    const language = await requestLanguage(ctx, input);
    const data = validated(createSchema, input, language);
    try {
      return await withTaskBalanceTransaction(true, async () => {
        const db = await lockHousehold(data.householdId, language);
        await assertSettlementActor(ctx, data.householdId, data.recordedByMemberId, language);
        // Haushaltssperre serialisiert Wiederholungen. Keine Lückensperre für fehlende UUIDs:
        // Gleichzeitiges Einfügen aus verschiedenen Haushalten könnte sonst einen Deadlock erzeugen.
        const [existing] = await db.select().from(balanceSettlements)
          .where(eq(balanceSettlements.requestId, data.requestId)).limit(1);
        if (existing) {
          if (!samePayload(existing, data)) fail(language, "conflict", "CONFLICT");
          // Auch ein Storno behält seine UUID dauerhaft; Wiederholung reaktiviert keine Zahlung.
          return { success: true as const, settlementId: existing.id };
        }
        const [payer, recipient] = await Promise.all([
          getHouseholdMemberById(data.payerMemberId), getHouseholdMemberById(data.recipientMemberId),
        ]);
        if (data.payerMemberId === data.recipientMemberId || !payer || !recipient
          || payer.householdId !== data.householdId || recipient.householdId !== data.householdId
          || !payer.isActive || !recipient.isActive) fail(language, "invalidMembers", "BAD_REQUEST");
        const draft = {
          householdId: data.householdId,
          payerMemberId: payer.id, payerMemberName: payer.memberName,
          recipientMemberId: recipient.id, recipientMemberName: recipient.memberName,
          recordedByMemberId: data.recordedByMemberId,
          amount: data.amount.toFixed(2), description: data.description ?? "",
          occurredAt: data.occurredAt, createdAt: new Date(), requestId: data.requestId, deletedAt: null,
        };
        let settlementId: number;
        try {
          const [created] = await db.insert(balanceSettlements).values(draft);
          settlementId = Number(created.insertId);
        } catch (error) {
          if (!duplicateKey(error)) throw error;
          // Aktuelle Lesesicht behandelt haushaltsübergreifende UUID-Kollisionen ebenso wie
          // eine äußere Transaktion mit älterem Repeatable-Read-Snapshot.
          const [persisted] = await db.select().from(balanceSettlements)
            .where(eq(balanceSettlements.requestId, data.requestId)).for("update");
          if (!persisted || !samePayload(persisted, data)) fail(language, "conflict", "CONFLICT");
          return { success: true as const, settlementId: persisted.id };
        }
        await writeHistory({ ...draft, id: settlementId }, "created", language);
        return { success: true as const, settlementId };
      });
    } catch (error) {
      // UUIDs sind global eindeutig, auch bei gleichzeitigen Anfragen verschiedener Haushalte.
      if (duplicateKey(error)) fail(language, "conflict", "CONFLICT");
      throw error;
    }
  }),

  removeSettlement: publicProcedure.input(z.custom<RemoveInput>()).mutation(async ({ ctx, input }) => {
    const language = await requestLanguage(ctx, input);
    const data = validated(removeSchema, input, language);
    return withTaskBalanceTransaction(true, async () => {
      const db = await lockHousehold(data.householdId, language);
      await assertSettlementActor(ctx, data.householdId, data.editorMemberId, language);
      const [row] = await db.select().from(balanceSettlements).where(and(
        eq(balanceSettlements.id, data.settlementId), eq(balanceSettlements.householdId, data.householdId),
      )).for("update");
      if (!row) fail(language, "notFound", "NOT_FOUND");
      if (row.recordedByMemberId !== data.editorMemberId) fail(language, "recorderOnly", "FORBIDDEN");
      // Wiederholtes Storno bleibt auch nach dem ursprünglichen Fünf-Tage-Zeitraum erfolgreich.
      if (row.deletedAt) return { success: true as const };
      if (!canModifyBalanceEntry(row.createdAt)) fail(language, "expired", "FORBIDDEN");
      const deletedAt = new Date();
      await db.update(balanceSettlements).set({ deletedAt }).where(and(
        eq(balanceSettlements.id, row.id), eq(balanceSettlements.householdId, data.householdId),
      ));
      await writeHistory({ ...row, deletedAt }, "deleted", language);
      return { success: true as const };
    });
  }),
};
