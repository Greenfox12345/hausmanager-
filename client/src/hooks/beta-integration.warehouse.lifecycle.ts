import { useEffect, useRef } from "react";
import type { BetaSnapshot } from "@/hooks/useBetaAccess";

type Access = BetaSnapshot & { enabled: boolean; isCurrent: (snapshot: BetaSnapshot) => boolean };

/** Imperative tRPC-Utilities konsumieren das Abbruchsignal von React Query nicht. */
export function useWarehouseAbortScope(access: Access, scope: string | boolean) {
  const controllers = useRef(new Set<AbortController>());
  const cancel = () => {
    controllers.current.forEach(controller => controller.abort());
    controllers.current.clear();
  };
  useEffect(() => cancel, [access.enabled, access.generation, access.userId, access.householdId, access.memberId, scope]);
  return {
    start: () => {
      const controller = new AbortController();
      if (!access.enabled || !scope) controller.abort();
      else controllers.current.add(controller);
      return controller;
    },
    finish: (controller: AbortController) => controllers.current.delete(controller),
    cancel,
  };
}

/** Normale Mengenänderungen gleichen Orte/Chargen auch bei persönlicher Beta AUS ab.
 * Nur vorhandene Caches dieses Haushalts/Artikels veralten; keine AUS-/Altscope-Reads starten.
 */
export function invalidateWarehouseForInventoryEdit(utils: any, access: Access, snapshot: BetaSnapshot | undefined,
  input: { householdId: number; memberId: number; itemId: number; quantity?: number | null }) {
  if (input.quantity === undefined) return;
  const refetchType = snapshot && access.isCurrent(snapshot) && snapshot.householdId === input.householdId && snapshot.memberId === input.memberId ? "active" : "none";
  const options = {
    refetchType,
    predicate: (query: { queryKey: readonly unknown[] }) => {
      const cached = (query.queryKey[1] as { input?: { householdId?: number; itemId?: number } } | undefined)?.input;
      return cached?.householdId === input.householdId && (cached.itemId === undefined || cached.itemId === input.itemId);
    },
  };
  return Promise.all([utils.warehouse.invalidate(undefined, options), utils.warehouseAdvanced.invalidate(undefined, options)]);
}

/** UI-Sprache statt Browserlocale; nur die installierten Sprachen zulassen. */
export function warehouseLanguage(i18n?: { resolvedLanguage?: string; language?: string }) {
  const code = (i18n?.resolvedLanguage || i18n?.language || "de").split("-")[0];
  return /^(de|en|es|fr|tr|zh|ar)$/.test(code) ? code : "de";
}
