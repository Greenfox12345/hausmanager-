import { vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import * as schema from "../../drizzle/schema";

const dialect = new MySqlDialect();
export function createWarehouseTestDb(options: { role?: string | null; quantity?: string | null; stock?: any[]; lots?: any[] } = {}) {
  const tables: Record<string, any[]> = {};
  for (const table of Object.values(schema)) { try { const name = getTableName(table as any); if (name) tables[name] = []; } catch {} }
  Object.assign(tables, {
    households: [{ id: 12, createdBy: 101, language: "de" }],
    household_members: [{ id: 1, householdId: 12, userId: 101, isActive: true, memberName: "Alex" }, { id: 2, householdId: 12, userId: 102, isActive: true, memberName: "Sam" }],
    inventory_items: [{ id: 34, householdId: 12, name: "Mehl", quantity: options.quantity === undefined ? "10.000" : options.quantity, unitId: 1, details: "Flour" }],
    item_units: [{ id: 1, householdId: 12, name: "kg", symbol: "kg" }],
    warehouse_locations: [{ id: 4, householdId: 12, name: "Vorrat", parentLocationId: null, isArchived: false, sortOrder: 0 }, { id: 5, householdId: 12, name: "Keller", parentLocationId: null, isArchived: false, sortOrder: 1 }],
    warehouse_member_permissions: options.role === null ? [] : [{ id: 1, householdId: 12, memberId: 1, role: options.role ?? "manager" }],
    inventory_warehouse_stock: (options.stock ?? []).map(row => ({ householdId: 12, inventoryItemId: 34, minimumStock: null, ...row })),
    warehouse_lots: (options.lots ?? []).map(row => ({ householdId: 12, inventoryItemId: 34, status: "active", ...row })),
  });
  const writes: any[] = []; const reads: any[] = []; let id = 100;
  function condition(where: any, row: Record<string, any>): boolean {
    if (!where) return true;
    const compiled = dialect.sqlToQuery(where); let index = 0;
    let expression = compiled.sql.replace(/`([^`]+)`\.`([^`]+)`/g, (_m, table, column) => JSON.stringify(row[table]?.[column] ?? null));
    expression = expression.replace(/\?/g, () => JSON.stringify(compiled.params[index++] ?? null));
    expression = expression.replace(/\btrue\b/g, "true").replace(/\bfalse\b/g, "false").replace(/\bis not null\b/gi, "!== null").replace(/\bis null\b/gi, "=== null").replace(/\band\b/gi, "&&").replace(/\bor\b/gi, "||").replace(/(?<![><!=])=(?!=)/g, "===");
    expression = expression.replace(/([^()&|]+)\s+in\s*\(([^()]*)\)/gi, (_m, value, list) => `[${list}].includes(${value.trim()})`);
    if (/EXISTS|JSON_EXTRACT|COALESCE/i.test(expression)) return false;
    try { return Boolean(Function(`"use strict";return (${expression})`)()); } catch { throw new Error(`Unsupported fixture predicate: ${compiled.sql}`); }
  }
  const db: any = {
    select: vi.fn((fields?: any) => {
      let table: any; let where: any; let limit = Infinity; const joins: any[] = [];
      const rows = () => {
        let combined = (tables[getTableName(table)] ?? []).map(row => ({ [getTableName(table)]: row }));
        for (const join of joins) combined = combined.flatMap(row => {
          const matches = (tables[getTableName(join.table)] ?? []).map(other => ({ ...row, [getTableName(join.table)]: other })).filter(other => condition(join.on, other));
          return matches.length ? matches : join.left ? [{ ...row, [getTableName(join.table)]: {} }] : [];
        });
        return combined.filter(row => condition(where, row)).slice(0, limit).map(row => {
          if (!fields) return row[getTableName(table)];
          return Object.fromEntries(Object.entries(fields).map(([key, col]: any) => {
            if (col?.table) return [key, row[getTableName(col.table)]?.[col.name]];
            try { const parsed = dialect.sqlToQuery(col); return [key, parsed.params[0]]; } catch { return [key, undefined]; }
          }));
        });
      };
      const query: any = { from: (value: any) => { table = value; reads.push(value); return query; }, where: (value: any) => { where = value; return query; }, limit: (value: number) => { limit = value; return query; }, orderBy: () => query, groupBy: () => query, for: () => query, innerJoin: (table: any, on: any) => { joins.push({ table, on }); return query; }, leftJoin: (table: any, on: any) => { joins.push({ table, on, left: true }); return query; }, then: (resolve: any, reject: any) => Promise.resolve().then(rows).then(resolve, reject) };
      return query;
    }),
    insert: vi.fn((table: any) => ({ values: async (input: any) => {
      const name = getTableName(table); const values = Array.isArray(input) ? input : [input]; const first = ++id;
      for (const value of values) { const row = { id: id++, createdAt: new Date(), reversalOfMovementId: null, ...value }; (tables[name] ??= []).push(row); writes.push({ table: name, values: structuredClone(row) }); }
      return [{ insertId: first }];
    } })),
    update: vi.fn((table: any) => ({ set: (values: any) => ({ where: async (where: any) => { const name = getTableName(table); for (const row of tables[name] ?? []) if (condition(where, { [name]: row })) Object.assign(row, values); writes.push({ table: name, values }); return [{}]; } }) })),
    delete: vi.fn((table: any) => ({ where: async (where: any) => { const name = getTableName(table); tables[name] = tables[name].filter(row => !condition(where, { [name]: row })); } })),
    execute: vi.fn(async () => [[{ tableCount: 4 }]]),
  };
  let mutex = Promise.resolve();
  db.transaction = vi.fn((work: any) => {
    const run = mutex.then(async () => { const before = structuredClone(tables); const length = writes.length; try { return await work(db); } catch (error) { Object.keys(tables).forEach(key => delete tables[key]); Object.assign(tables, before); writes.splice(length); throw error; } });
    mutex = run.then(() => undefined, () => undefined); return run;
  });
  return { db, tables, writes, reads };
}
