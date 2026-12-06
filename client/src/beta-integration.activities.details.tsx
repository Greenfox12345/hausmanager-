import type { TFunction } from "i18next";
import { parseActivityMetadata } from "@shared/betaActivityVisibility";

/** No raw JSON/DB rows: show only structured, allowlisted supplementary facts. */
export function ActivityIntegrationDetails({ metadata, action, t }: { metadata: unknown; action: string; t: TFunction }) {
  const data = parseActivityMetadata(metadata);
  if (!data) return null;
  if (action === "warehouse_regular_quantity_reconciled") {
    const corrections = Array.isArray(data.corrections) ? data.corrections : [];
    return <div className="mt-2 space-y-1 rounded-md border p-3 text-sm">
      <p className="font-semibold">{t("inventory:warehouse.quantityReconciliation.title")}</p>
      <p>{t("inventory:warehouse.quantityReconciliation.quantityBefore")}: {String(data.quantityBefore ?? "—")} → {t("inventory:warehouse.quantityReconciliation.quantityAfter")}: {String(data.quantityAfter ?? "—")}</p>
      {corrections.map((value, index) => {
        const correction = parseActivityMetadata(value);
        if (!correction) return null;
        return <div key={index} className="text-xs">
          {t("inventory:warehouse.quantityReconciliation.locationCorrection", { location: correction.warehouseLocationId ?? "—", delta: correction.delta ?? "—" })}
          {Array.isArray(correction.lots) && correction.lots.map((value, lotIndex) => {
            const lot = parseActivityMetadata(value);
            return lot ? <span key={lotIndex}> · {t("inventory:warehouse.quantityReconciliation.lotCorrection", { lot: lot.lotId, delta: lot.delta })}</span> : null;
          })}
        </div>;
      })}
    </div>;
  }
  const details = parseActivityMetadata(data.betaDetails) ?? data;
  const before = parseActivityMetadata(details.previousValues ?? details.before);
  const after = parseActivityMetadata(details.newValues ?? details.after);
  const fields = ["name", "title", "details", "description", "quantity", "startDate", "endDate", "status", "notes", "borrowStartDate", "borrowEndDate", "borrowStatus"];
  const visible = fields.filter(key => before && key in before || after && key in after);
  const objectName = [details.objectName, details.itemName, details.bedName, details.plantName, details.templateName, details.phaseName].find(value => typeof value === "string");
  if (!visible.length && !objectName && !details.occurrenceDate && !details.count) return null;
  return <div className="mt-2 space-y-1 rounded-md border p-3 text-xs break-words">
    <p className="font-semibold">{t("common:activityDetails.title")}</p>
    {typeof objectName === "string" && <p>{objectName}</p>}
    {details.occurrenceDate != null && <p>{String(details.occurrenceDate)}</p>}
    {visible.map(key => <p key={key}>{t(`common:activityDetails.fields.${key}`)}: {String(before?.[key] ?? "—")} → {String(after?.[key] ?? "—")}</p>)}
  </div>;
}
