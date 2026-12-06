import { useEffect, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { useBetaAccess, type BetaSnapshot } from "@/hooks/useBetaAccess";

type WarehouseSnapshot = BetaSnapshot & { scope?: string };
type Role = "viewer" | "operator" | "manager";
const rank: Record<Role, number> = { viewer: 0, operator: 1, manager: 2 };
export function useWarehouseAccess(input: { householdId: number; memberId: number; scope?: string }) {
  const beta = useBetaAccess(input);
  // Existing viewer-authorized read provides the single server-confirmed own role.
  const proof = trpc.warehouseAdvanced.getDashboardInsights.useQuery({ householdId: input.householdId, memberId: input.memberId }, { enabled: beta.enabled, retry: false, trpc: { abortOnUnmount: true } });
  const role: Role = beta.enabled && proof.isSuccess && !proof.isFetching && !proof.isError
    ? proof.data.effectiveRole : "viewer";
  const ready = beta.enabled && proof.isSuccess && !proof.isFetching && !proof.isError;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const live = useRef({ beta, role, ready, scope: input.scope }); live.current = { beta, role, ready, scope: input.scope };
  const current = (snapshot: WarehouseSnapshot = { ...beta, scope: input.scope }, minimum: Role = "viewer") =>
    mounted.current && snapshot.scope === live.current.scope && live.current.scope === input.scope && live.current.ready && live.current.beta.isCurrent(snapshot) && rank[live.current.role] >= rank[minimum];
  return { ...beta, scope: input.scope, role, ready, bootstrapEligible: ready && proof.data?.bootstrapEligible === true, current, can: (minimum: Role) => current({ ...beta, scope: input.scope }, minimum) };
}

/** Mutation-scoped onMutate context prevents latest-render callbacks authorizing an old response. */
export function useWarehouseMutation<TInput, TData = any>(endpoint: any, gate: ReturnType<typeof useWarehouseAccess>, minimum: Role,
  options: { onMutate?: (input: TInput) => unknown; callbackMinimum?: Role; onSuccess?: (data: TData) => unknown; onError?: (error: any) => unknown } = {}) {
  const mutation = endpoint.useMutation({
    onMutate: (input: TInput) => {
      const snapshot = { userId: gate.userId, householdId: gate.householdId, memberId: gate.memberId, generation: gate.generation, scope: gate.scope };
      if (!gate.current(snapshot, minimum)) throw new Error("Lagerfreigabe ist nicht mehr aktuell");
      options.onMutate?.(input);
      return snapshot;
    },
    onSuccess: (data: TData, _input: TInput, snapshot: WarehouseSnapshot) => { if (snapshot && gate.current(snapshot, options.callbackMinimum ?? minimum)) return options.onSuccess?.(data); },
    onError: (error: any, _input: TInput, snapshot: WarehouseSnapshot) => { if (snapshot && gate.current(snapshot, options.callbackMinimum ?? minimum)) return options.onError?.(error); },
  });
  return { ...mutation,
    mutate: (input: TInput) => { if (gate.current(gate, minimum)) mutation.mutate(input); },
    mutateAsync: (input: TInput) => gate.current(gate, minimum) ? mutation.mutateAsync(input) : Promise.reject(new Error("Lagerfreigabe ist nicht mehr aktuell")),
  };
}

export async function invalidateWarehouse(utils: any, gate: ReturnType<typeof useWarehouseAccess>) {
  const snapshot = { ...gate };
  if (!gate.current(snapshot)) return;
  await Promise.all([utils.warehouse.invalidate(), utils.warehouseAdvanced.invalidate(), utils.inventory.list.invalidate(), utils.inventory.listAll.invalidate(), utils.inventory.getById.invalidate()]);
}
