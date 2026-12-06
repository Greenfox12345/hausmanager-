import { beforeEach, describe, expect, it, vi } from "vitest";

const queryQueue: unknown[][] = [];
const insertedValues = vi.fn();
const updatedValues = vi.fn();
const deletedPlantings = vi.fn();
const { storagePut } = vi.hoisted(() => ({ storagePut: vi.fn() }));

const { mockState } = vi.hoisted(() => ({ mockState: { beta: true, database: true, failLock: false, member: { id: 3, householdId: 12, userId: 1, isActive: true }, guards: [] as unknown[], wheres: [] as unknown[], tables: [] as string[], writes: [] as unknown[] } }));
import { getTableName } from "drizzle-orm";
import { getTransactionConnection } from "../dbTransactionContext";
function query(tableName = "") {
  let rows: unknown[] | undefined;
  const load = () => {
    if (rows) return rows;
    if (tableName === "household_members") return rows = [mockState.member];
    if (tableName === "households") return rows = [{ id: 12 }];
    while (queryQueue[0]?.length === 1 && (queryQueue[0][0] as any)?.id === 3 && Object.keys(queryQueue[0][0] as any).length === 1) queryQueue.shift();
    // Object consistency reads are always tenant-filtered; source's abbreviated fixtures omit relationships.
    const next = queryQueue.shift() ?? [];
    return rows = next;
  };
  const builder: any = { from: (table: any) => { tableName = getTableName(table); mockState.tables.push(tableName); return builder; },
    where: (condition: any) => { mockState.wheres.push(condition); return builder; }, orderBy: () => builder, groupBy: () => builder,
    innerJoin: () => builder, leftJoin: () => builder, limit: () => builder, for: () => builder,
    then: (resolve: any, reject: any) => Promise.resolve(load()).then(resolve, reject) };
  return builder;
}
const dbMock: any = {
  select: () => query(),
  insert: () => ({ values: async (values: unknown) => { insertedValues(values); mockState.writes.push(values); return [{ insertId: 42 }]; } }),
  update: () => ({ set: (values: unknown) => { updatedValues(values); mockState.writes.push(values); return { where: async (condition: unknown) => { mockState.wheres.push(condition); return {}; } }; } }),
  delete: () => ({ where: async (condition: unknown) => { deletedPlantings(); mockState.wheres.push(condition); return {}; } }),
  transaction: async (work: (tx: any) => Promise<unknown>) => work(dbMock),
};
vi.mock("../db", () => ({
  getHouseholdById: async () => ({ language: "de" }), createActivityLog: async () => undefined,
  getUserBetaEnabled: async (_userId: number, options: any) => { mockState.guards.push(options); return mockState.beta && !(options?.forUpdate && mockState.failLock); },
  getDb: async () => mockState.database ? getTransactionConnection() ?? dbMock : null,
}));

vi.mock("../storage", () => ({ storagePut }));

import { gardenRouter } from "./garden";

function caller() {
  return gardenRouter.createCaller({
    user: { id: 1, openId: "garden-test", name: "Garten", email: null, loginMethod: "manus", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
  } as never);
}

describe("garden.seasonalPlan", () => {
  beforeEach(() => { queryQueue.splice(0, queryQueue.length); Object.assign(mockState, { beta: true, database: true, failLock: false, member: { id: 3, householdId: 12, userId: 1, isActive: true }, guards: [], wheres: [], tables: [], writes: [] }); insertedValues.mockReset(); updatedValues.mockReset(); deletedPlantings.mockReset(); });

  it("kombiniert Aussaat und monatliche Pflegeaktionen einer Pflanze", async () => {
    queryQueue.push(
      [{ id: 3 }],
      [{ id: 8, name: "Möhre", sowingMonths: [4], plantingMonths: [], harvestMonths: [], careNotes: "Locker halten" }],
      [{ plantId: 8, type: "weed", months: [4, 5], title: "Möhren jäten", note: "Junge Pflanzen schützen", plantName: "Möhre" }],
    );

    const result = await caller().seasonalPlan({ householdId: 12, memberId: 3, month: 4 });

    expect(result.month).toBe(4);
    expect(result.actions).toEqual(expect.arrayContaining([
      expect.objectContaining({ plantName: "Möhre", type: "sow" }),
      expect.objectContaining({ plantName: "Möhre", type: "weed", title: "Möhren jäten" }),
    ]));
  });

  it("legt ein Beet mit dem gewählten Typ an", async () => {
    queryQueue.push([{ id: 3 }]);
    const result = await caller().createBed({ householdId: 12, memberId: 3, name: "Hochbeet Ost", bedType: "raised", sunExposure: "full_sun" });
    expect(result).toEqual({ id: 42 });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, name: "Hochbeet Ost", bedType: "raised", createdBy: 3 }));
  });

  it("rüstet quellenkonsolidierte Mischkulturregeln für bestehende Pflanzenprofile nach", async () => {
    queryQueue.push(
      [{ id: 3 }],
      [{ id: 10, name: "Tomate" }, { id: 20, name: "Salat" }],
      [],
    );

    const result = await caller().syncReferenceCompanionRules({ householdId: 12, memberId: 3 });

    expect(result).toEqual({ created: 1 });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, sourcePlantId: 10, targetPlantId: 20, relation: "beneficial", createdBy: 3 }));

    queryQueue.push(
      [{ id: 3 }],
      [{ id: 10, name: "Tomate", plantType: "vegetable" }],
      [],
      [{ id: 91, relation: "beneficial", note: "Quellenabgleich: konsolidierter Hinweis", relatedPlantId: 20, relatedPlantName: "Salat" }],
      [],
    );
    const profile = await caller().getPlantProfile({ householdId: 12, memberId: 3, plantId: 10 });
    expect(profile.companionRules).toEqual(expect.arrayContaining([expect.objectContaining({ relatedPlantName: "Salat", relation: "beneficial", direction: "outgoing" })]));
  });

  it("speichert und aktualisiert Standort-, Wasser- und Reifezeitangaben eines Pflanzenprofils", async () => {
    queryQueue.push([{ id: 3 }]);
    const created = await caller().createPlant({ householdId: 12, memberId: 3, name: "Tomate", plantType: "vegetable", description: "Wärmeliebende Fruchtpflanze", preferredSun: "full_sun", soilRequirements: "Nährstoffreicher Boden", waterNeeds: "high",  maturityStartDays: 70, maturityEndDays: 120, sowingMonths: [3], plantingMonths: [5], harvestMonths: [7, 8, 9] });
    expect(created).toEqual({ id: 42 });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ householdId: 12, name: "Tomate", preferredSun: "full_sun", waterNeeds: "high", maturityStartDays: 70, maturityEndDays: 120, createdBy: 3 }));

    queryQueue.push([{ id: 3 }], [{ id: 42, name: "Tomate" }]);
    const updated = await caller().updatePlant({ householdId: 12, memberId: 3, plantId: 42, soilRequirements: "Locker und humos", waterNeeds: "medium", maturityEndDays: 110 });
    expect(updated).toEqual({ success: true });
    expect(updatedValues).toHaveBeenCalledWith({ soilRequirements: "Locker und humos", waterNeeds: "medium", maturityEndDays: 110 });
  });

  it("liefert eingehende und ausgehende Mischkulturhinweise im Pflanzenprofil", async () => {
    queryQueue.push(
      [{ id: 3 }],
      [{ id: 42, name: "Tomate", plantType: "vegetable" }],
      [{ id: 43, name: "Buschtomate", parentPlantId: 42 }],
      [{ id: 8, relation: "beneficial", note: "Vielfalt fördern", relatedPlantId: 9, relatedPlantName: "Basilikum" }],
      [{ id: 9, relation: "avoid", note: "Abstand halten", relatedPlantId: 10, relatedPlantName: "Kartoffel" }],
    );
    const result = await caller().getPlantProfile({ householdId: 12, memberId: 3, plantId: 42 });
    expect(result.plant).toEqual(expect.objectContaining({ name: "Tomate" }));
    expect(result.companionRules).toEqual(expect.arrayContaining([
      expect.objectContaining({ relatedPlantName: "Basilikum", direction: "outgoing", relation: "beneficial" }),
      expect.objectContaining({ relatedPlantName: "Kartoffel", direction: "incoming", relation: "avoid" }),
    ]));
    expect(result.childPlants).toEqual([expect.objectContaining({ name: "Buschtomate", parentPlantId: 42 })]);
  });

  it("legt Unterkategorien mit allen Werten der Oberkategorie an und verwendet mittlere Mindestflächen beim Pflanzen", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 10, name: "Tomate", botanicalFamily: "Nachtschattengewächse", plantType: "vegetable", description: "Robuste Hauptkategorie", preferredSun: "full_sun", soilRequirements: "Nährstoffreich", waterNeeds: "high", minimumAreaCm2: 3000, minimumWidthCm: 50, minimumLengthCm: 60, maturityStartDays: 70, maturityEndDays: 120, sowingMonths: [3], plantingMonths: [5], harvestMonths: [7, 8], careNotes: "Regelmäßig gießen" }]);
    await caller().createPlant({ householdId: 12, memberId: 3, name: "Buschtomate", parentPlantId: 10 });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ name: "Buschtomate", parentPlantId: 10, botanicalFamily: "Nachtschattengewächse", plantType: "vegetable", minimumAreaCm2: 3000, minimumWidthCm: 50, minimumLengthCm: 60, maturityStartDays: 70, maturityEndDays: 120, sowingMonths: [3], plantingMonths: [5], harvestMonths: [7, 8], careNotes: "Regelmäßig gießen" }));

    queryQueue.push([{ id: 3 }], [{ id: 7 }], [{ id: 10, name: "Tomate", minimumAreaCm2: null, minimumWidthCm: null, minimumLengthCm: null, maturityStartDays: null, maturityEndDays: null }], [{ minimumAreaCm2: 1800, minimumWidthCm: 40, minimumLengthCm: 45, maturityStartDays: 60, maturityEndDays: 90 }, { minimumAreaCm2: 2500, minimumWidthCm: 50, minimumLengthCm: 50, maturityStartDays: 70, maturityEndDays: 110 }]);
    await caller().addPlanting({ householdId: 12, memberId: 3, bedId: 7, plantId: 10, quantity: 1 });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ gardenPlantId: 10, footprintWidthCm: 45, footprintHeightCm: 48, footprintAreaCm2: 2160, harvestStartDays: 65, harvestEndDays: 100 }));
  });

  it("bearbeitet und löscht Mischkultur-Einträge sowie speichert Pflanzenfotos", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 8 }], [{ id: 9 }], []);
    await caller().upsertCompanionRule({ householdId: 12, memberId: 3, sourcePlantId: 8, targetPlantId: 9, relation: "beneficial", note: "Passt gut" });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ sourcePlantId: 8, targetPlantId: 9, relation: "beneficial" }));

    queryQueue.push([{ id: 3 }], [{ id: 21, sourcePlantId: 8, targetPlantId: 9 }], [{ id: 8, name: "Tomate" }], [{ id: 9, name: "Basilikum" }]);
    await caller().deleteCompanionRule({ householdId: 12, memberId: 3, ruleId: 21 });
    expect(deletedPlantings).toHaveBeenCalled();

    storagePut.mockResolvedValue({ url: "/manus-storage/garden-plants/tomate.jpg" });
    queryQueue.push([{ id: 3 }], [{ id: 8 }]);
    const photo = await caller().uploadPlantPhoto({ householdId: 12, memberId: 3, plantId: 8, mimeType: "image/png", imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==" });
    expect(photo.url).toContain("garden-plants");
    expect(updatedValues).toHaveBeenCalledWith({ photoUrl: photo.url });
  });

  it("speichert Mindestfläche und berechnetes Erntefenster einer Bepflanzung", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 7 }], [{ id: 8 }]);
    await caller().addPlanting({ householdId: 12, memberId: 3, bedId: 7, plantId: 8, quantity: 4, footprintKind: "area", footprintAreaCm2: 2400, plannedFor: new Date("2026-04-01"), plantedAt: new Date("2026-04-15"), harvestStartDays: 60, harvestEndDays: 90, status: "planted" });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ gardenBedId: 7, gardenPlantId: 8, footprintKind: "area", footprintAreaCm2: 2401, status: "planted", firstHarvestAt: expect.any(Date), expectedHarvestAt: expect.any(Date) }));
  });

  it("verschiebt eine bestehende Bepflanzung und berechnet ihr Erntefenster nach einer Reifezeitänderung neu", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 31, gardenBedId: 7, gardenPlantId: 8, plannedFor: new Date("2026-04-01"), plantedAt: null, harvestStartDays: 50, harvestEndDays: 70  }], [{ id: 7 }], [{ id: 8 }]);
    const result = await caller().updatePlanting({ householdId: 12, memberId: 3, plantingId: 31, positionX: 45, positionY: 25, footprintKind: "area", footprintWidthCm: 80, footprintHeightCm: 40, harvestStartDays: 60, harvestEndDays: 95 });
    expect(result).toEqual({ success: true });
    expect(updatedValues).toHaveBeenCalledWith(expect.objectContaining({ positionX: 45, positionY: 25, footprintKind: "area", footprintWidthCm: 80, footprintHeightCm: 40, firstHarvestAt: expect.any(Date), expectedHarvestAt: expect.any(Date) }));
  });

  it("setzt beim Wechsel zu gepflanzt automatisch das Pflanzdatum", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 37, gardenBedId: 7, gardenPlantId: 8, status: "planned", plannedFor: null, plantedAt: null, harvestStartDays: null, harvestEndDays: null  }], [{ id: 7 }], [{ id: 8 }]);
    await caller().updatePlanting({ householdId: 12, memberId: 3, plantingId: 37, status: "planted" });
    expect(updatedValues).toHaveBeenCalledWith(expect.objectContaining({ status: "planted", plantedAt: expect.any(Date) }));
  });

  it("verhindert serverseitig das Verschieben einer bereits gepflanzten Pflanze", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 36, gardenBedId: 7, gardenPlantId: 8, status: "planted", plannedFor: null, plantedAt: new Date("2026-04-20"), harvestStartDays: 50, harvestEndDays: 70  }], [{ id: 7 }], [{ id: 8 }]);
    await expect(caller().updatePlanting({ householdId: 12, memberId: 3, plantingId: 36, positionX: 60, positionY: 25 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("ordnet einer Bepflanzung eine andere Pflanze und einen individuellen Anzeigenamen zu", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 37, gardenBedId: 7, gardenPlantId: 8 }], [{ id: 7 }], [{ id: 8 }], [{ id: 9, name: "Paprika" }]);
    const result = await caller().updatePlantingIdentity({ householdId: 12, memberId: 3, plantingId: 37, plantId: 9, displayName: "Paprika links" });
    expect(result).toEqual({ success: true });
    expect(updatedValues).toHaveBeenCalledWith({ gardenPlantId: 9, displayName: "Paprika links" });
  });

  it("aktualisiert alle pflegerelevanten Werte einer Bepflanzung und kann sie löschen", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 35, gardenBedId: 7, gardenPlantId: 8, plannedFor: new Date("2026-04-01"), plantedAt: null, harvestStartDays: 50, harvestEndDays: 70  }], [{ id: 7 }], [{ id: 8 }]);
    await caller().updatePlanting({ householdId: 12, memberId: 3, plantingId: 35, quantity: 6, footprintAreaCm2: 3600, rotationDegrees: 45, plannedFor: new Date("2026-04-10"), plantedAt: new Date("2026-04-20"), harvestStartDays: 65, harvestEndDays: 100, notes: "Mulch ergänzen" });
    expect(updatedValues).toHaveBeenCalledWith(expect.objectContaining({ quantity: 6, footprintAreaCm2: 3600, rotationDegrees: 45, notes: "Mulch ergänzen", firstHarvestAt: expect.any(Date), expectedHarvestAt: expect.any(Date) }));

    queryQueue.push([{ id: 3 }], [{ id: 35, gardenBedId: 7, gardenPlantId: 8 }], [{ id: 7 }], [{ id: 8 }]);
    const result = await caller().deletePlanting({ householdId: 12, memberId: 3, plantingId: 35 });
    expect(result).toEqual({ success: true });
    expect(deletedPlantings).toHaveBeenCalledTimes(1);
  });

  it("archiviert ein vorhandenes Beet über eine Aktualisierung", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 7 }]);
    const result = await caller().updateBed({ householdId: 12, memberId: 3, bedId: 7, isArchived: true });
    expect(result).toEqual({ success: true });
    expect(updatedValues).toHaveBeenCalledWith({ isArchived: true });
  });

  it("liefert förderliche Mischkulturhinweise für gemeinsam gepflanzte Arten", async () => {
    queryQueue.push(
      [{ id: 3 }],
      [{ id: 7, name: "Hochbeet" }],
      [{ id: 11, gardenPlantId: 8, displayName: "Möhre Ost", plantName: "Möhre" }, { id: 12, gardenPlantId: 9, displayName: null, plantName: "Zwiebel" }],
      [{ id: 5, sourcePlantId: 8, targetPlantId: 9, relation: "beneficial", note: "Gute Nachbarn", sourceName: "Möhre" }],
    );
    const result = await caller().bedPlan({ householdId: 12, memberId: 3, bedId: 7 });
    expect(result.plantings[0]).toEqual(expect.objectContaining({ plantName: "Möhre Ost" }));
    expect(result.hints).toEqual([expect.objectContaining({ relation: "beneficial", sourceName: "Möhre" })]);
  });

  it("erstellt und erledigt eine saisonale Pflegeaufgabe", async () => {
    queryQueue.push([{ id: 3 }], [{ id: 7 }]);
    const created = await caller().addCareTask({ householdId: 12, memberId: 3, bedId: 7, taskType: "weed", title: "Möhren jäten", dueDate: new Date("2026-05-01") });
    expect(created).toEqual({ id: 42 });
    expect(insertedValues).toHaveBeenCalledWith(expect.objectContaining({ gardenBedId: 7, taskType: "weed", title: "Möhren jäten" }));

    queryQueue.push([{ id: 3 }], [{ id: 42, title: "Möhren jäten", isCompleted: false, dueDate: new Date("2026-05-01") }]);
    const completed = await caller().completeCareTask({ householdId: 12, memberId: 3, taskId: 42, isCompleted: true });
    expect(completed).toEqual({ success: true });
    expect(updatedValues).toHaveBeenCalledWith({ isCompleted: true });
  });
});
