// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WarehouseAdvancedItemSection } from "./WarehouseAdvancedItemSection";

const consumeLot = vi.fn();
const createSupplier = vi.fn();
const addSupplierPrice = vi.fn();
const printWrite = vi.fn();
let supplierItemsPayload: any[] = [];

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (_key: string, options?: string | { defaultValue?: string }) => typeof options === "string" ? options : options?.defaultValue ?? _key }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("jsbarcode", () => ({ default: vi.fn((svg: SVGElement) => svg.setAttribute("data-barcode", "ok")) }));
vi.mock("@/hooks/beta-integration.warehouse.access", async () => {
 const fixture = await import("@/hooks/beta-integration.warehouse.test-fixture");
 return { useWarehouseAccess: fixture.mockWarehouseAccess, useWarehouseMutation: fixture.mockWarehouseMutation, invalidateWarehouse: vi.fn(async () => undefined) };
});
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({ warehouseAdvanced: { listLots: { invalidate: vi.fn() }, listSupplierItems: { invalidate: vi.fn() }, getDashboardInsights: { invalidate: vi.fn() }, listSuppliers: { invalidate: vi.fn() }, listSupplierPrices: { invalidate: vi.fn() } }, warehouse: { listItemStock: { invalidate: vi.fn() }, listMovements: { invalidate: vi.fn() }, listLocations: { invalidate: vi.fn() }, listBarcodes: { invalidate: vi.fn() } }, inventory: { getById: { invalidate: vi.fn() } } }),
    warehouse: { listLocations: { useQuery: () => ({ data: [{ id: 4, name: "Vorratsschrank" }] }) }, listBarcodes: { useQuery: () => ({ data: [{ id: 1, code: "HH12-INV34" }] }) } },
    warehouseAdvanced: {
      listLots: { useQuery: () => ({ data: [{ id: 9, batchNumber: "LOT-3", locationName: "Vorratsschrank", quantity: "2", unitSymbol: "kg", expiresAt: new Date("2026-08-20T00:00:00Z"), note: "Vorrat" }] }) },
      listSuppliers: { useQuery: () => ({ data: [] }) },
      listSupplierItems: { useQuery: () => ({ data: supplierItemsPayload }) },
      listSupplierPrices: { useQuery: () => ({ data: [] }) },
      receiveLot: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      consumeLot: { useMutation: () => ({ mutate: consumeLot, isPending: false }) },
      createSupplier: { useMutation: () => ({ mutate: createSupplier, isPending: false }) },
      linkSupplierItem: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      addSupplierPrice: { useMutation: () => ({ mutate: addSupplierPrice, isPending: false }) },
    },
  },
}));

describe("erweiterte Artikel-Lagerverwaltung", () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    consumeLot.mockReset();
    createSupplier.mockReset();
    addSupplierPrice.mockReset();
    printWrite.mockReset();
    supplierItemsPayload = [];
    vi.spyOn(window, "open").mockReturnValue({ close: vi.fn(), document: { open: vi.fn(), write: printWrite, close: vi.fn() } } as any);
  });

  it("bucht einen Chargenverbrauch über den geführten Dialog", () => {
    render(<WarehouseAdvancedItemSection householdId={12} memberId={1} itemId={34} itemName="Mehl" />);
    fireEvent.click(screen.getByRole("button", { name: "Entnehmen" }));
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Buchen" }));
    expect(consumeLot).toHaveBeenCalledWith({ householdId: 12, memberId: 1, lotId: 9, quantity: 1 });
  });

  it("erstellt eine druckbare Barcode-Etikettenansicht", () => {
    render(<WarehouseAdvancedItemSection householdId={12} memberId={1} itemId={34} itemName="Mehl" />);
    fireEvent.click(screen.getByRole("button", { name: "Drucken" }));
    expect(printWrite).toHaveBeenCalledWith(expect.stringContaining("Mehl"));
  });

  it("öffnet die Lieferantenanlage und übergibt den Namen", () => {
    render(<WarehouseAdvancedItemSection householdId={12} memberId={1} itemId={34} itemName="Mehl" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Lieferant" })[0]!);
    fireEvent.change(screen.getAllByRole("textbox")[0]!, { target: { value: "Mühle Nord" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Speichern" })[0]!);
    expect(createSupplier).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 1, name: "Mühle Nord" }));
  });

  it("dokumentiert einen Einkaufspreis für einen zugeordneten Lieferanten", () => {
    supplierItemsPayload = [{ id: 5, supplierName: "Mühle Nord", supplierSku: "MN-34", isPreferred: true }];
    render(<WarehouseAdvancedItemSection householdId={12} memberId={1} itemId={34} itemName="Mehl" />);
    fireEvent.click(screen.getByRole("button", { name: "Preise" }));
    fireEvent.change(screen.getAllByRole("spinbutton")[0]!, { target: { value: "4.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Preis speichern" }));
    expect(addSupplierPrice).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 1, supplierItemId: 5, price: 4.5, currency: "EUR" }));
  });
});

