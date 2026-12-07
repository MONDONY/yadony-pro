import { describe, it, expect } from 'vitest'
import {
  isExternalParcelsOn,
  canAddExternalParcel,
  canDeliver,
  canReturn,
  canCancel,
  isOpen,
} from '@/features/external-parcels/lib/rules'
import type { ExternalParcel, ExternalParcelStatus } from '@/features/external-parcels/types'
import type { Trip } from '@/features/trajets/types/index'

function trip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 't1', status: 'ACTIVE',
    departureCity: { placeId: '', label: 'Paris', lat: 0, lng: 0 },
    arrivalCity: { placeId: '', label: 'Dakar', lat: 0, lng: 0 },
    departureDate: '2026-12-20', departureTime: null, arrivalTime: null, arrivalDate: null,
    transportMode: 'PLANE',
    pickupPlace: { placeId: '', label: 'a', lat: 0, lng: 0 },
    dropoffPlace: { placeId: '', label: 'b', lat: 0, lng: 0 },
    availableWeightKg: 14, usedWeightKg: 26, volumeCapacityM3: null, availableVolumeM3: null, pricePerM3: null,
    capacityUnit: 'KG_EXACT', pricingMode: 'KG', negotiable: false, currency: 'EUR', pricePerKg: 8,
    acceptedCategories: [], refusedCategories: [], senderNote: null, cashAccepted: false,
    handoverDeadline: null, confirmedParcelCount: 0, pendingBidCount: 0, reservedRevenueEuros: 0,
    createdAt: '2026-12-01T00:00:00Z',
    externalParcelCount: 1, externalParcelKg: 18,
    ...overrides,
  } as Trip
}

function parcel(status: ExternalParcelStatus): ExternalParcel {
  return {
    id: 'p', announcementId: 't1', trackingNumber: 'n', status, weightKg: 1, contentCategory: 'c',
    photoUrl: null, senderName: 's', senderPhone: '+1', recipientName: 'r', recipientPhone: '+2',
    createdAt: '2026-12-01T00:00:00', arrivedAt: null, deliveredAt: null,
  }
}

describe('isExternalParcelsOn', () => {
  it('vrai seulement si externalParcelCount est défini', () => {
    expect(isExternalParcelsOn(trip())).toBe(true)
    expect(isExternalParcelsOn(trip({ externalParcelCount: 0 }))).toBe(true)
    expect(isExternalParcelsOn(trip({ externalParcelCount: null }))).toBe(false)
    expect(isExternalParcelsOn(trip({ externalParcelCount: undefined }))).toBe(false)
  })
})

describe('canAddExternalParcel', () => {
  it('vrai sur un trajet au kilo actif avec des kilos libres', () => {
    expect(canAddExternalParcel(trip())).toBe(true)
    expect(canAddExternalParcel(trip({ status: 'FULL', availableWeightKg: 0, capacityUnit: 'KG_FREE' }))).toBe(true)
    expect(canAddExternalParcel(trip({ status: 'IN_PROGRESS' }))).toBe(true)
  })

  it('faux si la fonction est éteinte', () => {
    expect(canAddExternalParcel(trip({ externalParcelCount: undefined }))).toBe(false)
  })

  it.each(['DRAFT', 'COMPLETED', 'CANCELLED'] as const)('faux sur un trajet %s', (status) => {
    expect(canAddExternalParcel(trip({ status }))).toBe(false)
  })

  it('faux pour un trajet au m³', () => {
    expect(canAddExternalParcel(trip({ availableWeightKg: null, volumeCapacityM3: 12, availableVolumeM3: 5 }))).toBe(false)
  })

  it('faux pour un trajet avec une part réservée à la négociation', () => {
    expect(canAddExternalParcel(trip({ reservedKg: 5 }))).toBe(false)
    expect(canAddExternalParcel(trip({ reservedKg: 0 }))).toBe(true)
  })

  it('faux sans kilo libre, sauf capacité libre', () => {
    expect(canAddExternalParcel(trip({ availableWeightKg: 0 }))).toBe(false)
    expect(canAddExternalParcel(trip({ availableWeightKg: 0, capacityUnit: 'KG_FREE' }))).toBe(true)
  })
})

describe('actions sur un colis', () => {
  it('canDeliver seulement si ARRIVED', () => {
    expect(canDeliver(parcel('ARRIVED'))).toBe(true)
    for (const s of ['AT_DEPARTURE_STORE', 'WITH_TRAVELER', 'DELIVERED', 'RETURNED', 'CANCELLED', 'UNKNOWN'] as const) {
      expect(canDeliver(parcel(s))).toBe(false)
    }
  })

  it('canReturn au magasin, avec le voyageur ou arrivé', () => {
    for (const s of ['AT_DEPARTURE_STORE', 'WITH_TRAVELER', 'ARRIVED'] as const) expect(canReturn(parcel(s))).toBe(true)
    for (const s of ['DELIVERED', 'RETURNED', 'CANCELLED', 'UNKNOWN'] as const) expect(canReturn(parcel(s))).toBe(false)
  })

  it('canCancel avant arrivée, sur un trajet ACTIVE ou FULL pas encore parti', () => {
    const now = new Date(2026, 11, 7, 15, 0)
    const t = (status: Trip['status'], departureDate = '2026-12-20') => ({ status, departureDate })
    expect(canCancel(parcel('AT_DEPARTURE_STORE'), t('ACTIVE'), now)).toBe(true)
    expect(canCancel(parcel('WITH_TRAVELER'), t('FULL'), now)).toBe(true)
    expect(canCancel(parcel('WITH_TRAVELER'), t('IN_PROGRESS'), now)).toBe(false)
    expect(canCancel(parcel('ARRIVED'), t('ACTIVE'), now)).toBe(false)
    expect(canCancel(parcel('DELIVERED'), t('ACTIVE'), now)).toBe(false)
  })

  it('canCancel : refusé dès que le jour de départ est passé, permis le jour même', () => {
    const now = new Date(2026, 11, 7, 15, 0)
    expect(canCancel(parcel('WITH_TRAVELER'), { status: 'ACTIVE', departureDate: '2026-12-06' }, now)).toBe(false)
    expect(canCancel(parcel('WITH_TRAVELER'), { status: 'ACTIVE', departureDate: '2026-12-07' }, now)).toBe(true)
    expect(canCancel(parcel('WITH_TRAVELER'), { status: 'ACTIVE', departureDate: '2026-12-07T10:00:00' }, now)).toBe(true)
    expect(canCancel(parcel('WITH_TRAVELER'), { status: 'ACTIVE', departureDate: '2027-01-02' }, now)).toBe(true)
  })

  it('isOpen tant que le colis n\'est pas clos', () => {
    for (const s of ['AT_DEPARTURE_STORE', 'WITH_TRAVELER', 'ARRIVED'] as const) expect(isOpen(parcel(s))).toBe(true)
    for (const s of ['DELIVERED', 'RETURNED', 'CANCELLED'] as const) expect(isOpen(parcel(s))).toBe(false)
  })
})
