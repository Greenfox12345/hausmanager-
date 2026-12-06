// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { observable } from "@trpc/server/observable";
import { TRPCClientError } from "@trpc/client";
import { trpc } from "@/lib/trpc";
import { UserAuthProvider, useUserAuth, readStoredHousehold } from "./UserAuthContext";
import { useBetaAccess, type BetaSnapshot } from "@/hooks/useBetaAccess";
import { BetaRouteGuard } from "@/components/BetaRouteGuard";
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/UserProfileDialog", () => ({ UserProfileDialog: () => null }));

const household = { householdId: 4, householdName: "Mock", memberId: 3, memberName: "Mock", inviteCode: null };
let auth: ReturnType<typeof useUserAuth>;
let access: ReturnType<typeof useBetaAccess>;
let activeClient: QueryClient;
let server: { beta: unknown; profileError: boolean; profileId?: number; member: any; holdProfile: boolean; holdGarden: boolean; holdMember: boolean };
let calls: Array<{ path: string; input: any; aborted: boolean; resolve: (data: any) => void }>;
let mounted = 0;
function Feature() {
  const ownAccess = useBetaAccess();
  trpc.household.getMemberStatistics.useQuery({ householdId: 4 }, { trpc: { abortOnUnmount: true } });
  trpc.household.getHouseholdMembers.useQuery({ householdId: 4 }); // normal function remains independent
  trpc.userAuth.getCurrentUser; // no separate auth fetch
  mounted++;
  return <div>{ownAccess.enabled ? "feature-mounted" : "feature-blocked"}</div>;
}
function Probe() {
  auth = useUserAuth(); access = useBetaAccess();
  return <><div data-testid="access">{access.enabled ? "allowed" : access.loading ? "loading" : "blocked"}</div>
    <BetaRouteGuard><Feature /></BetaRouteGuard></>;
}
function setup() {
  activeClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const client = trpc.createClient({ links: [() => ({ op }) => observable(observer => {
    const entry = { path: op.path, input: op.input as any, aborted: false, resolve: (data: any) => { observer.next({ result: { data } }); observer.complete(); } };
    calls.push(entry);
    op.signal?.addEventListener("abort", () => { entry.aborted = true; });
    const token = localStorage.getItem("auth_token");
    const userId = token === "B" ? 8 : 7;
    if (op.path === "userAuth.getCurrentUser") queueMicrotask(() => entry.resolve({ id: userId, name: "Mock", email: "mock@example.invalid", authGeneration: entry.input.authGeneration }));
    else if (op.path === "userProfile.getProfile") {
      if (!server.holdProfile) queueMicrotask(() => {
        if (server.profileError) observer.error(TRPCClientError.from(new Error("mock profile error")));
        else entry.resolve({ id: server.profileId ?? userId, name: "Mock", email: "mock@example.invalid", profileImageUrl: null, betaAvailable: true, betaEnabled: server.beta, authGeneration: entry.input.authGeneration });
      });
    } else if (op.path === "householdManagement.getCurrentMember") {
      if (!server.holdMember) queueMicrotask(() => entry.resolve(server.member ?? { id: userId === 8 ? 5 : 3, userId, householdId: 4, isActive: true }));
    } else queueMicrotask(() => entry.resolve([]));
    return () => { entry.aborted = true; };
  })] });
  return render(<trpc.Provider client={client} queryClient={activeClient}><QueryClientProvider client={activeClient}>
    <UserAuthProvider><Probe /></UserAuthProvider></QueryClientProvider></trpc.Provider>);
}
beforeEach(() => {
  localStorage.clear(); localStorage.setItem("auth_token", "A"); localStorage.setItem("current_household", JSON.stringify(household));
  server = { beta: true, profileError: false, member: null, holdProfile: false, holdGarden: false, holdMember: false };
  calls = []; mounted = 0;
});
afterEach(() => { cleanup(); activeClient?.clear(); vi.restoreAllMocks(); });

describe("Stored household parsing", () => {
  it.each(["undefined", "null", "broken", "[]", "5", '"hello"', '{"householdId":0}', JSON.stringify({ ...household, memberId: -1 }), JSON.stringify({ ...household, householdId: 1.5 }), JSON.stringify({ ...household, memberId: "3" })])("cleans invalid stored value %s", stored => {
    localStorage.setItem("current_household", stored);
    expect(readStoredHousehold()).toBeNull(); expect(localStorage.getItem("current_household")).toBeNull();
  });
  it("reads valid legacy form with nullable invite code", () => expect(readStoredHousehold()).toEqual(household));
});

describe("Personal Beta lifecycle and route pre-mount", () => {
  it.each([false, null, undefined, "true", 1])("never mounts/requests features for non-true %s despite cache", async beta => {
    server.beta = beta; setup();
    activeClient.setQueryData([["household", "getMemberStatistics"], { input: { householdId: 4 }, type: "query" }], [{ secret: true }]);
    await waitFor(() => expect(auth.profileReady).toBe(true));
    expect(access.enabled).toBe(false); expect(mounted).toBe(0);
    expect(calls.some(c => c.path === "household.getMemberStatistics")).toBe(false);
    expect(calls.some(c => c.path === "householdManagement.getCurrentMember")).toBe(false);
  });
  it("loading profile, member and error never mount Beta children", async () => {
    server.holdProfile = true; setup();
    await waitFor(() => expect(calls.some(c => c.path === "userProfile.getProfile")).toBe(true));
    expect(mounted).toBe(0);
    server.holdMember = true;
    await act(async () => calls.find(c => c.path === "userProfile.getProfile")!.resolve({ id: 7, betaEnabled: true, betaAvailable: true, authGeneration: auth.generation }));
    await waitFor(() => expect(calls.some(c => c.path === "householdManagement.getCurrentMember")).toBe(true));
    expect(mounted).toBe(0);
  });
  it.each([true, false])("identity mismatch or profile error %s fail closed", async error => {
    server.profileError = error; server.profileId = 8; setup();
    await waitFor(() => expect(calls.some(c => c.path === "userProfile.getProfile")).toBe(true));
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    expect(access.enabled).toBe(false); expect(mounted).toBe(0);
  });
  it.each([
    { id: 5, userId: 8, householdId: 4, isActive: true },
    { id: 3, userId: 7, householdId: 5, isActive: true },
    { id: 3, userId: 7, householdId: 4, isActive: false },
    { id: 3, userId: null, householdId: 4, isActive: true },
  ])("rejects foreign/inactive membership %j", async member => {
    server.member = member; setup();
    await waitFor(() => expect(calls.some(c => c.path === "householdManagement.getCurrentMember")).toBe(true));
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    expect(access.enabled).toBe(false); expect(mounted).toBe(0);
  });
  it("server confirmed personal+own membership mounts, OFF blocks handler synchronously and unmounts", async () => {
    setup(); await waitFor(() => expect(access.enabled).toBe(true));
    const snapshot: BetaSnapshot = { ...access };
    expect(access.isCurrent(snapshot)).toBe(true);
    act(() => {
      auth.revokeBeta();
      expect(access.isCurrent(snapshot)).toBe(false); // no waiting for React commit
    });
    expect(screen.queryByText("feature-mounted")).toBeNull();
    expect(access.enabled).toBe(false);
  });
  it("successful preference mutation still waits for a new profile proof before re-enabling", async () => {
    setup(); await waitFor(() => expect(access.enabled).toBe(true));
    const previousGeneration = auth.generation;
    server.holdProfile = true;
    act(() => { auth.revokeBeta(); expect(auth.confirmBetaChange(7, previousGeneration)).toBe(true); });
    expect(access.enabled).toBe(false); expect(auth.generation).not.toBe(previousGeneration);
    await waitFor(() => expect(calls.filter(c => c.path === "userProfile.getProfile").length).toBe(2));
    const currentRequest = calls.filter(c => c.path === "userProfile.getProfile").at(-1)!;
    await act(async () => currentRequest.resolve({ id: 7, betaEnabled: true, betaAvailable: true, authGeneration: auth.generation }));
    await waitFor(() => expect(access.enabled).toBe(true));
    expect(calls.filter(c => c.path === "householdManagement.getCurrentMember").length).toBe(2);
  });
  it("OFF cancels pending member proof and late member response cannot mount a feature", async () => {
    server.holdMember = true; setup();
    await waitFor(() => expect(calls.some(c => c.path === "householdManagement.getCurrentMember")).toBe(true));
    const request = calls.find(c => c.path === "householdManagement.getCurrentMember")!;
    act(() => auth.revokeBeta());
    expect(request.aborted).toBe(true);
    await act(async () => request.resolve({ id: 3, userId: 7, householdId: 4, isActive: true }));
    expect(access.enabled).toBe(false); expect(mounted).toBe(0);
  });
  it("A-B-A requires new server generation, clears household and rejects old callbacks", async () => {
    setup(); await waitFor(() => expect(access.enabled).toBe(true));
    const old = { ...access };
    server.holdProfile = true;
    act(() => auth.login("B"));
    expect(auth.currentHousehold).toBeNull(); expect(access.isCurrent(old)).toBe(false);
    await waitFor(() => expect(auth.user?.id).toBe(8));
    act(() => auth.login("A"));
    await waitFor(() => expect(auth.user?.id).toBe(7));
    expect(auth.generation).not.toBe(old.generation); expect(auth.profileReady).toBe(false);
    expect(access.enabled).toBe(false);
    expect(auth.confirmBetaChange(7, old.generation)).toBe(false);
  });
  it("logout clears current identity/caches and ignores late profile response", async () => {
    server.holdProfile = true; setup();
    await waitFor(() => expect(calls.some(c => c.path === "userProfile.getProfile")).toBe(true));
    const profileRequest = calls.find(c => c.path === "userProfile.getProfile")!;
    const generation = auth.generation;
    act(() => auth.logout());
    expect(profileRequest.aborted).toBe(true);
    act(() => profileRequest.resolve({ id: 7, betaEnabled: true, authGeneration: generation }));
    expect(auth.user).toBeNull(); expect(auth.currentHousehold).toBeNull(); expect(access.enabled).toBe(false); expect(mounted).toBe(0);
  });
  it("demo and storage token events never reuse old true authorization", async () => {
    setup(); await waitFor(() => expect(access.enabled).toBe(true));
    const demo = `header.${btoa(JSON.stringify({ isDemo: true }))}.signature`;
    act(() => { localStorage.setItem("auth_token", demo); window.dispatchEvent(new Event("demo-session-changed")); });
    expect(auth.isDemoSession).toBe(true); expect(auth.user?.id).toBe(0); expect(access.enabled).toBe(false);
    server.holdProfile = true;
    act(() => { localStorage.setItem("auth_token", "B"); window.dispatchEvent(new StorageEvent("storage", { key: "auth_token" })); });
    await waitFor(() => expect(auth.user?.id).toBe(8)); expect(access.enabled).toBe(false);
  });
  it("focus/household changes revoke old snapshot and require fresh proof", async () => {
    setup(); await waitFor(() => expect(access.enabled).toBe(true));
    const snapshot = { ...access }; server.holdProfile = true;
    act(() => window.dispatchEvent(new Event("focus")));
    expect(access.isCurrent(snapshot)).toBe(false); expect(access.enabled).toBe(false);
    act(() => auth.setCurrentHousehold({ ...household, householdId: 9 }));
    expect(access.isCurrent(snapshot)).toBe(false);
  });
});
