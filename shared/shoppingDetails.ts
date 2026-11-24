/** Alte Einkaufsnotizen und Details werden ohne Abschneiden oder Teilwort-Deduplizierung vereint. */
export function mergeShoppingDetails(details?: string | null, notes?: string | null): string {
  const primary = details ?? "";
  const legacy = notes ?? "";
  if (!legacy.trim()) return primary;
  if (!primary.trim()) return legacy;
  if (primary.trim() === legacy.trim() || primary.endsWith(`\n\n${legacy}`)) return primary;
  return `${primary}\n\n${legacy}`;
}

/** Alt-Snapshots bleiben lesbar; neue Daten besitzen nur noch das fachliche Feld „Details“. */
export function normalizeShoppingItemDetails<T extends { details?: string | null; notes?: string | null }>(item: T): Omit<T, "notes"> & { details: string } {
  const { notes, ...rest } = item;
  return { ...rest, details: mergeShoppingDetails(item.details, notes) };
}
