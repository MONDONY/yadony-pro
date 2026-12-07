import { extractProblem, TECHNICAL_ERROR_PATTERN } from '@/lib/apiError'

// Codes d'erreur du paquet `company` du back (RFC 7807, champ `code`), traduits pour le patron.
const MESSAGES: Record<string, string> = {
  'company-required': 'Ce compte n’est pas une société.',
  'store-not-found': 'Ce magasin n’existe plus ou a été archivé.',
  'store-in-use': 'Ce magasin est le départ ou l’arrivée d’un trajet en cours : terminez ou modifiez ces trajets avant de l’archiver.',
  'store-limit-reached': 'Vous avez atteint le nombre maximal de magasins actifs.',
  'store-hours-invalid': 'Les horaires sont invalides : vérifiez chaque jour.',
  'store-phone-invalid': 'Numéro invalide : utilisez le format international, par exemple +221771234567.',
  'store-timezone-invalid': 'Ce fuseau horaire n’est pas reconnu.',
  'store-required-for-storekeeper': 'Choisissez le magasin du magasinier.',
  'store-not-allowed-for-traveler': 'Un voyageur n’est pas rattaché à un magasin.',
  'store-not-active': 'Le magasin de cette personne est archivé : changez son magasin avant de confirmer.',
  'user-not-found': 'Aucun compte Yadony ne correspond à ce pseudo.',
  'recipient-lookup-quota': 'Trop de recherches de pseudo à la suite. Réessayez dans un moment.',
  'company-member-self': 'Vous ne pouvez pas vous inviter vous-même.',
  'company-member-exists': 'Cette personne fait déjà partie de votre équipe avec ce rôle.',
  'company-member-not-found': 'Ce membre n’existe plus dans votre équipe.',
  'company-member-forbidden': 'Vous ne pouvez pas modifier ce membre.',
  'company-member-state': 'Cette action n’est plus possible dans l’état actuel de l’invitation.',
  'company-invitation-limit': 'Trop d’invitations sans réponse : annulez-en avant d’en envoyer d’autres.',
  'company-invitation-cooldown': 'Cette personne ne peut pas être réinvitée pour l’instant. Réessayez dans quelques jours.',
  'invite-link-limit-reached': 'Trop de liens actifs : révoquez-en avant d’en créer un nouveau.',
  'invite-link-not-found': 'Ce lien n’existe plus.',
  'wrong-store': 'Ce magasin n’est pas le vôtre.',
  'storekeeper-kyc-required': 'Ce magasinier doit d’abord vérifier son identité.',
}

/** `store-not-found` reçu en changeant le magasin d'un membre : c'est le magasin cible qui a disparu. */
export const STORE_GONE = 'Ce magasin n’est plus disponible.'

/** Message affichable d'une erreur API : code connu, sinon `detail` non technique, sinon le repli. */
export function societeErrorMessage(e: unknown, fallback: string): string {
  const { code, detail } = extractProblem(e)
  if (code && MESSAGES[code]) return MESSAGES[code]
  if (detail && !TECHNICAL_ERROR_PATTERN.test(detail)) return detail
  return fallback
}

export function problemCode(e: unknown): string | null {
  return extractProblem(e).code
}

/** Code HTTP d'une erreur $fetch (`status`, `statusCode` ou `response.status`). */
export function httpStatusOf(e: unknown): number | null {
  const err = e as { status?: unknown; statusCode?: unknown; response?: { status?: unknown } } | null
  const value = err?.status ?? err?.statusCode ?? err?.response?.status
  return typeof value === 'number' ? value : null
}

/** Champ du formulaire de magasin visé par un refus de validation du back. */
const STORE_FIELD_BY_CODE: Record<string, string> = {
  'store-hours-invalid': 'hours',
  'store-phone-invalid': 'phone',
  'store-timezone-invalid': 'timezone',
}

export function storeFieldFor(e: unknown): string | null {
  const code = problemCode(e)
  return code ? (STORE_FIELD_BY_CODE[code] ?? null) : null
}
