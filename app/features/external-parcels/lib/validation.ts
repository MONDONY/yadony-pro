/** Bornes du back (`CreateExternalParcelRequest`) et de l'envoi de photo. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
export const MAX_NAME_LENGTH = 80
export const MAX_CATEGORY_LENGTH = 40
export const MIN_WEIGHT_KG = 0.1
export const MAX_WEIGHT_KG = 10_000

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif']
const PHOTO_EXTENSIONS = /\.(jpe?g|png|heic|heif)$/i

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

/** Message d'erreur d'une photo choisie, ou null si elle peut partir. */
export function checkPhoto(file: File): string | null {
  const typeOk = PHOTO_TYPES.includes(file.type.toLowerCase())
  // Certains navigateurs ne donnent pas de type aux fichiers HEIC : l'extension fait foi.
  if (!typeOk && !(file.type === '' && PHOTO_EXTENSIONS.test(file.name))) {
    return 'Format non pris en charge : JPEG, PNG ou HEIC.'
  }
  if (file.size > MAX_PHOTO_BYTES) return 'Photo trop lourde : 10 Mo au maximum.'
  return null
}
