/** Bestehende adaptive Schrittweiten aller Mengenbuttons. */
export function getQuantityStep(value: number): number {
  if (value >= 1000) return 500;
  if (value >= 100) return 50;
  return 1;
}

/**
 * DECIMAL-Texte zuerst numerisch lesen und gültige Bestände in Tausendsteln
 * verändern. So entstehen weder Textverkettungen noch Gleitkomma-Reststellen.
 * Echte Überpräzision bleibt unverändert und wird nicht still auf drei Stellen
 * gerundet; die serverseitige Bestandsvalidierung bleibt maßgeblich.
 */
export function adjustQuantityByStep(
  value: number | string | null | undefined,
  direction: -1 | 1,
): number {
  const current = Number(value ?? 0);
  const text = String(current);
  if (!/^\d+(?:\.\d{1,3})?$/.test(text)) return current;

  const [whole, fraction = ""] = text.split(".");
  const milli = Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
  return Math.max(0, milli + direction * getQuantityStep(current) * 1000) / 1000;
}
