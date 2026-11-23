import type { BalanceEffortDraftInput } from "./balanceEffortDrafts";

/** Der Kommentar gehört zum konkreten Abschluss, nicht zum veränderbaren Aufwandszweck. */
export function buildTaskBalanceEntries(input: {
  householdId: number;
  recordedByMemberId: number;
  task: { id: number; name: string };
  sourceType: "task" | "milestone";
  comment?: string;
  sourceActivityId: number;
  occurredAt: Date;
  efforts: BalanceEffortDraftInput[];
  members: { id: number; memberName: string; isActive?: boolean }[];
}) {
  return input.efforts.map(effort => {
    const member = input.members.find(
      candidate =>
        candidate.id === (effort.memberId ?? input.recordedByMemberId) &&
        candidate.isActive !== false
    );
    if (!member)
      throw new Error(
        "Die ausgewählte Person ist kein aktives Mitglied dieses Haushalts."
      );
    return {
      householdId: input.householdId,
      recordedByMemberId: input.recordedByMemberId,
      memberId: member.id,
      memberName: member.memberName,
      entryType: effort.entryType,
      amount:
        effort.entryType === "payment"
          ? (Math.round((effort.amount ?? 0) * 100) / 100).toFixed(2)
          : null,
      minutes: effort.entryType === "work" ? (effort.minutes ?? null) : null,
      description: effort.description.trim(),
      sourceType: input.sourceType,
      sourceId: input.task.id,
      sourceLabel: input.task.name.slice(0, 1000),
      completionComment: input.comment || null,
      sourceActivityId: input.sourceActivityId,
      occurredAt: input.occurredAt,
    };
  });
}

/** Nur aufgabenbezogene Posten dürfen einen Aufgabenlink erzeugen. */
export function getBalanceTaskLink(entry: {
  sourceType: string;
  sourceId?: number | null;
}): string | null {
  return (entry.sourceType === "task" || entry.sourceType === "milestone") &&
    Number.isInteger(entry.sourceId) &&
    (entry.sourceId ?? 0) > 0
    ? `/tasks?taskId=${entry.sourceId}`
    : null;
}
