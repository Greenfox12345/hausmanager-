import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createInstance } from "i18next";

// Import the real app registry without making HTTP/backend requests.
vi.mock("i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("i18next")>();
  const stub = { use() { return this; }, init: vi.fn(() => Promise.resolve(() => "")) };
  return { ...actual, default: stub };
});
import { NAMESPACES, SUPPORTED_LANGUAGES, getDateFnsLocaleSync } from "../client/src/lib/i18n";

const root = path.resolve(import.meta.dirname, "../client/public/locales");
const langs = ["de", "en", "es", "fr", "tr", "zh", "ar"];
type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.fromEntries(Object.entries(tree).flatMap(([key, value]) => {
    const name = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[name, value]] : Object.entries(flatten(value, name));
  }));
}
function read(lang: string, ns: string): Tree {
  return JSON.parse(readFileSync(path.join(root, lang, `${ns}.json`), "utf8"));
}
function params(value: string): string[] {
  return [...value.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map((match) => match[1]).sort();
}
function assertNoDuplicateKeys(raw: string): void {
  // JSON.parse validates grammar; a token stack separately catches silent key loss.
  JSON.parse(raw);
  const tokens = raw.match(/"(?:\\.|[^"\\])*"|[{}\[\]:,]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g)!;
  const stack: (Set<string> | null)[] = [];
  tokens.forEach((token, index) => {
    if (token === "{") stack.push(new Set());
    else if (token === "[") stack.push(null);
    else if (token === "}" || token === "]") stack.pop();
    else if (token.startsWith('"') && tokens[index + 1] === ":") {
      const keys = stack.at(-1)!;
      const key = JSON.parse(token);
      if (keys.has(key)) throw new Error(`Duplicate JSON key: ${key}`);
      keys.add(key);
    }
  });
}

const activityFields = ["name", "title", "details", "description", "quantity", "startDate", "endDate", "status", "notes", "borrowStartDate", "borrowEndDate", "borrowStatus"];
const activityKeys = ["activityDetails.title", ...activityFields.map(key => `activityDetails.fields.${key}`)];
const commonKeys = ["profile.betaSettings", "profile.betaDescription", "profile.betaUpdated", "profile.betaUpdateError", "beta.accessRequired", "beta.loading", "nav.garden", "nav.proWarehouse", "nav.proWarehouseDashboard", "nav.proWarehouseInventory", "auth.profile", "errors.notAuthenticated", ...activityKeys];
const lateWarehouseKeys = ["regularQuantityReconciled", "barcodeAria", "chartLegend", "printTitle", "bootstrapManager", "bootstrapError"].map(key => `warehouse.${key}`);
const statisticsKeys = ["statistics.title", "statistics.description", "statistics.completedTasks", "statistics.activities"];
const reconciliationKeys = ["title", "description", "quantityBefore", "quantityAfter", "locationCorrection", "lotCorrection"].map(key => `warehouse.quantityReconciliation.${key}`);
const plural = /_(zero|one|two|few|many|other)$/;

describe("beta integration resources: all seven real locales", () => {
  it("imports the actual app registry and preserves normal namespaces/date locales", () => {
    expect(SUPPORTED_LANGUAGES.map(lang => lang.code).sort()).toEqual([...langs].sort());
    expect(NAMESPACES).toEqual(expect.arrayContaining(["garden", "plankiste", "balance", "history", "inventory"]));
    for (const lang of langs) expect(getDateFnsLocaleSync(lang).code.split("-")[0]).toBe(lang);
  });

  it("duplicate-key detector also checks nested objects", () => {
    expect(() => assertNoDuplicateKeys('{"a":{"x":1,"x":2}}')).toThrow("Duplicate JSON key: x");
    expect(() => assertNoDuplicateKeys('{"a":{"x":1},"b":{"x":2}}')).not.toThrow();
  });

  for (const lang of langs) {
    it(`${lang}: valid duplicate-free JSON in every namespace`, () => {
      for (const filename of readdirSync(path.join(root, lang)).filter(name => name.endsWith(".json"))) {
        assertNoDuplicateKeys(readFileSync(path.join(root, lang, filename), "utf8"));
      }
    });
    it(`${lang}: every new key is present, nonempty and interpolated consistently`, () => {
      const actual = Object.fromEntries(["common", "garden", "inventory", "members", "plankiste"].map(ns => [ns, flatten(read(lang, ns))]));
      const reference = Object.fromEntries(["common", "garden", "inventory", "members", "plankiste"].map(ns => [ns, flatten(read("de", ns))]));
      const contracts: Record<string, string[]> = {
        common: commonKeys,
        garden: Object.keys(reference.garden).filter(key => !plural.test(key)),
        inventory: Object.keys(reference.inventory).filter(key => key.startsWith("warehouse.") && !plural.test(key)),
        members: statisticsKeys,
        plankiste: ["items.noCategory"],
      };
      for (const [ns, keys] of Object.entries(contracts)) for (const key of keys) {
        const value = actual[ns][key];
        expect(value, `${lang}:${ns}:${key}`).toBeTypeOf("string");
        expect(value.trim(), `${lang}:${ns}:${key}`).not.toBe("");
        expect(params(value), `${lang}:${ns}:${key}`).toEqual(params(reference[ns][key]));
      }
      expect(Object.keys(actual.inventory).filter(key => key.startsWith("warehouse.")).length).toBeGreaterThanOrEqual(214);
      for (const key of reconciliationKeys) expect(actual.inventory[key]).toBeTruthy();
      // New resource sets must be translations, not wholesale English copies.
      if (lang !== "en") for (const ns of ["garden", "inventory"]) {
        const en = flatten(read("en", ns));
        const keys = Object.keys(contracts[ns]).length ? contracts[ns] : [];
        const different = keys.filter(key => actual[ns][key] !== en[key]).length;
        expect(different / keys.length).toBeGreaterThan(0.7);
      }
    });
    it(`${lang}: new resources render without raw/de fallback`, async () => {
      const i18n = createInstance();
      const resources = { [lang]: Object.fromEntries(["garden", "common", "inventory", "members", "plankiste"].map(ns => [ns, read(lang, ns)])) };
      await i18n.init({ lng: lang, resources, fallbackLng: false, interpolation: { escapeValue: false } });
      for (const [ns, key] of [["garden", "beds.plantings"], ["garden", "encyclopedia.minimumArea"], ["garden", "plan.rotate45"], ["common", "profile.betaSettings"], ["plankiste", "items.noCategory"], ["members", "statistics.title"]]) {
        expect(i18n.t(`${ns}:${key}`)).toBe(flatten(read(lang, ns))[key]);
      }
      const description = i18n.t("inventory:warehouse.quantityReconciliation.description", { before: "10", after: "13" });
      expect(description).toContain("10");
      expect(description).toContain("13");
      expect(description).not.toContain("{{");
    });
    it(`${lang}: late ARIA/print/bootstrap/reconcile/activity/status contracts render locally`, async () => {
      const i18n = createInstance();
      await i18n.init({ lng: lang, resources: { [lang]: { inventory: read(lang, "inventory"), common: read(lang, "common") } }, fallbackLng: false, interpolation: { escapeValue: false } });
      const inventory = flatten(read(lang, "inventory"));
      const common = flatten(read(lang, "common"));
      const statusKeys = ["planned", "active", "completed", "archived"].map(status => `warehouse.inventoryStatus.${status}`);
      const movementKeys = ["initial", "inbound", "outbound", "transfer", "correction"].map(type => `warehouse.movementTypes.${type}`);
      for (const [ns, keys, resource] of [["inventory", [...lateWarehouseKeys, ...statusKeys, ...movementKeys], inventory], ["common", ["auth.profile", "errors.notAuthenticated", ...activityKeys], common]] as const) {
        for (const key of keys) {
          expect(resource[key], `${lang}:${ns}:${key}`).toBeTruthy();
          const rendered = i18n.t(`${ns}:${key}`, { code: "SYNTHETIC-128" });
          expect(rendered).toBe(resource[key].replaceAll("{{code}}", "SYNTHETIC-128"));
          expect(rendered).not.toContain("{{");
          expect(rendered).not.toContain(key);
        }
      }
      expect(params(inventory["warehouse.barcodeAria"])).toEqual(["code"]);
      expect(i18n.t("inventory:warehouse.barcodeAria", { code: "SYNTHETIC-128" })).toContain("SYNTHETIC-128");
      const correction = i18n.t("inventory:warehouse.quantityReconciliation.locationCorrection", { location: "SYNTHETIC-LOCATION", delta: "-2" });
      expect(correction).toContain("SYNTHETIC-LOCATION");
      expect(correction).toContain("-2");
      const lot = i18n.t("inventory:warehouse.quantityReconciliation.lotCorrection", { lot: "SYNTHETIC-LOT", delta: "+3" });
      expect(lot).toContain("SYNTHETIC-LOT");
      expect(lot).toContain("+3");
    });
  }

  it("Arabic renders all six plural categories for garden and new warehouse counts", async () => {
    const i18n = createInstance();
    const garden = read("ar", "garden");
    const inventory = read("ar", "inventory");
    await i18n.init({ lng: "ar", resources: { ar: { garden, inventory } }, fallbackLng: false });
    const counts = [0, 1, 2, 3, 11, 100];
    const rules = new Intl.PluralRules("ar");
    expect(new Set(counts.map(count => rules.select(count))).size).toBe(6);
    for (const count of counts) for (const [ns, base] of [["garden", "beds.plantings"], ["garden", "plan.quantity"], ...["reorderAdded", "inventoryEntries", "inventoryDifferences", "expiresIn", "reorderInDays", "labelCodesAvailable"].map(key => ["inventory", `warehouse.${key}`])]) {
      const key = `${base}_${rules.select(count)}`;
      const expected = flatten(ns === "garden" ? garden : inventory)[key];
      expect(expected, key).toBeTruthy();
      const rendered = i18n.t(`${ns}:${base}`, { count });
      expect(rendered).toBe(expected.replaceAll("{{count}}", String(count)));
      expect(rendered).not.toContain("{{");
    }
  });
});
