// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rotateAround } from "@/components/GardenBedCanvas";
import Garden from "./Garden";

const queryOptions = vi.fn();
const mutationOptions: Record<string, any> = {};
const betaState = { enabled: true, loading: false, generation: 1, userId: 1, householdId: 12, memberId: 3 };
vi.mock("@/hooks/useBetaAccess", () => ({ useBetaAccess: () => ({ ...betaState, blocked: !betaState.enabled, isCurrent: (snapshot: any) => betaState.enabled && snapshot.generation === betaState.generation && snapshot.userId === betaState.userId && snapshot.householdId === betaState.householdId && snapshot.memberId === betaState.memberId }) }));

const seedStarterPlants = vi.fn();
const updateBed = vi.fn();
const updatePlanting = vi.fn();
const updatePlantingIdentity = vi.fn();
const addPlanting = vi.fn();
const updatePlant = vi.fn();
const deletePlanting = vi.fn();
const upsertCompanionRule = vi.fn();
const uploadPlantPhoto = vi.fn();
const removePlantPhoto = vi.fn();
const deleteCompanionRule = vi.fn();
const syncReferenceCompanionRules = vi.fn();
const sonnerToast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
const testState = { beds: [] as Array<Record<string, unknown>>, seasonActions: [] as Array<Record<string, unknown>>, plants: [] as Array<Record<string, unknown>>, profile: null as Record<string, unknown> | null, childPlants: [] as Array<Record<string, unknown>>, companionRules: [] as Array<Record<string, unknown>>, plan: { plantings: [] as Array<Record<string, unknown>>, hints: [] as Array<Record<string, unknown>> } };

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "de" } }) }));
vi.mock("@/hooks/useCompatAuth", () => ({ useCompatAuth: () => ({ household: { householdId: 12 }, member: { memberId: 3 } }) }));
vi.mock("@/components/AppLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/PageHeader", () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock("sonner", () => ({ toast: sonnerToast }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({ garden: { listPlants: { invalidate: vi.fn() }, overview: { invalidate: vi.fn() }, bedPlan: { invalidate: vi.fn() }, getPlantProfile: { invalidate: vi.fn() } } }),
    garden: {
      overview: { useQuery: (_input: any, options: any) => (queryOptions("overview", options), { data: { beds: testState.beds, careTasks: [] }, isLoading: false }) },
      listPlants: { useQuery: (_input: any, options: any) => (queryOptions("listPlants", options), { data: testState.plants }) },
      getPlantProfile: { useQuery: (_input: any, options: any) => (queryOptions("getPlantProfile", options), { data: { plant: testState.profile, childPlants: testState.childPlants, companionRules: testState.companionRules }, isLoading: false }) },
      bedPlan: { useQuery: (_input: any, options: any) => (queryOptions("bedPlan", options), { data: testState.plan }) },
      seasonalPlan: { useQuery: (_input: any, options: any) => (queryOptions("seasonalPlan", options), { data: { month: 4, actions: testState.seasonActions } }) },
      seedStarterPlants: { useMutation: () => ({ mutate: seedStarterPlants, isPending: false }) },
      syncReferenceCompanionRules: { useMutation: () => ({ mutate: syncReferenceCompanionRules, isPending: false }) },
      createBed: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      updateBed: { useMutation: () => ({ mutate: updateBed, isPending: false }) },
      createPlant: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      updatePlant: { useMutation: () => ({ mutate: updatePlant, isPending: false }) },
      uploadPlantPhoto: { useMutation: () => ({ mutate: uploadPlantPhoto, isPending: false }) },
      removePlantPhoto: { useMutation: () => ({ mutate: removePlantPhoto, isPending: false }) },
      upsertCompanionRule: { useMutation: () => ({ mutate: upsertCompanionRule, isPending: false }) },
      deleteCompanionRule: { useMutation: () => ({ mutate: deleteCompanionRule, isPending: false }) },
      addPlanting: { useMutation: () => ({ mutate: addPlanting, isPending: false }) },
      updatePlanting: { useMutation: (options: any) => (mutationOptions.updatePlanting = options, { mutate: updatePlanting, isPending: false }) },
      updatePlantingIdentity: { useMutation: () => ({ mutate: updatePlantingIdentity, isPending: false }) },
      deletePlanting: { useMutation: () => ({ mutate: deletePlanting, isPending: false }) },
      addCareTask: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      completeCareTask: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
    },
  },
}));

const gardenBeds = [
  { id: 1, name: "Bodenbeet", bedType: "ground", sunExposure: "full_sun", locationDescription: "Süd", soilDescription: null, permacultureNotes: null, lengthCm: 200, widthCm: 100, heightCm: null, plantingCount: 1, isArchived: false },
  { id: 2, name: "Hochbeet Süd", bedType: "raised", sunExposure: "partial_sun", locationDescription: "Terrasse", soilDescription: "Kompost", permacultureNotes: "Mulch verwenden", lengthCm: 120, widthCm: 80, heightCm: 75, plantingCount: 2, isArchived: false },
];
const openEncyclopediaTab = () => fireEvent.mouseDown(screen.getByRole("tab", { name: "garden:encyclopedia.title" }), { button: 0 });

describe("Beetverwaltung", () => {
  beforeEach(() => { queryOptions.mockClear(); for (const key of Object.keys(mutationOptions)) delete mutationOptions[key]; Object.assign(betaState, { enabled: true, loading: false, generation: 1, userId: 1, householdId: 12, memberId: 3 }); seedStarterPlants.mockReset(); syncReferenceCompanionRules.mockReset(); updateBed.mockReset(); updatePlanting.mockReset(); updatePlantingIdentity.mockReset(); addPlanting.mockReset(); updatePlant.mockReset(); deletePlanting.mockReset(); upsertCompanionRule.mockReset(); uploadPlantPhoto.mockReset(); removePlantPhoto.mockReset(); deleteCompanionRule.mockReset(); sonnerToast.mockReset(); sonnerToast.success.mockReset(); sonnerToast.error.mockReset(); testState.beds = []; testState.seasonActions = []; testState.plants = []; testState.profile = null; testState.childPlants = []; testState.companionRules = []; testState.plan = { plantings: [], hints: [] }; });
  afterEach(() => cleanup());

  it("zeigt den einladenden Leerzustand für ein neues Beet", () => {
    render(<Garden />);
    expect(screen.getByText("garden:empty.title")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "garden:title" })).toBeInTheDocument();
  });

  it("rüstet Quellenregeln für vorhandene Pflanzen beim Öffnen der Enzyklopädie nach", () => {
    testState.plants = [{ id: 1, name: "Tomate", plantType: "vegetable" }];
    render(<Garden />);
    openEncyclopediaTab();
    expect(syncReferenceCompanionRules).toHaveBeenCalledWith({ householdId: 12, memberId: 3 }, expect.any(Object));
  });

  it("legt Starterpflanzen auf Wunsch für den Haushalt an", () => {
    render(<Garden />);
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.seedStarter" }));
    expect(seedStarterPlants).toHaveBeenCalledWith({ householdId: 12, memberId: 3 });
  });

  it("öffnet den Dialog zum Anlegen eines Beets", () => {
    render(<Garden />);
    fireEvent.click(screen.getAllByRole("button", { name: "garden:actions.newBed" })[0]!);
    expect(screen.getByText("garden:dialogs.bed.title")).toBeInTheDocument();
  });

  it("hält den Hochbeetdialog innerhalb der Ansicht scrollbar", () => {
    render(<Garden />);
    fireEvent.click(screen.getAllByRole("button", { name: "garden:actions.newBed" })[0]!);
    expect(screen.getByRole("dialog")).toHaveClass("max-h-[calc(100dvh-2rem)]", "overflow-y-auto");
  });

  it("filtert Beete nach Typ und zeigt saisonale Hinweise", () => {
    testState.beds = gardenBeds;
    testState.seasonActions = [{ plantId: 7, plantName: "Möhre", type: "sow", note: "Gleichmäßig feucht halten" }];
    render(<Garden />);
    openEncyclopediaTab();
    expect(screen.getByText("Möhre")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "garden:beds.title" }), { button: 0 });
    fireEvent.click(screen.getAllByRole("combobox")[0]!);
    fireEvent.click(screen.getByRole("option", { name: "garden:types.raised" }));
    expect(screen.queryByText("Bodenbeet")).not.toBeInTheDocument();
    expect(screen.getByText("Hochbeet Süd")).toBeInTheDocument();
  });

  it("öffnet die Bearbeitung eines bestehenden Beets und übergibt die Änderung", () => {
    testState.beds = gardenBeds;
    render(<Garden />);
    fireEvent.click(screen.getByText("Hochbeet Süd"));
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.editBed" }));
    expect(screen.getByText("garden:dialogs.bed.editTitle")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "common:actions.save" }));
    expect(updateBed).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, bedId: 2, name: "Hochbeet Süd" }));
  });

  it("öffnet für das ausgewählte Beet einen Dialog für saisonale Pflegeaufgaben", () => {
    testState.beds = gardenBeds;
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "garden:care.add" }));
    expect(screen.getByText("garden:care.dialogTitle")).toBeInTheDocument();
  });

  it("öffnet einen reduzierten Pflanzdialog ohne Anzahl, Mindestfläche und geplantes Datum", () => {
    testState.beds = gardenBeds;
    testState.plants = [{ id: 9, name: "Karotte" }];
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.addPlanting" }));
    expect(screen.queryByText("garden:form.positionX")).not.toBeInTheDocument();
    expect(screen.queryByText("garden:form.positionY")).not.toBeInTheDocument();
    expect(screen.queryByText("garden:form.quantity")).not.toBeInTheDocument();
    expect(screen.queryByText("garden:form.plannedDate")).not.toBeInTheDocument();
    expect(screen.queryByText(/garden:plan.minimumArea/)).not.toBeInTheDocument();
    expect(screen.getByText("garden:form.firstHarvestDays")).toBeInTheDocument();
    expect(screen.getByText("garden:form.lastHarvestDays")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("dialog")).getAllByRole("combobox")[0]!);
    fireEvent.click(screen.getByRole("option", { name: "Karotte" }));
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.addPlanting" }));
    expect(addPlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, bedId: 1, plantId: 9, positionX: 0, positionY: 0 }));
    expect(addPlanting.mock.calls.at(-1)?.[0]).not.toHaveProperty("quantity");
    expect(addPlanting.mock.calls.at(-1)?.[0]).not.toHaveProperty("minimumAreaCm2");
    expect(addPlanting.mock.calls.at(-1)?.[0]).not.toHaveProperty("plannedFor");
  });

  it("verschiebt eine neu angelegte geplante Bepflanzung ohne gespeicherte Position direkt im Plan", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 96, plantName: "Neu angelegt", plantType: "vegetable", quantity: 1, positionX: null, positionY: null, footprintKind: "plant", footprintWidthCm: null, footprintHeightCm: null, minimumAreaCm2: 900, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Neu angelegt" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    Object.assign(tile.parentElement!, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }) });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 5, clientY: 5 });
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 45, clientY: 25 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 45, clientY: 25 });
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 96, positionX: 40, positionY: 20 }));
  });

  it("zeigt förderliche Mischkulturhinweise im ausgewählten Beet", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [], hints: [{ id: 4, relation: "beneficial", sourceName: "Zwiebel", note: "Unterstützt die Nachbarpflanze" }] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    expect(screen.getByText("Zwiebel")).toBeInTheDocument();
    expect(screen.getByText("garden:companion.beneficial")).toHaveClass("bg-emerald-600");
  });

  it("kennzeichnet konkurrierende Mischkulturhinweise im ausgewählten Beet rot", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [], hints: [{ id: 5, relation: "avoid", sourceName: "Kartoffel", note: "Nicht unmittelbar zusammen pflanzen" }] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    expect(screen.getByText("garden:companion.avoid")).toHaveClass("bg-rose-600");
  });

  it("zeigt im Analysemodus graue Pflanzen mit Plus-/Minus-Symbolen und färbt Beziehungen zur Auswahl", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [
      { id: 71, gardenPlantId: 11, plantName: "Möhre", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 10, footprintKind: "plant", footprintWidthCm: 20, footprintHeightCm: 20, minimumAreaCm2: 400, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null },
      { id: 72, gardenPlantId: 12, plantName: "Zwiebel", plantType: "vegetable", quantity: 1, positionX: 35, positionY: 10, footprintKind: "plant", footprintWidthCm: 20, footprintHeightCm: 20, minimumAreaCm2: 400, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null },
      { id: 73, gardenPlantId: 13, plantName: "Bohne", plantType: "vegetable", quantity: 1, positionX: 60, positionY: 10, footprintKind: "plant", footprintWidthCm: 20, footprintHeightCm: 20, minimumAreaCm2: 400, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null },
    ], hints: [
      { id: 81, sourcePlantId: 11, targetPlantId: 12, sourceName: "Möhre", targetName: "Zwiebel", relation: "beneficial", note: "Gute Nachbarn" },
      { id: 82, sourcePlantId: 12, targetPlantId: 13, sourceName: "Zwiebel", targetName: "Bohne", relation: "avoid", note: "Besser trennen" },
    ] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "garden:plan.analysisMode" }));
    expect(screen.getByTestId("garden-bed-canvas")).toHaveClass("bg-sky-100");
    const carrot = screen.getByRole("button", { name: "Möhre" });
    const onion = screen.getByRole("button", { name: "Zwiebel" });
    const bean = screen.getByRole("button", { name: "Bohne" });
    expect(carrot).toHaveClass("bg-slate-300/90");
    expect(onion).toHaveClass("bg-slate-300/90");
    expect(bean).toHaveClass("bg-slate-300/90");
    const carrotMarker = screen.getByTestId("companion-marker-71");
    expect(carrotMarker).not.toHaveClass("absolute");
    expect(carrotMarker.compareDocumentPosition(within(carrot).getByText("Möhre")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText("garden:companion.beneficial Möhre")).toHaveTextContent("+");
    expect(screen.getByLabelText("garden:companion.avoid Bohne")).toHaveTextContent("−");
    Object.assign(onion, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(onion, { pointerId: 1, clientX: 40, clientY: 15 });
    fireEvent.pointerUp(onion, { pointerId: 1, clientX: 40, clientY: 15 });
    expect(onion).toHaveClass("bg-slate-300/90");
    expect(carrot).toHaveClass("bg-emerald-300/90");
    expect(bean).toHaveClass("bg-rose-300/90");
  });

  it("zeigt in der Auswahlkarte negative und positive Beziehungen mit Abstand und ausklappbaren Resten", () => {
    testState.beds = gardenBeds;
    const source = { id: 101, gardenPlantId: 11, plantName: "Möhre", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 10, footprintKind: "plant", footprintWidthCm: 20, footprintHeightCm: 20, minimumAreaCm2: 400, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null };
    const adverse = Array.from({ length: 4 }, (_, index) => ({ id: 102 + index, gardenPlantId: 12 + index, plantName: "Petersilie", displayName: `Konkurrenz ${index + 1}`, plantType: "vegetable", quantity: 1, positionX: 40 + index * 20, positionY: 10, footprintKind: index === 0 ? "area" as const : "plant" as const, footprintWidthCm: 20, footprintHeightCm: 20, minimumAreaCm2: 400, status: "planned" as const, firstHarvestAt: null, expectedHarvestAt: null, notes: null }));
    const beneficial = Array.from({ length: 4 }, (_, index) => ({ id: 106 + index, gardenPlantId: 16 + index, plantName: "Zwiebel", displayName: `Synergie ${index + 1}`, plantType: "vegetable", quantity: 1, positionX: 40 + index * 20, positionY: 50, footprintKind: "plant" as const, footprintWidthCm: 20, footprintHeightCm: 20, minimumAreaCm2: 400, status: "planned" as const, firstHarvestAt: null, expectedHarvestAt: null, notes: null }));
    testState.plan = { plantings: [source, ...adverse, ...beneficial], hints: [
      ...adverse.map((planting, index) => ({ id: 91 + index, sourcePlantId: 11, targetPlantId: planting.gardenPlantId, sourceName: "Möhre", targetName: planting.plantName, relation: "avoid" as const, note: "Abstand halten" })),
      ...beneficial.map((planting, index) => ({ id: 95 + index, sourcePlantId: 11, targetPlantId: planting.gardenPlantId, sourceName: "Möhre", targetName: planting.plantName, relation: "beneficial" as const, note: "Gute Nachbarn" })),
    ] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Möhre" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    Object.assign(tile.parentElement!, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }) });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(screen.getByText("garden:companion.avoid (4)")).toBeInTheDocument();
    expect(screen.getByText("garden:companion.beneficial (4)")).toBeInTheDocument();
    const card = screen.getByTestId("compact-planting-card");
    expect(within(card).getByText("Möhre").compareDocumentPosition(within(card).getByText("garden:companion.avoid (4)")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("negative-effect-101-102")).toHaveTextContent("Konkurrenz 1");
    expect(screen.getByTestId("negative-effect-101-102")).toHaveTextContent("20 cm");
    const [negativeMore, positiveMore] = screen.getAllByText("+1");
    expect(negativeMore?.closest("details")).not.toHaveAttribute("open");
    expect(positiveMore?.closest("details")).not.toHaveAttribute("open");
    fireEvent.click(negativeMore!);
    fireEvent.click(positiveMore!);
    expect(negativeMore?.closest("details")).toHaveAttribute("open");
    expect(positiveMore?.closest("details")).toHaveAttribute("open");
    expect(screen.getByTestId("negative-effect-101-105")).toBeInTheDocument();
    expect(screen.getByTestId("positive-effect-101-109")).toBeInTheDocument();
  });

  it("übermittelt die Archivierung eines bestehenden Beets", () => {
    testState.beds = gardenBeds;
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.archiveBed" }));
    expect(updateBed).toHaveBeenCalledWith({ householdId: 12, memberId: 3, bedId: 1, isArchived: true });
  });

  it("filtert die Übersicht nach archivierten Beeten", () => {
    testState.beds = [...gardenBeds, { ...gardenBeds[0]!, id: 3, name: "Altes Beet", isArchived: true }];
    render(<Garden />);
    fireEvent.click(screen.getAllByRole("combobox")[2]!);
    fireEvent.click(screen.getByRole("option", { name: "garden:filters.archived" }));
    expect(screen.getByText("Altes Beet")).toBeInTheDocument();
    expect(screen.queryByText("Bodenbeet")).not.toBeInTheDocument();
  });

  it("zeigt monatliche Pflegeaktionen neben Aussaat und Ernte", () => {
    testState.seasonActions = [{ plantId: 7, plantName: "Tomate", type: "water", title: "Tomaten gleichmäßig gießen", note: "Bodennah gießen" }];
    render(<Garden />);
    openEncyclopediaTab();
    expect(screen.getByText("Tomate")).toBeInTheDocument();
    expect(screen.getByText("garden:careTypes.water")).toBeInTheDocument();
  });

  it("durchsucht Pflanzenprofile und zeigt die Mischkultur im Enzyklopädieprofil", () => {
    testState.plants = [{ id: 71, name: "Tomate", botanicalFamily: "Nachtschattengewächse", plantType: "vegetable", preferredSun: "full_sun", waterNeeds: "high", minimumAreaCm2: 3025, description: "Wärmeliebende Fruchtpflanze", sowingMonths: [3], plantingMonths: [5], harvestMonths: [7, 8], careNotes: null }];
    testState.profile = { ...testState.plants[0], maturityStartDays: 70, maturityEndDays: 120, soilRequirements: "Nährstoffreicher Boden" };
    testState.companionRules = [{ id: 6, relation: "beneficial", relatedPlantId: 72, relatedPlantName: "Basilikum", direction: "outgoing", note: "Vielfalt im Beet fördern." }];
    render(<Garden />);
    openEncyclopediaTab();
    fireEvent.change(screen.getByRole("textbox", { name: "garden:encyclopedia.search" }), { target: { value: "Tomate" } });
    fireEvent.click(screen.getByText("Tomate"));
    expect(screen.getByText("garden:encyclopedia.companions")).toBeInTheDocument();
    expect(screen.getByText("Basilikum")).toBeInTheDocument();
    expect(screen.getByText("garden:encyclopedia.maturity")).toBeInTheDocument();
  });

  it("zeigt Unterkategorien, Mindestfläche und die bearbeitbare Mischkultur im Pflanzenprofil", () => {
    testState.plants = [{ id: 71, name: "Tomate", plantType: "vegetable", minimumAreaCm2: null }, { id: 72, name: "Buschtomate", parentPlantId: 71, plantType: "vegetable", minimumAreaCm2: 2400 }];
    testState.profile = { ...testState.plants[0], minimumAreaCm2: null, maturityStartDays: null, maturityEndDays: null };
    testState.childPlants = [testState.plants[1]!];
    render(<Garden />);
    openEncyclopediaTab();
    fireEvent.click(screen.getByText("Tomate"));
    expect(screen.getAllByText("garden:encyclopedia.subcategories").length).toBeGreaterThan(0);
    expect(screen.getByText("garden:encyclopedia.categoryVaries")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "garden:encyclopedia.addCompanion" })).toBeInTheDocument();
    expect(screen.getByText("garden:form.width × garden:form.length")).toBeInTheDocument();
  });

  it("übernimmt beim Anlegen einer Unterkategorie die Werte der gewählten Oberkategorie", () => {
    testState.plants = [{ id: 71, name: "Tomate", botanicalFamily: "Nachtschattengewächse", plantType: "vegetable", minimumAreaCm2: 3000, minimumWidthCm: 50, minimumLengthCm: 60, maturityStartDays: 70, maturityEndDays: 120, description: "Sonniger Standort", soilRequirements: "Locker und nährstoffreich", careNotes: "Regelmäßig gießen" }];
    render(<Garden />);
    openEncyclopediaTab();
    fireEvent.click(screen.getByRole("button", { name: "garden:encyclopedia.newProfile" }));
    const profileDialog = screen.getByRole("dialog");
    fireEvent.click(within(profileDialog).getAllByRole("combobox")[0]!);
    fireEvent.click(screen.getByRole("option", { name: "Tomate" }));
    expect(screen.getByDisplayValue("Nachtschattengewächse")).toBeInTheDocument();
    expect(screen.getByDisplayValue("50")).toBeInTheDocument();
    expect(screen.getByDisplayValue("60")).toBeInTheDocument();
    expect(screen.getByDisplayValue("70")).toBeInTheDocument();
    expect(screen.getByDisplayValue("120")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Sonniger Standort")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Locker und nährstoffreich")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Regelmäßig gießen")).toBeInTheDocument();
  });

  it("ersetzt und entfernt ein vorhandenes Pflanzenfoto im Enzyklopädieprofil", async () => {
    testState.plants = [{ id: 71, name: "Tomate", plantType: "vegetable", photoUrl: "/manus-storage/tomate-alt.jpg" }];
    testState.profile = testState.plants[0]!;
    render(<Garden />);
    openEncyclopediaTab();
    fireEvent.click(screen.getByText("Tomate"));
    const photoInput = screen.getByLabelText("garden:encyclopedia.addPhoto");
    fireEvent.change(photoInput, { target: { files: [new File(["bild"], "tomate-neu.png", { type: "image/png" })] } });
    await waitFor(() => expect(uploadPlantPhoto).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantId: 71, mimeType: "image/png" })));
    fireEvent.click(screen.getByRole("button", { name: "common:actions.delete" }));
    expect(removePlantPhoto).toHaveBeenCalledWith({ householdId: 12, memberId: 3, plantId: 71 });
  });

  it("legt einen Mischkultur-Eintrag an und entfernt einen vorhandenen Eintrag im Enzyklopädieprofil", () => {
    testState.plants = [{ id: 71, name: "Tomate", plantType: "vegetable" }, { id: 72, name: "Basilikum", plantType: "herb" }];
    testState.profile = testState.plants[0]!;
    testState.companionRules = [{ id: 6, relation: "beneficial", relatedPlantId: 72, relatedPlantName: "Basilikum", direction: "outgoing", note: "Guter Nachbar" }];
    render(<Garden />);
    openEncyclopediaTab();
    fireEvent.click(screen.getByText("Tomate"));
    const profileDialog = screen.getByRole("dialog");
    fireEvent.click(within(profileDialog).getAllByRole("combobox")[0]!);
    fireEvent.click(screen.getByRole("option", { name: "Basilikum" }));
    fireEvent.click(screen.getAllByRole("button", { name: "common:actions.save" }).at(-1)!);
    expect(upsertCompanionRule).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, sourcePlantId: 71, targetPlantId: 72, relation: "beneficial" }));
    fireEvent.click(within(profileDialog).getAllByText("Basilikum").at(-1)!);
    fireEvent.click(within(profileDialog).getAllByRole("combobox")[1]!);
    fireEvent.click(screen.getByRole("option", { name: "garden:companion.avoid" }));
    fireEvent.click(screen.getAllByRole("button", { name: "common:actions.save" }).at(-1)!);
    expect(upsertCompanionRule).toHaveBeenLastCalledWith(expect.objectContaining({ sourcePlantId: 71, targetPlantId: 72, relation: "avoid", note: "Guter Nachbar" }));
    fireEvent.click(screen.getByRole("button", { name: "common:actions.delete" }));
    expect(deleteCompanionRule).toHaveBeenCalledWith({ householdId: 12, memberId: 3, ruleId: 6 });
  });

  it("zeigt geplante Kräuterflächen transparent im visuellen Beetplan ohne Koordinatenfelder", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 31, plantName: "Basilikum", plantType: "herb", quantity: 1, positionX: 30, positionY: 40, footprintKind: "area", footprintWidthCm: 60, footprintHeightCm: 35, spacingCm: 20, status: "planned", firstHarvestAt: new Date("2026-06-10"), expectedHarvestAt: new Date("2026-08-10"), notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    expect(screen.getByRole("button", { name: "Basilikum" })).toHaveClass("opacity-45");
    expect(screen.queryByText("garden:plan.coordinates")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("30")).not.toBeInTheDocument();
  });

  it("übernimmt Erntetage beim Hinzufügen einer Bepflanzung ohne geplantes Datum", () => {
    testState.beds = gardenBeds;
    testState.plants = [{ id: 9, name: "Karotte" }];
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.addPlanting" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getAllByRole("combobox")[0]!);
    fireEvent.click(screen.getByRole("option", { name: "Karotte" }));
    fireEvent.change(screen.getByText("garden:form.firstHarvestDays").parentElement!.querySelector("input")!, { target: { value: "60" } });
    fireEvent.change(screen.getByText("garden:form.lastHarvestDays").parentElement!.querySelector("input")!, { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.addPlanting" }));
    expect(addPlanting).toHaveBeenCalledWith(expect.objectContaining({ plantId: 9, harvestStartDays: 60, harvestEndDays: 90 }));
  });

  it("legt einen Feldabschnitt mit Reihen- und Längsabstand an", () => {
    testState.beds = gardenBeds;
    testState.plants = [{ id: 9, name: "Karotte" }];
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.addPlanting" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getAllByRole("combobox")[0]!);
    fireEvent.click(screen.getByRole("option", { name: "Karotte" }));
    fireEvent.click(within(dialog).getAllByRole("combobox")[1]!);
    fireEvent.click(screen.getByRole("option", { name: "garden:form.fieldSection" }));
    fireEvent.change(screen.getByText("garden:form.rowSpacing").parentElement!.querySelector("input")!, { target: { value: "35" } });
    fireEvent.change(screen.getByText("garden:form.lengthSpacing").parentElement!.querySelector("input")!, { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "garden:actions.addPlanting" }));
    expect(addPlanting).toHaveBeenCalledWith(expect.objectContaining({ plantId: 9, footprintKind: "field", rowSpacingCm: 35, lengthSpacingCm: 15 }));
  });

  it("zeigt für eine kompakte geplante Pflanzenkachel nach dem ersten Klick Eckgriffe", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 51, plantName: "Thymian", plantType: "herb", quantity: 1, positionX: 30, positionY: 40, footprintKind: "area", footprintWidthCm: 10, footprintHeightCm: 10, spacingCm: 10, status: "planned", firstHarvestAt: new Date("2026-06-10"), expectedHarvestAt: new Date("2026-08-10"), notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Thymian" });
    expect(tile.querySelector("svg.lucide-sprout")).toBeInTheDocument();
    expect(tile.querySelector("svg.lucide-info")).not.toBeInTheDocument();
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    Object.assign(tile.parentElement!, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }) });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 35, clientY: 45 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 35, clientY: 45 });
    expect(screen.getByTestId("compact-planting-card")).toHaveTextContent("Thymian");
    const handles = screen.getAllByRole("button", { name: "garden:plan.resizeHandle Thymian" });
    expect(handles).toHaveLength(4);
    fireEvent.pointerDown(tile, { pointerId: 2, clientX: 35, clientY: 45 });
    expect(screen.getByTestId("compact-planting-card").className).toContain("opacity-35");
    fireEvent.pointerMove(tile, { pointerId: 2, clientX: 75, clientY: 55 });
    fireEvent.pointerUp(tile, { pointerId: 2, clientX: 75, clientY: 55 });
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 51, positionX: 70, positionY: 50 }));
    expect(screen.getByTestId("compact-planting-card").className).toContain("opacity-100");
    Object.assign(handles[3]!, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(handles[3]!, { pointerId: 3, clientX: 80, clientY: 50 });
    expect(screen.getByTestId("compact-planting-card").className).toContain("opacity-35");
    fireEvent.pointerMove(handles[3]!, { pointerId: 2, clientX: 150, clientY: 80 });
    fireEvent.pointerUp(handles[3]!, { pointerId: 3, clientX: 150, clientY: 80 });
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 51, positionX: 70, positionY: 50, footprintWidthCm: 80, footprintHeightCm: 30, footprintAreaCm2: 2400 }));
    fireEvent.pointerDown(tile, { pointerId: 4, clientX: 110, clientY: 70 });
    fireEvent.pointerMove(tile, { pointerId: 4, clientX: 120, clientY: 80 });
    fireEvent.pointerUp(tile, { pointerId: 4, clientX: 120, clientY: 80 });
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 51, positionX: 80, positionY: 60 }));
  });

  it("verschiebt einen Feldabschnitt bis an die rechte Beetgrenze", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 96, plantName: "Möhre", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "field", footprintWidthCm: 60, footprintHeightCm: 30, rowSpacingCm: 20, lengthSpacingCm: 10, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Möhre" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    Object.assign(tile.parentElement!, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 100 }) });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 20, clientY: 30 });
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 295, clientY: 30 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 295, clientY: 30 });
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 96, positionX: 140, positionY: 20 }));
  });

  it.each([0, 45, 90])("ändert eine um %i° gedrehte Pflanzenkachel über ihren Eckgriff mit globaler Pointer-Bewegung", (rotationDegrees) => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 53, plantName: "Oregano", plantType: "herb", quantity: 1, positionX: 50, positionY: 25, footprintKind: "area", footprintWidthCm: 50, footprintHeightCm: 30, rotationDegrees, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Oregano" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    Object.assign(tile.parentElement!, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }) });
    const fixedBefore = rotateAround({ x: 50, y: 25 }, { x: 75, y: 40 }, rotationDegrees);
    const pointer = rotateAround({ x: fixedBefore.x + 60, y: fixedBefore.y + 35 }, fixedBefore, rotationDegrees);
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 60, clientY: 35 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 60, clientY: 35 });
    const handle = screen.getAllByRole("button", { name: "garden:plan.resizeHandle Oregano" })[3]!;
    fireEvent.pointerDown(handle, { pointerId: 2, clientX: 100, clientY: 55 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: pointer.x, clientY: pointer.y });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: pointer.x, clientY: pointer.y });
    expect(updatePlanting).toHaveBeenLastCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 53, positionX: expect.any(Number), positionY: expect.any(Number), footprintWidthCm: expect.any(Number), footprintHeightCm: expect.any(Number) }));
    const update = updatePlanting.mock.calls.at(-1)?.[0] as { positionX: number; positionY: number; footprintWidthCm: number; footprintHeightCm: number };
    expect(update.positionX).toBeGreaterThanOrEqual(0);
    expect(update.positionY).toBeGreaterThanOrEqual(0);
    expect(update.footprintWidthCm).toBeGreaterThanOrEqual(12);
    expect(update.footprintHeightCm).toBeGreaterThanOrEqual(12);
    const opposite = (shape: { x: number; y: number; width: number; height: number }) => rotateAround({ x: shape.x, y: shape.y }, { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 }, rotationDegrees);
    const before = opposite({ x: 50, y: 25, width: 50, height: 30 });
    const after = opposite({ x: update.positionX, y: update.positionY, width: update.footprintWidthCm, height: update.footprintHeightCm });
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(0.51);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(0.51);
    const dragged = rotateAround({ x: update.positionX + update.footprintWidthCm, y: update.positionY + update.footprintHeightCm }, { x: update.positionX + update.footprintWidthCm / 2, y: update.positionY + update.footprintHeightCm / 2 }, rotationDegrees);
    expect(Math.abs(dragged.x - pointer.x)).toBeLessThanOrEqual(0.51);
    expect(Math.abs(dragged.y - pointer.y)).toBeLessThanOrEqual(0.51);
  });

  it("zeigt die Auswahlkarte auch für große Pflanzen und beschriftet flache, ausreichend breite Kacheln", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [
      { id: 85, plantName: "Tomate", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 100, footprintHeightCm: 50, minimumAreaCm2: 5000, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null },
      { id: 86, plantName: "Kohlrabi", plantType: "vegetable", quantity: 1, positionX: 120, positionY: 20, footprintKind: "plant", footprintWidthCm: 50, footprintHeightCm: 10, minimumAreaCm2: 500, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null },
    ], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const largeTile = screen.getByRole("button", { name: "Tomate" });
    Object.assign(largeTile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(largeTile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.pointerUp(largeTile, { pointerId: 1, clientX: 15, clientY: 25 });
    expect(screen.getByTestId("compact-planting-card")).toHaveTextContent("Tomate");
    expect(screen.getByRole("button", { name: "Kohlrabi" })).toHaveTextContent("Kohlrabi");
    expect(screen.getByRole("button", { name: "Kohlrabi" }).querySelector("svg.lucide-sprout")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kohlrabi" })).toHaveTextContent("garden:plantTypes.vegetable");
  });

  it("übernimmt ganze Inline-Maße aus der Auswahlkarte und berechnet die Fläche direkt neu", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 91, plantName: "Salat", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 50, footprintHeightCm: 30, minimumAreaCm2: 1500, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Salat" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    const lengthInput = screen.getByLabelText("garden:form.length");
    fireEvent.change(lengthInput, { target: { value: "40" } });
    fireEvent.blur(lengthInput);
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 91, footprintWidthCm: 40, footprintHeightCm: 30, footprintAreaCm2: 1200 }));
    expect(screen.getByTestId("compact-planting-card")).toHaveTextContent("garden:plan.actualArea: 1200 cm²");
    expect(screen.getAllByText("garden:plan.actualArea: 1200 cm²")).toHaveLength(2);
  });

  it("bearbeitet Länge und Breite auch direkt auf einer geplanten Bepflanzungskarte", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 97, plantName: "Rucola", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "area", footprintWidthCm: 30, footprintHeightCm: 20, footprintAreaCm2: 600, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const cardLengthInput = screen.getByLabelText("garden:form.length Rucola");
    fireEvent.change(cardLengthInput, { target: { value: "45" } });
    fireEvent.blur(cardLengthInput);
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 97, footprintWidthCm: 45, footprintHeightCm: 20, footprintAreaCm2: 900 }));
    expect(screen.getAllByText("garden:plan.actualArea: 900 cm²")).toHaveLength(1);
  });

  it("konkretisiert historische Flächen ohne Seitenmaße erst bei direkter Inline-Anpassung", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 95, plantName: "Petersilie", plantType: "herb", quantity: 1, positionX: 10, positionY: 20, footprintKind: "area", footprintWidthCm: null, footprintHeightCm: null, minimumAreaCm2: 900, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Petersilie" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    const lengthInput = screen.getByLabelText("garden:form.length");
    expect(lengthInput).toHaveValue("30");
    fireEvent.change(lengthInput, { target: { value: "40" } });
    fireEvent.blur(lengthInput);
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 95, footprintWidthCm: 40, footprintHeightCm: 30, footprintAreaCm2: 1200 }));
  });

  it("hält die sichtbare obere linke Ecke bei Inline-Maßen einer gedrehten Kachel fest", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 94, plantName: "Mangold", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 90, footprintHeightCm: 30, minimumAreaCm2: 2700, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Mangold" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.click(document.querySelector("svg.lucide-rotate-cw")!.closest("button")!);
    const lengthInput = screen.getByLabelText("garden:form.length");
    fireEvent.change(lengthInput, { target: { value: "45" } });
    fireEvent.blur(lengthInput);
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ plantingId: 94, rotationDegrees: 45 }));
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ plantingId: 94, positionX: 17, positionY: 4, footprintWidthCm: 45, footprintHeightCm: 30, footprintAreaCm2: 1350 }));
  });

  it("zeigt Maße für gepflanzte Pflanzen in der Auswahlkarte nur lesbar an", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 92, plantName: "Kürbis", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 80, footprintHeightCm: 60, minimumAreaCm2: 4800, status: "planted", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Kürbis" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    const card = screen.getByTestId("compact-planting-card");
    expect(card).toHaveTextContent("80 cm × 60 cm =");
    expect(within(card).queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("setzt ungültige Inline-Maße zurück und meldet die Rücksetzung", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 93, plantName: "Dill", plantType: "herb", quantity: 1, positionX: 10, positionY: 20, footprintKind: "area", footprintWidthCm: 40, footprintHeightCm: 20, minimumAreaCm2: 800, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Dill" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    const lengthInput = screen.getByLabelText("garden:form.length");
    fireEvent.change(lengthInput, { target: { value: "12.5" } });
    fireEvent.blur(lengthInput);
    expect(lengthInput).toHaveValue("40");
    expect(sonnerToast).toHaveBeenCalledWith("garden:toasts.inputReset");
  });

  it("ändert im Bepflanzungsdialog die zugeordnete Pflanze und einen Anzeigenamen", () => {
    testState.beds = gardenBeds;
    testState.plants = [{ id: 81, name: "Tomate" }, { id: 82, name: "Paprika" }];
    testState.plan = { plantings: [{ id: 81, gardenPlantId: 81, displayName: null, plantName: "Tomate", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 50, footprintHeightCm: 50, minimumAreaCm2: 2500, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "common:actions.edit Tomate" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getAllByRole("combobox")[0]!);
    fireEvent.click(screen.getByRole("option", { name: "Paprika" }));
    fireEvent.change(within(dialog).getByLabelText("garden:form.displayName"), { target: { value: "Paprika links" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "common:actions.save" }));
    expect(updatePlantingIdentity).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, memberId: 3, plantingId: 81, plantId: 82, displayName: "Paprika links" }), expect.any(Object));
  });

  it("ändert Flächenart und Feldabstände direkt in der normalen Detailansicht", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 97, gardenPlantId: 81, displayName: null, plantName: "Möhre", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 50, footprintHeightCm: 50, minimumAreaCm2: 2500, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Möhre" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.click(within(screen.getByTestId("compact-planting-card")).getByRole("button", { name: "common:actions.details" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: "garden:form.fieldSection" }));
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ plantingId: 97, footprintKind: "field", rowSpacingCm: null, lengthSpacingCm: null }));
    const rowSpacing = within(dialog).getByLabelText("garden:form.rowSpacing");
    const lengthSpacing = within(dialog).getByLabelText("garden:form.lengthSpacing");
    fireEvent.change(rowSpacing, { target: { value: "35" } });
    fireEvent.blur(rowSpacing);
    fireEvent.change(lengthSpacing, { target: { value: "15" } });
    fireEvent.blur(lengthSpacing);
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ plantingId: 97, rowSpacingCm: 35 }));
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ plantingId: 97, lengthSpacingCm: 15 }));
  });

  it("zeigt einen individuellen Anzeigenamen in Kachel, Detaildialog und Bepflanzungs-Zusammenfassung", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 91, gardenPlantId: 81, displayName: "Tomate am Zaun", plantName: "Tomate am Zaun", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 80, footprintHeightCm: 50, minimumAreaCm2: 4000, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    expect(screen.getByRole("button", { name: "Tomate am Zaun" })).toBeInTheDocument();
    expect(screen.getAllByText("Tomate am Zaun").length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByRole("button", { name: "common:actions.edit Tomate am Zaun" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Tomate am Zaun");
  });

  it("zeigt auf einer ausreichend großen gepflanzten Kachel die Bearbeitung ohne Positionswerte", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 52, plantName: "Tomate", plantType: "vegetable", quantity: 2, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 100, footprintHeightCm: 40, spacingCm: 50, status: "planted", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getByRole("button", { name: "common:actions.edit Tomate" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("garden:plan.fixedPosition");
    expect(within(dialog).queryByDisplayValue("10")).not.toBeInTheDocument();
    expect(within(dialog).queryByDisplayValue("4000")).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("garden:form.firstHarvestDays")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("garden:form.lastHarvestDays").closest("label")).toHaveClass("sm:col-start-1");
    expect(within(dialog).getByLabelText("garden:form.plantedDate").closest("label")).toHaveClass("sm:col-start-2");
  });

  it("hält gepflanzte Pflanzen fest und löscht sie erst nach Bestätigung", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 71, plantName: "Kohl", plantType: "vegetable", quantity: 1, positionX: 15, positionY: 25, footprintKind: "plant", footprintWidthCm: 50, footprintHeightCm: 50, minimumAreaCm2: 2500, status: "planted", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Kohl" });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 80, clientY: 80 });
    expect(updatePlanting).not.toHaveBeenCalled();
    expect(within(screen.getByRole("dialog")).getAllByText("garden:plan.fixedPosition")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "common:actions.delete" }));
    expect(screen.getByText("garden:plan.confirmDeleteTitle")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "garden:plan.confirmDelete" }));
    expect(deletePlanting).toHaveBeenCalledWith({ householdId: 12, memberId: 3, plantingId: 71 });
  });

  it("markiert geplante Pflanzen direkt als gepflanzt", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 61, plantName: "Salat", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 90, footprintHeightCm: 30, spacingCm: 30, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getAllByRole("switch", { name: "garden:status.planned/garden:status.planted Salat" })[0]!);
    expect(updatePlanting).toHaveBeenCalledWith({ householdId: 12, memberId: 3, plantingId: 61, status: "planted", plantedAt: expect.any(Date) });
  });

  it("fordert beim Zurücksetzen einer gepflanzten Pflanze auf geplant eine Bestätigung", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 62, plantName: "Paprika", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 90, footprintHeightCm: 30, spacingCm: 30, status: "planted", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    fireEvent.click(screen.getAllByRole("switch", { name: "garden:status.planned/garden:status.planted Paprika" })[0]!);
    expect(screen.getByText("garden:plan.confirmRevertTitle")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "garden:plan.confirmRevert" }));
    expect(updatePlanting).toHaveBeenCalledWith({ householdId: 12, memberId: 3, plantingId: 62, status: "planned" });
  });

  it("dreht geplante Pflanzen in 45-Grad-Schritten und öffnet die vergrößerte Feldansicht", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [{ id: 63, plantName: "Ringelblume", plantType: "flower", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 90, footprintHeightCm: 30, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }, { id: 64, plantName: "Salat", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 90, footprintHeightCm: 30, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null }], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Ringelblume" });
    const overlappingTile = screen.getByRole("button", { name: "Salat" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 25 });
    expect(tile).toHaveStyle({ zIndex: "50" });
    expect(overlappingTile).toHaveStyle({ zIndex: "10" });
    const rotateButton = document.querySelector("svg.lucide-rotate-cw")!.closest("button")!;
    fireEvent.pointerDown(rotateButton, { pointerId: 2, clientX: 100, clientY: 50 });
    fireEvent.pointerUp(rotateButton, { pointerId: 2, clientX: 100, clientY: 50 });
    fireEvent.click(rotateButton);
    expect(updatePlanting).toHaveBeenCalledWith(expect.objectContaining({ plantingId: 63, rotationDegrees: 45 }));
    expect(screen.getByTestId("compact-planting-card")).toHaveTextContent("Ringelblume");
    fireEvent.click(screen.getByRole("button", { name: "garden:plan.canvasTitle" }));
    expect(document.querySelector(".fixed.inset-2")).toBeInTheDocument();
  });

  it("hält die Drehsteuerung außerhalb der Fläche und bietet kleine fixierte Pflanzen weiterhin zum Bearbeiten an", () => {
    testState.beds = gardenBeds;
    testState.plan = { plantings: [
      { id: 98, plantName: "Radieschen", plantType: "vegetable", quantity: 1, positionX: 10, positionY: 20, footprintKind: "plant", footprintWidthCm: 35, footprintHeightCm: 25, footprintAreaCm2: 875, status: "planned", firstHarvestAt: null, expectedHarvestAt: null, notes: null },
      { id: 99, plantName: "Schnittlauch", plantType: "herb", quantity: 1, positionX: 70, positionY: 20, footprintKind: "area", footprintWidthCm: 15, footprintHeightCm: 12, footprintAreaCm2: 180, status: "planted", firstHarvestAt: null, expectedHarvestAt: null, notes: null },
    ], hints: [] };
    render(<Garden />);
    fireEvent.click(screen.getByText("Bodenbeet"));
    const plannedTile = screen.getByRole("button", { name: "Radieschen" });
    fireEvent.click(plannedTile);
    const rotateButton = screen.getByRole("button", { name: "garden:plan.rotate45 45° Radieschen" });
    expect(rotateButton.className).not.toContain("-bottom-3");
    expect(screen.getByRole("button", { name: "common:actions.edit Radieschen" })).toBeInTheDocument();
    fireEvent.click(rotateButton);
    expect(rotateButton.style.transform).toContain("rotate(-45deg)");
    expect(screen.getByRole("button", { name: "common:actions.edit Schnittlauch" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "garden:plan.rotate45 45° Schnittlauch" })).not.toBeInTheDocument();
  });

  it.each(["off", "unknown", "loading", "error"])("direct route and hash are closed for %s without any Garden query", state => {
    betaState.enabled = false; betaState.loading = state === "loading";
    testState.beds = gardenBeds; window.location.hash = "#neues-beet";
    const view = render(<Garden />);
    expect(queryOptions).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Bodenbeet")).not.toBeInTheDocument(); expect(seedStarterPlants).not.toHaveBeenCalled();
    view.unmount(); window.location.hash = "#beet-1"; render(<Garden />);
    expect(queryOptions).not.toHaveBeenCalled(); window.location.hash = "";
  });
  it("passes enabled and abort-on-unmount to every mounted Garden query", () => {
    testState.beds = gardenBeds; render(<Garden />);
    expect(queryOptions.mock.calls.find(([name]) => name === "overview")?.[1]).toMatchObject({ enabled: true, trpc: { abortOnUnmount: true } });
    expect(queryOptions.mock.calls.find(([name]) => name === "bedPlan")?.[1].enabled).toBe(false);
    fireEvent.click(screen.getByText("Bodenbeet"));
    expect(queryOptions.mock.calls.filter(([name]) => name === "bedPlan").at(-1)?.[1].enabled).toBe(true);
  });
  it("unmounts portal, canvas and resize listeners on revoke; deferred blur/pointer writes stop", () => {
    testState.beds = gardenBeds;
    testState.plan.plantings = [{ id: 1, gardenPlantId: 8, plantName: "Synthetic", plantType: "herb", positionX: 0, positionY: 0, footprintKind: "area", footprintWidthCm: 30, footprintHeightCm: 30, status: "planned" }];
    const view = render(<Garden />); fireEvent.click(screen.getByText("Bodenbeet"));
    const tile = screen.getByRole("button", { name: "Synthetic" });
    Object.assign(tile, { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() });
    Object.assign(tile.parentElement!, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }) });
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 15, clientY: 15 }); fireEvent.pointerUp(tile, { pointerId: 1, clientX: 15, clientY: 15 });
    const inline = screen.getByLabelText("garden:form.length");
    const handle = screen.getAllByRole("button", { name: "garden:plan.resizeHandle Synthetic" })[3]!;
    fireEvent.pointerDown(handle, { pointerId: 2, clientX: 30, clientY: 30 });
    const late = mutationOptions.updatePlanting.onSuccess;
    betaState.enabled = false; view.rerender(<Garden />);
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 60, clientY: 60 }); fireEvent.blur(inline); late();
    expect(screen.queryByTestId("garden-bed-canvas")).not.toBeInTheDocument(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(updatePlanting).not.toHaveBeenCalled();
  });
  it("profile A to B and back never preserves local bed drafts or visible cached records while blocked", () => {
    const view = render(<Garden />); fireEvent.click(screen.getAllByRole("button", { name: "garden:actions.newBed" })[0]!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    betaState.userId = 2; betaState.generation++; betaState.enabled = false; view.rerender(<Garden />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    betaState.userId = 1; betaState.generation++; betaState.enabled = true; view.rerender(<Garden />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("deferred FileReader callback is rejected after account change and reader aborts", () => {
    const original = globalThis.FileReader;
    let reader: any;
    class DeferredReader { onload: any; onerror: any; result = "data:image/png;base64,aGVsbG8="; abort = vi.fn(); readAsDataURL() { reader = this; } }
    globalThis.FileReader = DeferredReader as any;
    try {
      testState.plants = [{ id: 1, name: "Synthetic", plantType: "herb" }]; testState.profile = testState.plants[0]!;
      const view = render(<Garden />); openEncyclopediaTab(); fireEvent.click(screen.getByText("Synthetic"));
      fireEvent.change(screen.getByLabelText("garden:encyclopedia.addPhoto"), { target: { files: [new File(["synthetic"], "synthetic.png", { type: "image/png" })] } });
      const late = reader.onload; betaState.generation++; betaState.userId = 2; betaState.enabled = false; view.rerender(<Garden />);
      late(); expect(uploadPlantPhoto).not.toHaveBeenCalled(); expect(reader.abort).toHaveBeenCalled();
    } finally { globalThis.FileReader = original; }
  });
});
