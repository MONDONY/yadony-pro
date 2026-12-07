import type { BadgeVariants } from '@/components/ui/badge'
import type { ExternalParcelStatus } from '@/features/external-parcels/types'

export const STATUS_LABELS: Record<ExternalParcelStatus, string> = {
  AT_DEPARTURE_STORE: 'Au magasin',
  WITH_TRAVELER: 'Remis au voyageur',
  ARRIVED: 'Arrivé',
  DELIVERED: 'Livré',
  RETURNED: "Rendu à l'expéditeur",
  CANCELLED: 'Annulé',
  UNKNOWN: 'Statut inconnu',
}

export const STATUS_VARIANTS: Record<ExternalParcelStatus, BadgeVariants['variant']> = {
  AT_DEPARTURE_STORE: 'neutral',
  WITH_TRAVELER: 'info',
  ARRIVED: 'warning',
  DELIVERED: 'success',
  RETURNED: 'neutral',
  CANCELLED: 'neutral',
  UNKNOWN: 'neutral',
}

/** « 12,5 » : virgule décimale, deux décimales au plus. */
export function formatNumber(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',')
}

/** « 12,5 kg ». */
export function formatKg(kg: number): string {
  return `${formatNumber(kg)} kg`
}
