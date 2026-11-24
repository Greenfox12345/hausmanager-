import { describe, expect, it } from "vitest";
import { createShoppingInventoryDraft, selectShoppingInventoryDrafts, updateShoppingInventoryDetails, type ShoppingInventorySource } from "../shared/shoppingInventoryDrafts";

const items: ShoppingInventorySource[] = [
  { id: 1, name: "Brett", categoryId: 3, details: "Länge: 2 m\nNaturholz", quantity: "2.5", unitId: 7, photoUrls: ["https://example.com/brett.jpg"] },
  { id: 2, name: "Schrauben", categoryId: null, details: "Edelstahl" },
  { id: 3, name: "Hammer", categoryId: 3, details: null },
];

describe("Inventarentwürfe beim Einkaufsabschluss", () => {
  it("füllt bei Einzelauswahl Details voraus und aktiviert den Hinweis", () => {
    const draft = createShoppingInventoryDraft(items[0]);
    expect(draft.details).toBe(items[0].details);
    expect(draft.copiedDetailsPending).toBe(true);
    expect(draft).toMatchObject({ name: "Brett", categoryId: 3, quantity: 2.5, unitId: 7, ownershipType: "household", ownerIds: [] });
    expect(draft.photoUrls).toEqual([{ url: "https://example.com/brett.jpg", filename: "brett.jpg" }]);
  });

  it("füllt bei Sammelauswahl jeden Gegenstand unabhängig voraus", () => {
    const drafts = selectShoppingInventoryDrafts(items, {}, 9);
    expect(drafts[1].details).toBe(items[0].details);
    expect(drafts[2]).toMatchObject({ details: "Edelstahl", copiedDetailsPending: true, categoryId: 9 });
    expect(drafts[3]).toMatchObject({ details: "", copiedDetailsPending: false });
  });

  it.each([null, undefined, "", "  \n\t"])("zeigt bei leeren ursprünglichen Details (%s) keinen Hinweis", (details) => {
    const draft = createShoppingInventoryDraft({ ...items[0], details });
    expect(draft.details).toBe(details ?? "");
    expect(draft.copiedDetailsPending).toBe(false);
  });

  it("leert nur die Details des gewählten Entwurfs und entfernt dessen Hinweis", () => {
    const before = selectShoppingInventoryDrafts(items, {});
    const after = updateShoppingInventoryDetails(before, 1, "");
    expect(after[1]).toEqual({ ...before[1], details: "", copiedDetailsPending: false });
    expect(before[1].details).toBe(items[0].details);
    expect(after[2]).toBe(before[2]);
    expect(after[2].copiedDetailsPending).toBe(true);
    expect(items[0].details).toBe("Länge: 2 m\nNaturholz");
  });

  it("entfernt den Hinweis bei tatsächlicher Detailbearbeitung sofort", () => {
    const before = selectShoppingInventoryDrafts(items, {});
    const after = updateShoppingInventoryDetails(before, 1, "Länge: 1 m");
    expect(after[1]).toMatchObject({ details: "Länge: 1 m", copiedDetailsPending: false });
    expect(after[2]).toBe(before[2]);
  });

  it("aktiviert den Hinweis auch beim Zurückschreiben des ursprünglichen Texts nicht erneut", () => {
    const first = updateShoppingInventoryDetails(selectShoppingInventoryDrafts(items, {}), 1, "Neu");
    const restored = updateShoppingInventoryDetails(first, 1, items[0].details!);
    expect(restored[1].copiedDetailsPending).toBe(false);
  });

  it("behält den Hinweis bei Änderungen anderer Felder", () => {
    const before = createShoppingInventoryDraft(items[0]);
    const after = { ...before, name: "Anderes Brett", categoryId: 8, quantity: 5, ownershipType: "personal" as const, ownerIds: [4] };
    expect(after.copiedDetailsPending).toBe(true);
    expect(after.details).toBe(before.details);
  });

  it("überschreibt beim zusätzlichen Auswählen aller Gegenstände weder bearbeitete noch geleerte Details", () => {
    const before = selectShoppingInventoryDrafts(items.slice(0, 2), {});
    const edited = updateShoppingInventoryDetails(updateShoppingInventoryDetails(before, 1, ""), 2, "Überprüft");
    const all = selectShoppingInventoryDrafts(items, edited);
    expect(all[1]).toBe(edited[1]);
    expect(all[2]).toBe(edited[2]);
    expect(all[1]).toMatchObject({ details: "", copiedDetailsPending: false });
    expect(all[2]).toMatchObject({ details: "Überprüft", copiedDetailsPending: false });
    expect(all[3].name).toBe("Hammer");
    expect(selectShoppingInventoryDrafts(items, all)).toEqual(all);
  });

  it("beginnt nach Abwählen bzw. Dialogreset mit den ursprünglichen Details", () => {
    const edited = updateShoppingInventoryDetails(selectShoppingInventoryDrafts(items, {}), 1, "");
    const { 1: removed, ...remaining } = edited;
    const selectedAgain = selectShoppingInventoryDrafts([items[0]], remaining);
    expect(removed.details).toBe("");
    expect(selectedAgain[1]).toMatchObject({ details: items[0].details, copiedDetailsPending: true });
    expect(selectShoppingInventoryDrafts(items, {})[1].copiedDetailsPending).toBe(true);
  });

  it("ignoriert Detailänderungen an einem nicht vorhandenen Entwurf", () => {
    const drafts = selectShoppingInventoryDrafts(items, {});
    expect(updateShoppingInventoryDetails(drafts, 999, "Neu")).toBe(drafts);
  });

  it("kopiert Fotoobjekte ohne das Einkaufsoriginal zu verändern", () => {
    const photo = { url: "https://example.com/brett.jpg", filename: "brett.jpg" };
    const draft = createShoppingInventoryDraft({ ...items[0], photoUrls: [photo] });
    draft.photoUrls[0].filename = "neu.jpg";
    expect(photo.filename).toBe("brett.jpg");
  });
});
