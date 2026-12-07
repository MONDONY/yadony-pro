import { COUNTRIES, type Country } from '@/features/auth/data/countries'
import { cleanPhone, internationalForm, toE164 as composeE164 } from '@/features/auth/lib/phone'

/** Pays proposés pour l'indicatif : la liste du portail (connexion par téléphone). */
export const DIAL_CODES: readonly Country[] = COUNTRIES

/** Chiffres significatifs minimum d'un numéro national, et maximum d'un numéro E.164 (UIT). */
const MIN_NATIONAL_DIGITS = 6
const MAX_E164_DIGITS = 15

/**
 * Compose le numéro E.164 (`+` et chiffres) d'une saisie locale et de l'indicatif choisi.
 * Le zéro de tête n'est retiré que là où c'est un préfixe interurbain (règle du portail) ; une
 * saisie déjà internationale (`+221…`, `00221…`) garde son propre indicatif. `null` si le
 * résultat n'est pas un numéro plausible (lettres, moins de 6 chiffres, plus de 15).
 */
export function toE164(dialCode: string, local: string): string | null {
  const cleaned = cleanPhone(local)
  if (!/^\+?\d+$/.test(cleaned)) return null
  const country = COUNTRIES.find((c) => c.dial === dialCode)
    ?? { code: '', flag: '', name: '', dial: dialCode, strip: false, hint: '' }
  const e164 = composeE164(country, cleaned)
  const digits = e164.length - 1
  if (digits > MAX_E164_DIGITS || !/^\+[1-9]\d+$/.test(e164)) return null
  // Saisie internationale : l'indicatif vient de la saisie, seul le total compte.
  const national = internationalForm(cleaned) ? digits - 1 : digits - (dialCode.length - 1)
  return national >= MIN_NATIONAL_DIGITS ? e164 : null
}
