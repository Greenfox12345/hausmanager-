export type BalanceEffortDraftInput = {
  entryType: "payment" | "work";
  amount?: number;
  minutes?: number;
  memberId?: number;
  description: string;
  photoUrls?: { url: string; filename: string }[];
};

/** Akzeptiert Dezimalkomma und Dezimalpunkt, aber keine stillen Teilkonvertierungen. */
export function parseBalanceAmount(text: string): number | undefined {
  const value = text.trim();
  if (!/^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(value)) return undefined;
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) ? number : undefined;
}

/** Gibt nur vollständig ausgefüllte Aufwandszeilen an die Abschlussroutinen weiter. */
export function getValidBalanceEfforts(
  efforts: BalanceEffortDraftInput[]
): BalanceEffortDraftInput[] {
  return efforts.filter(effort => {
    if (
      !Number.isInteger(effort.memberId) ||
      (effort.memberId ?? 0) <= 0 ||
      !effort.description.trim() ||
      effort.description.trim().length > 2000
    )
      return false;
    return effort.entryType === "payment"
      ? Number.isFinite(effort.amount) &&
          (effort.amount ?? 0) >= 0.01 &&
          (effort.amount ?? 0) <= 9999999
      : Number.isInteger(effort.minutes) &&
          (effort.minutes ?? 0) > 0 &&
          (effort.minutes ?? 0) <= 1440;
  });
}
