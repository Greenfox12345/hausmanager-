export type RecognitionUnit = {
  id: number;
  name: string;
  symbol?: string | null;
};

export type ShoppingQuantityRecognition = {
  name: string;
  quantity: number;
  unitId: number | null;
  unitText: string;
  unresolvedUnit: boolean;
};

type UnitKind = "piece" | "pack" | "kg" | "g" | "ml" | "l" | "m" | "cm";

/**
 * Bewusste Positivliste statt Plural-Heuristik: z. B. „Glas“ und „Gas“ sind
 * verschiedene benutzerdefinierte Einheiten. Die sieben Standardsprachen
 * entsprechen den Einheitenvorgaben des Haushaltsmanagers.
 */
const UNIT_ALIASES: Record<UnitKind, readonly string[]> = {
  piece: [
    "Stück", "Stücke", "Stueck", "Stuecke", "St.", "Stk", "Stk.",
    "piece", "pieces", "pc", "pcs", "pieza", "piezas", "unidad", "unidades", "pz",
    "pièce", "pièces", "unité", "unités", "adet", "tane", "parça",
    "件", "个", "個", "只", "قطعة", "قطع", "حبة", "حبات",
  ],
  pack: [
    "Packung", "Packungen", "Paket", "Pakete", "pack", "packs", "package",
    "packages", "packet", "packets", "paquete", "paquetes", "paquet", "paquets",
    "paketler", "包", "袋", "عبوة", "عبوات", "علبة", "علب", "حزمة", "حزم", "باكيت",
  ],
  kg: [
    "kg", "Kilogramm", "Kilogramme", "Kilo", "Kilos", "kilogram", "kilograms",
    "kilogramo", "kilogramos", "kilogrammes", "公斤", "千克",
    "كيلوغرام", "كيلوغرامات", "كيلوجرام", "كيلوجرامات", "كيلو", "كغ", "كجم",
  ],
  g: [
    "g", "Gramm", "Gramme", "gram", "grams", "gramo", "gramos", "grammes",
    "克", "公克", "غرام", "غرامات", "جرام", "جرامات", "غ", "جم",
  ],
  ml: [
    "ml", "Milliliter", "milliliters", "millilitre", "millilitres",
    "mililitro", "mililitros", "mililitre", "毫升",
    "ملليلتر", "مليلتر", "ميليلتر", "مل",
  ],
  l: [
    "l", "Liter", "liters", "litre", "litres", "litro", "litros", "升", "公升",
    "لتر", "لترات", "ليتر", "ليترات", "ل",
  ],
  m: [
    "m", "Meter", "meters", "metre", "metres", "mètre", "mètres", "metro", "metros",
    "米", "公尺", "متر", "أمتار", "امتار", "م",
  ],
  cm: [
    "cm", "Zentimeter", "centimeter", "centimeters", "centimetre", "centimetres",
    "centímetro", "centímetros", "centimètre", "centimètres", "santimetre",
    "厘米", "公分", "سنتيمتر", "سنتيمترات", "سنتمتر", "سم",
  ],
};

function unitKey(text: string): string {
  return text.trim().normalize("NFC").toLowerCase();
}

const ALIAS_KINDS = new Map<string, UnitKind>();
for (const [kind, aliases] of Object.entries(UNIT_ALIASES)) {
  for (const alias of aliases) ALIAS_KINDS.set(unitKey(alias), kind as UnitKind);
}

function unitLabels(unit: RecognitionUnit): string[] {
  return [unit.name, unit.symbol ?? ""].map(text => text.trim()).filter(Boolean);
}

function unitKinds(unit: RecognitionUnit): Set<UnitKind> {
  return new Set(unitLabels(unit).flatMap(label => {
    const kind = ALIAS_KINDS.get(unitKey(label));
    return kind ? [kind] : [];
  }));
}

/** Gleiche IDs sind dieselbe Einheit; gleiche Bezeichnungen allein sind es nicht. */
function resolveUnit(
  units: readonly RecognitionUnit[],
  kind: UnitKind | undefined,
  exactLabel?: string,
): Pick<ShoppingQuantityRecognition, "unitId" | "unresolvedUnit"> {
  const candidates = units.filter(unit =>
    (exactLabel !== undefined && unitLabels(unit).some(label => unitKey(label) === exactLabel)) ||
    (kind !== undefined && unitKinds(unit).has(kind)),
  );
  const ids = new Set(candidates.map(unit => unit.id));
  // Widersprüchliche Stammdaten (z. B. Name „Gramm“, Symbol „kg“) nicht raten.
  const contradictory = candidates.some(unit => unitKinds(unit).size > 1);
  return ids.size === 1 && !contradictory
    ? { unitId: candidates[0].id, unresolvedUnit: false }
    : { unitId: null, unresolvedUnit: true };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Konstruktor statt /u-Literal: Laufzeit Node 24/Browser, Projekt-Typecheck ES5.
const NAME_START = new RegExp("^[\\p{L}\\p{N}]", "u");
function startsWithName(text: string): boolean {
  return NAME_START.test(text);
}

/**
 * Längste vollständige Bezeichnung gewinnt, auch bei mehrteiligen eigenen
 * Einheiten. Nach der Einheit muss Leerraum oder das Textende stehen: „l“ darf
 * weder „laktosefrei“ noch „Literflasche“ abschneiden. Auch chinesische Einheiten
 * benötigen hier bewusst eine Trennung vom Produktnamen, um nicht zu raten.
 */
function leadingUnit(text: string, units: readonly RecognitionUnit[]) {
  const labels = new Set([
    ...Object.values(UNIT_ALIASES).flat(),
    ...units.flatMap(unitLabels),
  ]);
  for (const label of Array.from(labels).sort((a, b) => b.length - a.length)) {
    const match = new RegExp(`^${escapeRegExp(label)}(?=$|\\s)`, "iu").exec(text);
    if (!match) continue;
    const key = unitKey(match[0]);
    return {
      text: match[0],
      rest: text.slice(match[0].length).trim(),
      ...resolveUnit(units, ALIAS_KINDS.get(key), key),
    };
  }
  return null;
}

/** Nur die Zahl normalisieren, niemals Ziffern/Schreibweise im Restnamen. */
function normalizeDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹０-９٫]/g, char => {
    if (char === "٫") return ".";
    const code = char.charCodeAt(0);
    const zero = code >= 0xff10 ? 0xff10 : code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - zero);
  });
}

/**
 * Reine Vorschlagserkennung für die Artikelerstellung, ohne Seiteneffekte.
 * Genau das erste Präfix wird entfernt. Manuelle Konflikte und unbekannte bzw.
 * mehrdeutige Einheiten muss der Aufrufer bestätigen lassen; hier entstehen
 * weder neue Einheiten noch Umrechnungen, Multiplikationen oder VAR-Auswertungen.
 * unitText enthält die geschriebene Einheit, bei impliziter Stückzahl „Stück“.
 */
export function recognizeShoppingQuantity(
  input: string,
  units: readonly RecognitionUnit[],
): ShoppingQuantityRecognition | null {
  const text = input.trim();
  const number = /^[0-9٠-٩۰-۹０-９]+(?:[.,٫][0-9٠-٩۰-۹０-９]+)?/.exec(text);
  if (!number) return null;

  const normalized = normalizeDigits(number[0]).replace(",", ".");
  const decimalPlaces = normalized.split(".")[1]?.length ?? 0;
  const quantity = Number(normalized);
  // DECIMAL(10,3): nicht still runden und niemals einen ungültigen Teil übernehmen.
  if (decimalPlaces > 3 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 9_999_999.999) {
    return null;
  }

  const tail = text.slice(number[0].length);
  const separated = /^\s/.test(tail);
  const commaSeparated = /^,\s+/.test(tail);
  let name = (commaSeparated ? tail.slice(1) : tail).trim();
  if (!name) return null;

  const pieces = (): ShoppingQuantityRecognition => ({
    name,
    quantity,
    unitText: "Stück",
    ...resolveUnit(units, "piece"),
  });

  // Ein Trennkomma beendet das Präfix: „40, 70 Millimeter Oblaten“ bleibt 40 Stück.
  if (commaSeparated) return startsWithName(name) ? pieces() : null;

  const multiplier = /^[x×](?:\s+|$)/i.exec(name);
  if (multiplier) {
    name = name.slice(multiplier[0].length).trim();
    return startsWithName(name) ? pieces() : null;
  }

  const explicitUnit = leadingUnit(name, units);
  if (explicitUnit) {
    if (!startsWithName(explicitUnit.rest)) return null;
    return {
      name: explicitUnit.rest,
      quantity,
      unitId: explicitUnit.unitId,
      unitText: explicitUnit.text,
      unresolvedUnit: explicitUnit.unresolvedUnit,
    };
  }

  // „3D“, „70-mm“, Potenzen, Brüche und Formeln sind keine sicheren Stückzahlen.
  if (!separated || !startsWithName(name)) return null;
  // Nicht unterstützte nahe Maße nicht versehentlich zu Stück umdeuten. Eigene
  // exakt passende Einheiten wurden oben bereits berücksichtigt.
  if (/^(?:mm|millimeter|millimeters|millimetre|millimetres|millimètre|millimètres|millimetro|milímetro|milímetros|mg|milligramm|milligram|milligrams|km|kilometer|kilometre)(?=$|\s)/i.test(name)) {
    return null;
  }
  return pieces();
}
