import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TripDetailOverview from '@/features/trajets/components/TripDetailOverview.vue'
import type { Trip } from '@/features/trajets/types/index'

function trip(over: Partial<Trip> = {}): Trip {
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
    ...over,
  } as Trip
}

describe('TripDetailOverview, colis hors Yadony', () => {
  it('affiche les kilos hors Yadony sous la capacité quand il y en a', () => {
    const w = mount(TripDetailOverview, { props: { trip: trip({ externalParcelCount: 2, externalParcelKg: 12.5 }) } })
    expect(w.get('[data-test="overview-external-kg"]').text()).toBe('dont 12,5 kg de colis hors Yadony')
  })

  it('rien sans kilos hors Yadony ou sur un ancien contrat', () => {
    expect(mount(TripDetailOverview, { props: { trip: trip({ externalParcelKg: 0 }) } }).find('[data-test="overview-external-kg"]').exists()).toBe(false)
    expect(mount(TripDetailOverview, { props: { trip: trip() } }).find('[data-test="overview-external-kg"]').exists()).toBe(false)
  })
})
