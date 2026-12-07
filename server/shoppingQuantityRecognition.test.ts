import { describe, expect, it } from "vitest";
import {
  recognizeShoppingQuantity,
  type RecognitionUnit,
} from "../shared/shoppingQuantityRecognition";

const units: readonly RecognitionUnit[] = [
  { id: 1, name: "Stück", symbol: "St." },
  { id: 2, name: "Kilogramm", symbol: "kg" },
  { id: 3, name: "Gramm", symbol: "g" },
  { id: 4, name: "Liter", symbol: "l" },
  { id: 5, name: "Milliliter", symbol: "ml" },
  { id: 6, name: "Meter", symbol: "m" },
  { id: 7, name: "Zentimeter", symbol: "cm" },
  { id: 8, name: "Packung", symbol: null },
];

function resolved(name: string, quantity: number, unitId: number, unitText: string) {
  return { name, quantity, unitId, unitText, unresolvedUnit: false };
}

describe("recognizeShoppingQuantity – reine Erkennung bei der Artikelerstellung", () => {
  it.each([
    ["2 kg Mehl", "Mehl", 2, 2, "kg"],
    ["3 Packungen Milch", "Milch", 3, 8, "Packungen"],
    ["1,5 kg Mehl", "Mehl", 1.5, 2, "kg"],
    ["1.25 l Milch", "Milch", 1.25, 4, "l"],
    ["0,001 g Safran", "Safran", 0.001, 3, "g"],
    ["9999999.999 g Mehl", "Mehl", 9999999.999, 3, "g"],
    ["  2\tKG  Mehl  Type 405  ", "Mehl  Type 405", 2, 2, "KG"],
    ["2kg Mehl", "Mehl", 2, 2, "kg"],
    ["2 x 500 g Mehl", "500 g Mehl", 2, 1, "Stück"],
    ["3 × 1,5 l Milch", "1,5 l Milch", 3, 1, "Stück"],
    ["40, 70 Millimeter Oblaten", "70 Millimeter Oblaten", 40, 1, "Stück"],
    ["2 kg 3 Packungen Mehl", "3 Packungen Mehl", 2, 2, "kg"],
    ["3 Äpfel", "Äpfel", 3, 1, "Stück"],
    ["2 VARBreite × 70-mm-Profil", "VARBreite × 70-mm-Profil", 2, 1, "Stück"],
    ["3 Stück Schrauben 4 x 70 mm", "Schrauben 4 x 70 mm", 3, 1, "Stück"],
    ["5 cm Band", "Band", 5, 7, "cm"],
    ["250 ml Öl", "Öl", 250, 5, "ml"],
    ["2 meters Seil", "Seil", 2, 6, "meters"],
    ["3 paquetes leche", "leche", 3, 8, "paquetes"],
    ["2 pièces pommes", "pommes", 2, 1, "pièces"],
    ["3 adet elma", "elma", 3, 1, "adet"],
    ["２ 千克 面粉", "面粉", 2, 2, "千克"],
    ["٢٫٥ كيلوغرام طحين ٧٠", "طحين ٧٠", 2.5, 2, "كيلوغرام"],
    ["۳ عبوات حليب", "حليب", 3, 8, "عبوات"],
  ] as const)("erkennt nur das erste Präfix von %j", (input, name, quantity, unitId, unitText) => {
    expect(recognizeShoppingQuantity(input, units)).toEqual(resolved(name, quantity, unitId, unitText));
  });

  it.each([
    "Mehl 2 kg", // Ausschließlich am Anfang erkennen.
    "3D Drucker",
    "70-mm-Oblaten",
    "70 mm Oblaten", // Nicht unterstützte Produktmaße nicht zu Stück umdeuten.
    "-2 kg Mehl",
    "+2 kg Mehl",
    "0 kg Mehl",
    "1,2345 kg Mehl",
    "10000000 kg Mehl",
    "1.234,56 kg Mehl",
    "1e3 g Mehl",
    "2",
    "2 kg",
    "3 x",
    "2laktosefrei", // Angehängter Produktname ist keine Einheit „l“.
    "2kg-Mehl",
  ])("verwirft unsichere/ungültige Eingabe %j vollständig", input => {
    expect(recognizeShoppingQuantity(input, units)).toBeNull();
  });

  it("meldet bekannte, aber nicht vorhandene Einheit ohne automatische Neuanlage", () => {
    expect(recognizeShoppingQuantity("2 kilos Mehl", [])).toEqual({
      name: "Mehl", quantity: 2, unitId: null, unitText: "kilos", unresolvedUnit: true,
    });
  });

  it("fordert bei fehlender Stückeinheit sowohl für Barecount als auch x Bestätigung", () => {
    for (const input of ["3 Äpfel", "3 x Äpfel", "3, Äpfel"]) {
      expect(recognizeShoppingQuantity(input, units.filter(unit => unit.id !== 1))).toEqual({
        name: "Äpfel", quantity: 3, unitId: null, unitText: "Stück", unresolvedUnit: true,
      });
    }
  });

  it("erkennt eigene Einheiten nach vollständigem Namen oder literalem Symbol", () => {
    const custom: readonly RecognitionUnit[] = [{ id: 20, name: "Glas", symbol: "Gl." }];
    for (const label of ["Glas", "Gl."]) {
      expect(recognizeShoppingQuantity(`2 ${label} Honig`, custom)).toEqual(resolved("Honig", 2, 20, label));
    }
    // Kein allgemeines Entfernen von Plural-Endungen, kein Regex-Wildcard-Punkt.
    expect(recognizeShoppingQuantity("2 Gläser Honig", custom)).toMatchObject({
      name: "Gläser Honig", unitId: null, unitText: "Stück", unresolvedUnit: true,
    });
    expect(recognizeShoppingQuantity("2 GlX Honig", custom)?.name).toBe("GlX Honig");
  });

  it("verwechselt weder Alias-Anfänge noch ähnliche benutzerdefinierte Namen", () => {
    const custom = [...units, { id: 20, name: "Glas" }, { id: 21, name: "Gas" }];
    expect(recognizeShoppingQuantity("2 Glas Honig", custom)?.unitId).toBe(20);
    expect(recognizeShoppingQuantity("2 Gas Helium", custom)?.unitId).toBe(21);
    for (const name of ["Literflasche Milch", "kgf Messgerät", "Glasnudeln", "Gase"])
      expect(recognizeShoppingQuantity(`2 ${name}`, custom)).toEqual(resolved(name, 2, 1, "Stück"));
  });

  it("wählt die längste vollständige eigene Einheit statt eines Alias-Präfixes", () => {
    const custom = [...units, { id: 20, name: "Pack extra groß", symbol: "P+" }];
    expect(recognizeShoppingQuantity("2 Pack extra groß Müllbeutel", custom))
      .toEqual(resolved("Müllbeutel", 2, 20, "Pack extra groß"));
    expect(recognizeShoppingQuantity("2 P+ Müllbeutel", custom))
      .toEqual(resolved("Müllbeutel", 2, 20, "P+"));
  });

  it("ordnet doppelte Namen/Symbole und semantische Alias-Dubletten niemals willkürlich zu", () => {
    for (const duplicate of [
      { id: 20, name: "Kilogramm", symbol: "kg" },
      { id: 20, name: "Eigengewicht", symbol: "kg" },
      { id: 20, name: "Kilogram", symbol: "" },
    ]) {
      for (const candidates of [[...units, duplicate], [duplicate, ...units]]) {
        expect(recognizeShoppingQuantity("2 kg Mehl", candidates)).toEqual({
          name: "Mehl", quantity: 2, unitId: null, unitText: "kg", unresolvedUnit: true,
        });
      }
    }
    const duplicateCustom = [{ id: 20, name: "Korb" }, { id: 21, name: "Korb" }];
    expect(recognizeShoppingQuantity("2 Korb Äpfel", duplicateCustom)?.unresolvedUnit).toBe(true);
    expect(recognizeShoppingQuantity("2 Äpfel", [...units, { id: 20, name: "Piece" }])?.unresolvedUnit).toBe(true);
  });

  it("behandelt gleiche IDs als dieselbe Einheit und löst fremdsprachige Haushaltsnamen auf", () => {
    expect(recognizeShoppingQuantity("2 kg Mehl", [...units, { id: 2, name: "Kilogram" }]))
      .toEqual(resolved("Mehl", 2, 2, "kg"));
    expect(recognizeShoppingQuantity("2 Mehl", [{ id: 90, name: "قطعة" }]))
      .toEqual(resolved("Mehl", 2, 90, "Stück"));
    expect(recognizeShoppingQuantity("2 kg Mehl", [{ id: 91, name: "千克" }]))
      .toEqual(resolved("Mehl", 2, 91, "kg"));
  });

  it("erfordert bei widersprüchlichen Namen/Symbolen eine manuelle Zuordnung", () => {
    expect(recognizeShoppingQuantity("2 kg Mehl", [{ id: 2, name: "Gramm", symbol: "kg" }]))
      .toMatchObject({ unitId: null, unresolvedUnit: true, unitText: "kg" });
  });

  it("normalisiert weder Produktzahlen noch VAR-Texte und wertet keine Formel aus", () => {
    expect(recognizeShoppingQuantity("2 x VARBreite * ٧٠ mm", units))
      .toEqual(resolved("VARBreite * ٧٠ mm", 2, 1, "Stück"));
    for (const input of ["VARMenge kg Mehl", "1/2 kg Mehl", "2 * 500 g Mehl", "", "   "])
      expect(recognizeShoppingQuantity(input, units)).toBeNull();
  });

  it("mutiert keine Einheiten, akzeptiert readonly-Daten und liefert unabhängige Vorschläge", () => {
    const frozen = Object.freeze(units.map(unit => Object.freeze({ ...unit })));
    const before = structuredClone(frozen);
    const first = recognizeShoppingQuantity("2 kg Mehl", frozen)!;
    first.name = "Verändert";
    expect(recognizeShoppingQuantity("2 kg Mehl", frozen)).toEqual(resolved("Mehl", 2, 2, "kg"));
    expect(frozen).toEqual(before);
  });
});
