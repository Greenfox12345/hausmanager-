type Lang = "de" | "en" | "es" | "fr" | "tr" | "zh" | "ar";
const labels: Record<Lang, Record<"inbound" | "outbound" | "transfer" | "correction" | "reversal", string>> = {
  de: { inbound: "Lagerzugang", outbound: "Lagerentnahme", transfer: "Lagerumlagerung", correction: "Lagerkorrektur", reversal: "Lagergegenbuchung" },
  en: { inbound: "Warehouse receipt", outbound: "Warehouse withdrawal", transfer: "Warehouse transfer", correction: "Warehouse correction", reversal: "Warehouse reversal" },
  es: { inbound: "Entrada de almacén", outbound: "Salida de almacén", transfer: "Traslado de almacén", correction: "Corrección de almacén", reversal: "Reversión de almacén" },
  fr: { inbound: "Entrée en stock", outbound: "Sortie de stock", transfer: "Transfert de stock", correction: "Correction de stock", reversal: "Contre-écriture de stock" },
  tr: { inbound: "Depo girişi", outbound: "Depodan çıkış", transfer: "Depo transferi", correction: "Depo düzeltmesi", reversal: "Depo ters kaydı" },
  zh: { inbound: "仓库入库", outbound: "仓库出库", transfer: "仓库调拨", correction: "仓库库存调整", reversal: "仓库冲销" },
  ar: { inbound: "إدخال المخزون", outbound: "سحب المخزون", transfer: "نقل المخزون", correction: "تصحيح المخزون", reversal: "عكس حركة المخزون" },
};
export function warehouseMovementText(language: string | null | undefined, type: keyof typeof labels.de, itemName: string) {
  const lang: Lang = language && language in labels ? language as Lang : "de";
  return `${labels[lang][type]}: ${itemName}`;
}
