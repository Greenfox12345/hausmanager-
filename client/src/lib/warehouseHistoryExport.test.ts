// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildWarehouseHistoryCsv, buildWarehouseHistoryPrintHtml, escapeCsvValue, type WarehouseHistoryExportLabels, type WarehouseHistoryExportRow } from "./warehouseHistoryExport";

const labels: WarehouseHistoryExportLabels = {
  title: "Lagerhistorie",
  generatedAt: "Erstellt am",
  movementType: "Bewegungsart",
  item: "Artikel",
  locations: "Lagerorte",
  quantity: "Menge",
  date: "Zeitpunkt",
  note: "Notiz",
  noNote: "—",
  movementTypes: { initial: "Anfangsbestand", inbound: "Einlagerung", outbound: "Entnahme", transfer: "Umlagerung", correction: "Korrektur" },
};

const rows: WarehouseHistoryExportRow[] = [{
  id: 1,
  movementType: "transfer",
  quantity: "2.5",
  sourceLocationName: "Keller",
  targetLocationName: "Küche",
  note: "=SUM(A1:A2)",
  createdAt: new Date("2026-08-13T10:00:00Z"),
  itemName: "Mehl",
}];

describe("warehouse history export", () => {
  it("escapes spreadsheet formulas in CSV cells", () => {
    expect(escapeCsvValue("=SUM(A1:A2)")).toBe("\"'=SUM(A1:A2)\"");
  });

  it("includes movement, locations and notes in the CSV export", () => {
    const csv = buildWarehouseHistoryCsv(rows, labels, "de-DE");
    expect(csv).toContain("\"Umlagerung\"");
    expect(csv).toContain("\"Keller → Küche\"");
    expect(csv).toContain("\"'=SUM(A1:A2)\"");
  });

  it("creates print-ready HTML that safely renders notes", () => {
    const html = buildWarehouseHistoryPrintHtml([{ ...rows[0], note: "<Prüfung>" }], labels, "de-DE");
    expect(html).toContain("<table>");
    expect(html).toContain("&lt;Prüfung&gt;");
  });
});
