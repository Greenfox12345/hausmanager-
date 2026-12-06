// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppLayout from "./AppLayout";

const setLocation = vi.fn();
const reminder = vi.fn();
const markViewed = vi.fn();
const invalidate = vi.fn();
const logout = vi.fn();
let enabled = true;
let generation = 1;
let userId = 7;
let skipped: string | undefined;
let demo = false;
let activities: any;
const queryInputs: any[] = [];
const getBeta = () => ({ enabled, blocked: !enabled, loading: false, userId, householdId: 12, memberId: 3, generation,
  isCurrent: (s: any) => enabled && s.generation === generation && s.userId === userId && s.householdId === 12 && s.memberId === 3 });
vi.mock("@/hooks/useBetaAccess", () => ({ useBetaAccess: () => getBeta() }));
vi.mock("wouter", () => ({ useLocation: () => ["/", setLocation] }));
vi.mock("@/contexts/UserAuthContext", () => ({
  useUserAuth: () => ({ user: { id: userId }, generation,
    currentHousehold: { householdId: 12, householdName: "Testhaushalt", memberId: 3, memberName: "Alex" },
    logout, setCurrentHousehold: vi.fn(), isDemoSession: demo }),
}));
vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ notifications: { list: { invalidate }, getUnreadCount: { invalidate } } }),
  householdManagement: {
    listUserHouseholds: { useQuery: () => ({ data: [] }) },
    switchHousehold: { useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }) },
  },
  activities: {
    getNewSinceLastVisit: { useQuery: (input: any, options: any) => { queryInputs.push({ input, options }); return { data: activities }; } },
    markActivitiesViewed: { useMutation: () => ({ mutate: markViewed }) },
  },
  notifications: { checkDueTasksOnAppOpen: { useMutation: (options: any) => ({ mutate: (input: any, local: any) => {
    reminder(input); options?.onSuccess?.({ created: 1, skipped }); local?.onSuccess?.({ created: 1, skipped });
  } }) } },
  borrow: { getPendingRequestsCount: { useQuery: () => ({ data: { count: 2 } }) } },
} }));
vi.mock("@/components/LanguageSwitcher", () => ({ LanguageSwitcher: () => <span /> }));
vi.mock("@/components/NotificationBell", () => ({ NotificationBell: () => <span data-testid="normal-notifications" /> }));
vi.mock("@/components/DemoBanner", () => ({ DemoBanner: () => <span /> }));
vi.mock("@/contexts/TutorialContext", () => ({ useTutorial: () => ({ openTutorial: vi.fn() }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key, i18n: { language: "de" } }) }));

beforeEach(() => {
  vi.clearAllMocks(); enabled = true; generation = 1; userId = 7; skipped = undefined; demo = false; activities = undefined; queryInputs.length = 0;
  localStorage.clear(); sessionStorage.clear(); window.history.replaceState(null, "", "/");
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
});
afterEach(() => cleanup());

function normalFunctions() {
  expect(screen.getByRole("button", { name: "nav.inventory" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "balance:title" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "nav.tasks" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "nav.shopping" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /nav.borrows/ })).toHaveTextContent("2");
  fireEvent.click(screen.getByRole("button", { name: "nav.inventory" }));
  expect(setLocation).toHaveBeenCalledWith("/inventory");
  if (window.innerWidth < 1024) fireEvent.click(screen.getByRole("button", { name: "" }));
  fireEvent.click(screen.getByRole("button", { name: "balance:title" }));
  expect(setLocation).toHaveBeenCalledWith("/balance");
}

describe("AppLayout additive Profi-Lager and normal functions", () => {
  it("blendet die gebündelten Lagerzugänge auf Wunsch ein", () => {
    render(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(screen.queryByRole("button", { name: "Lagerverwaltung" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Profi-Lager" }));
    fireEvent.click(screen.getByRole("button", { name: "Lagerverwaltung" }));
    expect(setLocation).toHaveBeenCalledWith("/inventory");
    fireEvent.click(screen.getByRole("button", { name: "Lager-Dashboard" }));
    expect(setLocation).toHaveBeenCalledWith("/#profi-lager");
    normalFunctions();
  });
  it("positioniert Profi-Lager als letzten sichtbaren Block im unteren Seitenleistenbereich", () => {
    render(<AppLayout><div>Inhalt</div></AppLayout>);
    const trigger = screen.getByRole("button", { name: "Profi-Lager" });
    const warehouseBlock = trigger.parentElement;
    const footer = warehouseBlock?.parentElement;
    expect(footer).toHaveClass("flex", "flex-col");
    expect(footer?.lastElementChild).toBe(warehouseBlock);
    expect(footer).toContainElement(screen.getByRole("button", { name: "Profil" }));
    expect(footer).toContainElement(screen.getByRole("button", { name: "nav.logout" }));
    fireEvent.click(screen.getByRole("button", { name: "nav.garden" }));
    expect(setLocation).toHaveBeenCalledWith("/garden");
  });
  it.each(["off", "unknown", "loading", "error", "identity-cache"])("%s hides additions only, normal nav/notifications/reminders remain", state => {
    enabled = false; if (state === "identity-cache") { userId = 8; generation++; }
    render(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(screen.queryByRole("button", { name: "Profi-Lager" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "nav.garden" })).not.toBeInTheDocument();
    normalFunctions();
    expect(reminder).toHaveBeenCalledWith({ householdId: 12, memberId: 3 });
    expect(queryInputs[0].options.enabled).toBe(true);
    expect(screen.getAllByTestId("normal-notifications").length).toBeGreaterThan(0);
  });
  it("OFF preserves normal ActivityOpen while removing cached garden/warehouse events", () => {
    enabled = false;
    activities = { readThrough: new Date("2026-01-01"), activities: [
      { id: 1, action: "updated", description: "Normal task updated", createdAt: new Date() },
      { id: 2, action: "garden_bed_created", description: "Hidden garden", createdAt: new Date() },
      { id: 3, action: "warehouse_movement", description: "Hidden warehouse", createdAt: new Date() },
    ] };
    render(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(screen.getByText("Normal task updated")).toBeInTheDocument();
    expect(screen.queryByText("Hidden garden")).not.toBeInTheDocument();
    expect(screen.queryByText("Hidden warehouse")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Verstanden" }));
    expect(markViewed).toHaveBeenCalledWith({ householdId: 12, memberId: 3, readThrough: activities.readThrough });
  });
  it("active ActivityOpen drops cached additions on OFF without hiding ordinary history", () => {
    activities = { readThrough: new Date("2026-01-01"), activities: [
      { id: 1, action: "updated", description: "Normal balance preserved", createdAt: new Date() },
      { id: 2, action: "garden_created", description: "Garden visible ON", createdAt: new Date() },
    ] };
    const view = render(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(screen.getByText("Garden visible ON")).toBeInTheDocument();
    enabled = false; view.rerender(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(screen.queryByText("Garden visible ON")).not.toBeInTheDocument();
    expect(screen.getByText("Normal balance preserved")).toBeInTheDocument();
  });
  it("empty visible ActivityOpen still acknowledges readThrough normally", () => {
    enabled = false;
    activities = { readThrough: new Date(), activities: [{ id: 1, action: "warehouse_created", description: "Hidden", createdAt: new Date() }] };
    render(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
    expect(markViewed).toHaveBeenCalledOnce();
  });
  it("quiet hours reminder is not marked complete, ordinary completed reminder is session-deduplicated", () => {
    enabled = false; skipped = "quiet-hours";
    const view = render(<AppLayout><div>Inhalt</div></AppLayout>);
    const key = `due-reminder-check:12:3:${new Date().toISOString().slice(0, 10)}`;
    expect(sessionStorage.getItem(key)).toBeNull();
    view.unmount(); skipped = undefined;
    const second = render(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(sessionStorage.getItem(key)).toBe("1");
    second.unmount(); reminder.mockClear();
    render(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(reminder).not.toHaveBeenCalled();
  });
  it("OFF and identity changes close additional footer state without affecting normal nav", () => {
    const view = render(<AppLayout><div>Inhalt</div></AppLayout>);
    fireEvent.click(screen.getByRole("button", { name: "Profi-Lager" }));
    expect(screen.getByRole("button", { name: "Lagerverwaltung" })).toBeInTheDocument();
    enabled = false; view.rerender(<AppLayout><div>Inhalt</div></AppLayout>);
    enabled = true; generation++; userId = 8; view.rerender(<AppLayout><div>Inhalt</div></AppLayout>);
    expect(screen.queryByRole("button", { name: "Lagerverwaltung" })).not.toBeInTheDocument();
    normalFunctions();
  });
  it("normal ActivityOpen cache is isolated across identity generations, never globally Beta-gated", () => {
    enabled = false;
    const view = render(<AppLayout><div>Inhalt</div></AppLayout>);
    const old = queryInputs.at(-1).options;
    const key = [["activities", "getNewSinceLastVisit"], { input: { householdId: 12, memberId: 3 } }];
    const previousHash = old.queryKeyHashFn(key);
    generation++; userId = 8;
    view.rerender(<AppLayout><div>Inhalt</div></AppLayout>);
    const next = queryInputs.at(-1).options;
    expect(next.enabled).toBe(true);
    expect(next.queryKeyHashFn(key)).not.toBe(previousHash);
    expect(next.trpc.abortOnUnmount).toBe(true);
  });
  it("mobile menu has same additional and ordinary entries", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 400 });
    render(<AppLayout><div>Inhalt</div></AppLayout>);
    fireEvent.click(screen.getByRole("button", { name: "" }));
    expect(screen.getByRole("button", { name: "Profi-Lager" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "nav.garden" })).toBeInTheDocument();
    normalFunctions();
  });
});
