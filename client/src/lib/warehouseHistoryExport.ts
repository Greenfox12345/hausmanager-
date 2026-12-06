export type WarehouseHistoryExportRow = {
  id: number;
  movementType: "initial" | "inbound" | "outbound" | "transfer" | "correction";
  quantity: string | number;
  sourceLocationName?: string | null;
  targetLocationName?: string | null;
  note?: string | null;
  createdAt: Date | string;
  itemName: string;
  unitSymbol?: string | null;
  unitName?: string | null;
  reversalOfMovementId?: number | null;
  reversedByMovementId?: number | null;
};

export type WarehouseHistoryExportLabels = {
  title: string;
  generatedAt: string;
  movementType: string;
  item: string;
  locations: string;
  quantity: string;
  date: string;
  note: string;
  noNote: string;
  movementTypes: Record<WarehouseHistoryExportRow["movementType"], string>;
};

function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

/** Escapes CSV values and neutralizes spreadsheet formulas in user-entered notes. */
export function escapeCsvValue(value: unknown): string {
  let normalized = stringify(value).replace(/\r?\n/g, " ");
  if (/^[\s\x00-\x1f\x7f]*[=+\-@]/.test(normalized)) normalized = `'${normalized}`;
  return `"${normalized.replace(/"/g, '""')}"`;
}

export function getMovementLocations(row: WarehouseHistoryExportRow): string {
  if (row.movementType === "transfer") {
    return [row.sourceLocationName, row.targetLocationName].filter(Boolean).join(" → ");
  }
  if (row.movementType === "outbound") return row.sourceLocationName || "—";
  return row.targetLocationName || row.sourceLocationName || "—";
}

export function formatExportDate(value: Date | string, locale: string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : date.toLocaleString(locale);
}

export function buildWarehouseHistoryCsv(rows: WarehouseHistoryExportRow[], labels: WarehouseHistoryExportLabels, locale: string): string {
  const header = [labels.movementType, labels.item, labels.locations, labels.quantity, labels.date, labels.note];
  const body = rows.map((row) => [
    labels.movementTypes[row.movementType],
    row.itemName,
    getMovementLocations(row),
    (Number(row.quantity).toLocaleString(locale, { maximumFractionDigits: 3 }) + (row.unitSymbol || row.unitName ? ` ${row.unitSymbol || row.unitName}` : "")),
    formatExportDate(row.createdAt, locale),
    [row.note || labels.noNote, row.reversalOfMovementId ? `↩ #${row.reversalOfMovementId}` : "", row.reversedByMovementId ? `↪ #${row.reversedByMovementId}` : ""].filter(Boolean).join(" · "),
  ]);
  return `\uFEFF${[header, ...body].map((line) => line.map(escapeCsvValue).join(";")).join("\r\n")}`;
}

function escapeHtml(value: unknown): string {
  return stringify(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]!);
}

export function buildWarehouseHistoryPrintHtml(rows: WarehouseHistoryExportRow[], labels: WarehouseHistoryExportLabels, locale: string): string {
  const now = formatExportDate(new Date(), locale);
  const tableRows = rows.map((row) => `<tr>
    <td>${escapeHtml(labels.movementTypes[row.movementType])}</td>
    <td>${escapeHtml(row.itemName)}</td>
    <td>${escapeHtml(getMovementLocations(row))}</td>
    <td class="quantity">${escapeHtml((Number(row.quantity).toLocaleString(locale, { maximumFractionDigits: 3 }) + (row.unitSymbol || row.unitName ? ` ${row.unitSymbol || row.unitName}` : "")))}</td>
    <td>${escapeHtml(formatExportDate(row.createdAt, locale))}</td>
    <td>${escapeHtml([row.note || labels.noNote, row.reversalOfMovementId ? `↩ #${row.reversalOfMovementId}` : "", row.reversedByMovementId ? `↪ #${row.reversedByMovementId}` : ""].filter(Boolean).join(" · "))}</td>
  </tr>`).join("\n");

  return `<!doctype html>
<html lang="${escapeHtml(locale)}" dir="${locale.startsWith("ar") ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${escapeHtml(labels.title)}</title>
<style>body{font-family:Arial,sans-serif;color:#172033;margin:32px}h1{font-size:22px;margin:0 0 6px}.generated{color:#5f6b7c;font-size:12px;margin:0 0 22px}table{border-collapse:collapse;width:100%;font-size:11px}th{background:#eef3f8;text-align:left;font-weight:700}th,td{border:1px solid #cbd5e1;padding:7px;vertical-align:top}.quantity{text-align:right}@page{size:A4 landscape;margin:16mm}</style>
</head><body><h1>${escapeHtml(labels.title)}</h1><p class="generated">${escapeHtml(labels.generatedAt)}: ${escapeHtml(now)}</p>
<table><thead><tr><th>${escapeHtml(labels.movementType)}</th><th>${escapeHtml(labels.item)}</th><th>${escapeHtml(labels.locations)}</th><th>${escapeHtml(labels.quantity)}</th><th>${escapeHtml(labels.date)}</th><th>${escapeHtml(labels.note)}</th></tr></thead><tbody>${tableRows}</tbody></table>
</body></html>`;
}
