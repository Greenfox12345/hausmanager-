// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./Home";

const setLocation = vi.fn();
let enabled = true;
let generation = 1;
let userId = 7;
let role: "viewer" | "operator" | "manager" = "manager";
let roleReady = true;
let bootstrapEligible = false;
let roleError = false;
let queryFetching = false;
const queryCalls: Array<{ name: string; input: any; options: any }> = [];
const exportFetch = vi.fn();
const bootstrapManager = vi.fn();
const permissionQuery = vi.fn();
const listInventorySessions = vi.fn();
const getProfile = () => ({ userId, householdId: 12, memberId: 1, generation, enabled, blocked: !enabled, loading: false,
  isCurrent: (snapshot: any) => enabled && snapshot.userId === userId && snapshot.generation === generation && snapshot.householdId === 12 && snapshot.memberId === 1 });
vi.mock("@/hooks/useBetaAccess", () => ({ useBetaAccess: () => getProfile() }));
// Keep the real warehouse role/mutation hooks and all embedded panels/dialogs.
function query(name: string, data: any, input: any, options: any) {
  queryCalls.push({ name, input, options });
  return { data, isSuccess: !queryFetching, isFetching: queryFetching, isError: false };
}
function mutation(action: any, options: any = {}) {
  const mutate = (input: any) => {
    let snapshot: any;
    try { snapshot = options.onMutate?.(input); } catch { return; }
    const result = action(input);
    return Promise.resolve(result).then(data => options.onSuccess?.(data, input, snapshot), error => options.onError?.(error, input, snapshot));
  };
  return { mutate, mutateAsync: mutate, isPending: false };
}
const recordMovement = vi.fn();
const reverseMovement = vi.fn();
const addReorderSuggestions = vi.fn();
const invalidate = vi.fn();
const toastError = vi.hoisted(() => vi.fn());
let historyNote = "Lieferung";
const initialExportRows = () => [{ id: 71, movementType: "inbound" as const, quantity: "3", sourceLocationId: null, targetLocationId: 4, sourceLocationName: null, targetLocationName: "Vorratsschrank", barcodeValue: null, note: historyNote, createdAt: new Date("2026-08-13T09:30:00Z"), itemId: 34, itemName: "Mehl", reversalOfMovementId: null, reversedByMovementId: null }];
let exportRows = initialExportRows();
const initialTrendPayload = () => ({ movements: [{ id: 90, movementType: "inbound" as const, quantity: "3", unitId: 1, unitName: "Kilogramm", unitSymbol: "kg", createdAt: new Date() }], units: [{ unitId: 1, unitName: "Kilogramm", unitSymbol: "kg", currentQuantity: "3" }] });
let trendPayload = initialTrendPayload();
const initialInsights = () => ({ alerts: [], reorderSuggestions: [], forecasts: [] });
let insightsPayload: any = initialInsights();

vi.mock("@/contexts/UserAuthContext", () => ({
  useUserAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { id: userId }, generation,
    currentHousehold: { householdId: 12, householdName: "Testhaushalt", memberId: 1, memberName: "Alex" },
  }),
}));

vi.mock("@/components/AppLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

vi.mock("wouter", () => ({ useLocation: () => ["/", setLocation] }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | { defaultValue?: string }) =>
      typeof options === "string" ? options : options?.defaultValue ?? key,
    i18n: { language: "de-DE" },
  }),
}));

vi.mock("@/components/BarcodeScannerDialog", () => ({ BarcodeScannerDialog: () => null }));
vi.mock("@tanstack/react-query", async importOriginal => ({ ...await importOriginal<typeof import("@tanstack/react-query")>(), useQueryClient: () => ({}) }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    Provider: ({ children }: { children: React.ReactNode }) => children,
    useUtils: () => ({
      client: { warehouse: { exportMovements: { query: exportFetch } } },
      warehouse: { invalidate }, warehouseAdvanced: { invalidate, listMemberPermissions: { invalidate } },
      shopping: { list: { invalidate } }, inventory: { list: { invalidate }, listAll: { invalidate }, getById: { invalidate } },
    }),
    warehouse: {
      getLowStock: { useQuery: (input: any, options: any) => query("warehouse.getLowStock", [
        { stockId: 1, itemId: 34, itemName: "Mehl", quantity: "1", minimumStock: "2", locationId: 4, unitSymbol: "kg", unitName: "Kilogramm", locationName: "Vorratsschrank" },
        { stockId: 2, itemId: 35, itemName: "Reis", quantity: "0", minimumStock: "1", locationId: 5, unitSymbol: "kg", unitName: "Kilogramm", locationName: "Keller" },
      ], input, options) },
      getMovementTrend: { useQuery: (input: any, options: any) => query("warehouse.getMovementTrend", trendPayload, input, options) },
      listMovements: { useQuery: (input: any, options: any) => query("warehouse.listMovements", [{ ...initialExportRows()[0], note: historyNote }], input, options) },
      recordMovement: { useMutation: (options: any) => mutation(recordMovement, options) },
      reverseMovement: { useMutation: (options: any) => mutation(reverseMovement, options) },
    },
    warehouseAdvanced: {
      getDashboardInsights: { useQuery: (input: any, options: any) => ({ ...query("warehouseAdvanced.getDashboardInsights", { ...insightsPayload, effectiveRole: role, bootstrapEligible }, input, options), isSuccess: roleReady && !roleError && !queryFetching, isFetching: !roleReady || queryFetching, isError: roleError }) },
      addReorderSuggestionsToShopping: { useMutation: (options: any) => mutation(addReorderSuggestions, options) },
      bootstrapManager: { useMutation: (options: any) => mutation(bootstrapManager, options) },
      listMemberPermissions: { useQuery: (input: any, options: any) => { if (options.enabled) permissionQuery(input); return query("warehouseAdvanced.listMemberPermissions", [], input, options); } },
      setMemberPermission: { useMutation: (options: any) => mutation(vi.fn(), options) },
      listInventorySessions: { useQuery: (input: any, options: any) => { if (options.enabled) listInventorySessions(input); return query("warehouseAdvanced.listInventorySessions", [], input, options); } },
      getInventorySession: { useQuery: (input: any, options: any) => query("warehouseAdvanced.getInventorySession", undefined, input, options) },
      startInventorySession: { useMutation: (options: any) => mutation(vi.fn(), options) },
      setInventoryCount: { useMutation: (options: any) => mutation(vi.fn(), options) },
      applyInventoryCorrection: { useMutation: (options: any) => mutation(vi.fn(), options) },
      completeInventorySession: { useMutation: (options: any) => mutation(vi.fn(), options) },
    },
    garden: { overview: { useQuery: (input: any, options: any) => query("garden.overview", { beds: [{ id: 9, name: "Sonnenbeet", bedType: "raised" }], careTasks: [{ id: 4, title: "Gießen" }] }, input, options) } },
  },
}));

describe("Home Mindestbestands-Widget", () => {
  beforeEach(() => { vi.restoreAllMocks(); enabled = true; generation = 1; userId = 7; role = "manager"; roleReady = true; roleError = false; queryFetching = false; bootstrapEligible = false; queryCalls.length = 0; bootstrapManager.mockReset(); permissionQuery.mockReset(); listInventorySessions.mockReset(); exportFetch.mockReset().mockImplementation(async () => exportRows); invalidate.mockReset().mockResolvedValue(undefined); window.history.replaceState(null, "", "/"); localStorage.clear(); setLocation.mockClear(); recordMovement.mockReset(); reverseMovement.mockReset(); addReorderSuggestions.mockReset().mockResolvedValue({ added: 1 }); toastError.mockReset(); historyNote = "Lieferung"; exportRows = initialExportRows(); trendPayload = initialTrendPayload(); insightsPayload = initialInsights(); });
  afterEach(() => cleanup());

  it("zeigt alle betroffenen Artikel mit Lagerort und öffnet die jeweilige Lagerdetailseite", () => {
    render(<Home />);

    expect(screen.getAllByText("Mehl").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Reis")).toBeInTheDocument();
    expect(screen.getAllByText("Vorratsschrank").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Keller")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Mehl/i })[0]!);
    expect(setLocation).toHaveBeenCalledWith("/inventory/34");
  });

  it("bündelt die Lagerfunktionen in einer ein- und ausklappbaren Profi-Lager-Kachel", () => {
    render(<Home />);
    const trigger = screen.getByRole("button", { name: "Profi-Lager" });
    expect(screen.getByText("Bestandsentwicklung der letzten 30 Tage")).toBeInTheDocument();
    fireEvent.click(trigger);
    expect(screen.queryByText("Bestandsentwicklung der letzten 30 Tage")).not.toBeInTheDocument();
    fireEvent.click(trigger);
    expect(screen.getByText("Bestandsentwicklung der letzten 30 Tage")).toBeInTheDocument();
  });

  it("zeigt das Beetmanagement auf Home und öffnet die Beetverwaltung", () => {
    render(<Home />);
    fireEvent.click(screen.getAllByRole("button", { name: "Beetmanagement" })[0]!);
    expect(screen.queryByText("Sonnenbeet")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Beetmanagement" })[0]!);
    fireEvent.click(screen.getAllByRole("button", { name: "Beetmanagement" }).at(-1)!);
    expect(setLocation).toHaveBeenCalledWith("/garden");
  });

  it("zeigt offene Inventurdifferenzen als eigene Lagerwarnung", () => {
    insightsPayload = { alerts: [{ kind: "inventory_difference", itemId: 34, entryId: 8, sessionId: 3, title: "Mehl", detail: "Monatsinventur · Vorratsschrank: 3 → 2" }], reorderSuggestions: [], forecasts: [] };
    render(<Home />);
    expect(screen.getByText("Inventurdifferenz")).toBeInTheDocument();
    expect(screen.getByText(/Monatsinventur/)).toBeInTheDocument();
  });

  it("übernimmt berechnete Bestellvorschläge in die Einkaufsliste", () => {
    insightsPayload = { alerts: [], reorderSuggestions: [{ itemId: 34, locationId: 4, itemName: "Mehl", suggestedQuantity: 3, unitSymbol: "kg", unitName: "Kilogramm" }], forecasts: [] };
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Zur Einkaufsliste hinzufügen" }));
    expect(addReorderSuggestions).toHaveBeenCalledWith({ householdId: 12, memberId: 1, suggestions: [{ itemId: 34, quantity: 3 }] });
  });

  it("öffnet die Schnellbuchung aus dem Widget und übergibt Artikel, Lagerort und Menge", () => {
    render(<Home />);

    fireEvent.click(screen.getAllByRole("button", { name: "Bestand aktualisieren" })[0]!);
    expect(screen.getByText("Bestand direkt aktualisieren")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Buchen" }));

    expect(recordMovement).toHaveBeenCalledWith(expect.objectContaining({
      householdId: 12,
      memberId: 1,
      itemId: 34,
      movementType: "inbound",
      quantity: 3,
      targetLocationId: 4,
    }));
  });

  it("zeigt die jüngste Lagerbewegung mit Typ, Lagerort und Notiz an", () => {
    render(<Home />);

    expect(screen.getAllByText("Bestandsentwicklung der letzten 30 Tage").length).toBeGreaterThan(0);
    const trend = screen.getByTestId("warehouse-stock-trend");
    expect(within(trend).getByTestId("warehouse-stock-trend-series")).toHaveTextContent("|3|0|0|0");
    expect(within(trend).getByTestId("warehouse-stock-trend-legend")).toHaveTextContent("Bestand");
    expect(within(trend).getByTestId("warehouse-stock-trend-legend")).toHaveTextContent("Einlagerung");
    expect(screen.getAllByText("Letzte Lagerbewegungen").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Einlagerung").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Mehl").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Vorratsschrank").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Lieferung").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "CSV" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PDF" })).toBeInTheDocument();
  });

  it("ermöglicht die Auswahl einer kompatiblen Mengeneinheit für die Bestandskurve", () => {
    trendPayload = {
      movements: [
        { id: 90, movementType: "inbound" as const, quantity: "3", unitId: 1, unitName: "Kilogramm", unitSymbol: "kg", createdAt: new Date() },
        { id: 91, movementType: "inbound" as const, quantity: "4", unitId: 2, unitName: "Stück", unitSymbol: "Stk", createdAt: new Date() },
      ],
      units: [
        { unitId: 1, unitName: "Kilogramm", unitSymbol: "kg", currentQuantity: "3" },
        { unitId: 2, unitName: "Stück", unitSymbol: "Stk", currentQuantity: "4" },
      ],
    };
    render(<Home />);

    fireEvent.click(screen.getByRole("combobox", { name: "Mengeneinheit" }));
    fireEvent.click(screen.getByRole("option", { name: "Stk" }));

    expect(screen.getByRole("combobox", { name: "Mengeneinheit" })).toHaveTextContent("Stk");
    expect(screen.getByTestId("warehouse-stock-trend")).toHaveAttribute("data-unit", "Stk");
    expect(screen.getByTestId("warehouse-stock-trend")).toHaveAttribute("data-current-stock", "4");
    expect(screen.getByTestId("warehouse-stock-trend-series")).toHaveTextContent("|4|0|0|0");
  });

  it("zeigt eine nach Schnellbuchung gespeicherte Notiz in der Lagerhistorie an", () => {
    recordMovement.mockImplementation((input: { note?: string }) => { historyNote = input.note ?? ""; });
    const { rerender } = render(<Home />);

    fireEvent.click(screen.getAllByRole("button", { name: "Bestand aktualisieren" })[0]!);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Vorrat nachgezählt" } });
    fireEvent.click(screen.getByRole("button", { name: "Buchen" }));
    rerender(<Home />);

    expect(screen.getAllByText("Vorrat nachgezählt").length).toBeGreaterThan(0);
  });

  it("öffnet die Rückbuchungsbestätigung und übergibt die ausgewählte Bewegung", () => {
    render(<Home />);

    fireEvent.click(screen.getAllByRole("button", { name: "Rückgängig" })[0]!);
    expect(screen.getByText("Bestandsänderung rückgängig machen?")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Falsche Menge erfasst" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Rückgängig" }).at(-1)!);

    expect(reverseMovement).toHaveBeenCalledWith({ householdId: 12, memberId: 1, movementId: 71, note: "Falsche Menge erfasst" });
  });

  it("zeigt eine nach Rückbuchung gespeicherte Stornierungsnotiz in der Lagerhistorie an", () => {
    reverseMovement.mockImplementation((input: { note?: string }) => { historyNote = input.note ?? ""; });
    const { rerender } = render(<Home />);

    fireEvent.click(screen.getAllByRole("button", { name: "Rückgängig" })[0]!);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Doppelt erfasst" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Rückgängig" }).at(-1)!);
    rerender(<Home />);

    expect(screen.getAllByText("Doppelt erfasst").length).toBeGreaterThan(0);
  });

  it("löst einen CSV-Download der vollständigen Lagerhistorie aus", async () => {
    const createObjectUrl = vi.fn(() => "blob:lagerhistorie");
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectUrl });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectUrl });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "CSV" }));

    await waitFor(() => expect(createObjectUrl).toHaveBeenCalledTimes(1));
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:lagerhistorie");
  });

  it("öffnet für den PDF-Export eine druckfähige Historienansicht", async () => {
    const write = vi.fn();
    const printWindow = { document: { write, close: vi.fn() }, focus: vi.fn(), print: vi.fn(), close: vi.fn() } as unknown as Window;
    vi.spyOn(window, "open").mockReturnValue(printWindow);
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "PDF" }));

    await waitFor(() => expect(write).toHaveBeenCalledWith(expect.stringContaining("<table>")));
  });

  it("zeigt einen Hinweis für leere Historien und blockierte PDF-Fenster", async () => {
    exportRows = [];
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "CSV" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("warehouse.exportEmpty"));
    cleanup();

    exportRows = initialExportRows();
    vi.spyOn(window, "open").mockReturnValue(null);
    render(<Home />);
    fireEvent.click(screen.getAllByRole("button", { name: "PDF" }).at(-1)!);
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("warehouse.exportPdfBlocked"));
  });

  it.each(["off", "unknown", "loading", "error", "identity-cache"])("%s never mounts any Beta query/panel despite mocked cached data", state => {
    enabled = false;
    if (state === "identity-cache") { userId = 8; generation++; }
    window.history.replaceState(null, "", "/#profi-lager");
    render(<Home />);
    expect(queryCalls).toHaveLength(0);
    expect(exportFetch).not.toHaveBeenCalled();
    expect(recordMovement).not.toHaveBeenCalled();
    expect(bootstrapManager).not.toHaveBeenCalled();
    expect(screen.queryByText("Mehl")).not.toBeInTheDocument();
    expect(screen.queryByText("Sonnenbeet")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Profi-Lager" })).not.toBeInTheDocument();
    expect(screen.getAllByText("messages.manageAndOrganize")).toHaveLength(2);
    expect(screen.getAllByText("subtitle")).toHaveLength(2);
  });

  it("all five mounted dashboard reads are active-member gated and abortable; sixth read is call-only", async () => {
    render(<Home />);
    for (const name of ["warehouse.getLowStock", "warehouse.getMovementTrend", "warehouse.listMovements", "garden.overview"]) {
      const entry = queryCalls.find(call => call.name === name)!;
      expect(entry.input).toMatchObject({ householdId: 12, memberId: 1 });
      expect(entry.options).toMatchObject({ enabled: true, trpc: { abortOnUnmount: true } });
    }
    expect(queryCalls.some(call => call.name === "warehouseAdvanced.getDashboardInsights" && call.options.enabled)).toBe(true);
    expect(exportFetch).not.toHaveBeenCalled();
    const betaSection = screen.getByRole("button", { name: "Profi-Lager" }).closest("section")!;
    const normalInventory = screen.getAllByText("messages.manageAndOrganize")[0]!;
    expect(normalInventory.compareDocumentPosition(betaSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Inventur-Abgleich")).toBeInTheDocument();
  });

  it.each(["viewer", "loading", "error"])("server role %s never produces manager/operator actions", state => {
    role = "viewer"; roleReady = state !== "loading"; roleError = state === "error";
    render(<Home />);
    expect(screen.getAllByRole("button", { name: "Bestand aktualisieren" })[0]).toBeDisabled();
    expect(screen.getByRole("button", { name: "Inventur starten" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Rückgängig" })).not.toBeInTheDocument();
    expect(permissionQuery).not.toHaveBeenCalled();
    expect(bootstrapManager).not.toHaveBeenCalled();
  });

  it("creator bootstrap is explicit, comes only from server eligibility, and does not mutate on mount", async () => {
    role = "viewer"; bootstrapEligible = true;
    render(<Home />);
    expect(bootstrapManager).not.toHaveBeenCalled();
    expect(permissionQuery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "warehouse.bootstrapManager" }));
    expect(bootstrapManager).toHaveBeenCalledWith({ householdId: 12, memberId: 1 });
    await act(async () => {});
  });

  it("unknown/refetching feature data never exposes stale cache details", () => {
    queryFetching = true;
    render(<Home />);
    expect(screen.queryByText("Mehl")).not.toBeInTheDocument();
    expect(screen.queryByText("Sonnenbeet")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "CSV" })).toBeDisabled();
  });

  it("OFF unmounts quick/reversal portals and re-enable retains existing data without seed/bootstrap", () => {
    const view = render(<Home />);
    fireEvent.click(screen.getAllByRole("button", { name: "Bestand aktualisieren" })[0]!);
    expect(screen.getByRole("spinbutton")).toBeInTheDocument();
    enabled = false; view.rerender(<Home />);
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    enabled = true; view.rerender(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Rückgängig" }));
    expect(screen.getByText("Bestandsänderung rückgängig machen?")).toBeInTheDocument();
    enabled = false; view.rerender(<Home />);
    expect(screen.queryByText("Bestandsänderung rückgängig machen?")).not.toBeInTheDocument();
    enabled = true; view.rerender(<Home />);
    expect(screen.getAllByText("Mehl").length).toBeGreaterThan(0);
    expect(bootstrapManager).not.toHaveBeenCalled(); expect(recordMovement).not.toHaveBeenCalled();
  });

  it.each(["off", "identity", "unmount"])("late export after %s is actually aborted and cannot download/open/print", async state => {
    let resolve!: (data: any) => void;
    let signal!: AbortSignal;
    exportFetch.mockImplementation((_input, options) => { signal = options.signal; return new Promise(r => { resolve = r; }); });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const anchor = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const view = render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "CSV" }));
    expect(exportFetch).toHaveBeenCalledOnce(); expect(signal.aborted).toBe(false);
    if (state === "unmount") view.unmount();
    else { if (state === "off") enabled = false; else { userId = 8; generation++; } view.rerender(<Home />); }
    expect(signal.aborted).toBe(true);
    await act(async () => resolve(initialExportRows()));
    expect(open).not.toHaveBeenCalled(); expect(anchor).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("late mutation callbacks cannot invalidate any new Beta or normal identity caches", async () => {
    let resolve!: (data: any) => void;
    reverseMovement.mockImplementation(() => new Promise(r => { resolve = r; }));
    const view = render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Rückgängig" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Rückgängig" }).at(-1)!);
    enabled = false; view.rerender(<Home />);
    await act(async () => resolve({ success: true }));
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("print timers and popup resources are stopped on OFF", async () => {
    const child = { document: { write: vi.fn(), close: vi.fn() }, focus: vi.fn(), print: vi.fn(), close: vi.fn(), closed: false } as unknown as Window;
    vi.spyOn(window, "open").mockReturnValue(child);
    const view = render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "PDF" }));
    await waitFor(() => expect(child.document.write).toHaveBeenCalled());
    enabled = false; view.rerender(<Home />);
    await act(async () => { await new Promise(r => setTimeout(r, 240)); });
    expect(child.close).toHaveBeenCalled(); expect(child.print).not.toHaveBeenCalled();
  });
});
