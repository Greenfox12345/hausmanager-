import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import { useUserAuth } from "@/contexts/UserAuthContext";
import { clearBetaQueries, positiveId, type BetaSnapshot } from "@/lib/beta-integration.beta.cache";
export type { BetaSnapshot } from "@/lib/beta-integration.beta.cache";

export function useBetaAccess(input: { householdId?: number; memberId?: number } = {}) {
  const auth = useUserAuth();
  const utils = trpc.useUtils();
  const client = useQueryClient();
  const householdId = input.householdId ?? auth.currentHousehold?.householdId ?? null;
  const requestedMemberId = input.memberId ?? auth.currentHousehold?.memberId;
  const userId = positiveId(auth.user?.id) ? auth.user.id : null;
  const validHousehold = positiveId(householdId) && householdId === auth.currentHousehold?.householdId &&
    (requestedMemberId === undefined || positiveId(requestedMemberId));
  const query = useQuery({
    // Isolated from normal member queries and from every earlier A->B->A generation.
    queryKey: ["beta-integration.beta.membership", auth.generation, userId, householdId, requestedMemberId],
    queryFn: async ({ signal }) => {
      const member = await utils.client.householdManagement.getCurrentMember.query({ householdId: householdId! }, { signal });
      return { member, userId, householdId, generation: auth.generation };
    },
    enabled: auth.personalBetaEnabled && validHousehold,
    // A new generation/key always fetches; another Beta child mounting must not
    // revalidate and unmount its own parent in a perpetual mount/refetch loop.
    retry: false, staleTime: 0, refetchOnMount: false, refetchOnWindowFocus: true,
    refetchOnReconnect: true, refetchInterval: 60_000,
  });
  const proof = query.data;
  const member = proof?.member;
  const enabled = auth.personalBetaEnabled && validHousehold && query.isSuccess && !query.isFetching &&
    proof?.generation === auth.generation && proof.userId === userId && proof.householdId === householdId &&
    member?.userId === userId && member?.householdId === householdId && member?.isActive === true &&
    positiveId(member?.id) && (requestedMemberId === undefined || member.id === requestedMemberId);
  const snapshot: BetaSnapshot = { userId, householdId, memberId: enabled ? member!.id : null, generation: auth.generation };
  const live = useRef({ enabled, snapshot });
  live.current = { enabled, snapshot };
  const isCurrent = useCallback((candidate: BetaSnapshot) => {
    const now = live.current;
    return now.enabled && auth.isPersonalBetaCurrent(candidate) &&
      candidate.generation === now.snapshot.generation && candidate.userId === now.snapshot.userId &&
      candidate.householdId === now.snapshot.householdId && candidate.memberId === now.snapshot.memberId;
  }, [auth.isPersonalBetaCurrent]);
  useEffect(() => {
    if (!enabled) clearBetaQueries(client, false, false);
  }, [enabled, auth.generation, householdId, client]);
  return { ...snapshot, enabled: enabled === true, blocked: enabled !== true,
    loading: auth.profileLoading || (auth.personalBetaEnabled && validHousehold && query.isFetching), isCurrent };
}
