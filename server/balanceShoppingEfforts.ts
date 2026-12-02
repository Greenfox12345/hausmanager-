import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { balanceEntries, type InsertBalanceEntry } from "../drizzle/schema";
import { taskBalanceEffortsSchema } from "./balanceTaskEfforts";
import { createActivityLog, getDb, getHouseholdMembers } from "./db";
import { formatBalanceActivityText } from "../shared/balanceActivityText";

/** Belege sind Referenzen aus dem Upload, niemals Base64-Bilddaten. */
export const receiptPhotosSchema = z.array(z.object({
  url: z.string().min(1).max(4096).refine(
    url => /^https?:\/\//i.test(url) || url.startsWith("/manus-storage/"),
    "Bitte eine gültige Speicherreferenz für das Belegfoto verwenden."
  ),
  filename: z.string().trim().min(1).max(255),
})).max(5);

// Die bewährte Betrags-, Minuten- und Zeilenvalidierung gilt auch für Einkäufe.
export const shoppingBalanceEffortsSchema = z.array(
  taskBalanceEffortsSchema.unwrap().element.and(z.object({
    photoUrls: receiptPhotosSchema.optional(),
  }))
).max(50).optional();

type ShoppingSnapshot = {
  name: string;
  quantity: string | null;
  unit: string | null;
  details: string;
};

/** Alle ausgewählten Personen vor Inventarübernahme oder Artikelentfernung prüfen. */
export async function prepareShoppingBalanceEfforts(input: {
  householdId: number;
  memberId: number;
  itemIds: number[];
  items: ShoppingSnapshot[];
  comment?: string;
  efforts: z.infer<typeof shoppingBalanceEffortsSchema>;
}) {
  if (!input.efforts?.length) return [];
  const members = await getHouseholdMembers(input.householdId);
  if (!members.some(member => member.id === input.memberId && member.isActive)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Mitglied gehört nicht zu diesem Haushalt." });
  }
  const occurredAt = new Date();
  return input.efforts.map(effort => {
    const member = members.find(candidate => candidate.id === (effort.memberId ?? input.memberId) && candidate.isActive);
    if (!member) throw new TRPCError({ code: "BAD_REQUEST", message: "Die ausgewählte Person ist kein aktives Mitglied dieses Haushalts." });
    const entry: InsertBalanceEntry = {
      householdId: input.householdId,
      recordedByMemberId: input.memberId,
      memberId: member.id,
      memberName: member.memberName,
      entryType: effort.entryType,
      amount: effort.entryType === "payment" ? effort.amount!.toFixed(2) : null,
      minutes: effort.entryType === "work" ? effort.minutes! : null,
      description: effort.description.trim(),
      sourceType: "shopping",
      sourceId: input.itemIds.length === 1 ? input.itemIds[0] : null,
      sourceLabel: input.items.map(item => item.name).join(", ").slice(0, 1000),
      completionComment: input.comment ?? null,
      photoUrls: effort.photoUrls ?? [],
      occurredAt,
    };
    return entry;
  });
}

/** Derselbe Transaktionskontext umfasst Abschluss, Posten und deren Verlauf. */
export async function saveShoppingBalanceEfforts(
  prepared: Awaited<ReturnType<typeof prepareShoppingBalanceEfforts>>,
  sourceActivityId: number,
  items: ShoppingSnapshot[],
  language: string,
) {
  if (!prepared.length) return;
  const db = await getDb();
  if (!db) throw new Error("Datenbank nicht verfügbar.");
  for (const draft of prepared) {
    const entry = { ...draft, sourceActivityId };
    const [result] = await db.insert(balanceEntries).values(entry);
    const entryId = Number(result.insertId);
    await createActivityLog({
      householdId: entry.householdId,
      memberId: entry.recordedByMemberId,
      activityType: "other",
      action: "balance_entry_created",
      relatedItemId: entryId,
      comment: entry.completionComment ?? undefined,
      photoUrls: entry.photoUrls ?? [],
      description: formatBalanceActivityText({
        language,
        event: "created",
        memberName: entry.memberName,
        entryType: entry.entryType,
        amount: entry.amount,
        minutes: entry.minutes,
        description: entry.description,
        sourceType: "shopping",
        sourceLabel: entry.sourceLabel,
      }),
      metadata: { balance: { ...entry, entryId, sourceItems: items } },
    });
  }
}

/** Im Sammelabschluss gemeinsam verwendete Belege nur einmal anzeigen. */
export function collectShoppingReceiptPhotos(
  completionPhotos: { url: string; filename: string }[] | undefined,
  efforts: z.infer<typeof shoppingBalanceEffortsSchema>,
) {
  const seen = new Set<string>();
  return [...(completionPhotos ?? []), ...(efforts ?? []).flatMap(effort => effort.photoUrls ?? [])]
    .filter(photo => {
      if (seen.has(photo.url)) return false;
      seen.add(photo.url);
      return true;
    });
}
