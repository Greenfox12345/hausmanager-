// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { observable } from "@trpc/server/observable";
import { TRPCClientError } from "@trpc/client";
import { getQueryKey } from "@trpc/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trpc } from "@/lib/trpc";
import { UserAuthProvider, useUserAuth } from "@/contexts/UserAuthContext";
import { useBetaAccess } from "./useBetaAccess";
import { gardenUtilities, useGardenMutation, useGardenSession } from "./beta-integration.garden.session";
import Garden from "@/pages/Garden";

// Nur Darstellungsmocks: tRPC, useUtils, Mutationshooks, Auth und Betaguards sind echt.
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "de" } }) }));
vi.mock("@/components/AppLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/PageHeader", () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const household = { householdId: 980001, householdName: "Synthetic garden", memberId: 980201, memberName: "Ada", inviteCode: null };
const planInput = { householdId: household.householdId, memberId: household.memberId, bedId: 980301 };
const mutationInput = { householdId: household.householdId, memberId: household.memberId, plantingId: 980401, status: "planted" as const };
const bed = { id: planInput.bedId, name: "Synthetic bed", bedType: "ground", sunExposure: "full_sun", locationDescription: null, soilDescription: null, permacultureNotes: null, lengthCm: 200, widthCm: 100, heightCm: null, plantingCount: 1, isArchived: false };
const planting = { id: mutationInput.plantingId, gardenPlantId: 980501, plantName: "Minze", plantType: "herb", quantity: 1, positionX: 10, positionY: 10, footprintKind: "area", footprintWidthCm: 30, footprintHeightCm: 30, footprintAreaCm2: 900, rotationDegrees: 0, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null };
type Request = { path: string; type: string; input: Record<string, unknown>; aborted: boolean; respond: () => void; fail: () => void };
let calls: Request[];
let queryClient: QueryClient;
let storedPlanting: typeof planting;
let holdMutation: boolean;
let holdPlan: boolean;
let holdProfile: boolean;
let auth: ReturnType<typeof useUserAuth>;
let access: ReturnType<typeof useBetaAccess>;
const hookSuccess = vi.fn();
const hookError = vi.fn();
const hookSettled = vi.fn();
const hookMutate = vi.fn();

function useProbe() {
  const session = useGardenSession();
  const raw = trpc.useUtils();
  const utils = gardenUtilities(raw, session);
  const mutation = useGardenMutation(trpc.garden.updatePlanting, session, {
    onMutate: hookMutate,
    onSuccess: async () => {
      hookSuccess();
      await utils.garden.bedPlan.invalidate();
      await utils.garden.overview.invalidate();
    },
    onError: hookError,
    onSettled: hookSettled,
  });
  return { session, raw, utils, mutation };
}
let probe: ReturnType<typeof useProbe>;
function SessionProbe() { probe = useProbe(); return null; }
function Controller() {
  auth = useUserAuth();
  access = useBetaAccess();
  return <><Garden />{access.enabled && <SessionProbe key={`${access.generation}:${access.userId}:${access.householdId}:${access.memberId}`} />}</>;
}

function setup() {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  // Kein HTTP-Link vorhanden: Jede Operation läuft ausschließlich über den InMemory-Transport.
  const client = trpc.createClient({ links: [() => ({ op }) => observable(observer => {
    const input = (op.input ?? {}) as Record<string, unknown>;
    const userId = localStorage.getItem("auth_token") === "B" ? 980102 : 980101;
    const request: Request = {
      path: op.path, type: op.type, input, aborted: false,
      respond: () => {
        let data: unknown;
        switch (op.path) {
          case "userAuth.getCurrentUser": data = { id: userId, name: userId === 980101 ? "Ada" : "Ben", email: "synthetic@example.invalid", authGeneration: input.authGeneration }; break;
          case "userProfile.getProfile": data = { id: userId, name: "Synthetic", email: "synthetic@example.invalid", profileImageUrl: null, betaAvailable: true, betaEnabled: true, authGeneration: input.authGeneration }; break;
          case "householdManagement.getCurrentMember": data = { id: userId === 980101 ? household.memberId : 980202, userId, householdId: household.householdId, isActive: true }; break;
          case "garden.overview": data = { beds: [bed], careTasks: [] }; break;
          case "garden.listPlants": data = [{ id: planting.gardenPlantId, name: "Minze", plantType: "herb" }]; break;
          case "garden.seasonalPlan": data = { month: input.month, actions: [] }; break;
          case "garden.bedPlan": data = { plantings: [{ ...storedPlanting }], hints: [] }; break;
          case "garden.updatePlanting": storedPlanting = { ...storedPlanting, status: String(input.status ?? storedPlanting.status) }; data = { success: true }; break;
          default: observer.error(TRPCClientError.from(new Error(`Unexpected local operation: ${op.path}`))); return;
        }
        observer.next({ result: { data } }); observer.complete();
      },
      fail: () => observer.error(TRPCClientError.from(new Error("Synthetic mutation failure"))),
    };
    calls.push(request);
    op.signal?.addEventListener("abort", () => { request.aborted = true; });
    if (!(holdMutation && op.type === "mutation") && !(holdPlan && op.path === "garden.bedPlan") && !(holdProfile && op.path === "userProfile.getProfile")) queueMicrotask(request.respond);
    return () => undefined;
  })] });
  return render(<trpc.Provider client={client} queryClient={queryClient}><QueryClientProvider client={queryClient}><UserAuthProvider><Controller /></UserAuthProvider></QueryClientProvider></trpc.Provider>);
}
const featureCalls = () => calls.filter(call => call.path.startsWith("garden."));
const count = (path: string) => calls.filter(call => call.path === path).length;
const mutationRequest = () => calls.find(call => call.path === "garden.updatePlanting")!;
async function openGarden() {
  setup();
  await waitFor(() => expect(access.enabled).toBe(true));
  fireEvent.click(await screen.findByText("Synthetic bed"));
  await screen.findByRole("switch", { name: "garden:status.planned/garden:status.planted Minze" });
}
async function flush() { await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); }); }

beforeEach(() => {
  localStorage.clear(); localStorage.setItem("auth_token", "A"); localStorage.setItem("current_household", JSON.stringify(household));
  calls = []; storedPlanting = { ...planting }; holdMutation = false; holdPlan = false; holdProfile = false;
  hookSuccess.mockReset(); hookError.mockReset(); hookSettled.mockReset(); hookMutate.mockReset();
  vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Network is forbidden in garden regression tests"); });
});
afterEach(() => { cleanup(); queryClient?.clear(); expect(globalThis.fetch).not.toHaveBeenCalled(); vi.restoreAllMocks(); localStorage.clear(); });

describe("BROWSER-GARDEN-001: real callable tRPC utilities and mutation lifecycle", () => {
  it("finishes the actual Garden status mutation as success, invalidates the correct queries and refreshes the UI", async () => {
    await openGarden();
    expect(typeof probe.raw.garden).toBe("function");
    expect(typeof probe.raw.garden.bedPlan).toBe("function");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const initial = { plan: count("garden.bedPlan"), overview: count("garden.overview"), plants: count("garden.listPlants"), seasonal: count("garden.seasonalPlan") };
    const toggle = screen.getByRole("switch", { name: "garden:status.planned/garden:status.planted Minze" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);
    await waitFor(() => expect(queryClient.getMutationCache().getAll().find(mutation => mutation.state.variables && mutation.options.mutationKey?.[0]?.toString() === "garden,updatePlanting")?.state.status).toBe("success"));
    await waitFor(() => expect(screen.getByRole("switch", { name: "garden:status.planned/garden:status.planted Minze" })).toHaveAttribute("aria-checked", "true"));
    const mutation = queryClient.getMutationCache().getAll().at(-1)!;
    expect(mutation.state.error).toBeNull(); expect(storedPlanting.status).toBe("planted");
    expect(count("garden.updatePlanting")).toBe(1);
    expect(count("garden.bedPlan")).toBe(initial.plan + 1);
    expect(count("garden.overview")).toBe(initial.overview + 1);
    expect(count("garden.listPlants")).toBe(initial.plants);
    expect(count("garden.seasonalPlan")).toBe(initial.seasonal);
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([[["garden", "bedPlan"]], [["garden", "overview"]]]);
    expect(probe.raw.garden.bedPlan.getData(planInput)?.plantings[0]?.status).toBe("planted");
  });

  it("preserves nested, detached and router-level utilities, arguments and query filters", async () => {
    await openGarden();
    const utils = probe.utils;
    const initialPlans = count("garden.bedPlan");
    const overviewCalls = count("garden.overview");
    const invalidate = utils.garden.bedPlan.invalidate;
    const otherInput = { ...planInput, bedId: 980302 };
    const otherKey = getQueryKey(trpc.garden.bedPlan, otherInput, "query");
    queryClient.setQueryData(otherKey, { plantings: [], hints: [] });
    // tRPC invalidate nutzt einen eingabebezogenen Teilschlüssel ohne type: "query".
    const invalidations = vi.spyOn(queryClient, "invalidateQueries");
    await act(async () => { await invalidate(planInput, { refetchType: "active" }); });
    expect(invalidations).toHaveBeenCalledWith({ queryKey: [["garden", "bedPlan"], { input: planInput }], refetchType: "active" }, undefined);
    expect(count("garden.bedPlan")).toBe(initialPlans + 1);
    expect(count("garden.overview")).toBe(overviewCalls);
    expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false);
    expect(utils.garden.bedPlan.getData(planInput)?.plantings[0]?.status).toBe("planned");
    await act(async () => { await utils.garden.invalidate(); });
    expect(count("garden.bedPlan")).toBe(initialPlans + 2);
    expect(count("garden.overview")).toBe(overviewCalls + 1);
  });

  it.each(["off", "identity", "generation", "unmount"] as const)("blocks retained utilities and mutation dispatch after %s without new requests", async reason => {
    await openGarden();
    const old = probe;
    const detachedFetch = old.utils.garden.bedPlan.fetch;
    const retainedClientQuery = old.utils.client.garden.bedPlan.query;
    holdProfile = true; // Eine neue gültige Generation darf hier keinen weiteren Garten freischalten.
    if (reason === "off") act(() => { auth.revokeBeta(); expect(old.session.allowed()).toBe(false); });
    else if (reason === "identity") act(() => { auth.login("B"); expect(old.session.allowed()).toBe(false); });
    else if (reason === "generation") act(() => { auth.refreshPersonalAccess(); expect(old.session.allowed()).toBe(false); });
    else cleanup();
    const baseline = featureCalls().length;
    await act(async () => {
      await old.utils.garden.bedPlan.invalidate();
      await old.utils.garden.invalidate();
      await detachedFetch(planInput);
      await retainedClientQuery(planInput);
      old.mutation.mutate(mutationInput);
      await expect(old.mutation.mutateAsync(mutationInput)).rejects.toThrow("Gartenzugriff widerrufen");
    });
    await flush();
    expect(old.session.allowed()).toBe(false);
    expect(featureCalls()).toHaveLength(baseline);
    expect(hookMutate).not.toHaveBeenCalled();
  });

  it.each(["off", "identity", "generation", "unmount"] as const)("ignores a real late mutation success and both callback layers after %s", async reason => {
    holdMutation = true;
    await openGarden();
    const old = probe;
    const localSuccess = vi.fn(); const localSettled = vi.fn();
    act(() => old.mutation.mutate(mutationInput, { onSuccess: localSuccess, onSettled: localSettled }));
    await waitFor(() => expect(count("garden.updatePlanting")).toBe(1));
    expect(hookMutate).toHaveBeenCalledOnce();
    if (reason === "off") act(() => auth.revokeBeta());
    else if (reason === "identity") { holdProfile = true; act(() => auth.login("B")); }
    else if (reason === "generation") { holdProfile = true; act(() => auth.refreshPersonalAccess()); }
    else cleanup();
    const baseline = featureCalls().length;
    await act(async () => mutationRequest().respond());
    await waitFor(() => expect(queryClient.getMutationCache().getAll().at(-1)?.state.status).toBe("success"));
    await flush();
    expect(storedPlanting.status).toBe("planted");
    expect(featureCalls()).toHaveLength(baseline);
    expect(hookSuccess).not.toHaveBeenCalled(); expect(hookSettled).not.toHaveBeenCalled();
    expect(localSuccess).not.toHaveBeenCalled(); expect(localSettled).not.toHaveBeenCalled();
    expect(screen.queryByRole("switch", { name: "garden:status.planned/garden:status.planted Minze" })).not.toBeInTheDocument();
  });

  it("rechecks access between awaited invalidations instead of continuing after OFF", async () => {
    await openGarden();
    holdPlan = true;
    const old = probe;
    act(() => old.mutation.mutate(mutationInput));
    await waitFor(() => expect(count("garden.bedPlan")).toBe(2));
    expect(hookSuccess).toHaveBeenCalledOnce();
    const pending = calls.filter(call => call.path === "garden.bedPlan").at(-1)!;
    act(() => auth.revokeBeta());
    expect(pending.aborted).toBe(true);
    const baseline = featureCalls().length;
    await act(async () => pending.respond());
    await waitFor(() => expect(queryClient.getMutationCache().getAll().at(-1)?.state.status).toBe("success"));
    expect(featureCalls()).toHaveLength(baseline);
    expect(count("garden.overview")).toBe(1);
    expect(hookSettled).not.toHaveBeenCalled();
    expect(queryClient.getQueryCache().getAll().some(query => query.queryKey[0]?.toString().startsWith("garden,"))).toBe(false);
  });

  it("does not revive an old session after A-B-A and a fresh valid server proof", async () => {
    holdMutation = true;
    await openGarden();
    const old = probe;
    act(() => old.mutation.mutate(mutationInput));
    await waitFor(() => expect(count("garden.updatePlanting")).toBe(1));
    act(() => auth.login("B"));
    await waitFor(() => expect(auth.user?.id).toBe(980102));
    act(() => auth.login("A"));
    await waitFor(() => expect(auth.profileReady).toBe(true));
    act(() => auth.setCurrentHousehold(household));
    await waitFor(() => expect(access.enabled).toBe(true));
    await screen.findByText("Synthetic bed");
    expect(probe.session.snapshot.generation).not.toBe(old.session.snapshot.generation);
    expect(old.session.allowed()).toBe(false);
    const baseline = featureCalls().length;
    await act(async () => { await old.utils.garden.bedPlan.fetch(planInput); mutationRequest().respond(); });
    await waitFor(() => expect(queryClient.getMutationCache().getAll().at(-1)?.state.status).toBe("success"));
    expect(featureCalls()).toHaveLength(baseline);
    expect(hookSuccess).not.toHaveBeenCalled(); expect(hookSettled).not.toHaveBeenCalled();
  });

  it("suppresses real late mutation error callbacks after revocation", async () => {
    holdMutation = true; await openGarden();
    const localError = vi.fn(); const localSettled = vi.fn();
    act(() => probe.mutation.mutate(mutationInput, { onError: localError, onSettled: localSettled }));
    await waitFor(() => expect(count("garden.updatePlanting")).toBe(1));
    act(() => auth.revokeBeta());
    const baseline = featureCalls().length;
    await act(async () => mutationRequest().fail());
    await waitFor(() => expect(queryClient.getMutationCache().getAll().at(-1)?.state.status).toBe("error"));
    expect(hookError).not.toHaveBeenCalled(); expect(hookSettled).not.toHaveBeenCalled();
    expect(localError).not.toHaveBeenCalled(); expect(localSettled).not.toHaveBeenCalled();
    expect(featureCalls()).toHaveLength(baseline);
  });
});
