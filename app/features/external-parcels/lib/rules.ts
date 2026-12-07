import type { Trip, TripStatus } from '@/features/trajets/types/index'
import type { ExternalParcel } from '@/features/external-parcels/types'

const CREATABLE_TRIP_STATUSES: readonly TripStatus[] = ['ACTIVE', 'FULL', 'IN_PROGRESS']
const CANCELLABLE_TRIP_STATUSES: readonly TripStatus[] = ['ACTIVE', 'FULL']

/**
 * La fonction n'existe que si la fiche du trajet porte `externalParcelCount` : drapeau du back
 * allumé et lecteur membre de l'équipe. Absent = ancien contrat ou fonction éteinte.
 */
export function isExternalParcelsOn(trip: Pick<Trip, 'externalParcelCount'>): boolean {
  return trip.externalParcelCount != null
}

/**
 * Création possible sur un trajet publié au kilo, non dédié, avec des kilos libres (ou une
 * capacité libre). Le back reste juge : ce test ne fait que cacher un bouton voué au refus.
 */
export function canAddExternalParcel(trip: Trip): boolean {
  if (!isExternalParcelsOn(trip)) return false
  if (!CREATABLE_TRIP_STATUSES.includes(trip.status)) return false
  // Trajet au m³ : pas de kilos.
  if (trip.availableWeightKg == null) return false
  // Trajet dédié : une part est réservée à la négociation.
  if ((trip.reservedKg ?? 0) > 0) return false
  if (trip.capacityUnit !== 'KG_FREE' && trip.availableWeightKg <= 0) return false
  return true
}

/** « J'ai livré » : le colis est arrivé. */
export function canDeliver(p: Pick<ExternalParcel, 'status'>): boolean {
  return p.status === 'ARRIVED'
}

/** « Rendu à l'expéditeur » : tant que le colis n'est pas livré. */
export function canReturn(p: Pick<ExternalParcel, 'status'>): boolean {
  return p.status === 'AT_DEPARTURE_STORE' || p.status === 'WITH_TRAVELER' || p.status === 'ARRIVED'
}

/** Jour local au format ISO (`2026-12-07`), comparable à `Trip.departureDate`. */
function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * « Annuler » : avant l'arrivée, sur un trajet ACTIVE ou FULL dont le jour de départ n'est pas
 * passé (le back refuse sinon, `departed()`).
 */
export function canCancel(
  p: Pick<ExternalParcel, 'status'>,
  trip: Pick<Trip, 'status' | 'departureDate'>,
  now: Date = new Date(),
): boolean {
  return (p.status === 'AT_DEPARTURE_STORE' || p.status === 'WITH_TRAVELER')
    && CANCELLABLE_TRIP_STATUSES.includes(trip.status)
    && trip.departureDate.slice(0, 10) >= isoDay(now)
}

/** Colis encore en cours : ni livré, ni rendu, ni annulé. */
export function isOpen(p: Pick<ExternalParcel, 'status'>): boolean {
  return p.status === 'AT_DEPARTURE_STORE' || p.status === 'WITH_TRAVELER' || p.status === 'ARRIVED'
}
