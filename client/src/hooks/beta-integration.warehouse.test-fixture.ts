export let warehouseTestEnabled = true;
export let warehouseTestRole: "viewer" | "operator" | "manager" = "manager";
export function resetWarehouseTestGate() { warehouseTestEnabled = true; warehouseTestRole = "manager"; }
export function setWarehouseTestGate(enabled: boolean, role: typeof warehouseTestRole = "manager") { warehouseTestEnabled = enabled; warehouseTestRole = role; }
export function mockWarehouseAccess() {
  const rank = { viewer: 0, operator: 1, manager: 2 };
  const generation = warehouseTestEnabled ? 1 : 2;
  const current = (_snapshot?: unknown, minimum: typeof warehouseTestRole = "viewer") => warehouseTestEnabled && rank[warehouseTestRole] >= rank[minimum];
  return { enabled: warehouseTestEnabled, blocked: !warehouseTestEnabled, ready: warehouseTestEnabled, userId: 101, householdId: 12, memberId: 1, generation, role: warehouseTestRole, current, can: (minimum: typeof warehouseTestRole) => current(undefined, minimum), isCurrent: () => warehouseTestEnabled };
}
export function mockWarehouseMutation(endpoint: any, gate: ReturnType<typeof mockWarehouseAccess>, minimum: typeof warehouseTestRole, options: any) {
  const mutation = endpoint.useMutation(options);
  return { ...mutation, mutate: (input: any) => { if (gate.current(undefined, minimum)) mutation.mutate(input); }, mutateAsync: (input: any) => gate.current(undefined, minimum) ? mutation.mutateAsync(input) : Promise.reject(new Error("blocked")) };
}
