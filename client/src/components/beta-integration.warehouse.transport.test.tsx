// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { observable } from "@trpc/server/observable";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "wouter";
import { trpc } from "@/lib/trpc";
import { UserAuthProvider, useUserAuth } from "@/contexts/UserAuthContext";
import { useWarehouseAccess, useWarehouseMutation } from "@/hooks/beta-integration.warehouse.access";
import Inventory from "@/pages/Inventory";
import InventoryDetail from "@/pages/InventoryDetail";
import { WarehouseInventoryPanel } from "./WarehouseInventoryPanel";
import { WarehousePermissionsPanel } from "./WarehousePermissionsPanel";
import { WarehouseManagementSection } from "./WarehouseManagementSection";
import { WarehouseAdvancedItemSection } from "./WarehouseAdvancedItemSection";

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
const translate = vi.hoisted(() => (key: string, option: any) => typeof option === "string" ? option : option?.defaultValue ?? key);
const language = vi.hoisted(() => ({ language: "de", resolvedLanguage: "de", dir: (code: string) => code === "ar" ? "rtl" : "ltr" }));
vi.mock("react-i18next", async importOriginal => ({ ...await importOriginal<typeof import("react-i18next")>(), useTranslation: () => ({ t: translate, i18n: language }) }));
vi.mock("@/components/AppLayout", () => ({ default: ({ children }: any) => children }));
vi.mock("@/components/BottomNav", () => ({ BottomNav: () => null }));
vi.mock("@/components/PageHeader", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: feedback }));
vi.mock("jsbarcode", () => ({ default: (svg: SVGElement, code: string) => svg.setAttribute("data-code", code) }));

type Mode = "inventory" | "detail" | "inventorypanel" | "permissions" | "labels" | "shared";
type Request = { path: string; input: any; signal: AbortSignal | null | undefined; aborted: boolean; resolve: (data: any) => void };
let auth: ReturnType<typeof useUserAuth>;
let utils: ReturnType<typeof trpc.useUtils>;
let client: QueryClient;
let calls: Request[];
let hold: Set<string>;
let role: "manager" | "viewer";
let scope = 34;
const hh = { householdId: 12, householdName: "Synthetisch", memberId: 3, memberName: "Alex" };
const item = { id: 34, householdId: 12, name: "Mehl", details: "", quantity: "2", unitId: 1, categoryId: 1, categoryName: "Vorrat", categoryColor: "#123456", ownershipType: "household", owners: [], photoUrls: [], createdAt: new Date(), visibility: "private" };
const input = { householdId: 12, memberId: 3 };
const queryKey = (path: string, extra: any = {}): [string[], { type: string; input: any }] => [path.split("."), { type: "query", input: { ...input, ...extra } }];
function payload(path: string): any {
  if (path === "warehouseAdvanced.getDashboardInsights") return { effectiveRole: role, bootstrapEligible: false, alerts: [], forecasts: [], reorderSuggestions: [] };
  if (path === "inventory.getById") return item;
  if (path === "inventory.list") return [item];
  if (path === "inventoryAvailability.getAllItemsAvailability") return {};
  if (path === "units.list") return [{ id: 1, name: "Kilogramm", symbol: "kg" }];
  if (path === "shopping.listCategories") return [{ id: 1, name: "Vorrat", color: "#123456" }];
  if (path === "warehouseAdvanced.listMemberPermissions") return [{ memberId: 3, memberName: "Alex", role }, { memberId: 4, memberName: "Sam", role: "manager" }];
  if (path === "warehouseAdvanced.listInventorySessions") return [{ id: 8, name: "Inventur", status: "active" }];
  if (path === "warehouseAdvanced.getInventorySession") return { entries: [{ id: 9, itemId: 34, itemName: "Mehl", locationId: 5, locationName: "Regal", expectedQuantity: "2", countedQuantity: null, correctionApplied: false }] };
  if (path === "warehouse.listBarcodes") return [{ id: 1, code: "HH12-INV34", codeType: "internal", isPrimary: true }];
  if (path === "warehouseAdvanced.listSupplierItems") return [{ id: 6, supplierName: "Mühle", supplierSku: "SKU", isPreferred: true }];
  if (path === "warehouseAdvanced.listLots") return [{ id: 9, batchNumber: "LOT", locationName: "Regal", quantity: "1234.5", unitSymbol: "kg", expiresAt: new Date("2026-12-20T12:00:00Z") }];
  if (path === "inventory.update") return { success: true, quantityReconciliation: { corrections: [{ kind: "synthetisch" }] } };
  return [];
}
// Ausschließlich synthetischer Testbedienknopf; kein sichtbarer Produkttext.
const sharedControlLabel = "Gemeinsame Manageraktion";
function SharedControl() {
  const gate = useWarehouseAccess(input);
  const mutation = useWarehouseMutation(trpc.warehouse.createLocation, gate, "manager", { onSuccess: () => feedback.success("alte Mutation") });
  return <button disabled={!gate.can("manager")} onClick={() => mutation.mutate({ ...input, name: "Test" })}>{sharedControlLabel}</button>;
}
function Probe({ mode }: { mode: Mode }) {
  auth = useUserAuth(); utils = trpc.useUtils();
  if (mode === "inventory") return <Inventory />;
  if (mode === "detail") return <Route path="/inventory/:id"><InventoryDetail /></Route>;
  if (mode === "inventorypanel") return <WarehouseInventoryPanel {...input} />;
  if (mode === "permissions") return <><WarehousePermissionsPanel {...input} /><SharedControl /></>;
  if (mode === "labels") return <WarehouseAdvancedItemSection {...input} itemId={scope} itemName="Mehl & Korn" />;
  return <><WarehouseManagementSection {...input} itemId={scope} /><WarehouseAdvancedItemSection {...input} itemId={scope} itemName="Mehl" /><SharedControl /></>;
}
function setup(mode: Mode) {
  window.history.replaceState(null, "", mode === "detail" ? "/inventory/34" : "/inventory");
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: 30_000, refetchOnWindowFocus: false, refetchOnReconnect: false }, mutations: { retry: false } } });
  // Normale Freigabedaten vorfüllen: der Test hält nur die neuen Warehouse-Reads zurück.
  client.setQueryData([["inventory", "getAllowedHouseholds"], { type: "query", input: { itemId: 34 } }], []);
  const rpc = trpc.createClient({ links: [() => ({ op }) => observable(observer => {
    // Eine echte Deferred-Promise transportiert die Antwort; Abort wird ausschließlich am Signal gemessen.
    let resolve!: (data: any) => void;
    const deferred = new Promise<any>(done => { resolve = done; });
    const entry: Request = { path: op.path, input: op.input, signal: op.signal, aborted: false, resolve };
    calls.push(entry);
    op.signal?.addEventListener("abort", () => { entry.aborted = true; });
    void deferred.then(data => { observer.next({ result: { data } }); observer.complete(); });
    const data = op.path === "userAuth.getCurrentUser" ? { id: 7, name: "Alex", authGeneration: (op.input as any).authGeneration }
      : op.path === "userProfile.getProfile" ? { id: 7, name: "Alex", betaAvailable: true, betaEnabled: true, authGeneration: (op.input as any).authGeneration }
      : op.path === "householdManagement.getCurrentMember" ? { id: 3, userId: 7, householdId: 12, isActive: true } : payload(op.path);
    const isFeature = /^(warehouse|warehouseAdvanced)\./.test(op.path);
    if (!hold.has(op.path) && !(isFeature && hold.has("alleBeta"))) queueMicrotask(() => resolve(data));
    return () => undefined;
  })] });
  const tree = () => <trpc.Provider client={rpc} queryClient={client}><QueryClientProvider client={client}><UserAuthProvider><Probe mode={mode} /></UserAuthProvider></QueryClientProvider></trpc.Provider>;
  const view = render(tree());
  return { ...view, refresh: () => view.rerender(tree()) };
}
async function ready() { await waitFor(() => expect(auth.personalBetaEnabled).toBe(true)); }
async function reactivate() { act(() => { auth.confirmBetaChange(auth.user!.id, auth.generation); }); await ready(); }
async function scan(mode: "inventory" | "inventorypanel") {
  await screen.findByRole("button", { name: mode === "inventory" ? "Barcode scannen" : "Zählen per Scan" });
  await waitFor(() => expect(screen.getByRole("button", { name: mode === "inventory" ? "Barcode scannen" : "Zählen per Scan" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: mode === "inventory" ? "Barcode scannen" : "Zählen per Scan" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Barcode eingeben oder scannen" }), { target: { value: "HH12-INV34" } });
  fireEvent.click(screen.getByRole("button", { name: "Code prüfen" }));
  await waitFor(() => expect(calls.some(c => c.path === "warehouse.resolveBarcode")).toBe(true));
  return calls.find(c => c.path === "warehouse.resolveBarcode")!;
}
beforeEach(() => {
  localStorage.clear(); localStorage.setItem("auth_token", "A"); localStorage.setItem("current_household", JSON.stringify(hh));
  calls = []; hold = new Set(); role = "manager"; scope = 34; language.language = "de"; language.resolvedLanguage = "de"; vi.clearAllMocks();
});
afterEach(() => { cleanup(); client?.clear(); vi.restoreAllMocks(); });

describe("P1 echter Transport außerhalb Home", () => {
  it.each(["inventory", "detail", "shared", "inventorypanel"] as const)("%s beendet echte Signale einschließlich geteilter Rollenbeobachter", async mode => {
    hold.add("alleBeta"); setup(mode); await ready();
    await waitFor(() => expect(calls.filter(c => /^(warehouse|warehouseAdvanced)\./.test(c.path)).length).toBeGreaterThanOrEqual(mode === "detail" || mode === "shared" ? 8 : 1));
    const pending = calls.filter(c => /^(warehouse|warehouseAdvanced)\./.test(c.path));
    if (mode === "detail" || mode === "shared") {
      // Zwei Detailsektionen teilen Rollen-, Orts- und Barcodequeries; alle acht echten Transporte zählen.
      expect(pending.map(c => c.path).sort()).toEqual(["warehouseAdvanced.getDashboardInsights", "warehouse.listLocations", "warehouse.listItemStock", "warehouse.listBarcodes", "warehouse.listMovements", "warehouseAdvanced.listLots", "warehouseAdvanced.listSuppliers", "warehouseAdvanced.listSupplierItems"].sort());
      expect(pending.filter(c => c.path === "warehouseAdvanced.getDashboardInsights")).toHaveLength(1);
    }
    pending.forEach(c => expect(c.signal, c.path).toBeInstanceOf(AbortSignal));
    act(() => auth.revokeBeta());
    pending.forEach(c => expect(c.signal?.aborted, c.path).toBe(true));
    const count = calls.length;
    await act(async () => { pending.forEach(c => c.resolve(payload(c.path))); });
    expect(calls.length).toBe(count); expect(screen.queryByText("Barcodes")).toBeNull();
  });
  it.each([
    ["inventorypanel", "warehouseAdvanced.getInventorySession"],
    ["permissions", "warehouseAdvanced.listMemberPermissions"],
    ["labels", "warehouseAdvanced.listSupplierPrices"],
  ] as const)("%s: bedingt geöffneter Fachread trägt ein abbrechbares Signal", async (mode, path) => {
    hold.add(path); setup(mode); await ready();
    if (mode === "labels") { await screen.findByRole("button", { name: "Preise" }); fireEvent.click(screen.getByRole("button", { name: "Preise" })); }
    await waitFor(() => expect(calls.some(c => c.path === path)).toBe(true));
    const pending = calls.find(c => c.path === path)!; expect(pending.signal).toBeInstanceOf(AbortSignal);
    act(() => auth.revokeBeta()); expect(pending.signal?.aborted).toBe(true);
  });
  it("Unmount beendet auch mit drei Rollenbeobachtern den gemeinsamen Transport", async () => {
    hold.add("alleBeta"); const view = setup("shared");
    await waitFor(() => expect(calls.filter(c => /^(warehouse|warehouseAdvanced)\./.test(c.path))).toHaveLength(8));
    const pending = calls.filter(c => /^(warehouse|warehouseAdvanced)\./.test(c.path));
    view.unmount(); pending.forEach(c => expect(c.signal?.aborted, c.path).toBe(true));
  });
  it.each(["inventory", "inventorypanel"] as const)("%s: Resolver wird bei OFF/ON wirklich abgebrochen und Scanner bleibt geschlossen", async mode => {
    hold.add("warehouse.resolveBarcode"); setup(mode); const request = await scan(mode);
    expect(request.signal).toBeInstanceOf(AbortSignal);
    act(() => auth.revokeBeta()); expect(request.signal?.aborted).toBe(true);
    await reactivate();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => request.resolve({ itemId: 99, itemName: "verspätet" }));
    expect(window.location.pathname).toBe("/inventory"); expect(feedback.success).not.toHaveBeenCalled();
    expect(calls.filter(c => c.path === "warehouseAdvanced.setInventoryCount")).toHaveLength(0);
  });
  it.each(["inventory", "inventorypanel"] as const)("%s: Schließen und Unmount brechen imperative Resolver ab", async mode => {
    hold.add("warehouse.resolveBarcode"); const view = setup(mode); const first = await scan(mode);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(first.signal?.aborted).toBe(true));
    const secondPromise = scan(mode); await waitFor(() => expect(calls.filter(c => c.path === "warehouse.resolveBarcode")).toHaveLength(2)); await secondPromise;
    const second = calls.filter(c => c.path === "warehouse.resolveBarcode")[1];
    view.unmount(); expect(second.signal?.aborted).toBe(true);
  });
  it("Generationswechsel beendet den normalen Inventarscanner ohne automatisches Wiederöffnen", async () => {
    hold.add("warehouse.resolveBarcode"); setup("inventory"); const request = await scan("inventory");
    act(() => auth.refreshPersonalAccess()); expect(request.signal?.aborted).toBe(true);
    await ready(); await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("P2 widerrufbare lokalisierte Etiketten", () => {
  function popup() { return { onload: null as any, onafterprint: null as any, close: vi.fn(), print: vi.fn(), document: { open: vi.fn(), write: vi.fn(), close: vi.fn() } }; }
  it.each([false, true])("OFF schließt das %s geladene Fenster und alte onload-Callbacks bleiben gesperrt", async loaded => {
    const win = popup(); vi.spyOn(window, "open").mockReturnValue(win as any); setup("labels");
    await waitFor(() => expect(screen.getByRole("button", { name: "Drucken" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Drucken" })); const old = win.onload;
    expect(old).toBeTypeOf("function"); if (loaded) old(); const before = win.print.mock.calls.length;
    act(() => auth.revokeBeta()); expect(win.close).toHaveBeenCalled(); expect(win.onload).toBeNull();
    await reactivate(); old(); expect(win.print).toHaveBeenCalledTimes(before);
  });
  it("AR verwendet UI-Sprache/RTL und maschinenlesbaren Barcode statt Browserlocale", async () => {
    language.language = "ar"; language.resolvedLanguage = "ar";
    const win = popup(); vi.spyOn(window, "open").mockReturnValue(win as any); setup("labels");
    await waitFor(() => expect(screen.getByRole("button", { name: "Drucken" })).toBeEnabled());
    expect(screen.getByText(`${Number(1234.5).toLocaleString("ar", { maximumFractionDigits: 3 })} kg`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Drucken" })); const html = win.document.write.mock.calls[0][0];
    expect(html).toContain('<html lang="ar" dir="rtl">'); expect(html).toContain('data-code="HH12-INV34"'); expect(html).toContain("Mehl &amp; Korn");
  });
  it("Generationswechsel schließt das Etikettenfenster und sperrt dessen gespeicherten Callback", async () => {
    const win = popup(); vi.spyOn(window, "open").mockReturnValue(win as any); setup("labels");
    await waitFor(() => expect(screen.getByRole("button", { name: "Drucken" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Drucken" })); const old = win.onload;
    act(() => auth.refreshPersonalAccess()); expect(win.close).toHaveBeenCalled();
    await ready(); old(); expect(win.print).not.toHaveBeenCalled();
  });
  it("Französische UI formatiert Mengen und Ablaufdatum unabhängig von navigator.language", async () => {
    language.language = "fr"; language.resolvedLanguage = "fr"; setup("labels");
    await screen.findByText(`${Number(1234.5).toLocaleString("fr", { maximumFractionDigits: 3 })} kg`, { normalizer: value => value });
    const date = new Date("2026-12-20T12:00:00Z").toLocaleDateString("fr");
    expect(screen.getByText(`Regal · ${date}`)).toBeInTheDocument();
  });
  it("Unmount und Artikelscopewechsel schließen offene Druckansichten", async () => {
    const first = popup(), second = popup(); vi.spyOn(window, "open").mockReturnValueOnce(first as any).mockReturnValueOnce(second as any);
    const view = setup("labels"); await waitFor(() => expect(screen.getByRole("button", { name: "Drucken" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Drucken" })); scope = 35; view.refresh(); expect(first.close).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "Drucken" })).toBeEnabled()); fireEvent.click(screen.getByRole("button", { name: "Drucken" })); view.unmount(); expect(second.close).toHaveBeenCalled();
  });
});

describe("P4 normale Mengenedits und P5 frische Rollen", () => {
  it.each(["inventory", "detail"] as const)("%s invalidiert Orts-/Chargen-/Trend-/Insights-Caches nach normalem Edit bei ON", async mode => {
    setup(mode); await ready();
    await screen.findByText(mode === "inventory" ? "2 kg" : "Mehl");
    const keys = [queryKey("warehouse.listItemStock", { itemId: 34 }), queryKey("warehouseAdvanced.listLots", { itemId: 34 }), queryKey("warehouse.getMovementTrend"), queryKey("warehouseAdvanced.getDashboardInsights")];
    act(() => { keys.forEach(key => client.setQueryData(key, key[0][1] === "getDashboardInsights" ? payload("warehouseAdvanced.getDashboardInsights") : [{ id: 77, locationId: 5, locationName: "Regal", quantity: "alt", minimumStock: null }])); });
    if (mode === "inventory") {
      fireEvent.click(screen.getByTitle("Menge direkt eingeben")); fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "5" } }); fireEvent.keyDown(screen.getByRole("spinbutton"), { key: "Enter" });
    } else {
      fireEvent.click(screen.getByRole("button", { name: "common:actions.edit" })); fireEvent.click(screen.getByRole("button", { name: "common:actions.save" }));
    }
    await waitFor(() => expect(calls.some(c => c.path === "inventory.update")).toBe(true));
    await waitFor(() => expect(client.getQueryState(keys[2])?.isInvalidated).toBe(true));
    for (const key of keys.slice(0, 2)) expect(client.getQueryState(key)?.isInvalidated || calls.filter(c => c.path === (key[0] as string[]).join(".")).length > 1).toBe(true);
  });
  it.each(["inventory", "detail"] as const)("%s: OFF markiert gefüllte Caches stale ohne Beta-Refetch; erneutes ON liest aktuelle Daten", async mode => {
    setup(mode); await screen.findByText(mode === "inventory" ? "2 kg" : "Mehl"); await ready(); act(() => auth.revokeBeta());
    const keys = [queryKey("warehouse.listItemStock", { itemId: 34 }), queryKey("warehouseAdvanced.listLots", { itemId: 34 }), queryKey("warehouse.getMovementTrend"), queryKey("warehouseAdvanced.getDashboardInsights")];
    act(() => keys.forEach(key => client.setQueryData(key, [{ quantity: "alt" }])));
    const before = calls.filter(c => /^(warehouse|warehouseAdvanced)\./.test(c.path)).length;
    if (mode === "inventory") {
      fireEvent.click(screen.getByTitle("Menge direkt eingeben")); fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "5" } }); fireEvent.keyDown(screen.getByRole("spinbutton"), { key: "Enter" });
    } else {
      fireEvent.click(screen.getByRole("button", { name: "common:actions.edit" })); fireEvent.click(screen.getByRole("button", { name: "common:actions.save" }));
    }
    await waitFor(() => expect(keys.every(key => client.getQueryState(key)?.isInvalidated)).toBe(true));
    expect(calls.filter(c => /^(warehouse|warehouseAdvanced)\./.test(c.path))).toHaveLength(before);
    await reactivate();
    if (mode === "inventory") { await screen.findByRole("button", { name: "Barcode scannen" }); expect(calls.filter(c => c.path === "warehouse.getLowStock").length).toBeGreaterThan(1); }
    else await screen.findByText("Chargen & Ablaufdaten");
    const data = await utils.warehouseAdvanced.listLots.fetch({ ...input, itemId: 34 }); expect(data).toEqual(payload("warehouseAdvanced.listLots"));
  });
  it("zwei Manager: eigene Herabstufung sperrt gemeinsame Managercontrols sofort, bestätigt Rolle und unterdrückt alte Mutationsantwort", async () => {
    hold.add("warehouse.createLocation"); hold.add("warehouseAdvanced.setMemberPermission"); setup("permissions");
    await screen.findByText("Sam"); await waitFor(() => expect(screen.getByRole("button", { name: "Gemeinsame Manageraktion" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Gemeinsame Manageraktion" })); await waitFor(() => expect(calls.some(c => c.path === "warehouse.createLocation")).toBe(true));
    fireEvent.click(screen.getAllByRole("combobox")[0]); fireEvent.click(screen.getByRole("option", { name: "Anzeigen" }));
    await waitFor(() => expect(calls.some(c => c.path === "warehouseAdvanced.setMemberPermission")).toBe(true));
    expect(screen.getByRole("button", { name: "Gemeinsame Manageraktion" })).toBeDisabled(); expect(screen.queryByText("Lagerrechte")).toBeNull();
    role = "viewer"; await act(async () => calls.find(c => c.path === "warehouseAdvanced.setMemberPermission")!.resolve({ success: true }));
    await waitFor(() => expect(calls.filter(c => c.path === "warehouseAdvanced.getDashboardInsights").length).toBeGreaterThan(1));
    await act(async () => calls.find(c => c.path === "warehouse.createLocation")!.resolve({ id: 20 }));
    expect(feedback.success).not.toHaveBeenCalledWith("alte Mutation"); expect(screen.getByRole("button", { name: "Gemeinsame Manageraktion" })).toBeDisabled();
  });
});
