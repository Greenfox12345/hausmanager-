// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, act, waitFor } from "@testing-library/react";
import { UserProfileDialog } from "./UserProfileDialog";

const mocks = vi.hoisted(() => ({ auth: null as any, beta: vi.fn(), update: vi.fn(), deletePhoto: vi.fn(), upload: vi.fn(), password: vi.fn(),
  profileInvalidate: vi.fn(), authInvalidate: vi.fn(), membersInvalidate: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/contexts/UserAuthContext", () => ({ useUserAuth: () => mocks.auth }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/components/ImageCropEditor", () => ({ ImageCropEditor: () => null }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ userProfile: { getProfile: { invalidate: mocks.profileInvalidate } }, userAuth: { getCurrentUser: { invalidate: mocks.authInvalidate } }, household: { getHouseholdMembers: { invalidate: mocks.membersInvalidate } } }),
  userProfile: {
    setBetaEnabled: { useMutation: () => ({ mutateAsync: mocks.beta }) },
    updateProfile: { useMutation: () => ({ mutateAsync: mocks.update }) },
    deleteProfileImage: { useMutation: () => ({ mutateAsync: mocks.deletePhoto }) },
    uploadProfileImage: { useMutation: () => ({ mutateAsync: mocks.upload }) },
    changePassword: { useMutation: () => ({ mutateAsync: mocks.password }) },
  },
} }));
function prepare(enabled: boolean) {
  mocks.auth = { user: { id: 7 }, generation: 1, profileReady: true, profileLoading: false, personalBetaEnabled: enabled,
    profile: { id: 7, name: "Mock A", email: "mock@example.invalid", profileImageUrl: "/mock/photo", betaAvailable: true, betaEnabled: enabled },
    isIdentityCurrent: (snapshot: any) => snapshot.userId === mocks.auth.user.id && snapshot.generation === mocks.auth.generation,
    revokeBeta: vi.fn(() => { mocks.auth.personalBetaEnabled = false; }),
    confirmBetaChange: vi.fn((userId: number, generation: number) => userId === mocks.auth.user.id && generation === mocks.auth.generation),
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void; let reject!: (error: Error) => void;
  const promise = new Promise<T>((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject };
}
beforeEach(() => { vi.clearAllMocks(); prepare(false); mocks.deletePhoto.mockResolvedValue({ success: true }); vi.spyOn(window, "confirm").mockReturnValue(true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Personal profile toggle", () => {
  it("ON waits for server confirmation and never authorizes from optimistic UI", async () => {
    const pending = deferred<{ userId: number; betaEnabled: boolean }>(); mocks.beta.mockReturnValue(pending.promise);
    render(<UserProfileDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(mocks.auth.revokeBeta).toHaveBeenCalledOnce();
    expect(mocks.beta).toHaveBeenCalledWith({ betaEnabled: true });
    expect(mocks.auth.confirmBetaChange).not.toHaveBeenCalled();
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    await act(async () => pending.resolve({ userId: 7, betaEnabled: true }));
    expect(mocks.auth.confirmBetaChange).toHaveBeenCalledWith(7, 1);
    expect(mocks.success).toHaveBeenCalledWith("common:profile.betaUpdated");
  });
  it("OFF revokes synchronously, failed OFF does not restore true or clear any data", async () => {
    prepare(true); const pending = deferred<any>(); mocks.beta.mockReturnValue(pending.promise);
    const view = render(<UserProfileDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(mocks.auth.personalBetaEnabled).toBe(false); expect(mocks.beta).toHaveBeenCalledWith({ betaEnabled: false });
    await act(async () => pending.reject(new Error("mock failure")));
    view.rerender(<UserProfileDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    expect(mocks.auth.confirmBetaChange).not.toHaveBeenCalled();
    expect(mocks.deletePhoto).not.toHaveBeenCalled(); expect(mocks.error).toHaveBeenCalledWith("common:profile.betaUpdateError");
  });
  it("late mutation success cannot confirm a new identity", async () => {
    const pending = deferred<any>(); mocks.beta.mockReturnValue(pending.promise);
    const view = render(<UserProfileDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("switch"));
    mocks.auth.user = { id: 8 }; mocks.auth.generation = 2;
    mocks.auth.profile = { ...mocks.auth.profile, id: 8, name: "Mock B" };
    view.rerender(<UserProfileDialog open onOpenChange={() => {}} />);
    await act(async () => pending.resolve({ userId: 7, betaEnabled: true }));
    expect(mocks.auth.confirmBetaChange).toHaveBeenCalledWith(7, 1);
    expect(mocks.success).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("common:profile.namePlaceholder")).toHaveProperty("value", "Mock B");
  });
  it("missing/unavailable profile disables switching", () => {
    mocks.auth.profile.betaAvailable = false;
    render(<UserProfileDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole("switch").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("switch")); expect(mocks.beta).not.toHaveBeenCalled();
  });
  it("normal photo delete remains enabled at Beta OFF and invalidates only normal profile/member APIs", async () => {
    render(<UserProfileDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "common:actions.remove" }));
    await waitFor(() => expect(mocks.membersInvalidate).toHaveBeenCalledOnce());
    expect(mocks.deletePhoto).toHaveBeenCalledOnce(); expect(mocks.profileInvalidate).toHaveBeenCalledOnce(); expect(mocks.authInvalidate).toHaveBeenCalledOnce();
    expect(mocks.beta).not.toHaveBeenCalled();
  });
  it("late photo callback does not invalidate the next user's caches", async () => {
    const pending = deferred<any>(); mocks.deletePhoto.mockReturnValue(pending.promise);
    const view = render(<UserProfileDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "common:actions.remove" }));
    mocks.auth.user = { id: 8 }; mocks.auth.generation = 2;
    view.rerender(<UserProfileDialog open onOpenChange={() => {}} />);
    await act(async () => pending.resolve({ success: true }));
    expect(mocks.membersInvalidate).not.toHaveBeenCalled(); expect(mocks.success).not.toHaveBeenCalled();
  });
});
