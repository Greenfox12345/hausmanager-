import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activityHistory,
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

type Insert = { table: unknown; row: Record<string, unknown> };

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
              ? [{ id: 3, language: "de" }]
              : undefined;
        if (!rows) throw new Error("Unerwartete Tabelle im MockDb-SELECT");
        return {
          where: () => ({
            orderBy: async () => rows,
            limit: async (count: number) => rows.slice(0, count),
          }),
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
      user: null,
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
