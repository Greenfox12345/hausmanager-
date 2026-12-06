import { beforeEach, describe, expect, it, vi } from "vitest";
import { Column, Param, SQL, StringChunk } from "drizzle-orm";
import { activityHistory, householdMembers, households, inventoryItems, shoppingItems, planTemplateShoppingItems, planInstanceShoppingItems } from "../drizzle/schema";
import { mergeShoppingDetails, normalizeShoppingItemDetails } from "../shared/shoppingDetails";
import { createShoppingInventoryDraft, selectShoppingInventoryDrafts, updateShoppingInventoryDetails } from "../shared/shoppingInventoryDrafts";
import { createShoppingItem, getLinkedShoppingItems, getShoppingItems, updateShoppingItem } from "./db";
import { runWithTransactionConnection, type DatabaseConnection } from "./dbTransactionContext";
import { shoppingRouter } from "./routers/shopping";
import type { TrpcContext } from "./_core/context";

const guard = vi.hoisted(() => ({ drizzle: vi.fn(() => { throw new Error("Produktive Datenbankverbindungen sind in diesem Test verboten"); }) }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: guard.drizzle }));

const longDetails = "Material: Holz, Farbe: grün, Maß: VARBrettBreite\n".repeat(2000);
const source = { id: 21, householdId: 3, name: "Bretter", categoryId: 2, details: "  Fichte\nUnbehandelt  ", notes: "Breite: VARBrettBreite", photoUrls: null, quantity: null, unitId: null, taskId: 8 };
type Row = Record<string, any>;
const user: NonNullable<TrpcContext["user"]> = {
  id: 9, openId: "local-shopping-fixture", name: "Ada", email: "ada@example.invalid",
  passwordHash: null, profileImageUrl: null, loginMethod: "email", role: "user", betaEnabled: false,
  createdAt: new Date("2026-11-23T12:00:00Z"), updatedAt: new Date("2026-11-23T12:00:00Z"), lastSignedIn: new Date("2026-11-23T12:00:00Z"),
};
const ownMember = { id: 4, userId: user.id, householdId: 3, isActive: true, memberName: "Ada" };
const household = { id: 3, name: "Lokaler Fixturehaushalt", language: "de", createdBy: user.id };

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

/** Ein einziger Einkaufsartikel je Test; Query-Endpunkte bleiben vollständig lokal. */
class MockDb {
  shoppingRows: Row[];
  readonly inserts: Array<{ table: unknown; row: Row }> = [];
  readonly updates: Row[] = [];
  constructor(rows: Row[] = [{ ...source }]) { this.shoppingRows = rows; }
  select() {
    return { from: (table: unknown) => {
      const rows = table === shoppingItems ? this.shoppingRows : table === households ? [household] : table === householdMembers ? [ownMember] : null;
      if (!rows) throw new Error("Unerwartete Tabelle im lokalen SELECT");
      return { where: (condition: SQL) => {
        const selected = rows.filter(row => matchesWhere(table, row, condition));
        return { orderBy: async () => selected, limit: async (count: number) => selected.slice(0, count), then: (resolve: (value: Row[]) => unknown) => Promise.resolve(selected).then(resolve) };
      } };
    } };
  }
  insert(table: unknown) {
    if (![shoppingItems, inventoryItems, activityHistory].includes(table as any)) throw new Error("Unerwartete Tabelle im lokalen INSERT");
    return { values: async (row: Row) => {
      this.inserts.push({ table, row: { ...row } });
      if (table === shoppingItems) this.shoppingRows.push({ id: 21, ...row });
      return [{ insertId: 21 }];
    } };
  }
  update(table: unknown) {
    if (table !== shoppingItems) throw new Error("Unerwartete Tabelle im lokalen UPDATE");
    return { set: (patch: Row) => ({ where: async (condition: SQL) => {
      if (!this.shoppingRows.some(row => matchesWhere(table, row, condition))) throw new Error("Einkaufsfixture nicht gefunden");
      this.updates.push({ ...patch });
      this.shoppingRows = this.shoppingRows.map((row) => matchesWhere(table, row, condition) ? { ...row, ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) } : row);
    } }) };
  }
  delete(table: unknown) {
    if (table !== shoppingItems) throw new Error("Unerwartete Tabelle im lokalen DELETE");
    return { where: async (condition: SQL) => { this.shoppingRows = this.shoppingRows.filter(row => !matchesWhere(table, row, condition)); } };
  }
}
const caller = () => shoppingRouter.createCaller({ user, req: {}, res: {} } as TrpcContext);
const local = <T>(db: MockDb, operation: () => Promise<T>) => runWithTransactionConnection(db as unknown as DatabaseConnection, operation, []);
beforeEach(() => { vi.clearAllMocks(); });

describe("Gemeinsame Einkaufsdetails – verlustfreie Altwerte", () => {
  it.each([
    [undefined, undefined, ""], [null, null, ""], ["", "", ""],
    ["Details", null, "Details"], [null, "Notiz", "Notiz"], ["", "Notiz", "Notiz"],
    ["Details", "Notiz", "Details\n\nNotiz"],
    ["Gleich", "Gleich", "Gleich"], ["  Gleich  ", "Gleich", "  Gleich  "],
    ["rot", "ROT", "rot\n\nROT"],
    ["VARBrettBreite", "VARBrett", "VARBrettBreite\n\nVARBrett"],
    ["Anderer Anfang\n\nNotiz", "Notiz", "Anderer Anfang\n\nNotiz"],
    ["  Details\nMit Absatz  ", "  Notiz\nMit Absatz  ", "  Details\nMit Absatz  \n\n  Notiz\nMit Absatz  "],
  ])("vereinigt %j und %j ohne Abschneiden", (details, notes, expected) => {
    expect(mergeShoppingDetails(details, notes)).toBe(expected);
  });
  it("erhält lange Unicode-Texte weit über 100 Zeichen und über die alte TEXT-Bytegrenze", () => {
    expect(longDetails.length).toBeGreaterThan(65535);
    expect(mergeShoppingDetails("Erste Zeile", longDetails)).toBe(`Erste Zeile\n\n${longDetails}`);
  });
  it("bietet entlang der gesamten Übertragungskette große Textspalten statt VARCHAR(100) oder TEXT", () => {
    for (const column of [shoppingItems.details, planTemplateShoppingItems.details, planInstanceShoppingItems.details, inventoryItems.details]) {
      expect(column.getSQLType()).toBe("mediumtext");
    }
    // Plannotizen bleiben physisch erhalten; nur ihre fachliche Bezeichnung ändert sich.
    expect(planTemplateShoppingItems.details.name).toBe("notes");
    expect(planInstanceShoppingItems.details.name).toBe("notes");
  });
  it("normalisiert Snapshots idempotent und bewahrt alle anderen Eigenschaften", () => {
    const original = { ...source, phaseId: "bau", sortOrder: 3, photos: ["bild"], extra: { value: 4 } };
    const normalized = normalizeShoppingItemDetails(original);
    expect(normalized.details).toBe(mergeShoppingDetails(source.details, source.notes));
    expect(normalized).not.toHaveProperty("notes");
    expect(normalizeShoppingItemDetails(normalized)).toEqual(normalized);
    expect(normalized.extra).toBe(original.extra);
    expect(normalized.photos).toBe(original.photos);
    expect(normalized.phaseId).toBe("bau");
    expect(original.notes).toBe(source.notes);
    expect(normalizeShoppingItemDetails({ ...normalized, details: "" }).details).toBe("");
  });
  it("zeigt das Inventarbanner auch für Alt-Notizen und bewahrt eine bewusste Leerung", () => {
    const item = { ...source, details: null };
    const draft = createShoppingInventoryDraft(item);
    expect(draft.details).toBe(source.notes);
    expect(draft.copiedDetailsPending).toBe(true);
    const cleared = updateShoppingInventoryDetails({ [item.id]: draft }, item.id, "");
    const selected = selectShoppingInventoryDrafts([item], cleared);
    expect(selected[item.id].details).toBe("");
    expect(selected[item.id].copiedDetailsPending).toBe(false);
    expect(item.notes).toBe(source.notes);
  });
});

describe("Echte Einkaufsrouter/DB-Helfer mit lokalem MockDb", () => {
  it("liefert gemeinsame Details sowohl in der Liste als auch bei Aufgabenverknüpfungen", async () => {
    const db = new MockDb();
    const [list, linked] = await local(db, async () => Promise.all([getShoppingItems(3), getLinkedShoppingItems(8)]));
    for (const rows of [list, linked]) expect(rows[0]).toMatchObject({ details: mergeShoppingDetails(source.details, source.notes), notes: null });
    expect(db.shoppingRows[0].notes).toBe(source.notes);
    expect(guard.drizzle).not.toHaveBeenCalled();
  });
  it("akzeptiert beide alten API-Felder und speichert ausschließlich kanonische Details", async () => {
    const db = new MockDb([]);
    await local(db, () => caller().add({ householdId: 3, memberId: 4, name: "Bretter", details: "Maße", notes: longDetails }));
    expect(db.shoppingRows[0]).toMatchObject({ details: `Maße\n\n${longDetails}`, notes: null });
    expect(guard.drizzle).not.toHaveBeenCalled();
  });
  it("speichert lange neue Details und lädt sie unverändert wieder", async () => {
    const db = new MockDb([]);
    await local(db, () => createShoppingItem({ householdId: 3, name: "Bretter", details: longDetails, addedBy: 4 }));
    expect((await local(db, () => getShoppingItems(3)))[0].details).toBe(longDetails);
    await local(db, () => updateShoppingItem(21, { details: longDetails + "Schluss" }));
    expect((await local(db, () => getShoppingItems(3)))[0].details).toBe(longDetails + "Schluss");
  });
  it("leert Details dauerhaft, auch wenn ein alter Client im selben Payload noch notes sendet", async () => {
    const db = new MockDb();
    await local(db, () => caller().update({ itemId: 21, householdId: 3, memberId: 4, details: "", notes: source.notes }));
    expect(db.shoppingRows[0]).toMatchObject({ details: "", notes: null });
    expect((await local(db, () => caller().list({ householdId: 3 })))[0].details).toBe("");
    await local(db, () => updateShoppingItem(21, { name: "Neuer Name" }));
    expect((await local(db, () => getShoppingItems(3)))[0].details).toBe("");
    expect(guard.drizzle).not.toHaveBeenCalled();
  });
  it("erhält bestehende Details bei einem ausschließlich alten Notiz-Payload", async () => {
    const db = new MockDb();
    await local(db, () => updateShoppingItem(21, { notes: "Weitere Hinweise" }));
    expect(db.shoppingRows[0].details).toBe(`${source.details}\n\n${source.notes}\n\nWeitere Hinweise`);
    expect(db.shoppingRows[0].notes).toBeNull();
  });
  it("übergibt beide Alttexte ans Inventar und den vollständigen Abschluss-Verlauf", async () => {
    const db = new MockDb();
    await local(db, () => caller().completeShopping({ householdId: 3, memberId: 4, itemIds: [21], itemsToInventory: [{ itemId: 21, name: "Bretter", categoryId: 2, ownershipType: "household" }] }));
    const details = mergeShoppingDetails(source.details, source.notes);
    expect(db.inserts.find(({ table }) => table === inventoryItems)?.row.details).toBe(details);
    expect(db.inserts.find(({ table }) => table === activityHistory)?.row.metadata.items[0].details).toBe(details);
    expect(db.shoppingRows).toHaveLength(0);
    expect(source.notes).toBe("Breite: VARBrettBreite");
    expect(guard.drizzle).not.toHaveBeenCalled();
  });
});
