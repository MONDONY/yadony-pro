const ZONE = /(Z|[+-]\d{2}:?\d{2})$/i
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

function dateTimeFormat(timeZone?: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone,
  })
}

/**
 * Le back renvoie des `LocalDateTime` en UTC sans décalage (« 2026-12-06T10:30:00 ») : sans fuseau, `Date` les
 * lirait à l'heure locale. On ajoute `Z` pour les interpréter en UTC.
 */
export function parseBackDate(value: string): Date {
  return new Date(DATE_ONLY.test(value) || ZONE.test(value) ? value : `${value}Z`)
}

/** « 07/12/2026 14:30 » à l'heure du navigateur (ou du fuseau demandé), « - » si la date manque ou est illisible. */
export function formatDateTime(value: string | null | undefined, timeZone?: string): string {
  if (!value) return '-'
  const d = parseBackDate(value)
  return Number.isNaN(d.getTime()) ? '-' : dateTimeFormat(timeZone).format(d).replace(',', '')
}

/** Date seule (« 2026-12-10 », `LocalDate`) : jour calendaire, sans décalage de fuseau. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '-'
  const d = parseBackDate(value)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: DATE_ONLY.test(value) ? 'UTC' : undefined }).format(d)
}
