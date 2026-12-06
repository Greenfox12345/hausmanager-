// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WarehouseInventoryPanel } from "./WarehouseInventoryPanel";
import { WarehousePermissionsPanel } from "./WarehousePermissionsPanel";

const startInventorySession = vi.fn();
const setMemberPermission = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (_key: string, options?: string | { defaultValue?: string }) => typeof options === "string" ? options : options?.defaultValue ?? _key }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("./BarcodeScannerDialog", () => ({ BarcodeScannerDialog: () => null }));
vi.mock("@/hooks/beta-integration.warehouse.access", async () => {
 const fixture = await import("@/hooks/beta-integration.warehouse.test-fixture");
 return { useWarehouseAccess: fixture.mockWarehouseAccess, useWarehouseMutation: fixture.mockWarehouseMutation, invalidateWarehouse: vi.fn(async () => undefined) };
});
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      warehouseAdvanced: { listInventorySessions: { invalidate: vi.fn() }, getInventorySession: { invalidate: vi.fn() }, getDashboardInsights: { invalidate: vi.fn() } },
      warehouse: { getLowStock: { invalidate: vi.fn() }, listMovements: { invalidate: vi.fn() }, resolveBarcode: { fetch: vi.fn() } },
      inventory: { list: { invalidate: vi.fn() } },
    }),
    warehouseAdvanced: {
      listInventorySessions: { useQuery: () => ({ data: [] }) },
      getInventorySession: { useQuery: () => ({ data: undefined }) },
      startInventorySession: { useMutation: () => ({ mutate: startInventorySession, isPending: false }) },
      setInventoryCount: { useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }) },
      applyInventoryCorrection: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      completeInventorySession: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      bootstrapManager: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      listMemberPermissions: { useQuery: () => ({ data: [{ memberId: 1, memberName: "Alex", role: "manager" }, { memberId: 2, memberName: "Sam", role: "operator" }], isError: false }) },
      setMemberPermission: { useMutation: () => ({ mutate: setMemberPermission, isPending: false }) },
    },
  },
}));

describe("erweiterte Lageransichten", () => {
  beforeEach(() => { startInventorySession.mockReset(); setMemberPermission.mockReset(); });

  it("startet eine neue Inventur über den geführten Dialog", () => {
    render(<WarehouseInventoryPanel householdId={12} memberId={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Inventur starten" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Monatsinventur" } });
    fireEvent.click(screen.getByRole("button", { name: "Starten" }));
    expect(startInventorySession).toHaveBeenCalledWith({ householdId: 12, memberId: 1, name: "Monatsinventur" });
  });

  it("zeigt für alle Haushaltsmitglieder die zugeordneten Lagerrollen", () => {
    render(<WarehousePermissionsPanel householdId={12} memberId={1} />);
    expect(screen.getByText("Alex")).toBeInTheDocument();
    expect(screen.getByText("Sam")).toBeInTheDocument();
    expect(screen.getByText("Lagerrechte")).toBeInTheDocument();
  });

  it("übergibt eine geänderte Lagerrolle an die Rechteverwaltung", () => {
    render(<WarehousePermissionsPanel householdId={12} memberId={1} />);
    fireEvent.click(screen.getAllByRole("combobox")[1]!);
    fireEvent.click(screen.getByRole("option", { name: "Verwalten" }));
    expect(setMemberPermission).toHaveBeenCalledWith({ householdId: 12, memberId: 1, targetMemberId: 2, role: "manager" });
  });
});

