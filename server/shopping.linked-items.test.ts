import { beforeEach, describe, expect, it, vi } from "vitest";
import { Column, Param, SQL, StringChunk } from "drizzle-orm";
import { activityHistory, householdMembers, households, shoppingItems } from "../drizzle/schema";
import { createShoppingItem, getLinkedShoppingItems, getShoppingItems, updateShoppingItem } from "./db";
import { runWithTransactionConnection, type DatabaseConnection } from "./dbTransactionContext";
import { shoppingRouter } from "./routers/shopping";
import type { TrpcContext } from "./_core/context";

const guard = vi.hoisted(() => ({ connect: vi.fn(() => { throw new Error("Echte Datenbankverbindungen sind in diesen Tests verboten."); }) }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: guard.connect }));

type Row = Record<string, any>;
const householdId = 980001;
const taskId = 980301;
const member = { id: 980201, userId: 980101, householdId, isActive: true, memberName: "Synthetische Person" };
const user = { id: member.userId, name: member.memberName, role: "user", betaEnabled: false };
const photos = [
  { url: "https://example.invalid/foto-eins.jpg", filename: "foto-eins.jpg" },
  { url: "https://example.invalid/foto-zwei.jpg", filename: "foto-zwei.jpg" },
];
const base: Row = { id: 980401, householdId, taskId, name: "Synthetischer Einkaufsartikel", details: "Maße", notes: "Material", photoUrls: null, isCompleted: false, quantity: "1.250", unitId: null };

/** Die echten WHERE-Bedingungen auswerten, statt Mitgliedschaft nur vorzutäuschen. */
function matches(table: unknown, row: Row, condition?: SQL): boolean {
  if (!condition) return true;
  const chunks = condition.queryChunks.filter(chunk => !(chunk instanceof StringChunk && chunk.value.join("") === ""));
  const text = (chunk: unknown) => chunk instanceof StringChunk ? chunk.value.join("").trim() : undefined;
  if (chunks.length === 3 && text(chunks[0]) === "(" && chunks[1] instanceof SQL && text(chunks[2]) === ")") return matches(table, row, chunks[1]);
  if (chunks.some(chunk => text(chunk) === "and")) {
    if (chunks.some(chunk => !(chunk instanceof SQL) && text(chunk) !== "and")) throw new Error("Unbekannte UND-Bedingung im Test.");
    return chunks.filter((chunk): chunk is SQL => chunk instanceof SQL).every(chunk => matches(table, row, chunk));
  }
  if (chunks.length === 3 && chunks[0] instanceof Column && text(chunks[1]) === "=" && chunks[2] instanceof Param) {
    const key = Object.keys(table as Row).find(key => (table as Row)[key] === chunks[0]);
    if (!key) throw new Error("Fremde Spalte im Test.");
    return row[key] === chunks[2].value;
  }
  throw new Error("Nicht unterstützte WHERE-Bedingung im Test.");
}

/** Drizzle serialisiert JSON beim Schreiben; mysql2 dekodiert es beim Lesen bereits. */
const jsonRoundTrip = (value: unknown) => JSON.parse(shoppingItems.photoUrls.mapToDriverValue(value as never) as string);
class LocalDb {
  rows: Row[];
  writes: Array<{ table: unknown; row: Row }> = [];
  constructor(rows: Row[] = []) { this.rows = structuredClone(rows); }
  select() {
    return { from: (table: unknown) => {
      const rows = table === shoppingItems ? this.rows : table === householdMembers ? [member] : table === households ? [{ id: householdId, language: "de" }] : null;
      if (!rows) throw new Error("Unerwartete Tabelle im Test.");
      return { where: (condition: SQL) => {
        const selected = rows.filter(row => matches(table, row, condition));
        return { orderBy: async () => selected, limit: async (count: number) => selected.slice(0, count), then: (resolve: (value: Row[]) => unknown) => Promise.resolve(selected).then(resolve) };
      } };
    } };
  }
  insert(table: unknown) {
    if (table !== shoppingItems && table !== activityHistory) throw new Error("Unerwartetes INSERT im Test.");
    return { values: async (row: Row) => {
      this.writes.push({ table, row: structuredClone(row) });
      if (table === shoppingItems) {
        const value = row.photoUrls === undefined ? shoppingItems.photoUrls.defaultFn!() : row.photoUrls;
        this.rows.push({ ...base, ...row, id: base.id, photoUrls: jsonRoundTrip(value) });
      }
      return [{ insertId: base.id }];
    } };
  }
  update(table: unknown) {
    if (table !== shoppingItems) throw new Error("Unerwartetes UPDATE im Test.");
    return { set: (patch: Row) => ({ where: async (condition: SQL) => {
      this.writes.push({ table, row: structuredClone(patch) });
      this.rows = this.rows.map(row => matches(table, row, condition) ? { ...row, ...patch, ...(patch.photoUrls !== undefined ? { photoUrls: jsonRoundTrip(patch.photoUrls) } : {}) } : row);
    } }) };
  }
}
const local = <T>(db: LocalDb, work: () => Promise<T>) => runWithTransactionConnection(db as unknown as DatabaseConnection, work, []);
const readers = [
  ["Einkaufsliste", () => getShoppingItems(householdId)],
  ["Aufgabenverknüpfung", () => getLinkedShoppingItems(taskId)],
] as const;

beforeEach(() => vi.clearAllMocks());

describe.each(readers)("Echte Foto-Lesepfade: %s", (_name, read) => {
  it.each([
    ["bereits dekodierte leere Liste", [], []],
    ["bereits dekodierte Fotoobjekte", photos, photos],
    ["alte URL-Liste", ["https://example.invalid/alt.jpg"], ["https://example.invalid/alt.jpg"]],
    ["historischer JSON-Text", JSON.stringify(photos), photos],
    ["historischer leerer JSON-Text", "[]", []],
    ["fehlende Fotos", null, []],
    ["nicht gesetzte Fotos", undefined, []],
  ])("lädt %s ohne erneute Array-Dekodierung", async (_label, photoUrls, expected) => {
    const db = new LocalDb([{ ...base, photoUrls }]);
    const before = structuredClone(db.rows);
    const result = await local(db, read);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: base.id, name: base.name, details: "Maße\n\nMaterial", notes: null, photoUrls: expected, quantity: "1.250" });
    expect(db.rows).toEqual(before);
    expect(db.writes).toHaveLength(0);
    expect(guard.connect).not.toHaveBeenCalled();
  });

  it("lädt gemischte Alt- und Neudaten vollständig, ohne Bilder oder Artikel zu verlieren", async () => {
    const values = [null, [], photos, JSON.stringify(photos), "[]"];
    const db = new LocalDb(values.map((photoUrls, index) => ({ ...base, id: base.id + index, photoUrls })));
    const result = await local(db, read);
    expect(result.map(item => item.id)).toEqual(values.map((_value, index) => base.id + index));
    expect(result.map(item => item.photoUrls)).toEqual([[], [], photos, photos, []]);
    expect(db.writes).toHaveLength(0);
  });
});

describe("Echte Schreib-/Lese-Rundläufe für Einkaufsfotos", () => {
  it("lädt nach dem Hinzufügen ohne Foto auch den tatsächlichen JSON-Spaltenstandard []", async () => {
    const db = new LocalDb();
    await local(db, () => createShoppingItem({ householdId, taskId, name: base.name, addedBy: member.id }));
    expect(db.rows[0].photoUrls).toEqual([]);
    expect((await local(db, () => getShoppingItems(householdId)))[0].photoUrls).toEqual([]);
    expect((await local(db, () => getLinkedShoppingItems(taskId)))[0].photoUrls).toEqual([]);
  });

  it.each([{ value: [] }, { value: photos }, { value: ["https://example.invalid/alt.jpg"] }])("speichert Fotos kanonisch als JSON-Array und erhält sie beim Wiederladen: $value", async ({ value }) => {
    const db = new LocalDb();
    await local(db, () => createShoppingItem({ householdId, taskId, name: base.name, addedBy: member.id, photoUrls: value as typeof photos }));
    expect(db.writes[0].row.photoUrls).toEqual(value);
    expect(Array.isArray(db.rows[0].photoUrls)).toBe(true);
    expect((await local(db, () => getShoppingItems(householdId)))[0].photoUrls).toEqual(value);
    expect((await local(db, () => getLinkedShoppingItems(taskId)))[0].photoUrls).toEqual(value);
  });

  it("bearbeitet historische Fotowerte und kann alle Fotos ausdrücklich entfernen", async () => {
    const db = new LocalDb([{ ...base, photoUrls: JSON.stringify(photos) }]);
    await local(db, () => updateShoppingItem(base.id, { photoUrls: photos.slice(0, 1) }));
    expect(db.writes[0].row.photoUrls).toEqual(photos.slice(0, 1));
    expect((await local(db, () => getShoppingItems(householdId)))[0].photoUrls).toEqual(photos.slice(0, 1));
    await local(db, () => updateShoppingItem(base.id, { photoUrls: [] }));
    expect(db.rows[0].photoUrls).toEqual([]);
    expect((await local(db, () => getLinkedShoppingItems(taskId)))[0].photoUrls).toEqual([]);
  });

  it.each([false, true])("nimmt normale Einkaufsartikel bei Beta=%s sicher an und lädt sie anschließend", async betaEnabled => {
    const db = new LocalDb();
    const caller = shoppingRouter.createCaller({ user: { ...user, betaEnabled }, req: {}, res: {} } as TrpcContext);
    const result = await local(db, () => caller.add({ householdId, memberId: member.id, name: base.name, taskId }));
    expect(result.itemId).toBe(base.id);
    expect((await local(db, () => caller.list({ householdId })))[0]).toMatchObject({ id: base.id, addedBy: member.id, photoUrls: [] });
    expect(db.writes.filter(write => write.table === shoppingItems)).toHaveLength(1);
    expect(db.writes.filter(write => write.table === activityHistory)).toHaveLength(1);
    expect(guard.connect).not.toHaveBeenCalled();
  });

  it("weist fremde Ersteller weiterhin vor jeder Speicherung ab", async () => {
    const db = new LocalDb();
    const caller = shoppingRouter.createCaller({ user, req: {}, res: {} } as TrpcContext);
    await expect(local(db, () => caller.add({ householdId, memberId: member.id + 1, name: base.name }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.rows).toHaveLength(0);
    expect(db.writes).toHaveLength(0);
    expect(guard.connect).not.toHaveBeenCalled();
  });
});
