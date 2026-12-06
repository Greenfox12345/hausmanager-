import { beforeEach, describe, expect, it, vi } from "vitest";
import { Column, Param, SQL, StringChunk } from "drizzle-orm";
import {
  activityHistory,
  householdMembers,
  households,
  inventoryItems,
  shoppingItems,
} from "../drizzle/schema";
import {
  createShoppingInventoryDraft,
  updateShoppingInventoryDetails,
} from "../shared/shoppingInventoryDrafts";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import {
  runWithTransactionConnection,
  type DatabaseConnection,
} from "./dbTransactionContext";
import { shoppingRouter } from "./routers/shopping";

// Selbst bei einem versehentlichen Zugriff außerhalb des MockDb-Scopes kann
// keine echte Verbindung entstehen. Router und DB-Helfer bleiben unverändert.
const connectionGuard = vi.hoisted(() => ({
  drizzle: vi.fn(() => {
    throw new Error("Echte Datenbankverbindungen sind in diesem Test verboten");
  }),
}));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: connectionGuard.drizzle }));

const originalDetails = "  Bio, ungesüßt\nGroße Packung  ";
const source = {
  id: 21,
  householdId: 3,
  name: "Hafermilch",
  categoryId: 2,
  details: originalDetails,
  photoUrls: null,
  quantity: null,
  unitId: null,
};

type Row = Record<string, any>;
type Insert = { table: unknown; row: Record<string, unknown> };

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


/** Nur die tatsächlich benötigten Query-Endpunkte; keine SQL-/Netzwerkzugriffe. */
class MockDb {
  readonly inserts: Insert[] = [];
  readonly deletedTables: unknown[] = [];
  readonly shoppingRows = [{ ...source }];

  select() {
    return {
      from: (table: unknown) => {
        const rows =
          table === shoppingItems
            ? this.shoppingRows
            : table === households
              ? [household]
              : table === householdMembers
                ? [ownMember]
                : undefined;
        if (!rows) throw new Error("Unerwartete Tabelle im MockDb-SELECT");
        return {
          where: (condition: SQL) => {
            const selected = rows.filter(row => matchesWhere(table, row, condition));
            return {
              orderBy: async () => selected,
              limit: async (count: number) => selected.slice(0, count),
            };
          },
        };
      },
    };
  }

  insert(table: unknown) {
    if (table !== inventoryItems && table !== activityHistory) {
      throw new Error("Unerwartete Tabelle im MockDb-INSERT");
    }
    return {
      values: async (row: Record<string, unknown>) => {
        this.inserts.push({ table, row: { ...row } });
        return [{ insertId: 100 + this.inserts.length }];
      },
    };
  }

  delete(table: unknown) {
    if (table !== shoppingItems) {
      throw new Error("Unerwartete Tabelle im MockDb-DELETE");
    }
    return {
      where: async () => {
        this.deletedTables.push(table);
      },
    };
  }
}

// Spy ohne Ersatzimplementierung: auch addInventoryItem wird wirklich ausgeführt.
const inventorySubmission = vi.spyOn(db, "addInventoryItem");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("shopping.completeShopping – Details vom Inventardraft bis zum DB-Insert", () => {
  it.each([
    { label: "unverändert übernommen", details: originalDetails, edit: false },
    { label: "bearbeitet", details: "  Geprüfte Details\nNur fürs Inventar  ", edit: true },
    { label: "explizit geleert", details: "", edit: true },
  ])("erhält $label ohne Fallback auf Originaldetails", async ({ details, edit }) => {
    let drafts = { [source.id]: createShoppingInventoryDraft(source) };
    if (edit) {
      drafts = updateShoppingInventoryDetails(drafts, source.id, details);
    }
    const draft = drafts[source.id];
    expect(draft.details).toBe(details);

    // Shopping.tsx reicht itemsToInventory unverändert weiter. Ein JSON-Roundtrip
    // stellt zusätzlich sicher, dass explizit "" im transportierten Payload bleibt.
    const { copiedDetailsPending: _bannerOnly, ...inventoryDraft } = draft;
    const payload = JSON.parse(JSON.stringify({
      householdId: source.householdId,
      memberId: 4,
      itemIds: [source.id],
      itemsToInventory: [{ itemId: source.id, ...inventoryDraft }],
    }));
    expect(payload.itemsToInventory[0].details).toBe(details);

    const mockDb = new MockDb();
    const caller = shoppingRouter.createCaller({
      user,
      req: {},
      res: {},
    } as TrpcContext);
    const result = await runWithTransactionConnection(
      mockDb as unknown as DatabaseConnection,
      () => caller.completeShopping(payload),
      [],
    );

    expect(result).toEqual({ success: true });
    expect(connectionGuard.drizzle).not.toHaveBeenCalled();
    expect(inventorySubmission).toHaveBeenCalledTimes(1);
    expect(inventorySubmission).toHaveBeenCalledWith({
      householdId: source.householdId,
      memberId: 4,
      name: source.name,
      categoryId: source.categoryId,
      details,
      photoUrls: [],
      ownershipType: "household",
      ownerIds: [],
      quantity: null,
      unitId: null,
    });

    const inventoryInserts = mockDb.inserts.filter(({ table }) => table === inventoryItems);
    expect(inventoryInserts).toHaveLength(1);
    const insert = inventoryInserts[0].row;
    if (details === "") {
      // Bestehender DB-Vertrag: addInventoryItem lässt "" beim neuen INSERT aus.
      // inventoryItems.details ist nullable und ohne Default; SQL speichert NULL,
      // nicht die Originaldetails. Dieser Test behauptet keine exakte ""-Persistenz.
      expect(inventoryItems.details.notNull).toBe(false);
      expect(inventoryItems.details.hasDefault).toBe(false);
      expect(insert).not.toHaveProperty("details");
    } else {
      expect(insert.details).toBe(details);
    }
    if (edit) expect(insert.details).not.toBe(originalDetails);

    // Die Inventarbearbeitung verändert weder die Quelle noch ihre Logdetails.
    expect(mockDb.shoppingRows[0].details).toBe(originalDetails);
    expect(source.details).toBe(originalDetails);
    expect(mockDb.deletedTables).toEqual([shoppingItems]);
    const logs = mockDb.inserts.filter(({ table }) => table === activityHistory);
    expect(logs).toHaveLength(1);
    expect(logs[0].row).toMatchObject({
      metadata: {
        inventoryCount: 1,
        items: [{ name: source.name, details: originalDetails }],
      },
    });
  });
});
