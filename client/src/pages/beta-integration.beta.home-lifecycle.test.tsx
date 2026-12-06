// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { observable } from "@trpc/server/observable";
import { TRPCClientError } from "@trpc/client";
import { trpc } from "@/lib/trpc";
import { UserAuthProvider, useUserAuth } from "@/contexts/UserAuthContext";
import Home from "./Home";

vi.mock("@/components/AppLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/BarcodeScannerDialog", () => ({ BarcodeScannerDialog: () => null }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string, option: any) => typeof option === "string" ? option : option?.defaultValue ?? key, i18n: { language: "de" } }) }));
const errors = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: errors, success: vi.fn() } }));
let auth: ReturnType<typeof useUserAuth>;
let queryClient: QueryClient;
let state: { beta: unknown; holdProfile: boolean; holdFeature: boolean; holdExport: boolean; profileError: boolean; profileId?: number };
let calls: Array<{ path: string; input: any; aborted: boolean; resolve: (data: any) => void }>;
const household = { householdId: 12, householdName: "Synthetic", memberId: 3, memberName: "Synthetic" };
function Probe() { auth = useUserAuth(); return <Home />; }
function payload(path: string) {
  if (path === "warehouseAdvanced.getDashboardInsights") return { effectiveRole: "manager", bootstrapEligible: false, alerts: [], reorderSuggestions: [], forecasts: [] };
  if (path === "garden.overview") return { beds: [{ id: 9, name: "Synthetic bed", bedType: "raised" }], careTasks: [] };
  if (path === "warehouse.getMovementTrend") return { units: [], movements: [] };
  return [];
}
function setup() {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 30_000, refetchOnWindowFocus: false, refetchOnReconnect: false } } });
  const client = trpc.createClient({ links: [() => ({ op }) => observable(observer => {
    const input = op.input as any;
    const entry = { path: op.path, input, aborted: false, resolve: (data: any) => { observer.next({ result: { data } }); observer.complete(); } };
    calls.push(entry); op.signal?.addEventListener("abort", () => { entry.aborted = true; });
    const userId = localStorage.getItem("auth_token") === "B" ? 8 : 7;
    if (op.path === "userAuth.getCurrentUser") queueMicrotask(() => entry.resolve({ id: userId, name: "Synthetic", email: "synthetic@example.invalid", authGeneration: input.authGeneration }));
    else if (op.path === "userProfile.getProfile") {
      if (!state.holdProfile) queueMicrotask(() => state.profileError ? observer.error(TRPCClientError.from(new Error("synthetic failure"))) : entry.resolve({ id: state.profileId ?? userId, name: "Synthetic", email: "synthetic@example.invalid", profileImageUrl: null, betaAvailable: true, betaEnabled: state.beta, authGeneration: input.authGeneration }));
    } else if (op.path === "householdManagement.getCurrentMember") queueMicrotask(() => entry.resolve({ id: 3, userId, householdId: 12, isActive: true }));
    else if (op.path === "warehouse.exportMovements") { if (!state.holdExport) queueMicrotask(() => entry.resolve([])); }
    else if (!state.holdFeature || op.path.startsWith("inventory.")) queueMicrotask(() => entry.resolve(payload(op.path)));
    return () => { entry.aborted = true; };
  })] });
  return render(<trpc.Provider client={client} queryClient={queryClient}><QueryClientProvider client={queryClient}><UserAuthProvider><Probe /></UserAuthProvider></QueryClientProvider></trpc.Provider>);
}
const feature = (path: string) => /^(warehouse|warehouseAdvanced|garden)\./.test(path);
beforeEach(() => { localStorage.clear(); localStorage.setItem("auth_token", "A"); localStorage.setItem("current_household", JSON.stringify(household)); calls = []; state = { beta: true, holdProfile: false, holdFeature: false, holdExport: false, profileError: false }; window.history.replaceState(null, "", "/"); errors.mockReset(); });
afterEach(() => { cleanup(); queryClient?.clear(); vi.restoreAllMocks(); });

describe("Home actual Beta and query lifecycle", () => {
  it.each([false, undefined, null, "true"])("%s starts no feature requests even with ON-cache data", async beta => {
    state.beta = beta; setup();
    queryClient.setQueryData([["warehouse", "getLowStock"], { type: "query", input: { householdId: 12, memberId: 3 } }], [{ itemName: "CACHED PRIVATE" }]);
    await waitFor(() => expect(auth.profileReady).toBe(true));
    expect(calls.some(c => feature(c.path))).toBe(false); expect(screen.queryByText("CACHED PRIVATE")).toBeNull();
    expect(screen.getAllByText("messages.manageAndOrganize").length).toBeGreaterThan(0);
  });
  it.each(["loading", "error", "foreign-cache"])("%s cannot start Beta reads", async mode => {
    state.holdProfile = mode === "loading"; state.profileError = mode === "error"; if (mode === "foreign-cache") state.profileId = 8;
    setup(); await waitFor(() => expect(calls.some(c => c.path === "userProfile.getProfile")).toBe(true));
    await act(async () => { await new Promise(r => setTimeout(r, 25)); });
    expect(calls.some(c => feature(c.path))).toBe(false);
    expect(screen.queryByRole("button", { name: "Profi-Lager" })).toBeNull();
  });
  it("confirmed ON mounts the five dashboard reads and normal role/inventory panels without refetch loops", async () => {
    setup(); await waitFor(() => expect(screen.queryByText("Synthetic bed")).not.toBeNull());
    for (const path of ["warehouse.getLowStock", "warehouse.getMovementTrend", "warehouse.listMovements", "warehouseAdvanced.getDashboardInsights", "garden.overview"]) expect(calls.filter(c => c.path === path)).toHaveLength(1);
    expect(calls.some(c => c.path === "warehouse.exportMovements")).toBe(false);
    expect(calls.filter(c => c.path === "householdManagement.getCurrentMember")).toHaveLength(1);
    expect(screen.getByText("Inventur-Abgleich")).not.toBeNull();
  });
  it("OFF truly aborts every pending dashboard request; late replies cannot remount or fetch", async () => {
    state.holdFeature = true; setup();
    await waitFor(() => expect(calls.filter(c => feature(c.path)).length).toBeGreaterThanOrEqual(5));
    const pending = calls.filter(c => feature(c.path));
    queryClient.setQueryData([["inventory", "list"]], "normal retained"); queryClient.setQueryData([["balance", "list"]], "normal balance retained");
    act(() => auth.revokeBeta());
    for (const call of pending) expect(call.aborted, call.path).toBe(true);
    const count = calls.length;
    await act(async () => { pending.forEach(call => call.resolve(payload(call.path))); });
    expect(screen.queryByRole("button", { name: "Profi-Lager" })).toBeNull(); expect(calls).toHaveLength(count);
    expect(queryClient.getQueryData([["inventory", "list"]])).toBe("normal retained");
    expect(queryClient.getQueryData([["balance", "list"]])).toBe("normal balance retained");
  });
  it("imperative export starts only on click and is aborted on OFF; late response cannot download", async () => {
    state.holdExport = true; setup();
    await waitFor(() => expect(screen.queryByText("Synthetic bed")).not.toBeNull());
    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    expect(calls.some(c => c.path === "warehouse.exportMovements")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "CSV" }));
    await waitFor(() => expect(calls.some(c => c.path === "warehouse.exportMovements")).toBe(true));
    const request = calls.find(c => c.path === "warehouse.exportMovements")!;
    act(() => auth.revokeBeta()); expect(request.aborted).toBe(true);
    await act(async () => request.resolve([{ id: 1, itemName: "late private", movementType: "inbound", quantity: "1", createdAt: new Date() }]));
    expect(download).not.toHaveBeenCalled(); expect(errors).not.toHaveBeenCalled();
  });
  it("A-B-A same-household cache never supplies a feature until a new profile confirmation", async () => {
    setup(); await waitFor(() => expect(screen.queryByText("Synthetic bed")).not.toBeNull());
    const oldGeneration = auth.generation; state.holdProfile = true;
    act(() => auth.login("B"));
    expect(screen.queryByRole("button", { name: "Profi-Lager" })).toBeNull();
    await waitFor(() => expect(auth.user?.id).toBe(8));
    act(() => { auth.setCurrentHousehold(household); });
    const previousCount = calls.filter(c => feature(c.path)).length;
    act(() => auth.login("A"));
    await waitFor(() => expect(auth.user?.id).toBe(7));
    act(() => auth.setCurrentHousehold(household));
    await act(async () => { await new Promise(r => setTimeout(r, 25)); });
    expect(auth.generation).not.toBe(oldGeneration); expect(auth.profileReady).toBe(false);
    expect(calls.filter(c => feature(c.path))).toHaveLength(previousCount);
  });
});
