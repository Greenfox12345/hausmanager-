// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { trpc } from "@/lib/trpc";
import Shopping from "./Shopping";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
let betaEnabled = false;

// Nur Identität und seitenfremde Darstellung sind ersetzt. Shopping,
// useCompatAuth, Queries, Mutationen, useUtils und Invalidierung bleiben echt.
vi.mock("@/contexts/UserAuthContext", () => ({
  useUserAuth: () => ({
    user: { id: 910001, name: "Rein fiktive Testperson", email: null },
    currentHousehold: {
      householdId: 910002,
      householdName: "Rein fiktiver Regressionstesthaushalt",
      memberId: 910003,
      memberName: "Rein fiktive Testperson",
    },
    isAuthenticated: true,
    isDemoSession: false,
    isLoading: false,
    identityVerified: true,
    personalBetaEnabled: betaEnabled,
    generation: 1,
    logout: vi.fn(),
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/BottomNav", () => ({ BottomNav: () => null }));
vi.mock("@/components/PlanActiveBanner", () => ({ PlanActiveBanner: () => null }));
vi.mock("@/components/ManageUnitsDialog", () => ({ ManageUnitsDialog: () => null }));
vi.mock("@/components/CompleteShoppingItemDialog", () => ({ CompleteShoppingItemDialog: () => null }));
vi.mock("@/lib/i18n", () => ({ getCurrentLanguage: () => "de" }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "de" } }),
}));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }));

type Aufruf = { path: string; type: string; input: unknown };
function artikel(id: number, name: string) {
  return {
    id,
    householdId: 910002,
    name,
    details: "Nur synthetische Testdaten",
    notes: null,
    categoryId: null,
    photoUrls: [],
    isCompleted: false,
    quantity: null,
    unitId: null,
    taskId: null,
    projectId: null,
    neededBy: null,
    createdAt: new Date("2026-01-01T12:00:00Z"),
  };
}
let artikelDaten: ReturnType<typeof artikel>[];
let aufrufe: Aufruf[];
let ladenFehler: boolean;
let hinzufuegenFehler: boolean;
let ladenAnhalten: boolean;
let wartendeListen: Array<() => void>;
let queryClient: QueryClient;

function montieren() {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000, gcTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false },
      mutations: { retry: false },
    },
  });
  // Kein HTTP-Link, keine Serverimporte und keine Datenbank: jede Operation
  // wird ausschließlich gegen diese isolierten Arrays im Arbeitsspeicher ausgeführt.
  const client = trpc.createClient({
    links: [() => ({ op }) => observable(observer => {
      aufrufe.push({ path: op.path, type: op.type, input: op.input });
      const antworten = () => {
        if (op.path === "shopping.list") {
          if (ladenFehler) {
            observer.error(TRPCClientError.from(new Error("Synthetischer JSON-Ladefehler")));
            return;
          }
          observer.next({ result: { data: artikelDaten.map(item => ({ ...item, photoUrls: [...item.photoUrls] })) } });
        } else if (op.path === "shopping.add") {
          if (hinzufuegenFehler) {
            observer.error(TRPCClientError.from(new Error("Synthetischer Speicherfehler")));
            return;
          }
          const input = op.input as { name: string; details?: string };
          artikelDaten.push({ ...artikel(910005, input.name), details: input.details ?? "" });
          observer.next({ result: { data: { id: 910005, success: true } } });
        } else if (op.path === "units.list") {
          observer.next({ result: { data: [{ id: 910006, householdId: 910002, name: "Teststück", symbol: "TSt" }] } });
        } else if (op.path === "units.seedDefaults") {
          // Die bestehende Seite startet diesen Aufruf bereits beim Rendern,
          // bevor units.list fertig ist. Auch er bleibt streng lokal.
          observer.next({ result: { data: { success: true } } });
        } else {
          observer.next({ result: { data: [] } });
        }
        observer.complete();
      };
      if (op.path === "shopping.list" && ladenAnhalten) wartendeListen.push(antworten);
      else queueMicrotask(antworten);
      return () => {};
    })],
  });
  return render(
    <trpc.Provider client={client} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}><Shopping /></QueryClientProvider>
    </trpc.Provider>,
  );
}

function anzahl(path: string) {
  return aufrufe.filter(aufruf => aufruf.path === path).length;
}
function keineFalscheLeermeldung() {
  expect(screen.queryByText("shopping:messages.emptyList")).not.toBeInTheDocument();
  expect(screen.queryByText("shopping:messages.emptyCategory")).not.toBeInTheDocument();
}
function hinzufuegen(name: string, details: string) {
  fireEvent.change(screen.getByLabelText("shopping:fields.item"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("shopping:fields.details"), { target: { value: details } });
  fireEvent.click(screen.getByRole("button", { name: "shopping:actions.addItem" }));
}

beforeEach(() => {
  artikelDaten = [artikel(910004, "Fiktiver Bestandsartikel ohne Foto")];
  aufrufe = [];
  ladenFehler = false;
  hinzufuegenFehler = false;
  ladenAnhalten = false;
  wartendeListen = [];
  toastSuccess.mockReset();
  toastError.mockReset();
  // Ein versehentlich hinzugefügter externer Transport soll sofort auffallen.
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("HTTP ist in diesem Test verboten"); }));
});
afterEach(() => {
  cleanup();
  queryClient?.clear();
  expect(globalThis.fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe.each([false, true])("Shopping-Ladepfad bei persönlicher Beta=%s", beta => {
  beforeEach(() => { betaEnabled = beta; });

  it("zeigt Artikel mit echtem leerem Fotoarray ohne Beta-Sperre", async () => {
    montieren();
    expect(await screen.findByText("Fiktiver Bestandsartikel ohne Foto")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    keineFalscheLeermeldung();
    expect(anzahl("shopping.list")).toBe(1);
    expect(aufrufe.find(aufruf => aufruf.path === "shopping.list")?.input).toEqual({ householdId: 910002 });
  });

  it("fügt ohne Foto genau einmal hinzu und lädt über echte Cacheinvalidierung neu", async () => {
    montieren();
    await screen.findByText("Fiktiver Bestandsartikel ohne Foto");
    hinzufuegen("Fiktiver neuer Artikel ohne Foto", "Fiktive neue Details");

    expect(await screen.findByText("Fiktiver neuer Artikel ohne Foto")).toBeInTheDocument();
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("shopping:messages.itemAdded"));
    expect(anzahl("shopping.add")).toBe(1);
    expect(anzahl("shopping.list")).toBe(2);
    const eingabe = aufrufe.find(aufruf => aufruf.path === "shopping.add")!;
    expect(eingabe.type).toBe("mutation");
    expect(eingabe.input).toEqual(expect.objectContaining({
      householdId: 910002,
      memberId: 910003,
      name: "Fiktiver neuer Artikel ohne Foto",
      details: "Fiktive neue Details",
      photoUrls: undefined,
    }));
    expect(screen.getByLabelText("shopping:fields.item")).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("zeigt initiale Ladefehler statt einer angeblich leeren Liste", async () => {
    ladenFehler = true;
    montieren();
    const meldung = await screen.findByRole("alert");
    expect(within(meldung).getByText("shopping:messages.loadError")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "shopping:actions.retryLoad" })).toBeEnabled();
    keineFalscheLeermeldung();
    expect(anzahl("shopping.list")).toBe(1);
    expect(screen.getByRole("button", { name: "shopping:actions.addItem" })).toBeEnabled();
  });

  it("wiederholt die fehlgeschlagene Query mit gesperrtem Retryknopf während des Ladens", async () => {
    ladenFehler = true;
    montieren();
    await screen.findByRole("alert");
    ladenFehler = false;
    ladenAnhalten = true;
    fireEvent.click(screen.getByRole("button", { name: "shopping:actions.retryLoad" }));
    await waitFor(() => expect(wartendeListen).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "shopping:actions.retryLoad" })).toBeDisabled());
    keineFalscheLeermeldung();

    await act(async () => { wartendeListen.shift()!(); });
    expect(await screen.findByText("Fiktiver Bestandsartikel ohne Foto")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(anzahl("shopping.list")).toBe(2);
  });

  it("erhält Name und Details bei fehlgeschlagenem Hinzufügen", async () => {
    hinzufuegenFehler = true;
    montieren();
    await screen.findByText("Fiktiver Bestandsartikel ohne Foto");
    hinzufuegen("Fiktiver abgelehnter Artikel", "Diese fiktiven Details müssen bleiben");

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("shopping:messages.addError"));
    expect(screen.getByLabelText("shopping:fields.item")).toHaveValue("Fiktiver abgelehnter Artikel");
    expect(screen.getByLabelText("shopping:fields.details")).toHaveValue("Diese fiktiven Details müssen bleiben");
    expect(anzahl("shopping.add")).toBe(1);
    expect(anzahl("shopping.list")).toBe(1);
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(screen.getByText("Fiktiver Bestandsartikel ohne Foto")).toBeInTheDocument();
  });

  it("zeigt bei Refetchfehlern den Fehler zusätzlich zu vorhandenen Cacheartikeln", async () => {
    montieren();
    await screen.findByText("Fiktiver Bestandsartikel ohne Foto");
    ladenFehler = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: getQueryKey(trpc.shopping.list, { householdId: 910002 }, "query") });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("shopping:messages.loadError");
    expect(screen.getByText("Fiktiver Bestandsartikel ohne Foto")).toBeInTheDocument();
    keineFalscheLeermeldung();
    expect(anzahl("shopping.list")).toBe(2);
  });
});
