import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import { clearBetaQueries, newAuthGeneration, positiveId, type BetaSnapshot } from "@/lib/beta-integration.beta.cache";

interface User { id: number; email: string | null; name: string | null; role?: "user" | "admin"; }
export interface CurrentHousehold { householdId: number; householdName: string; memberId: number; memberName: string; inviteCode?: string | null; }
interface UserAuthContextType {
  user: User | null; currentHousehold: CurrentHousehold | null; token: string | null;
  isAuthenticated: boolean; isDemoSession: boolean; isLoading: boolean;
  login: (token: string) => void; logout: () => void; setCurrentHousehold: (household: CurrentHousehold) => void;
  generation: number; identityVerified: boolean; personalBetaEnabled: boolean;
  profile: { id: number; email: string | null; name: string | null; profileImageUrl: string | null; betaEnabled: boolean; betaAvailable: boolean } | null;
  profileLoading: boolean; profileReady: boolean;
  revokeBeta: () => void; confirmBetaChange: (userId: number, generation: number) => boolean;
  isPersonalBetaCurrent: (snapshot: Pick<BetaSnapshot, "userId" | "generation">) => boolean;
  refreshPersonalAccess: () => void; isIdentityCurrent: (snapshot: Pick<BetaSnapshot, "userId" | "generation">) => boolean;
}
const UserAuthContext = createContext<UserAuthContextType | undefined>(undefined);

export function readStoredHousehold(): CurrentHousehold | null {
  const stored = localStorage.getItem("current_household");
  if (!stored) return null;
  try {
    const value = JSON.parse(stored);
    if (!value || typeof value !== "object" || Array.isArray(value) || !positiveId(value.householdId) ||
      !positiveId(value.memberId) || typeof value.householdName !== "string" || typeof value.memberName !== "string" ||
      (value.inviteCode !== undefined && value.inviteCode !== null && typeof value.inviteCode !== "string")) throw new Error("Invalid household");
    return value;
  } catch { localStorage.removeItem("current_household"); return null; }
}
function checkIsDemoToken(token: string | null) {
  if (!token) return false;
  try {
    const parts = token.split(".");
    return parts.length === 3 && JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))).isDemo === true;
  } catch { return false; }
}

export function UserAuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("auth_token"));
  const [currentHousehold, setCurrentHouseholdState] = useState<CurrentHousehold | null>(readStoredHousehold);
  const [generation, setGeneration] = useState(newAuthGeneration);
  const [revoked, setRevoked] = useState(false);
  const live = useRef({ token, generation, userId: null as number | null, revoked: false, identityVerified: false, personalBetaEnabled: false });
  const lastConfirmedIdentity = useRef<{ token: string | null; userId: number | null }>({ token, userId: null });
  const isDemoSession = checkIsDemoToken(token);
  const advance = useCallback((personal = true) => {
    const next = newAuthGeneration();
    live.current.generation = next;
    live.current.identityVerified = false;
    setGeneration(next);
    clearBetaQueries(queryClient, personal);
  }, [queryClient]);
  const changeToken = useCallback((next: string | null, household: CurrentHousehold | null = null) => {
    live.current.token = next;
    live.current.userId = null;
    lastConfirmedIdentity.current = { token: next, userId: null };
    live.current.revoked = false;
    setRevoked(false);
    advance();
    setToken(next);
    setCurrentHouseholdState(household);
  }, [advance]);

  const userQuery = trpc.userAuth.getCurrentUser.useQuery({ token: token || undefined, authGeneration: generation }, {
    enabled: !!token && !isDemoSession, retry: false, staleTime: 0, refetchOnMount: "always",
    refetchOnWindowFocus: true, refetchOnReconnect: true, trpc: { abortOnUnmount: true },
  });
  const currentIdentityVerified = !!token && token === localStorage.getItem("auth_token") && !isDemoSession &&
    userQuery.isSuccess && !userQuery.isFetching && positiveId(userQuery.data?.id) && userQuery.data?.authGeneration === generation;
  const user = isDemoSession ? { id: 0, email: null, name: "Demo", role: "user" as const } : userQuery.data || null;
  const identityVerified = currentIdentityVerified && (lastConfirmedIdentity.current.userId === null ||
    lastConfirmedIdentity.current.token !== token || lastConfirmedIdentity.current.userId === user?.id);
  useEffect(() => {
    if (!currentIdentityVerified || !positiveId(user?.id)) return;
    const old = lastConfirmedIdentity.current;
    lastConfirmedIdentity.current = { token, userId: user.id };
    if (old.token === token && old.userId !== null && old.userId !== user.id) {
      localStorage.removeItem("current_household");
      setCurrentHouseholdState(null);
      advance();
    }
  }, [currentIdentityVerified, user?.id, token, advance]);
  const profileQuery = trpc.userProfile.getProfile.useQuery({ authGeneration: generation }, {
    enabled: identityVerified, retry: false, staleTime: 0, refetchOnMount: "always",
    refetchOnWindowFocus: true, refetchOnReconnect: true, refetchInterval: 60_000,
    trpc: { abortOnUnmount: true },
  });
  const profileReady = identityVerified && profileQuery.isSuccess && !profileQuery.isFetching &&
    profileQuery.data?.id === user?.id && profileQuery.data?.authGeneration === generation;
  const profile = profileReady ? profileQuery.data! : null;
  const personalBetaEnabled = profileReady && profile?.betaAvailable === true && profile.betaEnabled === true && !revoked;
  live.current = { token, generation, userId: user?.id ?? null, revoked, identityVerified, personalBetaEnabled };

  const revokeBeta = useCallback(() => {
    live.current.revoked = true; // immediate handler barrier, before React commits or mutation starts
    setRevoked(true);
    clearBetaQueries(queryClient);
  }, [queryClient]);
  const isIdentityCurrent = useCallback((snapshot: Pick<BetaSnapshot, "userId" | "generation">) => {
    const now = live.current;
    return now.identityVerified && positiveId(snapshot.userId) && now.userId === snapshot.userId &&
      now.generation === snapshot.generation && now.token === localStorage.getItem("auth_token");
  }, []);
  const isPersonalBetaCurrent = useCallback((snapshot: Pick<BetaSnapshot, "userId" | "generation">) => {
    return !live.current.revoked && live.current.personalBetaEnabled && isIdentityCurrent(snapshot);
  }, [isIdentityCurrent]);
  const confirmBetaChange = useCallback((userId: number, expectedGeneration: number) => {
    if (!isIdentityCurrent({ userId, generation: expectedGeneration })) return false;
    // New keyed server proof required; do not authorize from mutation cache/event/localStorage.
    live.current.revoked = false;
    setRevoked(false);
    advance();
    localStorage.setItem("personal_beta_changed", String(Date.now()));
    return true;
  }, [advance, isIdentityCurrent]);
  const refreshPersonalAccess = useCallback(() => advance(), [advance]);
  const login = useCallback((next: string) => {
    localStorage.setItem("auth_token", next);
    localStorage.removeItem("current_household");
    changeToken(next);
  }, [changeToken]);
  const logout = useCallback(() => {
    for (const key of ["auth_token", "current_household", "demo_token", "demo_expires_at", "household", "member"]) localStorage.removeItem(key);
    changeToken(null);
  }, [changeToken]);
  const setCurrentHousehold = useCallback((household: CurrentHousehold) => {
    localStorage.setItem("current_household", JSON.stringify(household));
    advance();
    setCurrentHouseholdState(readStoredHousehold());
  }, [advance]);

  useEffect(() => {
    const sync = () => {
      const next = localStorage.getItem("auth_token");
      if (next !== live.current.token) changeToken(next, readStoredHousehold());
      else { advance(); setCurrentHouseholdState(readStoredHousehold()); }
    };
    const storage = (event: StorageEvent) => {
      if (event.key === null || ["auth_token", "current_household", "personal_beta_changed"].includes(event.key)) sync();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("demo-session-changed", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("online", sync);
    return () => {
      window.removeEventListener("storage", storage); window.removeEventListener("demo-session-changed", sync);
      window.removeEventListener("focus", sync); window.removeEventListener("online", sync);
    };
  }, [advance, changeToken]);
  // Any pending/error/new false proof cancels only Beta features, never normal inventory/balance/tasks.
  useEffect(() => { if (!personalBetaEnabled) clearBetaQueries(queryClient); }, [personalBetaEnabled, generation, queryClient]);

  return <UserAuthContext.Provider value={{ user, currentHousehold, token,
    isAuthenticated: isDemoSession ? !!token : !!token && (!!user || userQuery.isLoading),
    isDemoSession, isLoading: isDemoSession ? false : userQuery.isLoading, login, logout, setCurrentHousehold,
    generation, identityVerified, personalBetaEnabled, profile, profileReady,
    profileLoading: !!token && !isDemoSession && (userQuery.isFetching || profileQuery.isFetching),
    revokeBeta, confirmBetaChange, refreshPersonalAccess, isIdentityCurrent, isPersonalBetaCurrent }}>{children}</UserAuthContext.Provider>;
}
export function useUserAuth() {
  const context = useContext(UserAuthContext);
  if (context === undefined) throw new Error("useUserAuth must be used within a UserAuthProvider");
  return context;
}
