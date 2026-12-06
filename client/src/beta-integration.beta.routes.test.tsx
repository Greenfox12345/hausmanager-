// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Router } from "./App";

let enabled = false;
let loading = false;
let gardenMounts = 0;
let gardenUnmounts = 0;
vi.mock("@/hooks/useBetaAccess", () => ({ useBetaAccess: () => ({ enabled, loading }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/UserProfileDialog", () => ({ UserProfileDialog: () => null }));
vi.mock("./components/ErrorBoundary", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("./pages/Garden", async () => {
  const React = await import("react");
  return { default: () => { React.useEffect(() => { gardenMounts++; return () => { gardenUnmounts++; }; }, []); return <div>actual-garden-child</div>; } };
});
vi.mock("./pages/Home", () => ({ default: () => <div>normal-home</div> }));
vi.mock("./pages/Inventory", () => ({ default: () => <div>normal-inventory</div> }));
vi.mock("./pages/InventoryDetail", () => ({ default: () => <div>normal-inventory-detail</div> }));
vi.mock("@/pages/Balance", () => ({ default: () => <div>normal-balance</div> }));
vi.mock("./pages/Register", () => ({ default: () => null }));
vi.mock("./pages/UserLogin", () => ({ default: () => null }));
vi.mock("./pages/HouseholdSelection", () => ({ default: () => null }));
vi.mock("./pages/Shopping", () => ({ default: () => null }));
vi.mock("./pages/Tasks", () => ({ default: () => null }));
vi.mock("./pages/Calendar", () => ({ default: () => null }));
vi.mock("./pages/Projects", () => ({ default: () => null }));
vi.mock("./pages/History", () => ({ default: () => null }));
vi.mock("./pages/Neighborhood", () => ({ default: () => null }));
vi.mock("./pages/Members", () => ({ default: () => null }));
vi.mock("./pages/Borrows", () => ({ default: () => null }));
vi.mock("./pages/Plankiste", () => ({ default: () => null }));
vi.mock("./pages/Plansack", () => ({ default: () => null }));
vi.mock("./pages/SharePlan", () => ({ default: () => null }));
vi.mock("./pages/Privacy", () => ({ Privacy: () => null }));
vi.mock("./pages/Imprint", () => ({ default: () => null }));
vi.mock("@/pages/HouseholdSettings", () => ({ default: () => null }));
vi.mock("./components/DemoTutorial", () => ({ DemoTutorial: () => null }));

beforeEach(() => { enabled = false; loading = false; gardenMounts = 0; gardenUnmounts = 0; window.history.replaceState(null, "", "/"); });
afterEach(() => cleanup());

describe("Actual App route wiring", () => {
  it.each(["/garden", "/garden#beet-9", "/garden#neues-beet"])("%s never mounts Garden for OFF/unknown/loading/error", path => {
    window.history.replaceState(null, "", path);
    const view = render(<Router />);
    expect(gardenMounts).toBe(0); expect(screen.queryByText("actual-garden-child")).toBeNull();
    loading = true; view.rerender(<Router />);
    expect(screen.getByText("beta.loading")).not.toBeNull(); expect(gardenMounts).toBe(0);
    loading = false; view.rerender(<Router />);
    expect(screen.getByText("beta.accessRequired")).not.toBeNull(); expect(gardenMounts).toBe(0);
  });
  it("active hash route unmounts immediately on OFF, then allows existing component on confirmed ON", () => {
    window.history.replaceState(null, "", "/garden#beet-9"); enabled = true;
    const view = render(<Router />);
    expect(gardenMounts).toBe(1); expect(screen.getByText("actual-garden-child")).not.toBeNull();
    enabled = false; view.rerender(<Router />);
    expect(gardenUnmounts).toBe(1); expect(screen.queryByText("actual-garden-child")).toBeNull();
    enabled = true; view.rerender(<Router />);
    expect(gardenMounts).toBe(2);
  });
  it.each([["/inventory", "normal-inventory"], ["/inventory/42", "normal-inventory-detail"], ["/balance", "normal-balance"], ["/", "normal-home"]])("%s is never Beta-protected", (path, text) => {
    window.history.replaceState(null, "", path);
    render(<Router />);
    expect(screen.getByText(text)).not.toBeNull(); expect(gardenMounts).toBe(0);
  });
  it("browser history/hash navigation reaches the same guarded route, not a bypass", () => {
    render(<Router />);
    act(() => window.history.pushState(null, "", "/garden#beet-12"));
    expect(screen.getByText("beta.accessRequired")).not.toBeNull(); expect(gardenMounts).toBe(0);
  });
});
