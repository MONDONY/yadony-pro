/** Bornes du back (`CreateExternalParcelRequest`). */
export const MAX_NAME_LENGTH = 80
export const MAX_CATEGORY_LENGTH = 40
export const MIN_WEIGHT_KG = 0.1
export const MAX_WEIGHT_KG = 10_000

/**
 * Poids saisi (virgule ou point), ≥ 0,1 et < 10 000, deux décimales au plus ; null sinon.
 * Une saisie « 12 kg » ou « 1e3 » est refusée : seuls chiffres et séparateur comptent.
 */
export function parseWeightKg(raw: string): number | null {
  const text = raw.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const n = Number(text)
  return n >= MIN_WEIGHT_KG && n < MAX_WEIGHT_KG ? n : null
}
