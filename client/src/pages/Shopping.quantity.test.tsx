// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { trpc } from "@/lib/trpc";
import Shopping from "./Shopping";

const { toastSuccess, toastError } = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
let betaEnabled = false;

// Wie Shopping.loading.test: nur Identität und seitenfremde Darstellung ersetzen.
// Shopping, Parser, QuantityInput, Radix-Dialog/Select, tRPC und Query-Cache sind echt.
vi.mock("@/contexts/UserAuthContext", () => ({
  useUserAuth: () => ({
    user: { id: 910001, name: "Rein fiktive Testperson", email: null },
    currentHousehold: { householdId: 910002, householdName: "Fiktiver Mengentesthaushalt", memberId: 910003, memberName: "Rein fiktive Testperson" },
    isAuthenticated: true, isDemoSession: false, isLoading: false, identityVerified: true,
    personalBetaEnabled: betaEnabled, generation: 1, logout: vi.fn(),
  }),
}));
vi.mock("@/components/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/BottomNav", () => ({ BottomNav: () => null }));
vi.mock("@/components/PlanActiveBanner", () => ({ PlanActiveBanner: () => null }));
vi.mock("@/components/ManageUnitsDialog", () => ({ ManageUnitsDialog: () => null }));
vi.mock("@/components/CompleteShoppingItemDialog", () => ({ CompleteShoppingItemDialog: () => null }));
vi.mock("@/lib/i18n", () => ({ getCurrentLanguage: () => "de", getDateFnsLocaleSync: () => undefined }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | Record<string, unknown>) => key + (
      options && typeof options === "object"
        ? Object.entries(options).map(([name, value]) => ` ${name}=${String(value)}`).join("")
        : ""
    ),
    i18n: { language: "de" },
  }),
}));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }));

type Aufruf = { path: string; type: string; input: unknown };
type AddInput = {
  householdId: number; memberId: number; name: string; details: string;
  quantity: number | null; unitId: number | null;
};
const STUECK = 910006, KG = 910007, PACKUNG = 910008, LITER = 910009;
const haushaltsEinheiten = [
  { id: STUECK, householdId: 910002, name: "Stück", symbol: "St." },
  { id: KG, householdId: 910002, name: "Kilogramm", symbol: "kg" },
  { id: PACKUNG, householdId: 910002, name: "Packung", symbol: "Pkg." },
  { id: LITER, householdId: 910002, name: "Liter", symbol: "l" },
];
function artikel(id: number, name: string) {
  return {
    id, householdId: 910002, name, details: "Synthetische Bestandsdetails", notes: null,
    categoryId: null, photoUrls: [], isCompleted: false, quantity: null as number | null,
    unitId: null as number | null, taskId: null, projectId: null, neededBy: null,
    createdAt: new Date("2026-01-01T12:00:00Z"),
  };
}
let artikelDaten: ReturnType<typeof artikel>[];
let einheiten: typeof haushaltsEinheiten;
let aufrufe: Aufruf[];
let einheitenFehler: boolean, speichernFehler: boolean, einheitenAnhalten: boolean, speichernAnhalten: boolean;
let wartendeEinheiten: Array<() => void>, wartendeSpeicherungen: Array<() => void>;
let queryClient: QueryClient;

function montieren() {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000, gcTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false },
      mutations: { retry: false },
    },
  });
  // Ausschließlich synthetischer observableLink: keine HTTP-Verbindung, kein
  // Server-/Datenbankimport und keine nachgebildete Erkennungslogik.
  const client = trpc.createClient({ links: [() => ({ op }) => observable(observer => {
    aufrufe.push({ path: op.path, type: op.type, input: op.input });
    const antworten = () => {
      if (op.path === "units.list") {
        if (einheitenFehler) { observer.error(TRPCClientError.from(new Error("Synthetischer Einheitenfehler"))); return; }
        observer.next({ result: { data: einheiten.map(unit => ({ ...unit })) } });
      } else if (op.path === "shopping.add") {
        if (speichernFehler) { observer.error(TRPCClientError.from(new Error("Synthetischer Speicherfehler"))); return; }
        const input = op.input as AddInput;
        artikelDaten.push({ ...artikel(920000 + artikelDaten.length, input.name), details: input.details, quantity: input.quantity, unitId: input.unitId });
        observer.next({ result: { data: { id: artikelDaten.at(-1)!.id, success: true } } });
      } else if (op.path === "shopping.list") {
        observer.next({ result: { data: artikelDaten.map(item => ({ ...item, photoUrls: [...item.photoUrls] })) } });
      } else if (op.path === "units.seedDefaults") {
        observer.next({ result: { data: { success: true } } });
      } else {
        observer.next({ result: { data: [] } });
      }
      observer.complete();
    };
    if (op.path === "units.list" && einheitenAnhalten) wartendeEinheiten.push(antworten);
    else if (op.path === "shopping.add" && speichernAnhalten) wartendeSpeicherungen.push(antworten);
    else queueMicrotask(antworten);
    return () => {};
  })] });
  return render(<trpc.Provider client={client} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}><Shopping /></QueryClientProvider>
  </trpc.Provider>);
}
const mutationen = () => aufrufe.filter(call => call.path === "shopping.add");
const nameFeld = () => screen.getByLabelText("shopping:fields.item");
const detailsFeld = () => screen.getByLabelText("shopping:fields.details");
const addButton = () => screen.getByRole("button", { name: "shopping:actions.addItem" });
const dialog = () => screen.getByRole("dialog", { name: "shopping:quantityRecognition.title" });
const dialogFeld = (key: "name" | "quantity" | "unit") => within(dialog()).getByLabelText(`shopping:quantityRecognition.${key}`);
// Auswahlknöpfe enthalten zusätzlich die dynamische Zusammenfassung im Accessible Name.
const auswahl = (key: "detected" | "entered" | "original") => within(dialog()).getByRole("button", { name: new RegExp(`^shopping:quantityRecognition\\.${key}`) });
const bestaetigen = () => within(dialog()).getByRole("button", { name: "shopping:quantityRecognition.confirm" });
function eingeben(name: string, details = "Fiktive neue Details") {
  fireEvent.change(nameFeld(), { target: { value: name } });
  fireEvent.change(detailsFeld(), { target: { value: details } });
}
async function bereit() {
  await screen.findByText("Fiktiver Bestandsartikel");
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
}
async function waehleEinheit(trigger: HTMLElement, label: string) {
  // Tastatur bedient den echten Radix-Select ohne PointerEvent-Nachbildung.
  fireEvent.keyDown(trigger, { key: "ArrowDown", code: "ArrowDown" });
  const option = await screen.findByRole("option", { name: label });
  fireEvent.keyDown(option, { key: "Enter", code: "Enter" });
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}
function mengenFeld() {
  if (!screen.queryByRole("spinbutton", { name: "quantity" })) {
    fireEvent.click(screen.getByRole("button", { name: "shopping:fields.more" }));
  }
  return screen.getByRole("spinbutton", { name: "quantity" });
}
async function manuell(quantity: number, unit?: string) {
  const field = mengenFeld();
  fireEvent.change(field, { target: { value: String(quantity) } });
  if (unit) await waehleEinheit(within(field.parentElement!).getByRole("combobox"), unit);
}
async function gespeichert(count: number, expected: { name: string; quantity: number | null; unitId: number | null; details?: string }) {
  await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(count));
  expect(mutationen()).toHaveLength(count);
  expect(mutationen()[count - 1]).toEqual({
    path: "shopping.add", type: "mutation", input: {
      householdId: 910002, memberId: 910003, name: expected.name,
      details: expected.details ?? "Fiktive neue Details", quantity: expected.quantity, unitId: expected.unitId,
      categoryId: null, photoUrls: undefined, neededBy: null, taskId: null, projectId: null,
    },
  });
  expect(nameFeld()).toHaveValue("");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
}

// Einzige technische Ergänzung zu jsdom: Radix scrollt fokussierte Select-Optionen.
const scrollDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
beforeAll(() => {
  if (!HTMLElement.prototype.scrollIntoView) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterAll(() => {
  if (scrollDescriptor) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scrollDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});
beforeEach(() => {
  betaEnabled = false;
  artikelDaten = [artikel(910004, "Fiktiver Bestandsartikel")];
  einheiten = haushaltsEinheiten.map(unit => ({ ...unit }));
  aufrufe = [];
  einheitenFehler = speichernFehler = einheitenAnhalten = speichernAnhalten = false;
  wartendeEinheiten = []; wartendeSpeicherungen = [];
  toastSuccess.mockReset(); toastError.mockReset();
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("HTTP ist in diesem Test verboten"); }));
});
afterEach(() => {
  cleanup();
  queryClient?.clear();
  expect(globalThis.fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe.each([false, true])("Shopping-Mengenerkennung bei persönlicher Beta=%s", beta => {
  beforeEach(() => { betaEnabled = beta; });

  it("speichert drei Mengenbeispiele mit echten Haushalts-Unit-IDs und bereinigtem Namen", async () => {
    montieren(); await bereit();
    const beispiele = [
      { raw: "3 Äpfel", name: "Äpfel", quantity: 3, unitId: STUECK, quantityText: "3", unitName: "Stück" },
      { raw: "1,5 kg Kartoffeln", name: "Kartoffeln", quantity: 1.5, unitId: KG, quantityText: "1,5", unitName: "Kilogramm" },
      { raw: "2 Packungen Nudeln", name: "Nudeln", quantity: 2, unitId: PACKUNG, quantityText: "2", unitName: "Packung" },
    ];
    for (let index = 0; index < beispiele.length; index++) {
      const example = beispiele[index];
      eingeben(example.raw);
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent("shopping:quantityRecognition.hint");
      expect(status).toHaveTextContent(`name=${example.name}`);
      expect(status).toHaveTextContent(`quantity=${example.quantityText}`);
      expect(status).toHaveTextContent(`unit=${example.unitName}`);
      expect(nameFeld()).toHaveValue(example.raw);
      expect(mutationen()).toHaveLength(index);
      fireEvent.click(addButton());
      await gespeichert(index + 1, example);
    }
    expect(aufrufe.filter(call => call.path === "units.seedDefaults")).toHaveLength(0);
  });

  it("erkennt normale Artikelnamen und Modellzahlen nicht und verändert keinen Payload", async () => {
    montieren(); await bereit();
    const namen = ["Milch", "3D Druckerfilament", "70-mm Schrauben"];
    for (let index = 0; index < namen.length; index++) {
      const name = namen[index];
      eingeben(name);
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      fireEvent.click(addButton());
      await gespeichert(index + 1, { name, quantity: null, unitId: null });
    }
  });

  it("speichert identische manuelle Menge und Einheit ohne Konfliktdialog", async () => {
    montieren(); await bereit();
    eingeben("1,5 kg Kartoffeln");
    await manuell(1.5, "Kilogramm (kg)");
    fireEvent.click(addButton());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await gespeichert(1, { name: "Kartoffeln", quantity: 1.5, unitId: KG });
  });

  it("öffnet vor jeder Mutation den Mengen-Konflikt und erlaubt alle Optionen sowie Inline-Korrekturen", async () => {
    montieren(); await bereit();
    eingeben("2 kg Mehl"); await manuell(5, "Kilogramm (kg)");
    fireEvent.click(addButton());
    expect(dialog()).toBeInTheDocument();
    expect(mutationen()).toHaveLength(0);
    expect(auswahl("detected")).toHaveAttribute("aria-pressed", "true");
    expect(auswahl("detected")).toHaveTextContent("2 kg · Mehl");
    expect(auswahl("entered")).toHaveTextContent("5 kg · Mehl");
    expect(auswahl("original")).toHaveTextContent("5 kg · 2 kg Mehl");
    fireEvent.click(auswahl("entered"));
    expect(dialogFeld("name")).toHaveValue("Mehl");
    expect(dialogFeld("quantity")).toHaveValue("5");
    fireEvent.click(auswahl("original"));
    expect(dialogFeld("name")).toHaveValue("2 kg Mehl");
    fireEvent.click(auswahl("detected"));
    expect(dialogFeld("quantity")).toHaveValue("2");
    fireEvent.change(dialogFeld("name"), { target: { value: "Fiktiver flüssiger Ersatz" } });
    fireEvent.change(dialogFeld("quantity"), { target: { value: "1,25" } });
    await waehleEinheit(dialogFeld("unit"), "Liter (l)");
    expect(mutationen()).toHaveLength(0);
    fireEvent.click(bestaetigen());
    await gespeichert(1, { name: "Fiktiver flüssiger Ersatz", quantity: 1.25, unitId: LITER });
  });
});

it("behandelt einen reinen Einheitenkonflikt und übernimmt auf Wunsch die manuell eingegebene Einheit", async () => {
  montieren(); await bereit();
  eingeben("2 kg Mehl"); await manuell(2, "Liter (l)");
  fireEvent.click(addButton());
  expect(mutationen()).toHaveLength(0);
  expect(auswahl("detected")).toHaveTextContent("2 kg · Mehl");
  expect(auswahl("entered")).toHaveTextContent("2 l · Mehl");
  fireEvent.click(auswahl("entered"));
  fireEvent.click(bestaetigen());
  await gespeichert(1, { name: "Mehl", quantity: 2, unitId: LITER });
});

it("bewahrt beim Abbrechen ursprünglichen Namen, manuelle Menge/Einheit und Details", async () => {
  montieren(); await bereit();
  eingeben("2 kg Mehl", "Diese fiktiven Details bleiben unverändert");
  await manuell(5, "Liter (l)");
  fireEvent.click(addButton());
  fireEvent.change(dialogFeld("name"), { target: { value: "Nicht übernehmen" } });
  fireEvent.change(dialogFeld("quantity"), { target: { value: "8,75" } });
  fireEvent.click(within(dialog()).getByRole("button", { name: "shopping:quantityRecognition.cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(nameFeld()).toHaveValue("2 kg Mehl");
  expect(detailsFeld()).toHaveValue("Diese fiktiven Details bleiben unverändert");
  const field = mengenFeld();
  expect(field).toHaveValue(5);
  expect(within(field.parentElement!).getByRole("combobox")).toHaveTextContent("Liter (l)");
  expect(mutationen()).toHaveLength(0);
});

it("erhält bei Speicherfehlern Dialog, Inline-Entwurf und Details und speichert beim Retry denselben Payload", async () => {
  speichernFehler = true;
  montieren(); await bereit();
  eingeben("2 kg Mehl", "Details müssen auch nach einem Fehler bleiben"); await manuell(5);
  fireEvent.click(addButton());
  fireEvent.change(dialogFeld("name"), { target: { value: "Fiktiver Retry-Entwurf" } });
  fireEvent.change(dialogFeld("quantity"), { target: { value: "3,75" } });
  await waehleEinheit(dialogFeld("unit"), "Packung (Pkg.)");
  fireEvent.click(bestaetigen());
  await waitFor(() => expect(toastError).toHaveBeenCalledWith("shopping:messages.addError"));
  expect(mutationen()).toHaveLength(1);
  const ersterPayload = mutationen()[0].input;
  expect(dialogFeld("name")).toHaveValue("Fiktiver Retry-Entwurf");
  expect(dialogFeld("quantity")).toHaveValue("3,75");
  expect(dialogFeld("unit")).toHaveTextContent("Packung (Pkg.)");
  expect(nameFeld()).toHaveValue("2 kg Mehl");
  expect(detailsFeld()).toHaveValue("Details müssen auch nach einem Fehler bleiben");
  expect(bestaetigen()).toBeEnabled();
  expect(toastSuccess).not.toHaveBeenCalled();
  speichernFehler = false;
  fireEvent.click(bestaetigen());
  await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
  expect(mutationen()).toHaveLength(2);
  expect(mutationen()[1].input).toEqual(ersterPayload);
  expect(ersterPayload).toEqual(expect.objectContaining({ name: "Fiktiver Retry-Entwurf", quantity: 3.75, unitId: PACKUNG, details: "Details müssen auch nach einem Fehler bleiben" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(nameFeld()).toHaveValue("");
});

it.each([false, true])("sendet bei Doppelklick trotz anhaltender Antwort genau eine Mutation (Dialog=%s)", async mitDialog => {
  speichernAnhalten = true;
  montieren(); await bereit(); eingeben("2 Liter Milch");
  if (mitDialog) { await manuell(7); fireEvent.click(addButton()); expect(mutationen()).toHaveLength(0); }
  const button = mitDialog ? bestaetigen() : addButton();
  act(() => { button.click(); button.click(); });
  await waitFor(() => expect(wartendeSpeicherungen).toHaveLength(1));
  await waitFor(() => expect(button).toBeDisabled());
  fireEvent.click(button);
  await act(async () => { await Promise.resolve(); });
  expect(mutationen()).toHaveLength(1);
  expect(toastSuccess).not.toHaveBeenCalled();
  if (mitDialog) expect(dialogFeld("quantity")).toBeDisabled();
  await act(async () => { wartendeSpeicherungen.shift()!(); });
  await gespeichert(1, { name: "Milch", quantity: 2, unitId: LITER });
});

it("wartet auf units.list statt eine erkannte Einheit als null zu speichern und verwendet danach die echte ID", async () => {
  einheitenAnhalten = true;
  montieren(); await screen.findByText("Fiktiver Bestandsartikel");
  await waitFor(() => expect(wartendeEinheiten).toHaveLength(1));
  eingeben("2 kg Mehl");
  expect(screen.getByRole("status")).toHaveTextContent("shopping:quantityRecognition.checkingUnits");
  expect(addButton()).toBeDisabled();
  fireEvent.submit(nameFeld().closest("form")!);
  expect(mutationen()).toHaveLength(0);
  expect(aufrufe.filter(call => call.path === "units.seedDefaults")).toHaveLength(0);
  await act(async () => { wartendeEinheiten.shift()!(); });
  await waitFor(() => expect(addButton()).toBeEnabled());
  expect(screen.getByRole("status")).toHaveTextContent("unit=Kilogramm");
  fireEvent.click(addButton());
  await gespeichert(1, { name: "Mehl", quantity: 2, unitId: KG });
});

it("zeigt units.list-Fehler, blockiert das Speichern und erlaubt einen echten Query-Retry", async () => {
  einheitenFehler = true;
  montieren(); await bereit(); eingeben("2 Packungen Nudeln");
  expect(await screen.findByRole("alert")).toHaveTextContent("shopping:quantityRecognition.unitsError");
  fireEvent.click(addButton());
  expect(toastError).toHaveBeenCalledWith("shopping:quantityRecognition.unitsError");
  expect(mutationen()).toHaveLength(0);
  expect(nameFeld()).toHaveValue("2 Packungen Nudeln");
  einheitenFehler = false; einheitenAnhalten = true;
  fireEvent.click(screen.getByRole("button", { name: "shopping:actions.retryLoad" }));
  await waitFor(() => expect(wartendeEinheiten).toHaveLength(1));
  expect(addButton()).toBeDisabled();
  expect(mutationen()).toHaveLength(0);
  await act(async () => { wartendeEinheiten.shift()!(); });
  await waitFor(() => expect(addButton()).toBeEnabled());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(aufrufe.filter(call => call.path === "units.list")).toHaveLength(2);
  fireEvent.click(addButton());
  await gespeichert(1, { name: "Nudeln", quantity: 2, unitId: PACKUNG });
});

it("warnt bei bekannter, im Haushalt fehlender Einheit und sperrt die Bestätigung bis zur expliziten Auswahl", async () => {
  einheiten = einheiten.filter(unit => unit.id !== KG);
  montieren(); await bereit(); eingeben("2 kg Mehl"); fireEvent.click(addButton());
  expect(within(dialog()).getByRole("alert")).toHaveTextContent("shopping:quantityRecognition.missingUnit unit=kg");
  expect(bestaetigen()).toBeDisabled();
  expect(mutationen()).toHaveLength(0);
  fireEvent.click(auswahl("entered"));
  fireEvent.change(dialogFeld("quantity"), { target: { value: "4,5" } });
  expect(bestaetigen()).toBeDisabled();
  await waehleEinheit(dialogFeld("unit"), "Liter (l)");
  expect(bestaetigen()).toBeEnabled();
  fireEvent.click(bestaetigen());
  await gespeichert(1, { name: "Mehl", quantity: 4.5, unitId: LITER });
});

it("entsperrt fehlende Einheiten über Original und bewahrt sämtliche Zahlen im Originalnamen und in manuellen Werten", async () => {
  einheiten = einheiten.filter(unit => unit.id !== STUECK);
  montieren(); await bereit();
  eingeben("40, 70 Millimeter Oblaten", "Originaldetails inklusive 12 und 34");
  await manuell(7.5, "Packung (Pkg.)"); fireEvent.click(addButton());
  expect(within(dialog()).getByRole("alert")).toHaveTextContent("shopping:quantityRecognition.missingUnit unit=Stück");
  expect(bestaetigen()).toBeDisabled();
  expect(dialogFeld("name")).toHaveValue("70 Millimeter Oblaten");
  expect(dialogFeld("quantity")).toHaveValue("40");
  fireEvent.change(dialogFeld("name"), { target: { value: "Diesen Entwurf verwerfen" } });
  fireEvent.change(dialogFeld("quantity"), { target: { value: "1,25" } });
  fireEvent.click(auswahl("original"));
  expect(dialogFeld("name")).toHaveValue("40, 70 Millimeter Oblaten");
  expect(dialogFeld("quantity")).toHaveValue("7.5");
  expect(dialogFeld("unit")).toHaveTextContent("Packung (Pkg.)");
  expect(bestaetigen()).toBeEnabled();
  expect(mutationen()).toHaveLength(0);
  fireEvent.click(bestaetigen());
  await gespeichert(1, { name: "40, 70 Millimeter Oblaten", quantity: 7.5, unitId: PACKUNG, details: "Originaldetails inklusive 12 und 34" });
});

it("montiert bei der nächsten Erstellung einen frischen Dialog ohne alte Inline-Werte oder Details", async () => {
  montieren(); await bereit();
  eingeben("2 kg Mehl", "Alte Details"); await manuell(5); fireEvent.click(addButton());
  fireEvent.change(dialogFeld("name"), { target: { value: "Alter Inline-Entwurf" } });
  fireEvent.change(dialogFeld("quantity"), { target: { value: "8,25" } });
  await waehleEinheit(dialogFeld("unit"), "Liter (l)");
  fireEvent.click(bestaetigen());
  await gespeichert(1, { name: "Alter Inline-Entwurf", quantity: 8.25, unitId: LITER, details: "Alte Details" });
  fireEvent.change(nameFeld(), { target: { value: "3 Packungen Nudeln" } });
  expect(detailsFeld()).toHaveValue("");
  expect(mengenFeld()).toHaveValue(null);
  fireEvent.change(detailsFeld(), { target: { value: "Neue Details" } });
  await manuell(4, "Liter (l)"); fireEvent.click(addButton());
  expect(dialogFeld("name")).toHaveValue("Nudeln");
  expect(dialogFeld("quantity")).toHaveValue("3");
  expect(dialogFeld("unit")).toHaveTextContent("Packung (Pkg.)");
  expect(auswahl("detected")).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(bestaetigen());
  await gespeichert(2, { name: "Nudeln", quantity: 3, unitId: PACKUNG, details: "Neue Details" });
});
