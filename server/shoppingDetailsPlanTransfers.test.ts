import { beforeEach, describe, expect, it, vi } from "vitest";
import { Column, Param, SQL, StringChunk } from "drizzle-orm";
import {
  householdMembers,
  households,
  planBagItems,
  planBagShares,
  planInstanceShoppingItems,
  planInstanceTaskItems,
  planTemplateInstances,
  planTemplates,
  planTemplateShoppingItems,
  planTemplateTaskItems,
  projectHouseholds,
  projectsExtended,
  shoppingItems,
  tasks,
} from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";
import { getDb, getHouseholdById } from "./db";
import { planBagRouter } from "./routers/planBag";
import { planTemplatesRouter } from "./routers/planTemplates";
import { planProjectsRouter, projectsRouter } from "./routers/projects";

// Kein importActual: kein Routerpfad darf eine echte DB-Helferimplementierung erreichen.
vi.mock("./db", () => ({
  getDb: vi.fn(),
  getHouseholdById: vi.fn(),
  createActivityLog: vi.fn(),
  dateToWallClockString: vi.fn(),
}));
const connectionGuard = vi.hoisted(() => ({
  drizzle: vi.fn(() => { throw new Error("Echte Datenbankverbindungen sind verboten"); }),
}));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: connectionGuard.drizzle }));

type Row = Record<string, any>;
type Write = { table: unknown; row: Row };

/** Reale Drizzle-WHEREs auswerten; unbekannte Bedingungen niemals freigeben. */
function matchesWhere(table: unknown, row: Row, condition: SQL | undefined): boolean {
  if (!condition) return true;
  const chunks = condition.queryChunks.filter(chunk => !(chunk instanceof StringChunk && chunk.value.join("") === ""));
  const text = (chunk: unknown) => chunk instanceof StringChunk ? chunk.value.join("").trim() : undefined;
  if (chunks.length === 3 && text(chunks[0]) === "(" && chunks[1] instanceof SQL && text(chunks[2]) === ")") {
    return matchesWhere(table, row, chunks[1]);
  }
  if (chunks.some(chunk => text(chunk) === "and")) {
    if (chunks.some(chunk => !(chunk instanceof SQL) && text(chunk) !== "and")) throw new Error("Unerwartete AND-Bedingung im lokalen MockDb");
    return chunks.filter((chunk): chunk is SQL => chunk instanceof SQL).every(chunk => matchesWhere(table, row, chunk));
  }
  if (chunks.length === 3 && chunks[0] instanceof Column) {
    const key = Object.keys(table as Row).find(key => (table as Row)[key] === chunks[0]);
    if (!key) throw new Error("WHERE-Spalte gehört nicht zur lokalen Fixture-Tabelle");
    if (text(chunks[1]) === "=" && chunks[2] instanceof Param) return row[key] === chunks[2].value;
    if (text(chunks[1]) === "in" && Array.isArray(chunks[2]) && chunks[2].every(value => value instanceof Param)) {
      return chunks[2].some(value => row[key] === value.value);
    }
  }
  throw new Error("Nicht unterstützte WHERE-Bedingung im lokalen MockDb");
}

/** Query-Ketten liefern ausschließlich Fixture-Daten; alle INSERTs/UPDATEs sind beobachtbar. */
class MockDb {
  readonly rows = new Map<unknown, Row[]>();
  readonly inserts: Write[] = [];
  readonly updates: Write[] = [];
  private nextId = 100;

  seed(table: unknown, rows: Row[]) {
    this.rows.set(table, structuredClone(rows));
    return this;
  }

  select() {
    return {
      from: (table: unknown) => {
        let condition: SQL | undefined;
        let count: number | undefined;
        const selected = () => (this.rows.get(table) ?? []).filter(row => matchesWhere(table, row, condition)).slice(0, count);
        const chain: any = {
          where: (predicate: SQL) => { condition = predicate; return chain; },
          orderBy: () => chain,
          leftJoin: () => chain,
          limit: (limit: number) => { count = limit; return chain; },
          then: (resolve: (value: Row[]) => unknown, reject: (error: unknown) => unknown) =>
            Promise.resolve(selected()).then(resolve, reject),
        };
        return chain;
      },
    };
  }

  insert(table: unknown) {
    return {
      values: async (value: Row | Row[]) => {
        let firstId = 0;
        for (const row of Array.isArray(value) ? value : [value]) {
          const id = this.nextId++;
          firstId ||= id;
          this.inserts.push({ table, row: structuredClone(row) });
          const existing = this.rows.get(table) ?? [];
          this.rows.set(table, [...existing, { ...(table === planInstanceShoppingItems ? { isTransferred: false } : {}), ...structuredClone(row), id }]);
        }
        return [{ insertId: firstId }];
      },
    };
  }

  update(table: unknown) {
    return {
      set: (row: Row) => ({
        where: async (condition: SQL) => {
          if (!(this.rows.get(table) ?? []).some(value => matchesWhere(table, value, condition))) throw new Error("UPDATE-Ziel fehlt in lokaler Fixture");
          this.updates.push({ table, row: structuredClone(row) });
        },
      }),
    };
  }

  inserted(table: unknown) {
    return this.inserts.filter(write => write.table === table).map(write => write.row);
  }

  updated(table: unknown) {
    return this.updates.filter(write => write.table === table).map(write => write.row);
  }
}

const user: NonNullable<TrpcContext["user"]> = {
  id: 9, openId: "local-shopping-fixture", name: "Ada", email: "ada@example.invalid",
  passwordHash: null, profileImageUrl: null, loginMethod: "email", role: "user", betaEnabled: false,
  createdAt: new Date("2026-11-23T12:00:00Z"), updatedAt: new Date("2026-11-23T12:00:00Z"), lastSignedIn: new Date("2026-11-23T12:00:00Z"),
};
const ownMember = { id: 4, userId: user.id, householdId: 3, isActive: true, memberName: "Ada" };
const household = { id: 3, name: "Lokaler Fixturehaushalt", language: "de", createdBy: user.id };
const ctx = { user, req: {}, res: {} } as TrpcContext;
const planCaller = planTemplatesRouter.createCaller(ctx);
const bagCaller = planBagRouter.createCaller(ctx);
const projectCaller = planProjectsRouter.createCaller(ctx);
const projectListCaller = projectsRouter.createCaller(ctx);
const legacy = "  Alte Einkaufsnotiz\nNicht abschneiden!  ";
const modern = "  Neue Details\nGroße Packung  ";
const merged = `${modern}\n\n${legacy}`;
const taskDescription = "  Aufgabennotiz bleibt unverändert\nTermininfo  ";
const phases = [
  { id: "p1", name: "Vorbereitung", color: "#123456", order: 0 },
  { id: "p2", name: "Später", color: "#654321", order: 1 },
];
const template = { id: 21, householdId: 3, name: "Plan", type: "mixed", phases, variables: [], usageCount: 0 };
const textCases = [
  { label: "alte notes", source: { notes: legacy }, expected: legacy },
  { label: "neue details", source: { details: modern }, expected: modern },
  { label: "beide Texte", source: { details: modern, notes: legacy }, expected: merged },
];

function useDb(db: MockDb) {
  db.seed(householdMembers, [ownMember]).seed(households, [household]);
  vi.mocked(getDb).mockResolvedValue(db as unknown as NonNullable<Awaited<ReturnType<typeof getDb>>>);
  return db;
}

function snapshot(source: Row = { notes: legacy }) {
  return {
    name: "Plansack", type: "mixed", snapshotAt: "2026-11-23T12:00:00.000Z",
    phases, variables: [{ name: "Breite", color: "#123456", value: "2" }],
    shoppingItems: [{ name: "Milch", quantity: "2", unitSymbol: "l", categoryName: "Bio", phaseId: "p1", sortOrder: 7, extraMetadata: { keep: true }, ...source }],
    taskItems: [{ name: "Aufgabe", description: taskDescription, phaseId: "p1", sortOrder: 2 }],
    customSnapshotMetadata: { keep: true },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getDb).mockImplementation(async () => { throw new Error("Unerwarteter DB-Zugriff"); });
  vi.mocked(getHouseholdById).mockImplementation(async id => id === household.id ? household as any : undefined);
});

describe("Plankiste → Instanz → Einkauf: kanonische Details", () => {
  it.each(textCases)("überträgt $label verlustfrei durch die tatsächlichen Router", async ({ source, expected }) => {
    const db = useDb(new MockDb()
      .seed(planTemplates, [template])
      .seed(planTemplateShoppingItems, [{ id: 31, templateId: 21, name: "Milch", quantity: "2", unitId: 7, categoryId: 8, sortOrder: 5, ...source }])
      .seed(planTemplateTaskItems, [{ id: 41, templateId: 21, name: "Aufgabe", description: taskDescription, prerequisiteItemIds: [], followupItemIds: [] }]));
    const started = await planCaller.startTemplate({ templateId: 21, householdId: 3, memberId: 4 });
    expect(db.inserted(planInstanceShoppingItems)[0]).toMatchObject({ details: expected, quantity: "2", unitId: 7, categoryId: 8, sortOrder: 5 });
    expect(db.inserted(planInstanceShoppingItems)[0]).not.toHaveProperty("notes");
    expect(db.inserted(planInstanceTaskItems)[0].description).toBe(taskDescription);

    await planCaller.transferAllItems({ instanceId: started.instanceId, householdId: 3, memberId: 4 });
    expect(db.inserted(shoppingItems)[0]).toMatchObject({ details: expected, quantity: "2", unitId: 7, categoryId: 8 });
    expect(db.inserted(shoppingItems)[0]).not.toHaveProperty("notes");
    expect(connectionGuard.drizzle).not.toHaveBeenCalled();
  });

  it.each(textCases)("akzeptiert $label beim Add ohne Legacywrite", async ({ source, expected }) => {
    const db = useDb(new MockDb().seed(planTemplates, [template]));
    await planCaller.addTemplateItem({ templateId: 21, name: "Milch", ...source });
    expect(db.inserted(planTemplateShoppingItems)[0].details).toBe(expected);
    expect(db.inserted(planTemplateShoppingItems)[0]).not.toHaveProperty("notes");
  });

  it("vereint beim Add auch details:'' mit alten notes statt Textverlust", async () => {
    const db = useDb(new MockDb().seed(planTemplates, [template]));
    await planCaller.addTemplateItem({ templateId: 21, name: "Milch", details: "", notes: legacy });
    expect(db.inserted(planTemplateShoppingItems)[0].details).toBe(legacy);
  });

  it("leert explizite details bei beiden Update-APIs und akzeptiert notes-only Altclients", async () => {
    const db = useDb(new MockDb().seed(planTemplates, [template])
      .seed(planTemplateShoppingItems, [{ id: 31, templateId: 21, name: "Milch", notes: legacy }])
      .seed(planTemplateInstances, [{ id: 51, templateId: 21, householdId: 3, startedByMemberId: 4, status: "active" }])
      .seed(planInstanceShoppingItems, [{ id: 51, instanceId: 51, templateItemId: 31, name: "Milch", notes: legacy, isTransferred: false }]));
    await planCaller.updateTemplateItem({ itemId: 31, details: "", notes: legacy });
    await planCaller.updateInstanceItem({ instanceItemId: 51, details: "", notes: legacy });
    await planCaller.updateTemplateItem({ itemId: 31, notes: legacy });
    await planCaller.updateInstanceItem({ instanceItemId: 51, quantity: "3" });
    expect(db.updated(planTemplateShoppingItems)).toEqual([{ details: "" }, { details: legacy }]);
    expect(db.updated(planInstanceShoppingItems)).toEqual([{ details: "" }, { quantity: "3" }]);
  });

  it.each(textCases)("überträgt einzelne Artikel mit $label in details", async ({ source, expected }) => {
    const db = useDb(new MockDb().seed(planTemplates, [template])
      .seed(planTemplateShoppingItems, [{ id: 31, templateId: 21, name: "Milch" }])
      .seed(planTemplateInstances, [{ id: 51, templateId: 21, householdId: 3, startedByMemberId: 4, status: "active" }])
      .seed(planInstanceShoppingItems, [{ id: 61, instanceId: 51, templateItemId: 31, name: "Milch", isTransferred: false }]));
    await planCaller.transferItems({ instanceId: 51, householdId: 3, memberId: 4, items: [{ instanceItemId: 61, name: "Milch", ...source }] });
    expect(db.inserted(shoppingItems)[0].details).toBe(expected);
    expect(db.inserted(shoppingItems)[0]).not.toHaveProperty("notes");
  });

  it("überträgt ausdrücklich geleerte Details ohne Rückfall auf mitgesendete notes", async () => {
    const db = useDb(new MockDb().seed(planTemplates, [template])
      .seed(planTemplateShoppingItems, [{ id: 31, templateId: 21, name: "Milch" }])
      .seed(planTemplateInstances, [{ id: 51, templateId: 21, householdId: 3, startedByMemberId: 4, status: "active" }])
      .seed(planInstanceShoppingItems, [{ id: 61, instanceId: 51, templateItemId: 31, name: "Milch", isTransferred: false }]));
    await planCaller.transferItems({ instanceId: 51, householdId: 3, memberId: 4, items: [{ instanceItemId: 61, name: "Milch", details: "", notes: legacy }] });
    expect(db.inserted(shoppingItems)[0].details).toBe("");
  });

  it("gibt Einkaufsdetails kanonisch zurück und lässt Instanz-Aufgabennotizen unberührt", async () => {
    const task = { id: 41, instanceId: 51, templateTaskItemId: 41, name: "Aufgabe", description: taskDescription, notes: "Unberührtes fremdes Feld" };
    useDb(new MockDb().seed(planTemplates, [template])
      .seed(planTemplateShoppingItems, [{ id: 31, templateId: 21, name: "Milch", notes: legacy }])
      .seed(planTemplateTaskItems, [{ id: 41, templateId: 21, name: "Aufgabe", description: taskDescription }])
      .seed(planTemplateInstances, [{ id: 51, templateId: 21, householdId: 3, startedByMemberId: 4, status: "active" }])
      .seed(planInstanceShoppingItems, [{ id: 61, instanceId: 51, templateItemId: 31, name: "Milch", details: modern }])
      .seed(planInstanceTaskItems, [task]));
    const fetchedTemplate = await planCaller.getTemplate({ templateId: 21 });
    const instance = await planCaller.getInstance({ instanceId: 51 });
    expect(fetchedTemplate?.items[0]).toEqual({ id: 31, templateId: 21, name: "Milch", details: legacy });
    expect(instance?.items[0]).toEqual({ id: 61, instanceId: 51, templateItemId: 31, name: "Milch", details: modern });
    expect(instance?.taskItems).toEqual([task]);
  });
});

describe("Plansack: Export/Import und alte geteilte Snapshots", () => {
  it("exportiert Vorlagendetails und übernimmt Aufgabenbeschreibungen unverändert", async () => {
    const db = useDb(new MockDb().seed(planTemplates, [template])
      .seed(planTemplateShoppingItems, [{ id: 31, templateId: 21, name: "Milch", details: modern, quantity: "2", sortOrder: 7 }])
      .seed(planTemplateTaskItems, [{ id: 41, templateId: 21, name: "Aufgabe", description: taskDescription }]));
    await bagCaller.addToBag({ templateId: 21 });
    const exported = db.inserted(planBagItems)[0].snapshot;
    expect(exported.shoppingItems[0]).toMatchObject({ details: modern, quantity: "2", sortOrder: 7 });
    expect(exported.shoppingItems[0]).not.toHaveProperty("notes");
    expect(exported.taskItems[0].description).toBe(taskDescription);
  });

  it.each(textCases)("importiert $label aus gespeichertem und geteiltem Plansack", async ({ source, expected }) => {
    const db = useDb(new MockDb().seed(planBagItems, [{ id: 71, userId: 9, snapshot: snapshot(source) }])
      .seed(planBagShares, [{ id: 81, bagItemId: 71, token: "share", expiresAt: null }]));
    await bagCaller.importFromBag({ bagItemId: 71, householdId: 3, memberId: 4 });
    await bagCaller.importFromShare({ token: "share", householdId: 3, memberId: 4 });
    expect(db.inserted(planTemplateShoppingItems)).toHaveLength(2);
    for (const row of db.inserted(planTemplateShoppingItems)) {
      expect(row).toMatchObject({ details: expected, quantity: "2", sortOrder: 7 });
      expect(row).not.toHaveProperty("notes");
    }
    expect(db.inserted(planTemplateTaskItems).map(row => row.description)).toEqual([taskDescription, taskDescription]);
  });

  it("normalisiert List/Share-Antworten ohne Änderung gespeicherter Texte oder anderer Snapshotdaten", async () => {
    const old = snapshot({ details: modern, notes: legacy });
    const db = useDb(new MockDb().seed(planBagItems, [{ id: 71, userId: 9, snapshot: old }])
      .seed(planBagShares, [{ id: 81, bagItemId: 71, token: "share", expiresAt: null }]));
    const listed = await bagCaller.listBag();
    const shared = await bagCaller.getSharedTemplate({ token: "share" });
    for (const result of [listed[0].snapshot, shared.snapshot]) {
      expect(result.shoppingItems?.[0]).toMatchObject({ details: merged, unitSymbol: "l", phaseId: "p1", sortOrder: 7, extraMetadata: { keep: true } });
      expect(result.shoppingItems?.[0]).not.toHaveProperty("notes");
      expect(result.taskItems).toEqual(old.taskItems);
      expect(result.phases).toEqual(old.phases);
      expect((result as any).customSnapshotMetadata).toEqual(old.customSnapshotMetadata);
    }
    expect(db.rows.get(planBagItems)?.[0].snapshot).toEqual(old);
    expect(db.updates).toEqual([]);
  });

  it("normalisiert UpdateFull verlustfrei, außer explizitem Leeren, und bewahrt restliche JSON-Daten", async () => {
    const db = useDb(new MockDb().seed(planBagItems, [{ id: 71, userId: 9, snapshot: snapshot() }]));
    const full = snapshot();
    full.shoppingItems = [
      ...full.shoppingItems,
      { ...full.shoppingItems[0], name: "Neu", details: modern, notes: legacy },
      { ...full.shoppingItems[0], name: "Leeren", details: "", notes: legacy },
    ] as any;
    await bagCaller.updateFull({ bagItemId: 71, snapshot: full });
    const saved = db.updated(planBagItems)[0].snapshot;
    expect(saved.shoppingItems.map((item: Row) => item.details)).toEqual([legacy, merged, ""]);
    expect(saved.shoppingItems.every((item: Row) => !("notes" in item))).toBe(true);
    expect(saved.taskItems).toEqual(full.taskItems);
    expect(saved.phases).toEqual(full.phases);
    expect(saved.customSnapshotMetadata).toEqual(full.customSnapshotMetadata);
  });

  it("kanonisiert beim Meta-Update alte Einkaufsnotizen ohne die übrigen Texte anzufassen", async () => {
    const db = useDb(new MockDb().seed(planBagItems, [{ id: 71, userId: 9, snapshot: snapshot() }]));
    await bagCaller.updateMeta({ bagItemId: 71, name: "Umbenannt" });
    expect(db.updated(planBagItems)[0].snapshot.shoppingItems[0].details).toBe(legacy);
    expect(db.updated(planBagItems)[0].snapshot.shoppingItems[0]).not.toHaveProperty("notes");
    expect(db.updated(planBagItems)[0].snapshot.taskItems[0].description).toBe(taskDescription);
  });
});

describe("Plankiste → Projekt → Einkauf einschließlich Phasen", () => {
  it.each(textCases)("kopiert $label ins kanonische Projekt-JSON", async ({ source, expected }) => {
    const db = useDb(new MockDb().seed(planTemplates, [template])
      .seed(planTemplateShoppingItems, [{ id: 31, templateId: 21, name: "Milch", quantity: "2", unitId: 7, categoryId: 8, phaseId: "p1", sortOrder: 5, ...source }])
      .seed(planTemplateTaskItems, [{ id: 41, templateId: 21, name: "Aufgabe", description: taskDescription, phaseId: "p1" }]));
    await projectCaller.createFromTemplate({ templateId: 21, householdId: 3, memberId: 4 });
    const project = db.inserted(projectsExtended)[0];
    expect(project.planShoppingItems[0]).toMatchObject({ details: expected, quantity: "2", unitId: 7, categoryId: 8, phaseId: "p1", sortOrder: 5 });
    expect(project.planShoppingItems[0]).not.toHaveProperty("notes");
    expect(project.planTaskItems[0].description).toBe(taskDescription);
    expect(project.planPhases).toEqual(phases);
  });

  it.each(["startProject", "startPhase"] as const)("überträgt bei %s alte und neue Details nur aus ausgewählten Phasen", async (endpoint) => {
    const project = {
      id: 91, name: "Projekt", status: "planning", planVariables: [], planPhases: phases,
      planTaskItems: [{ id: 41, name: "Aufgabe", description: taskDescription, phaseId: "p1" }],
      planShoppingItems: [
        { id: 31, name: "Alt", quantity: "2", unitId: 7, categoryId: 8, phaseId: "p1", notes: legacy },
        { id: 32, name: "Neu", phaseId: "p1", details: modern },
        { id: 33, name: "Beide", phaseId: "p1", details: modern, notes: legacy },
        { id: 34, name: "Nicht starten", phaseId: "p2", notes: "Unverändert zurückhalten" },
      ],
    };
    const db = useDb(new MockDb().seed(projectsExtended, [project]).seed(projectHouseholds, [{ projectId: 91, householdId: 3 }]));
    if (endpoint === "startProject") {
      await projectCaller.startProject({ projectId: 91, householdId: 3, memberId: 4, phasesToStart: ["p1"] });
    } else {
      await projectCaller.startPhase({ projectId: 91, householdId: 3, memberId: 4, phaseId: "p1" });
    }
    expect(db.inserted(shoppingItems).map(row => row.details)).toEqual([legacy, modern, merged]);
    expect(db.inserted(shoppingItems).every(row => !("notes" in row))).toBe(true);
    expect(db.inserted(shoppingItems)[0]).toMatchObject({ quantity: "2", unitId: 7, categoryId: 8 });
    expect(db.inserted(tasks)[0].description).toBe(taskDescription);
    expect(db.rows.get(projectsExtended)?.[0].planShoppingItems).toEqual(project.planShoppingItems);
    expect(connectionGuard.drizzle).not.toHaveBeenCalled();
  });

  it("normalisiert Projekt-Get/List ohne fremde JSON-Felder oder Aufgabennotizen zu ändern", async () => {
    const project = { id: 91, name: "Projekt", planShoppingItems: snapshot().shoppingItems, planTaskItems: snapshot().taskItems, planPhases: phases };
    const db = useDb(new MockDb().seed(projectsExtended, [project]).seed(projectHouseholds, [{ projectId: 91, householdId: 3 }]));
    const fetched = await projectCaller.getWithPlanData({ projectId: 91 });
    const listed = await projectListCaller.list({ householdId: 3 });
    for (const result of [fetched!, listed[0]]) {
      expect(result.planShoppingItems?.[0]).toMatchObject({ details: legacy, phaseId: "p1", unitSymbol: "l", extraMetadata: { keep: true } });
      expect(result.planShoppingItems?.[0]).not.toHaveProperty("notes");
      expect(result.planTaskItems).toEqual(project.planTaskItems);
      expect(result.planPhases).toEqual(project.planPhases);
    }
    expect(db.updates).toEqual([]);
  });

  it("normalisiert UpdatePlanData-JSON, erhält Zusatzdaten und erlaubt ausdrückliches Leeren", async () => {
    const db = useDb(new MockDb().seed(projectsExtended, [{ id: 91, name: "Projekt", status: "planning" }])
      .seed(projectHouseholds, [{ projectId: 91, householdId: 3 }]));
    const planShoppingItems = [
      { id: 31, name: "Alt", notes: legacy, quantity: "2", unitId: 7, phaseId: "p1", sortOrder: 5, extraMetadata: { keep: true } },
      { id: 32, name: "Beide", details: modern, notes: legacy },
      { id: 33, name: "Leeren", details: "", notes: legacy },
    ];
    const planTaskItems = [{ id: 41, name: "Aufgabe", description: taskDescription, notes: "Nicht ändern" }];
    await projectCaller.updatePlanData({ projectId: 91, planShoppingItems, planTaskItems, planPhases: phases });
    const saved = db.updated(projectsExtended)[0];
    expect(saved.planShoppingItems.map((item: Row) => item.details)).toEqual([legacy, merged, ""]);
    expect(saved.planShoppingItems.every((item: Row) => !("notes" in item))).toBe(true);
    expect(saved.planShoppingItems[0]).toMatchObject({ quantity: "2", unitId: 7, phaseId: "p1", sortOrder: 5, extraMetadata: { keep: true } });
    expect(saved.planTaskItems).toEqual(planTaskItems);
    expect(saved.planPhases).toEqual(phases);
  });
});
