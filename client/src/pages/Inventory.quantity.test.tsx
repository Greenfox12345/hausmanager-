// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { trpc } from "@/lib/trpc";
import { milliToQuantity, quantityToMilli } from "../../../server/lib/inventoryQuantity";
import Inventory from "./Inventory";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
let betaEnabled = false;
vi.mock("@/contexts/UserAuthContext", () => ({
  useUserAuth: () => ({
    user: { id: 910001, name: "Fiktive Testperson" },
    currentHousehold: { householdId: 910002, memberId: 910003, householdName: "Testhaushalt", memberName: "Testperson" },
    isAuthenticated: true, isDemoSession: false, isLoading: false,
    identityVerified: true, personalBetaEnabled: betaEnabled, generation: 1, logout: vi.fn(),
  }),
}));
vi.mock("@/components/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/BottomNav", () => ({ BottomNav: () => null }));
vi.mock("@/components/ManageUnitsDialog", () => ({ ManageUnitsDialog: () => null }));
vi.mock("@/components/BarcodeScannerDialog", () => ({ BarcodeScannerDialog: () => null }));
vi.mock("@/lib/i18n", () => ({ getCurrentLanguage: () => "de" }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "de" } }),
}));
vi.mock("sonner", () => ({ toast: { error: toastError, info: vi.fn(), success: vi.fn() } }));

type Aufruf = { path: string; input: any };
let aufrufe: Aufruf[];
let menge: string | null;
let speichernFehler: boolean;
let speichernAnhalten: boolean;
let listenFehler: boolean;
let wartendeSpeicherungen: Array<() => void>;
let queryClient: QueryClient;

function montieren() {
  queryClient = new QueryClient({ defaultOptions: {
    queries: { retry: false, staleTime: 30_000, gcTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false },
    mutations: { retry: false },
  } });
  const client = trpc.createClient({ links: [() => ({ op }) => observable(observer => {
    aufrufe.push({ path: op.path, input: op.input });
    const antworten = () => {
      try {
        let data: unknown = [];
        if (op.path === "inventory.list" && listenFehler) throw new Error("Synthetischer Refetchfehler");
        if (op.path === "inventory.list") data = [{
          id: 910004, name: "Fiktiver Vorrat", quantity: menge, unitId: 910005,
          photoUrls: [], owners: [], ownershipType: "household", categoryId: null,
        }];
        if (op.path === "units.list") data = [{ id: 910005, name: "Kilogramm", symbol: "kg" }];
        if (op.path === "inventoryAvailability.getAllItemsAvailability") data = {};
        if (op.path === "inventory.update") {
          if (speichernFehler) throw new Error("Synthetischer Speicherfehler");
          const input = op.input as { quantity: number };
          // Der echte serverseitige Präzisionsvertrag bleibt Bestandteil der Regression.
          if (typeof input.quantity !== "number") throw new Error("Menge muss eine Zahl sein");
          menge = milliToQuantity(quantityToMilli(input.quantity));
          data = { success: true, quantityReconciliation: { quantity: menge, locations: [], corrections: [] } };
        }
        observer.next({ result: { data } });
        observer.complete();
      } catch (error) { observer.error(TRPCClientError.from(error as Error)); }
    };
    if (op.path === "inventory.update" && speichernAnhalten) wartendeSpeicherungen.push(antworten);
    else queueMicrotask(antworten);
    return () => {};
  })] });
  return render(<trpc.Provider client={client} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}><Inventory /></QueryClientProvider>
  </trpc.Provider>);
}
function mutationen() { return aufrufe.filter(aufruf => aufruf.path === "inventory.update"); }
function plus() { return document.querySelector("svg.lucide-plus.h-3")!.closest("button")!; }
function minus() { return document.querySelector("svg.lucide-minus.h-3")!.closest("button")!; }
function mengenanzeige() { return screen.getByRole("button", { name: / kg$/ }); }
async function bereit() { await screen.findByText("Fiktiver Vorrat"); }
async function gespeichert(erwartet: string) {
  await waitFor(() => expect(menge).toBe(erwartet));
  await waitFor(() => expect(plus()).toBeEnabled());
  expect(toastError).not.toHaveBeenCalled();
}

beforeEach(() => {
  menge = "3.000"; aufrufe = []; speichernFehler = false; speichernAnhalten = false;
  listenFehler = false;
  wartendeSpeicherungen = []; toastError.mockReset();
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Echte HTTP-Anfragen sind in diesem Test verboten"); }));
});
afterEach(() => {
  cleanup(); queryClient?.clear();
  expect(globalThis.fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals();
});

describe.each([false, true])("Inventar-Mengenbuttons bei persönlicher Beta=%s", beta => {
  beforeEach(() => { betaEnabled = beta; });

  it.each([
    ["3.000", 1, "4.000"], ["1.100", -1, "0.100"], ["1.200", -1, "0.200"],
    ["1.001", -1, "0.001"], ["0.125", 1, "1.125"], ["0.125", -1, "0.000"],
    ["100.125", 1, "150.125"], ["1000.125", -1, "500.125"], [null, 1, "1.000"],
  ] as const)("ändert %s mit Richtung %s exakt auf %s", async (start, richtung, erwartet) => {
    menge = start; montieren(); await bereit();
    fireEvent.click(richtung === 1 ? plus() : minus());
    await gespeichert(erwartet);
    expect(mutationen()).toHaveLength(1);
    expect(mutationen()[0].input).toEqual({ itemId: 910004, householdId: 910002, memberId: 910003, quantity: Number(erwartet) });
    if (!beta) expect(aufrufe.some(aufruf => aufruf.path.startsWith("warehouse."))).toBe(false);
  });

  it("erhält Dezimalstellen über mehrere Wechsel und nach frischem Listenladen", async () => {
    menge = "1.001"; montieren(); await bereit();
    for (const ziel of ["0.001", "1.001", "0.001", "1.001"]) {
      fireEvent.click(ziel === "0.001" ? minus() : plus()); await gespeichert(ziel);
    }
    expect(mutationen()).toHaveLength(4);
    cleanup(); queryClient.clear();
    montieren(); await bereit(); fireEvent.click(minus()); await gespeichert("0.001");
  });

  it("setzt eine abgelehnte optimistische Mengenänderung zurück", async () => {
    speichernFehler = true; montieren(); await bereit(); fireEvent.click(plus());
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(menge).toBe("3.000"); expect(mengenanzeige()).toHaveTextContent("3 kg");
    speichernFehler = false; fireEvent.click(plus());
    await waitFor(() => expect(menge).toBe("4.000"));
    expect(mutationen()[1].input.quantity).toBe(4);
  });

  it("sendet auch vor dem nächsten Rendern nur eine Mengenmutation", async () => {
    speichernAnhalten = true; montieren(); await bereit();
    const button = plus();
    act(() => { button.click(); button.click(); });
    await waitFor(() => expect(wartendeSpeicherungen).toHaveLength(1));
    expect(mutationen()).toHaveLength(1);
    await act(async () => { wartendeSpeicherungen.shift()!(); });
    await gespeichert("4.000");
  });

  it("sendet bei Enter und anschließendem Fokusverlust nur einmal", async () => {
    montieren(); await bereit(); fireEvent.click(mengenanzeige());
    const eingabe = screen.getByRole("spinbutton");
    fireEvent.change(eingabe, { target: { value: "1.125" } });
    act(() => { fireEvent.keyDown(eingabe, { key: "Enter" }); fireEvent.blur(eingabe); });
    await gespeichert("1.125"); expect(mutationen()).toHaveLength(1);
  });

  it("verwendet einen vorhandenen Inline-Entwurf als numerische Button-Basis", async () => {
    montieren(); await bereit(); fireEvent.click(mengenanzeige());
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "1.200" } });
    fireEvent.click(minus());
    await gespeichert("0.200"); expect(mutationen()).toHaveLength(1);
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("behält nach erfolgreicher Speicherung den bestätigten Bestand trotz Refetchfehler", async () => {
    montieren(); await bereit(); listenFehler = true;
    fireEvent.click(plus()); await gespeichert("4.000");
    await waitFor(() => expect(aufrufe.filter(aufruf => aufruf.path === "inventory.list")).toHaveLength(2));
    expect(mengenanzeige()).toHaveTextContent("4 kg");
    fireEvent.click(minus()); await gespeichert("3.000");
    expect(mengenanzeige()).toHaveTextContent("3 kg");
  });

  it("erhält eine abgelehnte Inline-Eingabe und rundet echte Überpräzision nicht still", async () => {
    montieren(); await bereit(); fireEvent.click(mengenanzeige());
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "1.1234" } });
    fireEvent.keyDown(screen.getByRole("spinbutton"), { key: "Enter" });
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(menge).toBe("3.000"); expect(screen.getByRole("spinbutton")).toHaveValue(1.1234);
    expect(mutationen()[0].input.quantity).toBe(1.1234);
  });
});
