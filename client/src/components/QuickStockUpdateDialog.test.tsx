// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuickStockUpdateDialog } from "./QuickStockUpdateDialog";

const mutate = vi.fn();
const invalidate = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | { defaultValue?: string }) =>
      typeof options === "string" ? options : options?.defaultValue ?? key,
  }),
}));

vi.mock("@/hooks/beta-integration.warehouse.access", async () => {
 const fixture = await import("@/hooks/beta-integration.warehouse.test-fixture");
 return { useWarehouseAccess: fixture.mockWarehouseAccess, useWarehouseMutation: fixture.mockWarehouseMutation, invalidateWarehouse: vi.fn(async () => undefined) };
});
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      warehouse: { getLowStock: { invalidate }, listItemStock: { invalidate } },
      inventory: { list: { invalidate }, getById: { invalidate } },
    }),
    warehouse: {
      recordMovement: { useMutation: () => ({ mutate, isPending: false }) },
    },
  },
}));

describe("QuickStockUpdateDialog", () => {
  beforeEach(() => mutate.mockClear());

  it("bucht einen Zugang direkt für den gewarnten Lagerort", () => {
    render(<QuickStockUpdateDialog open onOpenChange={vi.fn()} householdId={12} memberId={1} entry={{ stockId: 7, itemId: 34, itemName: "Mehl", quantity: "1", minimumStock: "2", locationId: 4, locationName: "Vorratsschrank", unitSymbol: "kg" }} />);

    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "3" } });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Lieferung nachgezählt" } });
    fireEvent.click(screen.getByRole("button", { name: "Buchen" }));

    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({
      householdId: 12,
      memberId: 1,
      itemId: 34,
      movementType: "inbound",
      quantity: 3,
      targetLocationId: 4,
      note: "Lieferung nachgezählt",
    }));
  });
});

