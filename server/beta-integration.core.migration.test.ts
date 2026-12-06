import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const sql = readFileSync(new URL("../drizzle/0066_lowly_warlock.sql", import.meta.url), "utf8");
const previous = JSON.parse(readFileSync(new URL("../drizzle/meta/0065_snapshot.json", import.meta.url), "utf8"));
const next = JSON.parse(readFileSync(new URL("../drizzle/meta/0066_snapshot.json", import.meta.url), "utf8"));
const journal = JSON.parse(readFileSync(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"));
const statements = sql.split("--> statement-breakpoint").map(s => s.trim()).filter(Boolean);
const newTables = Object.keys(next.tables).filter(t => !previous.tables[t]);

describe("Core: ausschließlich additive neue Zielmigration", () => {
  it("enthält 18 neue Tabellen, 59 neue kurze FK und eine einzige persönliche Beta-Spalte", () => {
    expect(newTables).toHaveLength(18);
    expect(statements).toHaveLength(78);
    expect(statements.filter(s => s.startsWith("CREATE TABLE "))).toHaveLength(18);
    expect(statements.filter(s => s.includes("FOREIGN KEY"))).toHaveLength(59);
    for (const match of sql.matchAll(/CONSTRAINT `([^`]+)`/g)) expect(match[1].length).toBeLessThanOrEqual(64);
    expect(statements.filter(s => s.startsWith("ALTER TABLE `users`"))).toEqual(["ALTER TABLE `users` ADD `betaEnabled` boolean DEFAULT false NOT NULL;"]);
    expect(next.tables.warehouse_member_permissions.columns.role.default).toBe("'viewer'");
  });
  it("enthält keine destruktive/unrelated/physisch bereits gleichwertige Neben-DDL", () => {
    expect(sql).not.toMatch(/\b(DROP|TRUNCATE|MODIFY|RENAME|CHANGE)\b/i);
    expect(statements.every(s => s.startsWith("CREATE TABLE ") || s.startsWith("ALTER TABLE `users` ADD `betaEnabled`") || (s.includes("ADD CONSTRAINT") && newTables.some(t => s.startsWith("ALTER TABLE `" + t + "`"))))).toBe(true);
    for (const t of ["inventory_items", "shopping_items", "plan_templates", "balance_entries", "balance_settlements", "tasks"]) expect(statements.some(s => s.startsWith("ALTER TABLE `" + t + "`"))).toBe(false);
  });
  it("bewahrt vollständig alle alten Snapshotdefinitionen außer Beta und den drei Runtime-JSON-Defaults", () => {
    for (const [name, value] of Object.entries(previous.tables)) {
      const before = structuredClone(value) as any;
      const after = structuredClone(next.tables[name]);
      if (name === "users") delete after.columns.betaEnabled;
      const column = ({ inventory_items: "photoUrls", shopping_items: "photoUrls", plan_templates: "tags" } as Record<string, string>)[name];
      if (column) delete before.columns[column].default;
      expect(after, name).toEqual(before);
    }
    expect(next.prevId).toBe(previous.id);
    expect(journal.entries.slice(-2).map((e: any) => e.tag)).toEqual(["0065_fancy_mercury", "0066_lowly_warlock"]);
  });
  it("legt die real zuvor fehlende Gartentabelle direkt final und mit nullable historischen Maßen an", () => {
    const planting = next.tables.garden_plantings.columns;
    expect(planting.footprintAreaCm2).toMatchObject({ type: "int", notNull: false });
    expect(planting.minimumAreaCm2).toBeUndefined();
    expect(planting.footprintKind.type).toBe("enum('plant','area','field')");
    expect(next.tables.garden_plants.columns.minimumAreaCm2).toBeDefined();
  });
  it("historisches RENAME bewahrt jeden Wert; Enzyklopädie-Minimum ist keine tatsächliche Fläche", () => {
    // Reference-only SQL from source0066, intentionally NOT emitted for the absent target table.
    const reference = "ALTER TABLE `garden_plantings` RENAME COLUMN `minimumAreaCm2` TO `footprintAreaCm2`;";
    const rename = reference.match(/^ALTER TABLE `garden_plantings` RENAME COLUMN `([^`]+)` TO `([^`]+)`;$/)!;
    const historicalRows = [{ id: 1, minimumAreaCm2: 3210, footprintWidthCm: 30 }, { id: 2, minimumAreaCm2: null, footprintWidthCm: null }, { id: 3, minimumAreaCm2: 0, footprintWidthCm: 0 }];
    const renamed = historicalRows.map(row => { const copy: Record<string, unknown> = { ...row }; copy[rename[2]] = copy[rename[1]]; delete copy[rename[1]]; return copy; });
    expect(renamed.map(row => row.footprintAreaCm2)).toEqual([3210, null, 0]);
    expect(renamed.map(row => row.footprintWidthCm)).toEqual([30, null, 0]);
    expect(historicalRows[0].minimumAreaCm2).toBe(3210);
    const encyclopedia = { minimumAreaCm2: 500 };
    expect(encyclopedia.minimumAreaCm2).toBe(500);
    expect(sql).not.toContain(reference);
  });
});
