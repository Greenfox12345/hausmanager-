import { mergeShoppingDetails } from "./shoppingDetails";

export type ShoppingInventorySource = {
  id: number;
  name: string;
  details?: string | null;
  /** Nur für Einkaufsdaten aus älteren Versionen. */
  notes?: string | null;
  categoryId: number | null;
  photoUrls?: unknown;
  quantity?: string | null;
  unitId?: number | null;
};

export type ShoppingInventoryDraft = {
  name: string;
  categoryId: number;
  details: string;
  /** Nur eine unverändert übernommene, nicht leere Beschreibung benötigt den Hinweis. */
  copiedDetailsPending: boolean;
  photoUrls: { url: string; filename: string }[];
  ownershipType: "personal" | "household";
  ownerIds: number[];
  quantity: number | null;
  unitId: number | null;
};

function normalizePhotos(value: unknown): ShoppingInventoryDraft["photoUrls"] {
  if (!Array.isArray(value)) return [];
  return value.map((photo) => {
    if (photo && typeof photo === "object" && "url" in photo && "filename" in photo) {
      return { url: String(photo.url), filename: String(photo.filename) };
    }
    if (typeof photo === "string") return { url: photo, filename: photo.split("/").pop() || "unknown.jpg" };
    return { url: String(photo), filename: "unknown.jpg" };
  });
}

/** Eigenständiger Entwurf: keine Änderungen am ursprünglichen Einkaufsartikel. */
export function createShoppingInventoryDraft(item: ShoppingInventorySource, fallbackCategoryId = 0): ShoppingInventoryDraft {
  const details = mergeShoppingDetails(item.details, item.notes);
  return {
    name: item.name,
    categoryId: item.categoryId || fallbackCategoryId,
    details,
    copiedDetailsPending: details.trim().length > 0,
    photoUrls: normalizePhotos(item.photoUrls),
    ownershipType: "household",
    ownerIds: [],
    quantity: item.quantity ? parseFloat(item.quantity) : null,
    unitId: item.unitId ?? null,
  };
}

/** „Alle auswählen“ darf bereits bearbeitete oder geleerte Details nicht überschreiben. */
export function selectShoppingInventoryDrafts(items: ShoppingInventorySource[], current: Record<number, ShoppingInventoryDraft>, fallbackCategoryId = 0): Record<number, ShoppingInventoryDraft> {
  const result: Record<number, ShoppingInventoryDraft> = {};
  for (const item of items) result[item.id] = current[item.id] ?? createShoppingInventoryDraft(item, fallbackCategoryId);
  return result;
}

/** Die erste tatsächliche Bearbeitung oder das bewusste Leeren bestätigt die Details. */
export function updateShoppingInventoryDetails(current: Record<number, ShoppingInventoryDraft>, itemId: number, details: string): Record<number, ShoppingInventoryDraft> {
  const draft = current[itemId];
  if (!draft) return current;
  return { ...current, [itemId]: { ...draft, details, copiedDetailsPending: false } };
}
