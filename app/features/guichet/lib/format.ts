import { parseBackDate } from '@/features/societe/lib/format'

/** « 09:15 » à l'heure du navigateur, « - » si l'heure manque ou est illisible. */
export function formatTime(value: string | null | undefined): string {
  if (!value) return '-'
  const d = parseBackDate(value)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(d)
}
