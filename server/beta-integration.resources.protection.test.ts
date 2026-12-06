import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";

const root = path.resolve(import.meta.dirname, "..");
const langs = ["de", "en", "es", "fr", "tr", "zh", "ar"];
type Tree = { [key: string]: string | Tree };
function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.fromEntries(Object.entries(tree).flatMap(([key, value]) => {
    const name = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[name, value]] : Object.entries(flatten(value, name));
  }));
}
function resource(lang: string, ns: string): Record<string, string> {
  return flatten(JSON.parse(readFileSync(path.join(root, "client/public/locales", lang, `${ns}.json`), "utf8")));
}

describe("resources: preserve newer target behavior and scope garden styles", () => {
  it("touch/overscroll rules affect only stable garden canvas/handle selectors", () => {
    const css = postcss.parse(readFileSync(path.join(root, "client/src/index.css"), "utf8"));
    const touchSelectors: string[] = [];
    css.walkRules(rule => {
      const declarations = rule.nodes.filter(node => node.type === "decl");
      if (!declarations.some(node => node.type === "decl" && ["touch-action", "overscroll-behavior"].includes(node.prop))) return;
      for (const selector of rule.selectors) {
        touchSelectors.push(selector);
        expect(selector).toMatch(/^\.garden-bed-canvas(?:\s+\.garden-bed-handle)?$/);
      }
      expect(declarations).toEqual(expect.arrayContaining([
        expect.objectContaining({ prop: "touch-action", value: "none" }),
        expect.objectContaining({ prop: "overscroll-behavior", value: "contain" }),
      ]));
    });
    expect(touchSelectors).toEqual([".garden-bed-canvas", ".garden-bed-canvas .garden-bed-handle"]);
    css.walkRules(rule => {
      expect(rule.selector).not.toMatch(/aria-label[^\]]*45/);
      expect(rule.selector).not.toMatch(/^\.cursor-grab(?:bing)?(?:\s|,|$)/);
    });
  });

  it("garden emits both stable style hooks without CSS overriding rotated inline anchors", () => {
    const source = readFileSync(path.join(root, "client/src/components/GardenBedCanvas.tsx"), "utf8");
    expect(source).toContain("garden-bed-canvas");
    expect(source).toContain("garden-bed-handle");
    const css = readFileSync(path.join(root, "client/src/index.css"), "utf8");
    const gardenBlock = css.slice(css.indexOf("/* Beta garden:"));
    expect(gardenBlock).not.toMatch(/(?:top|bottom|left|right|transform)\s*:/);
    expect(gardenBlock).not.toContain("!important");
    expect(css).toContain('[dir="rtl"] body');
  });

  for (const lang of langs) {
    it(`${lang}: every literal new warehouse consumer key exists in the actual locale`, () => {
      const dir = path.join(root, "client/src/components");
      const components = readdirSync(dir).filter(file => /^(?:Warehouse|Barcode|QuickStock)/.test(file) && file.endsWith(".tsx") && !file.includes(".test."));
      const files = [...components.map(file => path.join(dir, file)), ...["Home", "Inventory", "InventoryDetail"].map(file => path.join(root, "client/src/pages", `${file}.tsx`))];
      const keys = resource(lang, "inventory");
      let checked = 0;
      for (const file of files) {
        const text = readFileSync(file, "utf8");
        for (const match of text.matchAll(/["'](?:inventory:)?(warehouse\.[^"'`{}]+)["']/g)) {
          expect(keys[match[1]], `${lang}:${match[1]} (${path.basename(file)})`).toBeTruthy();
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(150);
    });

    it(`${lang}: normal balance/history/shopping/variables remain available`, () => {
      const balance = resource(lang, "balance");
      expect(Object.keys(balance).length).toBeGreaterThanOrEqual(109);
      const history = resource(lang, "history");
      expect(Object.keys(history).length).toBeGreaterThanOrEqual(63);
      const shopping = resource(lang, "shopping");
      for (const key of ["fields.notes", "fields.notesPlaceholder", "fields.detailsPlaceholder", "fields.project", "fields.task", "fields.noProject", "fields.noTask", "completeDialog.copiedDetailsNotice", "completeDialog.clearCopiedDetails"]) {
        expect(shopping[key], `${lang}:shopping:${key}`).toBeTruthy();
      }
      const plankiste = resource(lang, "plankiste");
      for (const key of ["items.add", "items.title", "items.notes", "items.details", "items.detailsPlaceholder", "variables.adoptTitle", "variables.adoptConfirm", "variables.inputScopeRuntime", "taskItems.deleteDependencies", ...["inputTask", "startBlocked", "unresolvedTask", "noInputTask", "previousPhaseRequired", "shoppingNeedsValue"].map(key => `project.variableAvailability.${key}`)]) {
        expect(plankiste[key], `${lang}:plankiste:${key}`).toBeTruthy();
      }
    });
  }

  it("preserves exact newer German/English shopping and plan-item wording", () => {
    expect(resource("de", "shopping")["fields.notesPlaceholder"]).toBe("Details zum Artikel (optional)");
    expect(resource("en", "shopping")["fields.notesPlaceholder"]).toBe("Item details (optional)");
    expect(resource("de", "plankiste")).toMatchObject({ "items.add": "Artikel hinzufügen", "items.title": "Einkaufsartikel", "items.notes": "Details zum Artikel (optional)" });
    expect(resource("en", "plankiste")).toMatchObject({ "items.add": "Add item", "items.title": "Shopping items", "items.notes": "Item details (optional)" });
  });
});
