import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const mockApiFn = vi.fn()

vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ idToken: 'tok', clear: vi.fn() }),
}))

const gridContext = {
  grid: { tiers: [{ fromEur: 0, rate: 0.07 }, { fromEur: 100, rate: 0.06 }], minimums: { EUR: 1, XOF: 650 } },
  rate: null,
}
let mockContext: { grid: typeof gridContext.grid | null; rate: number | null } = { grid: null, rate: 0.05 }
vi.mock('@/composables/useCommissionContext', () => ({
  useCommissionContext: () => ({ getContext: async () => mockContext }),
}))

const fakeTrip = {
  id: 'trip-1', travelerId: 'u1', departureCity: 'Paris', arrivalCity: 'Dakar',
  departureDate: '2026-06-01', departureTime: null, arrivalTime: null, transportMode: 'PLANE',
  pickupAddress: { label: '12 rue de la Paix', lat: 48.86, lng: 2.33 },
  deliveryAddress: { label: 'Aéroport CDG', lat: 49.01, lng: 2.55 },
  availableKg: 15, totalKg: 15, pricePerKg: 7, status: 'ACTIVE',
  pendingBidCount: 0, confirmedParcelCount: 0, senderNote: null,
  acceptedContentTypes: [], refusedTypes: [], acceptedPaymentMethods: ['STRIPE'],
  cashAccepted: false, createdAt: '2026-05-01T12:00:00', updatedAt: '2026-05-01T12:00:00',
}

const payload = {
  departureCity: 'Paris', arrivalCity: 'Dakar',
  departureDate: '2026-06-01', departureTime: null, arrivalTime: null, transportMode: 'PLANE' as const,
  pickupAddress: { label: '12 rue de la Paix', lat: 48.86, lng: 2.33 },
  deliveryAddress: { label: 'Aéroport CDG', lat: 49.01, lng: 2.55 },
  availableKg: 15, pricePerKg: 7, description: null,
  acceptedContentTypes: [], refusedTypes: [], acceptedPaymentMethods: ['STRIPE'],
}


function fakeDetailBase() {
  return {
    id: 'trip-42', travelerId: 'user-1', departureCity: 'Paris', arrivalCity: 'Dakar',
    departureDate: '2026-08-01', departureTime: null, arrivalTime: null,
    pickupAddress: { label: 'Paris', lat: 48.85, lng: 2.35 },
    deliveryAddress: { label: 'Dakar', lat: 14.69, lng: -17.44 },
    availableKg: 15, totalKg: 20, pricePerKg: 8, transportMode: 'PLANE', status: 'ACTIVE',
    pendingBidCount: 3, confirmedParcelCount: 1, senderNote: null,
    acceptedContentTypes: [], refusedTypes: [], acceptedPaymentMethods: ['STRIPE'], cashAccepted: false,
    createdAt: '2026-05-01T12:00:00', updatedAt: '2026-05-01T12:00:00', bidsCount: 4, traveler: null,
  }
}

describe('tripsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockContext = { grid: null, rate: 0.05 }
    setActivePinia(createPinia())
  })

  it('listTrips calls /announcements with no query when filter is TOUS', async () => {
    mockApiFn.mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const result = await svc.listTrips({ filter: 'TOUS' })
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/my', { query: {} })
    expect(result.content).toEqual([])
  })

  it('un trajet bateau au m³ se lit sans kilos ni prix au kilo, sans NaN', async () => {
    mockApiFn.mockResolvedValue({
      content: [{
        ...fakeTrip, transportMode: 'BOAT', availableKg: null, totalKg: null, pricePerKg: null,
        arrivalDate: '2026-12-20', arrivalDateMax: '2026-12-30',
        volumeCapacityM3: 12, availableVolumeM3: 7.5, pricePerM3: 120,
      }],
      totalElements: 1, totalPages: 1, number: 0, size: 10,
    })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const [trip] = (await tripsService().listTrips({ filter: 'TOUS' })).content
    expect(trip).toMatchObject({
      transportMode: 'BOAT',
      availableWeightKg: null,
      usedWeightKg: null,
      pricePerKg: null,
      arrivalDateMax: '2026-12-30',
      volumeCapacityM3: 12,
      availableVolumeM3: 7.5,
      pricePerM3: 120,
    })
  })

  it('un trajet avion garde ses kilos et ne porte aucun volume', async () => {
    mockApiFn.mockResolvedValue({ content: [{ ...fakeTrip, availableKg: 10, totalKg: 15 }], totalElements: 1, totalPages: 1, number: 0, size: 10 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const [trip] = (await tripsService().listTrips({ filter: 'TOUS' })).content
    expect(trip).toMatchObject({ availableWeightKg: 10, usedWeightKg: 5, pricePerKg: 7, volumeCapacityM3: null, pricePerM3: null })
  })

  it('listTrips maps ACTIFS filter to status=ACTIVE', async () => {
    mockApiFn.mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.listTrips({ filter: 'ACTIFS', page: 0, size: 20 })
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/my', {
      query: { status: 'ACTIVE', page: '0', size: '20' },
    })
  })

  it('createAnnouncement POSTs to /announcements', async () => {
    mockApiFn.mockResolvedValue(fakeTrip)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const result = await svc.createAnnouncement(payload)
    expect(mockApiFn).toHaveBeenCalledWith('/announcements', { method: 'POST', body: payload })
    expect(result.id).toBe('trip-1')
    expect(result.availableWeightKg).toBe(15)
  })

  it('createAnnouncement et updateAnnouncement transmettent les champs bateau tels quels', async () => {
    const boatPayload = {
      ...payload, transportMode: 'BOAT' as const, availableKg: null, pricePerKg: null,
      capacityUnit: 'KG_EXACT' as const, volumeCapacityM3: 12, pricePerM3: 600,
      arrivalDate: '2026-07-10', arrivalDateMax: '2026-07-25',
    }
    mockApiFn.mockResolvedValue({ ...fakeTrip, transportMode: 'BOAT', availableKg: null, pricePerKg: null, volumeCapacityM3: 12, pricePerM3: 600 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const created = await svc.createAnnouncement(boatPayload)
    expect(mockApiFn).toHaveBeenCalledWith('/announcements', { method: 'POST', body: boatPayload })
    expect(created.volumeCapacityM3).toBe(12)
    await svc.updateAnnouncement('trip-1', boatPayload)
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-1', { method: 'PUT', body: boatPayload })
  })

  it('annonce de retard : POST sur /delays', async () => {
    const body = { reason: 'WEATHER' as const, arrivalDate: '2027-01-10', arrivalDateMax: '2027-01-25', message: null }
    mockApiFn.mockResolvedValue({ id: 'd1', ...body, announcedAt: '2027-01-02T10:00:00Z' })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const delay = await svc.announceDelay('a1', body)
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/a1/delays', { method: 'POST', body })
    expect(delay.id).toBe('d1')
  })

  it('latestTripDelay lu du détail, nul chez un ancien back', async () => {
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    mockApiFn.mockResolvedValue(fakeTrip)
    expect((await svc.getAnnouncement('a1')).latestTripDelay).toBeNull()
    const latest = { id: 'd1', reason: 'WEATHER', arrivalDate: '2027-01-10', arrivalDateMax: '2027-01-25', message: null, announcedAt: 'x' }
    mockApiFn.mockResolvedValue({ ...fakeTrip, latestTripDelay: latest })
    expect((await svc.getAnnouncement('a1')).latestTripDelay).toEqual(latest)
  })

  it('createAnnouncement transmet saveAsDraft: true dans le body en mode brouillon', async () => {
    mockApiFn.mockResolvedValue({ ...fakeTrip, status: 'DRAFT' })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const result = await svc.createAnnouncement(payload, { saveAsDraft: true })
    expect(mockApiFn).toHaveBeenCalledWith('/announcements', {
      method: 'POST',
      body: { ...payload, saveAsDraft: true },
    })
    expect(result.status).toBe('DRAFT')
  })

  it('publishAnnouncement POSTe sur /announcements/{id}/publish', async () => {
    mockApiFn.mockResolvedValue(fakeTrip)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const result = await svc.publishAnnouncement('trip-1')
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-1/publish', { method: 'POST' })
    expect(result.status).toBe('ACTIVE')
  })

  it('listTrips mappe le filtre BROUILLONS vers status=DRAFT', async () => {
    mockApiFn.mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.listTrips({ filter: 'BROUILLONS' })
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/my', { query: { status: 'DRAFT' } })
  })

  it('getTemplates fetches 10 most recent announcements', async () => {
    const minimalTrip = {
      id: 't1', travelerId: 'u1', departureCity: 'Paris', arrivalCity: 'Dakar',
      departureDate: '2026-06-01', departureTime: null, arrivalTime: null, transportMode: 'PLANE',
      pickupAddress: { label: 'Gare du Nord', lat: 48.88, lng: 2.36 },
      deliveryAddress: { label: 'AIBD', lat: 14.73, lng: -17.49 },
      availableKg: 10, totalKg: 10, pricePerKg: 8, status: 'ACTIVE',
      pendingBidCount: 0, confirmedParcelCount: 0, senderNote: null,
      acceptedContentTypes: [], refusedTypes: [], acceptedPaymentMethods: ['STRIPE'],
      cashAccepted: false, createdAt: '2026-05-01T12:00:00', updatedAt: '2026-05-01T12:00:00',
    }
    mockApiFn.mockResolvedValue({ content: [minimalTrip], totalElements: 1, totalPages: 1, number: 0, size: 10 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const result = await svc.getTemplates()
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/my', { query: { size: '10', sort: 'createdAt,desc' } })
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('t1')
  })

  it('getAnnouncement fetches GET /announcements/:id', async () => {
    const fakeDetail = {
      id: 'trip-42',
      travelerId: 'user-1',
      departureCity: 'Paris',
      arrivalCity: 'Dakar',
      departureDate: '2026-08-01',
      departureTime: '10:00',
      arrivalTime: null,
      pickupAddress: { label: '12 rue de la Paix', lat: 48.86, lng: 2.33 },
      deliveryAddress: { label: 'Aéroport CDG', lat: 49.01, lng: 2.55 },
      availableKg: 15,
      totalKg: 20,
      pricePerKg: 8,
      transportMode: 'PLANE',
      status: 'ACTIVE',
      pendingBidCount: 3,
      confirmedParcelCount: 1,
      senderNote: null,
      acceptedContentTypes: [],
      refusedTypes: [],
      acceptedPaymentMethods: ['STRIPE'],
      cashAccepted: false,
      createdAt: '2026-05-01T12:00:00',
      updatedAt: '2026-05-01T12:00:00',
      bidsCount: 4,
      traveler: null,
    }
    mockApiFn.mockResolvedValue(fakeDetail)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const result = await svc.getAnnouncement('trip-42')
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-42', {})
    expect(result.id).toBe('trip-42')
    expect(result.availableWeightKg).toBe(15)
    expect(result.usedWeightKg).toBe(5)
    // Serveur antérieur sans reservedNetAmount : zéro, pas un faux montant.
    expect(result.reservedRevenueEuros).toBe(0)
  })

  it('getAnnouncement reprend le net réservé servi par le backend', async () => {
    mockApiFn.mockResolvedValue({ ...fakeDetailBase(), reservedNetAmount: 79 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncement('trip-42')
    expect(result.reservedRevenueEuros).toBe(79)
  })

  it('getAnnouncement reprend la date d\'arrivée du backend, null quand elle est absente', async () => {
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    mockApiFn.mockResolvedValue({ ...fakeDetailBase(), arrivalDate: '2026-08-02' })
    expect((await tripsService().getAnnouncement('trip-42')).arrivalDate).toBe('2026-08-02')
    mockApiFn.mockResolvedValue(fakeDetailBase())
    expect((await tripsService().getAnnouncement('trip-42')).arrivalDate).toBeNull()
  })

  it('getAnnouncement derives cashAccepted from acceptedPaymentMethods when the flag is absent (regression)', async () => {
    const fakeDetail = {
      id: 'trip-cash', travelerId: 'user-1', departureCity: 'Lyon', arrivalCity: 'Bamako',
      departureDate: '2026-06-08', departureTime: null, arrivalTime: '18:00',
      pickupAddress: { label: 'Part-Dieu', lat: 45.76, lng: 4.86 },
      deliveryAddress: { label: 'Hamdallaye', lat: 12.63, lng: -8.0 },
      availableKg: 23, totalKg: 23, pricePerKg: 8,
      transportMode: 'PLANE', status: 'ACTIVE', pendingBidCount: 0, confirmedParcelCount: 0,
      senderNote: null, acceptedContentTypes: [], refusedTypes: [],
      acceptedPaymentMethods: ['STRIPE', 'CASH'],
      // cashAccepted volontairement absent (ancien backend détail)
      createdAt: '2026-05-27T12:00:00', updatedAt: '2026-05-27T12:00:00', bidsCount: 0, traveler: null,
    }
    mockApiFn.mockResolvedValue(fakeDetail)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncement('trip-cash')
    expect(result.cashAccepted).toBe(true)
  })

  it('getAnnouncement maps pricing mode, currency and negotiability from Dony App announcements', async () => {
    const fakeDetail = {
      ...fakeTrip,
      id: 'trip-negotiable',
      capacityUnit: 'KG_EXACT',
      pricingMode: 'MIXED',
      negotiable: true,
      currency: 'EUR',
      bidsCount: 0,
      traveler: null,
    }
    mockApiFn.mockResolvedValue(fakeDetail)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncement('trip-negotiable')
    expect(result.capacityUnit).toBe('KG_EXACT')
    expect(result.pricingMode).toBe('MIXED')
    expect(result.negotiable).toBe(true)
    expect(result.currency).toBe('EUR')
  })

  it('updateAnnouncement sends PUT /announcements/:id', async () => {
    const fakeDetail = {
      id: 'trip-42', travelerId: 'u1', departureCity: 'Lyon', arrivalCity: 'Abidjan',
      departureDate: '2026-09-01', departureTime: null, arrivalTime: null,
      pickupAddress: { label: 'Gare de Lyon', lat: 45.74, lng: 4.83 },
      deliveryAddress: { label: 'Aéroport LYAB', lat: 45.73, lng: 5.08 },
      availableKg: 10, totalKg: 10, pricePerKg: 9, transportMode: 'TRAIN',
      status: 'ACTIVE', pendingBidCount: 0, confirmedParcelCount: 0,
      senderNote: null, acceptedContentTypes: [], refusedTypes: [],
      acceptedPaymentMethods: ['STRIPE'], cashAccepted: false,
      createdAt: '2026-05-01T12:00:00', updatedAt: '2026-05-01T12:00:00',
      bidsCount: 0, traveler: null,
    }
    mockApiFn.mockResolvedValue(fakeDetail)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const payload = {
      departureCity: 'Lyon', arrivalCity: 'Abidjan', departureDate: '2026-09-01',
      departureTime: null, arrivalTime: null, transportMode: 'TRAIN' as const,
      pickupAddress: { label: 'Gare de Lyon', lat: 45.74, lng: 4.83 },
      deliveryAddress: { label: 'Aéroport LYAB', lat: 45.73, lng: 5.08 },
      availableKg: 10, pricePerKg: 9, description: null,
      acceptedContentTypes: [], refusedTypes: [], acceptedPaymentMethods: ['STRIPE'],
    }
    const result = await svc.updateAnnouncement('trip-42', payload)
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-42', { method: 'PUT', body: payload })
    expect(result.id).toBe('trip-42')
  })

  it('deleteAnnouncement sends DELETE /announcements/:id', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.deleteAnnouncement('trip-42')
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-42', { method: 'DELETE' })
  })

  it('getAnnouncementBids fetches GET /announcements/:id/bids and maps response', async () => {
    const fakeBid = {
      id: 'bid-1', announcementId: 'trip-42', senderId: 'sender-1',
      senderName: 'Alice Martin', senderTotalShipments: 5,
      weightKg: 3, description: 'Vêtements',
      contentCategory: null, status: 'PAYMENT_ESCROWED',
      departureCity: 'Paris', arrivalCity: 'Dakar',
      departureDate: '2026-08-01', pricePerKg: 8, createdAt: '2026-06-01T10:00:00',
      paymentMethod: 'STRIPE',
    }
    mockApiFn.mockResolvedValue([fakeBid])
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    const result = await svc.getAnnouncementBids('trip-42')
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-42/bids', {})
    expect(result).toHaveLength(1)
    expect(result[0].senderName).toBe('Alice Martin')
    expect(result[0].senderInitials).toBe('AM')
    expect(result[0].weightKg).toBe(3)
    expect(result[0].earningsEuros).toBe(24) // 8 €/kg × 3 kg : le prix au kilo EST le net
    expect(result[0].paymentAmountEuros).toBe(25.2) // 24 × (1 + 5 %)
  })

  it('getAnnouncementBids porte la devise du bid et préfère les montants du backend', async () => {
    mockApiFn.mockResolvedValue([{
      id: 'bid-xof', announcementId: 'trip-42', senderId: 'sender-1',
      senderName: 'Moussa Traoré', senderTotalShipments: 1,
      weightKg: 3, description: null, contentCategory: 'Vêtements', status: 'ACCEPTED',
      departureCity: 'Bamako', arrivalCity: 'Abidjan',
      departureDate: '2026-08-01', pricePerKg: 5000, createdAt: '2026-06-01T10:00:00',
      paymentMethod: 'MOBILE_MONEY', currency: 'XOF',
      totalSenderAmountEur: 15000, totalNetAmountEur: 13200,
    }])
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncementBids('trip-42')
    expect(result[0]).toMatchObject({
      currency: 'XOF',
      negotiationCurrency: 'XOF',
      paymentAmountEuros: 15000,
      earningsEuros: 13200,
    })
    expect(result[0]).not.toHaveProperty('declaredValueEuros')
  })

  it('getAnnouncementBids arrondit le repli local à la précision de la devise', async () => {
    mockApiFn.mockResolvedValue([{
      id: 'bid-xof-2', announcementId: 'trip-42', senderId: 'sender-1',
      senderName: 'Moussa', senderTotalShipments: 1,
      weightKg: 1, description: null, contentCategory: null, status: 'PENDING',
      departureCity: 'Bamako', arrivalCity: 'Abidjan',
      departureDate: '2026-08-01', pricePerKg: 5001, createdAt: '2026-06-01T10:00:00',
      paymentMethod: null, currency: 'XOF',
    }])
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncementBids('trip-42')
    expect(result[0].earningsEuros).toBe(5001)
    expect(result[0].paymentAmountEuros).toBe(5251) // 5 001 × 1,05 = 5 251,05 arrondi à l'unité
  })

  const bidWithoutAmounts = {
    id: 'bid-1', announcementId: 'trip-42', senderId: 'sender-1',
    senderName: 'Alice Martin', senderTotalShipments: 5,
    weightKg: 10, description: 'Vêtements',
    contentCategory: null, status: 'PAYMENT_ESCROWED',
    departureCity: 'Paris', arrivalCity: 'Dakar',
    departureDate: '2026-08-01', pricePerKg: 8, createdAt: '2026-06-01T10:00:00',
    paymentMethod: 'STRIPE',
  }

  it('getAnnouncementBids utilise le taux unique chargé (pas de taux en dur)', async () => {
    mockContext = { grid: null, rate: 0.2 }
    mockApiFn.mockResolvedValue([bidWithoutAmounts])
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncementBids('trip-42')
    expect(result[0].earningsEuros).toBe(80)
    expect(result[0].paymentAmountEuros).toBe(96) // 80 × (1 + 20 %)
  })

  it('getAnnouncementBids déduit le total payé de la grille quand elle est en vigueur', async () => {
    mockContext = gridContext
    mockApiFn.mockResolvedValue([bidWithoutAmounts])
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncementBids('trip-42')
    expect(result[0].earningsEuros).toBe(80)
    expect(result[0].paymentAmountEuros).toBe(85.6) // 7 % de 80
  })

  it('getAnnouncementBids sans grille ni taux : net seul, aucune commission inventée', async () => {
    mockContext = { grid: null, rate: null }
    mockApiFn.mockResolvedValue([bidWithoutAmounts])
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncementBids('trip-42')
    expect(result[0].earningsEuros).toBe(80)
    expect(result[0].paymentAmountEuros).toBe(80)
  })

  it('getAnnouncementBids maps a negotiated bid summary', async () => {
    const fakeBid = {
      id: 'bid-neg-1', announcementId: 'trip-42', senderId: 'sender-1',
      senderName: 'Alice Martin', senderTotalShipments: 5,
      weightKg: 4, description: 'Articles divers',
      contentCategory: null, status: 'NEGOTIATING',
      departureCity: 'Paris', arrivalCity: 'Dakar',
      departureDate: '2026-08-01', pricePerKg: 8, createdAt: '2026-06-01T10:00:00',
      paymentMethod: 'STRIPE',
      proposedGrossEur: 44,
      netEur: 38.72,
      round: 2,
      myTurn: true,
      canCounter: true,
      currency: 'EUR',
    }
    mockApiFn.mockResolvedValue([fakeBid])
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const result = await tripsService().getAnnouncementBids('trip-42')
    expect(result[0]).toMatchObject({
      status: 'NEGOTIATING',
      paymentAmountEuros: 44,
      earningsEuros: 38.72,
      negotiationRound: 2,
      negotiationMyTurn: true,
      negotiationCanCounter: true,
      negotiationCurrency: 'EUR',
      negotiationProposedGrossEuros: 44,
    })
  })

  it('acceptBid sends PUT /bids/:id/accept', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.acceptBid('bid-99')
    expect(mockApiFn).toHaveBeenCalledWith('/bids/bid-99/accept', { method: 'PUT' })
  })

  it('rejectBid sends PUT /bids/:id/reject', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.rejectBid('bid-99')
    expect(mockApiFn).toHaveBeenCalledWith('/bids/bid-99/reject', { method: 'PUT' })
  })

  it('counterBidNegotiation POSTs the traveler counter-offer endpoint', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    await tripsService().counterBidNegotiation('bid-99', { proposedTotalEur: 42, body: 'Ok à 42 €' })
    expect(mockApiFn).toHaveBeenCalledWith('/bids/bid-99/negotiation/counter', {
      method: 'POST',
      body: { proposedTotalEur: 42, body: 'Ok à 42 €' },
    })
  })

  it('acceptBidNegotiation and rejectBidNegotiation use the Dony App negotiation endpoints', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.acceptBidNegotiation('bid-99')
    await svc.rejectBidNegotiation('bid-99')
    expect(mockApiFn).toHaveBeenNthCalledWith(1, '/bids/bid-99/negotiation/accept', { method: 'POST' })
    expect(mockApiFn).toHaveBeenNthCalledWith(2, '/bids/bid-99/negotiation/reject', { method: 'POST' })
  })

  it('confirmPresence sends PUT /bids/:id/confirm-presence', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    await tripsService().confirmPresence('bid-7')
    expect(mockApiFn).toHaveBeenCalledWith('/bids/bid-7/confirm-presence', { method: 'PUT' })
  })

  it('refuseParcel POSTs /bids/:id/refuse-parcel with reason', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    await tripsService().refuseParcel('bid-7', 'contenu non conforme')
    expect(mockApiFn).toHaveBeenCalledWith('/bids/bid-7/refuse-parcel', {
      method: 'POST',
      body: { reason: 'contenu non conforme', refusalPhotoUrl: null },
    })
  })

  it('refuseParcel transmet la refusalPhotoUrl quand elle est fournie', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    await tripsService().refuseParcel('bid-7', 'colis endommagé', 'https://s3/photo.jpg')
    expect(mockApiFn).toHaveBeenCalledWith('/bids/bid-7/refuse-parcel', {
      method: 'POST',
      body: { reason: 'colis endommagé', refusalPhotoUrl: 'https://s3/photo.jpg' },
    })
  })

  it('uploadRefusalPhoto POSTe le fichier en multipart et renvoie l’URL', async () => {
    mockApiFn.mockResolvedValue({ key: 'tracking/bid-7/x.jpg', url: 'https://s3/presigned.jpg' })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' })
    const url = await tripsService().uploadRefusalPhoto('bid-7', file)
    expect(url).toBe('https://s3/presigned.jpg')
    const [path, opts] = mockApiFn.mock.calls[0]
    expect(path).toBe('/storage/upload/tracking')
    expect(opts.method).toBe('POST')
    expect(opts.body).toBeInstanceOf(FormData)
    expect(opts.body.get('bidId')).toBe('bid-7')
    expect(opts.body.get('file')).toBe(file)
  })

  it('cancelBid sends PUT /bids/:id/cancel', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    await tripsService().cancelBid('bid-7')
    expect(mockApiFn).toHaveBeenCalledWith('/bids/bid-7/cancel', { method: 'PUT' })
  })

  it('confirmDelivery POSTs the 6-digit code to /tracking/:id/confirm-delivery', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.confirmDelivery('bid-99', '123456')
    expect(mockApiFn).toHaveBeenCalledWith('/tracking/bid-99/confirm-delivery', {
      method: 'POST',
      body: { confirmationCode: '123456' },
    })
  })

  it('postTrackingEvent POSTs the event to /tracking/events', async () => {
    mockApiFn.mockResolvedValue(undefined)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const svc = tripsService()
    await svc.postTrackingEvent('bid-99', 'DEPART')
    expect(mockApiFn).toHaveBeenCalledWith('/tracking/events', {
      method: 'POST',
      body: { bidId: 'bid-99', eventType: 'DEPART', scanMethod: 'MANUAL' },
    })
  })

  it('rescheduleAnnouncement POSTe sur /announcements/{id}/reschedule', async () => {
    const result = { rescheduleCount: 1, remainingReschedules: 1, parcelsAwaitingDecision: 0, requestsInformed: 0 }
    mockApiFn.mockResolvedValue(result)
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const body = {
      departureDate: '2026-12-10', departureTime: '22:00', arrivalDate: null, arrivalTime: null,
      handoverDeadline: '2026-12-09T23:59:00.000Z', reason: 'POSTPONED' as const, note: 'Vol décalé',
    }
    await expect(tripsService().rescheduleAnnouncement('trip-7', body)).resolves.toEqual(result)
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-7/reschedule', { method: 'POST', body })
  })

  it('getAnnouncement reprend les reports restants servis au voyageur', async () => {
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    mockApiFn.mockResolvedValue({ ...fakeDetailBase(), remainingReschedules: 1 })
    expect((await tripsService().getAnnouncement('trip-42')).remainingReschedules).toBe(1)
    mockApiFn.mockResolvedValue(fakeDetailBase())
    expect((await tripsService().getAnnouncement('trip-42')).remainingReschedules).toBeNull()
  })

  it('getAnnouncementInsights lit GET /announcements/{id}/insights', async () => {
    mockApiFn.mockResolvedValue({ uniqueViewerCount: 4, shareViewCount: 1 })
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    await expect(tripsService().getAnnouncementInsights('trip-3')).resolves.toEqual({ uniqueViewerCount: 4, shareViewCount: 1 })
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-3/insights', {})
  })

  it('getAnnouncementBids reprend destinataire et report en attente de décision', async () => {
    const bid = {
      id: 'b1', announcementId: 'trip-1', senderId: 's1', senderName: 'Fatou', weightKg: 5, pricePerKg: 8,
      status: 'ACCEPTED', currency: 'EUR', createdAt: '2026-07-01T10:00:00',
      recipientName: 'Moussa', recipientAppStatus: 'CONFIRMED', reschedule: { decisionPending: true },
    }
    mockApiFn.mockImplementation((url: string) =>
      Promise.resolve(url.endsWith('/bids') ? [bid, { ...bid, id: 'b2', recipientName: null, recipientAppStatus: null, reschedule: null }] : {}))
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    const [first, second] = await tripsService().getAnnouncementBids('trip-1')
    expect(first).toMatchObject({ recipientName: 'Moussa', recipientAppStatus: 'CONFIRMED', rescheduleDecisionPending: true })
    expect(second).toMatchObject({ recipientName: null, recipientAppStatus: null, rescheduleDecisionPending: false })
  })
  it('getAnnouncement reprend les colis hors Yadony, absents sur un ancien contrat', async () => {
    const { tripsService } = await import('@/features/trajets/services/tripsService')
    mockApiFn.mockResolvedValue({ ...fakeDetailBase(), externalParcelCount: 2, externalParcelKg: '18.5', reservedKg: 0, departureCountryCode: 'FR', arrivalCountryCode: 'SN' })
    expect(await tripsService().getAnnouncement('trip-42')).toMatchObject({ externalParcelCount: 2, externalParcelKg: 18.5, reservedKg: 0, departureCountryCode: 'FR', arrivalCountryCode: 'SN' })
    mockApiFn.mockResolvedValue(fakeDetailBase())
    const old = await tripsService().getAnnouncement('trip-42')
    expect(old.departureCountryCode).toBeNull()
    expect(old.arrivalCountryCode).toBeNull()
    expect(old.externalParcelCount).toBeNull()
    expect(old.externalParcelKg).toBeNull()
    expect(old.reservedKg).toBeNull()
  })
})
