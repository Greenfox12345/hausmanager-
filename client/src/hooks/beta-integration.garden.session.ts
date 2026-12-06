import { useEffect, useRef } from "react";
import { useBetaAccess, type BetaSnapshot } from "./useBetaAccess";

export function useGardenSession(input: { householdId?: number; memberId?: number } = {}) {
  const access = useBetaAccess(input);
  const mounted = useRef(true);
  const initial = useRef<BetaSnapshot>({ userId: access.userId, householdId: access.householdId, memberId: access.memberId, generation: access.generation });
  const current = useRef(access);
  current.current = access;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const allowed = () => mounted.current && current.current.isCurrent(initial.current);
  return { ...access, snapshot: initial.current, allowed,
    run: <T,>(work: () => T): T | undefined => allowed() ? work() : undefined };
}
export type GardenSession = ReturnType<typeof useGardenSession>;

/** Schützt Aufrufe und verzögerte Callbacks, auch nach dem Aushängen eines Portals. */
export function useGardenMutation<T extends { useMutation: (options?: any) => any }>(endpoint: T, session: GardenSession, options: Parameters<T["useMutation"]>[0] = {}): ReturnType<T["useMutation"]> {
  const guarded: Record<string, unknown> = { ...options };
  for (const key of ["onSuccess", "onError", "onSettled", "onMutate"]) {
    const callback = (options as any)?.[key];
    if (callback) guarded[key] = (...args: unknown[]) => session.allowed() ? callback(...args) : undefined;
  }
  const mutation = endpoint.useMutation(guarded);
  const callArguments = (args: unknown[]) => {
    const callbackOptions = args[1] as Record<string, any> | undefined;
    if (!callbackOptions) return args;
    const copy = { ...callbackOptions };
    for (const key of ["onSuccess", "onError", "onSettled"]) if (copy[key]) {
      const callback = copy[key]; copy[key] = (...values: unknown[]) => session.allowed() ? callback(...values) : undefined;
    }
    return [args[0], copy];
  };
  return { ...mutation,
    mutate: (...args: unknown[]) => session.allowed() ? mutation.mutate(...callArguments(args)) : undefined,
    mutateAsync: (...args: unknown[]) => session.allowed() ? mutation.mutateAsync(...callArguments(args)) : Promise.reject(new Error("Gartenzugriff widerrufen")),
  };
}

/** Späte asynchrone Erfolge dürfen Beta-Caches nach einem Widerruf nicht neu laden. */
export function gardenUtilities<T extends object>(utilities: T, session: GardenSession): T {
  return new Proxy(utilities, { get(target, key) {
    const value = Reflect.get(target, key);
    // Auch tRPC-Router und -Prozeduren sind aufrufbare Proxys, keine Blattmethoden.
    // Dynamische Unterpfade erhalten und erst beim Aufruf prüfen, auch ohne Methodenbindung.
    if (value && (typeof value === "object" || typeof value === "function")) return gardenUtilities(value, session);
    return value;
  }, apply(target, thisArg, args) {
    return typeof target === "function" && session.allowed() ? Reflect.apply(target, thisArg, args) : Promise.resolve();
  } });
}
