import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { activityHistory, balanceEntries } from "../drizzle/schema";
import { buildTaskBalanceEntries } from "../shared/balanceTaskContext";
import { formatBalanceActivityText } from "../shared/balanceActivityText";
import { getDb, getHouseholdMembers } from "./db";
import {
  getTransactionConnection,
  runWithTransactionConnection,
  type DatabaseConnection,
} from "./dbTransactionContext";

export const taskBalanceEffortsSchema = z
  .array(
    z
      .object({
        memberId: z.number().int().positive().optional(),
        entryType: z.enum(["payment", "work"]),
        amount: z
          .number()
          .finite()
          .min(0.01)
          .max(9999999)
          .refine(
            amount =>
              Math.abs(amount * 100 - Math.round(amount * 100)) < 0.000001,
            "Bitte Beträge mit höchstens zwei Nachkommastellen eingeben."
          )
          .optional(),
        minutes: z
          .number()
          .int()
          .positive()
          .max(24 * 60)
          .optional(),
        description: z.string().trim().min(1).max(2000),
      })
      .superRefine((effort, ctx) => {
        if (effort.entryType === "payment" && effort.amount === undefined) {
          ctx.addIssue({
            code: "custom",
            path: ["amount"],
            message: "Bitte einen Ausgabenbetrag eingeben.",
          });
        }
        if (effort.entryType === "work" && effort.minutes === undefined) {
          ctx.addIssue({
            code: "custom",
            path: ["minutes"],
            message: "Bitte Arbeitszeit in vollen Minuten eingeben.",
          });
        }
      })
  )
  .max(50)
  .optional();

/** Alle Personen vor dem Ändern der Aufgabe prüfen, nicht erst nach dem Abschluss. */
export async function prepareTaskBalanceEfforts(input: {
  householdId: number;
  memberId: number;
  task: { id: number; name: string };
  sourceType: "task" | "milestone";
  comment?: string;
  efforts?: z.infer<typeof taskBalanceEffortsSchema>;
}) {
  if (!input.efforts?.length) return [];
  const parsed = taskBalanceEffortsSchema.safeParse(input.efforts);
  if (!parsed.success)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Bitte alle Bilanzaufwände vollständig und mit gültigen Werten ausfüllen.",
    });
  const members = await getHouseholdMembers(input.householdId);
  if (
    !members.some(member => member.id === input.memberId && member.isActive)
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Mitglied gehört nicht zu diesem Haushalt.",
    });
  }
  try {
    return buildTaskBalanceEntries({
      ...input,
      recordedByMemberId: input.memberId,
      sourceActivityId: 0,
      occurredAt: new Date(),
      efforts: parsed.data ?? [],
      members,
    });
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        error instanceof Error ? error.message : "Ungültiger Bilanzaufwand.",
    });
  }
}

/** Auch Aufgabe, Rotation, Variablen und Abschlussverlauf teilen die Bilanztransaktion. */
export async function withTaskBalanceTransaction<T>(
  enabled: boolean,
  work: () => Promise<T>
): Promise<T> {
  if (!enabled || getTransactionConnection()) return work();
  const db = await getDb();
  if (!db) throw new Error("Datenbank nicht verfügbar.");
  const afterCommit: Array<() => Promise<void>> = [];
  const result = await db.transaction(tx =>
    runWithTransactionConnection(
      tx as unknown as DatabaseConnection,
      work,
      afterCommit
    )
  );
  for (const notify of afterCommit) {
    try {
      await notify();
    } catch (error) {
      console.error("Benachrichtigung nach Abschluss fehlgeschlagen:", error);
    }
  }
  return result;
}

/** Die Posten und ihre Bilanz-Verlaufseinträge werden gemeinsam gespeichert. */
export async function saveTaskBalanceEfforts(
  prepared: Awaited<ReturnType<typeof prepareTaskBalanceEfforts>>,
  sourceActivityId: number,
  language: string
) {
  if (!prepared.length) return;
  const db = await getDb();
  if (!db) throw new Error("Datenbank nicht verfügbar.");
  const save = async (tx: DatabaseConnection) => {
    for (const draft of prepared) {
      const entry = { ...draft, sourceActivityId };
      const [result] = await tx.insert(balanceEntries).values(entry);
      const entryId = Number(result.insertId);
      await tx.insert(activityHistory).values({
        householdId: entry.householdId,
        memberId: entry.recordedByMemberId,
        activityType: "other",
        action: "balance_entry_created",
        relatedItemId: entryId,
        comment: entry.completionComment,
        description: formatBalanceActivityText({
          language,
          event: "created",
          memberName: entry.memberName,
          entryType: entry.entryType,
          amount: entry.amount,
          minutes: entry.minutes,
          description: entry.description,
          sourceType: entry.sourceType,
          sourceLabel: entry.sourceLabel,
        }),
        metadata: { balance: { ...entry, entryId } },
      });
    }
  };
  if (getTransactionConnection()) await save(db);
  else await db.transaction(tx => save(tx as unknown as DatabaseConnection));
}
