import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const mockSvc = {
  getAnnouncement: vi.fn(),
  getAnnouncementBids: vi.fn(),
  deleteAnnouncement: vi.fn(),
  acceptBid: vi.fn(),
  rejectBid: vi.fn(),
  acceptBidNegotiation: vi.fn(),
  rejectBidNegotiation: vi.fn(),
  counterBidNegotiation: vi.fn(),
  confirmDelivery: vi.fn(),
  confirmPresence: vi.fn(),
  refuseParcel: vi.fn(),
  uploadRefusalPhoto: vi.fn(),
  cancelBid: vi.fn(),
  postTrackingEvent: vi.fn(),
  listTrips: vi.fn(),
  createAnnouncement: vi.fn(),
  getTemplates: vi.fn(),
  updateAnnouncement: vi.fn(),
  publishAnnouncement: vi.fn(),
  rescheduleAnnouncement: vi.fn(),
  announceDelay: vi.fn(),
  getAnnouncementInsights: vi.fn(),
}

vi.mock('@/features/trajets/services/tripsService', () => ({
  tripsService: () => mockSvc,
}))

const mockCancellationSvc = {
  reportNoShow: vi.fn(),
  cancelAfterHandover: vi.fn(),
  confirmReturn: vi.fn(),
}

const mockConversations = { getRecipientConversation: vi.fn() }
vi.mock('@/features/messagerie/services/conversationsService', () => ({
  conversationsService: () => mockConversations,
}))

vi.mock('@/features/cancellation/services/cancellationService', () => ({
  cancellationService: () => mockCancellationSvc,
}))

const pushMock = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

vi.mock('@/composables/useApi', () => ({
  useApi: () => vi.fn(),
  _resetApiInstance: vi.fn(),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ idToken: 'tok', clear: vi.fn() }),
}))

describe('useTripDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('fetchTrip en mode silencieux relit le trajet sans toucher à isLoading ni à error', async () => {
    mockSvc.getAnnouncement.mockResolvedValueOnce({ id: 'trip-1', status: 'ACTIVE' })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { trip, isLoading, error, fetchTrip } = useTripDetail('trip-1')
    const p = fetchTrip(true)
    expect(isLoading.value).toBe(false)
    await p
    expect(trip.value?.id).toBe('trip-1')
    mockSvc.getAnnouncement.mockRejectedValueOnce(new Error('réseau'))
    await fetchTrip(true)
    expect(error.value).toBeNull()
    expect(trip.value?.id).toBe('trip-1')
  })

  it('fetchTrip loads trip and sets isLoading correctly', async () => {
    const fakeTrip = { id: 'trip-1', status: 'ACTIVE', availableWeightKg: 20, usedWeightKg: 5, confirmedParcelCount: 1, pendingBidCount: 2 }
    mockSvc.getAnnouncement.mockResolvedValue(fakeTrip)
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { trip, isLoading, fetchTrip } = useTripDetail('trip-1')
    expect(isLoading.value).toBe(false)
    const p = fetchTrip()
    expect(isLoading.value).toBe(true)
    await p
    expect(isLoading.value).toBe(false)
    expect(trip.value).toEqual(fakeTrip)
    expect(mockSvc.getAnnouncement).toHaveBeenCalledWith('trip-1')
  })

  it('fetchBids loads bids', async () => {
    const fakeBids = [
      { id: 'b1', status: 'PAYMENT_ESCROWED', paymentAmountEuros: 24, earningsEuros: 21.12 },
      { id: 'b2', status: 'ACCEPTED', paymentAmountEuros: 16, earningsEuros: 14.08 },
    ]
    mockSvc.getAnnouncementBids.mockResolvedValue(fakeBids)
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { bids, fetchBids } = useTripDetail('trip-1')
    await fetchBids()
    expect(bids.value).toEqual(fakeBids)
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalledWith('trip-1')
  })

  it('kpis computes fillRatePct from trip', async () => {
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1', availableWeightKg: 20, usedWeightKg: 10, confirmedParcelCount: 2, pendingBidCount: 0, status: 'ACTIVE' })
    mockSvc.getAnnouncementBids.mockResolvedValue([
      { id: 'b1', status: 'ACCEPTED', paymentAmountEuros: 80, earningsEuros: 70.4 },
    ])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { kpis, fetchTrip, fetchBids } = useTripDetail('trip-1')
    await fetchTrip()
    await fetchBids()
    expect(kpis.value.fillRatePct).toBe(50)
    expect(kpis.value.grossRevenueEuros).toBe(80)
    expect(kpis.value.commissionEuros).toBe(9.6)
    expect(kpis.value.netRevenueEuros).toBe(70.4)
    expect(kpis.value.revenuePerKg).toBe(7.04)
  })

  it('refuseParcel sans photo appelle le service avec une URL nulle', async () => {
    mockSvc.refuseParcel.mockResolvedValue(undefined)
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1' })
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { refuseParcel } = useTripDetail('trip-1')
    await refuseParcel('bid-7', 'non conforme')
    expect(mockSvc.uploadRefusalPhoto).not.toHaveBeenCalled()
    expect(mockSvc.refuseParcel).toHaveBeenCalledWith('bid-7', 'non conforme', null)
  })

  it('refuseParcel avec photo uploade puis refuse avec l’URL', async () => {
    mockSvc.uploadRefusalPhoto.mockResolvedValue('https://s3/p.jpg')
    mockSvc.refuseParcel.mockResolvedValue(undefined)
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1' })
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { refuseParcel } = useTripDetail('trip-1')
    const file = new File(['x'], 'p.jpg', { type: 'image/jpeg' })
    await refuseParcel('bid-7', 'endommagé', file)
    expect(mockSvc.uploadRefusalPhoto).toHaveBeenCalledWith('bid-7', file)
    expect(mockSvc.refuseParcel).toHaveBeenCalledWith('bid-7', 'endommagé', 'https://s3/p.jpg')
  })

  it('refuseParcel refuse quand même sans photo si l’upload échoue', async () => {
    mockSvc.uploadRefusalPhoto.mockRejectedValue(new Error('s3 down'))
    mockSvc.refuseParcel.mockResolvedValue(undefined)
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1' })
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { refuseParcel } = useTripDetail('trip-1')
    const file = new File(['x'], 'p.jpg', { type: 'image/jpeg' })
    await refuseParcel('bid-7', 'endommagé', file)
    expect(mockSvc.refuseParcel).toHaveBeenCalledWith('bid-7', 'endommagé', null)
  })

  it('reportNoShow signale le no-show puis rafraîchit colis et trajet', async () => {
    mockCancellationSvc.reportNoShow.mockResolvedValue(undefined)
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1' })
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { reportNoShow } = useTripDetail('trip-1')
    await reportNoShow('bid-7')
    expect(mockCancellationSvc.reportNoShow).toHaveBeenCalledWith('bid-7')
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalled()
    expect(mockSvc.getAnnouncement).toHaveBeenCalled()
  })

  it('cancelAfterHandover annule après remise puis rafraîchit', async () => {
    mockCancellationSvc.cancelAfterHandover.mockResolvedValue(undefined)
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1' })
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { cancelAfterHandover } = useTripDetail('trip-1')
    await cancelAfterHandover('bid-7')
    expect(mockCancellationSvc.cancelAfterHandover).toHaveBeenCalledWith('bid-7')
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalled()
  })

  it('confirmReturn transmet le code puis rafraîchit', async () => {
    mockCancellationSvc.confirmReturn.mockResolvedValue({ returnCode: null, returnDeadline: null, returnedAt: '2026-07-12' })
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1' })
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { confirmReturn } = useTripDetail('trip-1')
    await confirmReturn('bid-7', '654321')
    expect(mockCancellationSvc.confirmReturn).toHaveBeenCalledWith('bid-7', '654321')
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalled()
  })

  it('kpis tire net et commission des montants du backend (aucun taux en dur)', async () => {
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1', availableWeightKg: 20, usedWeightKg: 10, confirmedParcelCount: 2, pendingBidCount: 0, status: 'ACTIVE' })
    mockSvc.getAnnouncementBids.mockResolvedValue([
      { id: 'b1', status: 'ACCEPTED', paymentAmountEuros: 80, earningsEuros: 64 },
    ])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { kpis, fetchTrip, fetchBids } = useTripDetail('trip-1')
    await fetchTrip()
    await fetchBids()
    expect(kpis.value.commissionEuros).toBe(16) // 80 payés − 64 reçus
    expect(kpis.value.netRevenueEuros).toBe(64)
  })

  it('deleteTrip calls deleteAnnouncement and redirects to /trajets', async () => {
    mockSvc.deleteAnnouncement.mockResolvedValue(undefined)
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { deleteTrip } = useTripDetail('trip-1')
    await deleteTrip()
    expect(mockSvc.deleteAnnouncement).toHaveBeenCalledWith('trip-1')
    expect(pushMock).toHaveBeenCalledWith('/trajets')
  })

  it('acceptBid calls svc.acceptBid then refreshes bids and trip', async () => {
    mockSvc.acceptBid.mockResolvedValue(undefined)
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', availableWeightKg: 20, usedWeightKg: 5, status: 'ACTIVE' })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { acceptBid } = useTripDetail('trip-1')
    await acceptBid('bid-99')
    expect(mockSvc.acceptBid).toHaveBeenCalledWith('bid-99')
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalledWith('trip-1')
    expect(mockSvc.getAnnouncement).toHaveBeenCalledWith('trip-1')
  })

  it('fetchTrip sets an error message when the service rejects', async () => {
    mockSvc.getAnnouncement.mockRejectedValue(new Error('boom'))
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { error, isLoading, fetchTrip } = useTripDetail('trip-1')
    await fetchTrip()
    expect(error.value).toBe('Impossible de charger ce trajet.')
    expect(isLoading.value).toBe(false)
  })

  it('fetchBids stays silent and keeps bids empty when the service rejects', async () => {
    mockSvc.getAnnouncementBids.mockRejectedValue(new Error('boom'))
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { bids, error, bidsLoading, fetchBids } = useTripDetail('trip-1')
    await fetchBids()
    expect(bids.value).toEqual([])
    expect(error.value).toBeNull()
    expect(bidsLoading.value).toBe(false)
  })

  it('deleteTrip sets an error and does not redirect when the service rejects', async () => {
    mockSvc.deleteAnnouncement.mockRejectedValue(new Error('boom'))
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { error, deleteTrip } = useTripDetail('trip-1')
    await deleteTrip()
    expect(error.value).toBe('Impossible de supprimer ce trajet.')
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('deleteTrip affiche la raison du serveur quand des colis sont engagés (409 trip-has-parcels)', async () => {
    mockSvc.deleteAnnouncement.mockRejectedValue({
      data: { code: 'trip-has-parcels', detail: 'Annulez d\'abord les colis engagés sur ce trajet.' },
    })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { error, deleteTrip } = useTripDetail('trip-1')
    await deleteTrip()
    expect(error.value).toBe('Annulez d\'abord les colis engagés sur ce trajet.')
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('kpis compte un colis arrivé (ARRIVED) dans les revenus du trajet', async () => {
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1', availableWeightKg: 20, usedWeightKg: 10, confirmedParcelCount: 2, pendingBidCount: 0, status: 'ACTIVE' })
    mockSvc.getAnnouncementBids.mockResolvedValue([
      { id: 'b1', status: 'ARRIVED', paymentAmountEuros: 80, earningsEuros: 64 },
    ])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { kpis, fetchTrip, fetchBids } = useTripDetail('trip-1')
    await fetchTrip()
    await fetchBids()
    expect(kpis.value.grossRevenueEuros).toBe(80)
    expect(kpis.value.netRevenueEuros).toBe(64)
  })

  it('publishTrip publie puis recharge le trajet', async () => {
    const fakeTrip = { id: 'trip-1', status: 'DRAFT', availableWeightKg: 20, usedWeightKg: 5, confirmedParcelCount: 0, pendingBidCount: 0 }
    mockSvc.publishAnnouncement.mockResolvedValue({ ...fakeTrip, status: 'ACTIVE' })
    mockSvc.getAnnouncement.mockResolvedValue({ ...fakeTrip, status: 'ACTIVE' })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const detail = useTripDetail('trip-1')
    await detail.publishTrip()
    expect(mockSvc.publishAnnouncement).toHaveBeenCalledWith('trip-1')
    expect(mockSvc.getAnnouncement).toHaveBeenCalled() // refresh
    expect(detail.publishError.value).toBeNull()
  })

  it('publishTrip mappe kyc-not-verified', async () => {
    mockSvc.publishAnnouncement.mockRejectedValue({ data: { code: 'kyc-not-verified', detail: 'KYC requis' } })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const detail = useTripDetail('trip-1')
    await detail.publishTrip()
    expect(detail.publishErrorCode.value).toBe('kyc-not-verified')
    expect(detail.publishError.value).toBe('Vérifiez votre identité avant de publier ce trajet.')
  })

  it('publishTrip mappe departure-date-passed', async () => {
    mockSvc.publishAnnouncement.mockRejectedValue({ data: { code: 'departure-date-passed', detail: 'Date passée' } })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const detail = useTripDetail('trip-1')
    await detail.publishTrip()
    expect(detail.publishErrorCode.value).toBe('departure-date-passed')
    expect(detail.publishError.value).toBe('La date de départ est passée. Modifiez le trajet avant de publier.')
  })

  it('publishTrip mappe pro-limit-reached', async () => {
    mockSvc.publishAnnouncement.mockRejectedValue({ data: { code: 'pro-limit-reached', detail: 'Limite' } })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const detail = useTripDetail('trip-1')
    await detail.publishTrip()
    expect(detail.publishError.value).toBe('Limite mensuelle d’annonces atteinte. Passez en PRO pour publier davantage.')
  })

  it('publishTrip mappe publishing-suspended', async () => {
    mockSvc.publishAnnouncement.mockRejectedValue({ data: { code: 'publishing-suspended', detail: 'Suspendu' } })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const detail = useTripDetail('trip-1')
    await detail.publishTrip()
    expect(detail.publishErrorCode.value).toBe('publishing-suspended')
    expect(detail.publishError.value).toBe('La publication est suspendue sur votre compte. Contactez le support.')
  })

  it('publishTrip mappe not-a-draft', async () => {
    mockSvc.publishAnnouncement.mockRejectedValue({ data: { code: 'not-a-draft', detail: 'Pas un brouillon' } })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const detail = useTripDetail('trip-1')
    await detail.publishTrip()
    expect(detail.publishErrorCode.value).toBe('not-a-draft')
    expect(detail.publishError.value).toBe('Ce trajet n’est pas un brouillon.')
  })

  it('rejectBid calls svc.rejectBid then refreshes bids and trip', async () => {
    mockSvc.rejectBid.mockResolvedValue(undefined)
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', availableWeightKg: 20, usedWeightKg: 0, status: 'ACTIVE' })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { rejectBid } = useTripDetail('trip-1')
    await rejectBid('bid-7')
    expect(mockSvc.rejectBid).toHaveBeenCalledWith('bid-7')
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalledWith('trip-1')
    expect(mockSvc.getAnnouncement).toHaveBeenCalledWith('trip-1')
  })

  it('bid negotiation actions call the Dony App endpoints then refresh bids and trip', async () => {
    mockSvc.acceptBidNegotiation.mockResolvedValue(undefined)
    mockSvc.rejectBidNegotiation.mockResolvedValue(undefined)
    mockSvc.counterBidNegotiation.mockResolvedValue(undefined)
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', availableWeightKg: 20, usedWeightKg: 0, status: 'ACTIVE' })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { acceptBidNegotiation, rejectBidNegotiation, counterBidNegotiation } = useTripDetail('trip-1')

    await acceptBidNegotiation('bid-neg-1')
    await rejectBidNegotiation('bid-neg-2')
    await counterBidNegotiation('bid-neg-3', 42, 'Ok à 42 €')

    expect(mockSvc.acceptBidNegotiation).toHaveBeenCalledWith('bid-neg-1')
    expect(mockSvc.rejectBidNegotiation).toHaveBeenCalledWith('bid-neg-2')
    expect(mockSvc.counterBidNegotiation).toHaveBeenCalledWith('bid-neg-3', {
      proposedTotalEur: 42,
      body: 'Ok à 42 €',
    })
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalledTimes(3)
    expect(mockSvc.getAnnouncement).toHaveBeenCalledTimes(3)
  })

  it('markTrackingEvent posts the event then refreshes bids and trip', async () => {
    mockSvc.postTrackingEvent.mockResolvedValue(undefined)
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', availableWeightKg: 20, usedWeightKg: 0, status: 'ACTIVE' })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { markTrackingEvent } = useTripDetail('trip-1')
    await markTrackingEvent('bid-1', 'DEPART')
    expect(mockSvc.postTrackingEvent).toHaveBeenCalledWith('bid-1', 'DEPART')
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalledWith('trip-1')
    expect(mockSvc.getAnnouncement).toHaveBeenCalledWith('trip-1')
  })

  it('confirmDelivery calls svc.confirmDelivery then refreshes bids and trip', async () => {
    mockSvc.confirmDelivery.mockResolvedValue(undefined)
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', availableWeightKg: 20, usedWeightKg: 0, status: 'ACTIVE' })
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { confirmDelivery } = useTripDetail('trip-1')
    await confirmDelivery('bid-3', 'CODE12')
    expect(mockSvc.confirmDelivery).toHaveBeenCalledWith('bid-3', 'CODE12')
    expect(mockSvc.getAnnouncementBids).toHaveBeenCalledWith('trip-1')
  })

  it('kpis returns all zeros when no trip is loaded', async () => {
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { kpis } = useTripDetail('trip-1')
    expect(kpis.value).toEqual({
      fillRatePct: 0,
      grossRevenueEuros: 0,
      commissionEuros: 0,
      netRevenueEuros: 0,
      revenuePerKg: 0,
    })
  })

  it('kpis fillRatePct and revenuePerKg fall back to 0 when capacity and usage are 0', async () => {
    mockSvc.getAnnouncement.mockResolvedValue({ id: 't1', availableWeightKg: 0, usedWeightKg: 0, status: 'ACTIVE' })
    mockSvc.getAnnouncementBids.mockResolvedValue([])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { kpis, fetchTrip, fetchBids } = useTripDetail('trip-1')
    await fetchTrip()
    await fetchBids()
    expect(kpis.value.fillRatePct).toBe(0)
    expect(kpis.value.revenuePerKg).toBe(0)
  })

  it('exportBidsCsv returns CSV with header and one row per bid', async () => {
    mockSvc.getAnnouncementBids.mockResolvedValue([
      {
        id: 'bid-1', senderName: 'Alice Martin', senderTotalShipments: 5,
        weightKg: 3, currency: 'EUR', status: 'PAYMENT_ESCROWED',
        earningsEuros: 21.12, createdAt: '2026-06-01T10:00:00',
        senderInitials: 'AM', senderId: 's1', contentDescription: 'Vêtements',
        paymentAmountEuros: 24, paymentMethod: 'STRIPE',
      },
    ])
    const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
    const { fetchBids, exportBidsCsv } = useTripDetail('trip-1')
    await fetchBids()
    const csv = exportBidsCsv()
    expect(csv).toContain('Alice Martin')
    expect(csv).toContain('PAYMENT_ESCROWED')
    const lines = csv.split('\n')
    expect(lines).toHaveLength(2)
  })

  describe('rescheduleTrip', () => {
    const payload = {
      departureDate: '2026-12-10', departureTime: '22:00', arrivalDate: '2026-12-11',
      arrivalTime: '06:30', handoverDeadline: '2026-12-09T23:59:00.000Z',
      reason: 'FLIGHT_CANCELLED' as const, note: null,
    }

    it('reporte le trajet puis recharge le trajet et ses colis', async () => {
      const result = { rescheduleCount: 1, remainingReschedules: 1, parcelsAwaitingDecision: 2, requestsInformed: 1 }
      mockSvc.rescheduleAnnouncement.mockResolvedValue(result)
      mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', status: 'ACTIVE' })
      mockSvc.getAnnouncementBids.mockResolvedValue([])
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { rescheduleTrip, rescheduleError } = useTripDetail('trip-1')
      await expect(rescheduleTrip(payload)).resolves.toEqual(result)
      expect(mockSvc.rescheduleAnnouncement).toHaveBeenCalledWith('trip-1', payload)
      expect(mockSvc.getAnnouncement).toHaveBeenCalled()
      expect(mockSvc.getAnnouncementBids).toHaveBeenCalled()
      expect(rescheduleError.value).toBeNull()
    })

    it('traduit le code d\'erreur du backend', async () => {
      mockSvc.rescheduleAnnouncement.mockRejectedValue({ data: { code: 'reschedule-limit-reached', detail: 'raw' } })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { rescheduleTrip, rescheduleError, rescheduleLoading } = useTripDetail('trip-1')
      await expect(rescheduleTrip(payload)).resolves.toBeNull()
      expect(rescheduleError.value).toMatch(/déjà été reporté deux fois/)
      expect(rescheduleLoading.value).toBe(false)
    })

    it('retombe sur le détail du serveur pour un code inconnu', async () => {
      mockSvc.rescheduleAnnouncement.mockRejectedValue({ data: { code: 'autre', detail: 'Message serveur' } })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { rescheduleTrip, rescheduleError } = useTripDetail('trip-1')
      await rescheduleTrip(payload)
      expect(rescheduleError.value).toBe('Message serveur')
    })

    it('arrival-too-far : affiche le message du serveur quand il est lisible', async () => {
      mockSvc.rescheduleAnnouncement.mockRejectedValue({
        data: { code: 'arrival-too-far', detail: 'L’arrivée doit avoir lieu au plus 14 jours après le départ.' },
      })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { rescheduleTrip, rescheduleError } = useTripDetail('trip-1')
      await rescheduleTrip(payload)
      expect(rescheduleError.value).toBe('L’arrivée doit avoir lieu au plus 14 jours après le départ.')
    })

    it('arrival-too-far : repli sur le plafond du mode du trajet', async () => {
      mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', status: 'ACTIVE', transportMode: 'CAR' })
      mockSvc.getAnnouncementBids.mockResolvedValue([])
      mockSvc.rescheduleAnnouncement.mockRejectedValue({ data: { code: 'arrival-too-far' } })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { fetchTrip, rescheduleTrip, rescheduleError } = useTripDetail('trip-1')
      await fetchTrip()
      await rescheduleTrip(payload)
      expect(rescheduleError.value).toBe('L’arrivée doit avoir lieu au plus 14 jours après le départ.')
    })

    it('arrival-too-far : plafond de l’avion sans trajet chargé', async () => {
      mockSvc.rescheduleAnnouncement.mockRejectedValue({ data: { code: 'arrival-too-far', detail: 'GET /api/x 422' } })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { rescheduleTrip, rescheduleError } = useTripDetail('trip-1')
      await rescheduleTrip(payload)
      expect(rescheduleError.value).toBe('L’arrivée doit avoir lieu au plus 3 jours après le départ.')
    })
  })

  describe('announceDelay', () => {
    const payload = { reason: 'WEATHER' as const, arrivalDate: '2027-01-10', arrivalDateMax: '2027-01-25', message: null }
    const delay = { id: 'd1', ...payload, announcedAt: '2027-01-02T10:00:00Z' }

    it('annonce le retard puis recharge le trajet et ses colis', async () => {
      mockSvc.announceDelay.mockResolvedValue(delay)
      mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', status: 'IN_PROGRESS' })
      mockSvc.getAnnouncementBids.mockResolvedValue([])
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { announceDelay, delayError, delayLoading } = useTripDetail('trip-1')
      await expect(announceDelay(payload)).resolves.toEqual(delay)
      expect(mockSvc.announceDelay).toHaveBeenCalledWith('trip-1', payload)
      expect(mockSvc.getAnnouncement).toHaveBeenCalled()
      expect(delayError.value).toBeNull()
      expect(delayLoading.value).toBe(false)
    })

    it.each([
      ['trip-delay-too-frequent', '5 retards au plus par 24 heures'],
      ['trip-delay-not-allowed', 'Seul un trajet en cours'],
      ['trip-delay-reason-invalid', 'trajet en bateau'],
      ['arrival-range-invalid', 'nouvelle arrivée estimée'],
      ['forbidden', 'ne vous appartient pas'],
    ])('%s : message lisible, trajet non rechargé', async (code, fragment) => {
      mockSvc.announceDelay.mockRejectedValue({ data: { code, detail: 'raw' } })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { announceDelay, delayError } = useTripDetail('trip-1')
      await expect(announceDelay(payload)).resolves.toBeNull()
      expect(delayError.value).toContain(fragment)
      expect(mockSvc.getAnnouncement).not.toHaveBeenCalled()
    })

    it('arrival-too-far : détail du serveur, sinon repli local sur 120 jours', async () => {
      mockSvc.announceDelay.mockRejectedValueOnce({ data: { code: 'arrival-too-far', detail: 'Trop loin (serveur)' } })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { announceDelay, delayError } = useTripDetail('trip-1')
      await announceDelay(payload)
      expect(delayError.value).toBe('Trop loin (serveur)')
      mockSvc.announceDelay.mockRejectedValueOnce({ data: { code: 'arrival-too-far', detail: 'GET /api/x 422' } })
      await announceDelay({ ...payload, arrivalDateMax: '2027-12-31' })
      expect(delayError.value).toBe("L'arrivée estimée est trop éloignée du départ.")
    })

    it('code inconnu : détail du serveur, sinon message générique', async () => {
      mockSvc.announceDelay.mockRejectedValueOnce({ data: { code: 'autre', detail: 'Message serveur' } })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { announceDelay, delayError } = useTripDetail('trip-1')
      await announceDelay(payload)
      expect(delayError.value).toBe('Message serveur')
      mockSvc.announceDelay.mockRejectedValueOnce(new Error('réseau'))
      await announceDelay(payload)
      expect(delayError.value).toBe("Impossible d'annoncer ce retard.")
    })
  })

  describe('fetchInsights', () => {
    it('charge l\'audience d\'un trajet publié', async () => {
      mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', status: 'ACTIVE' })
      mockSvc.getAnnouncementInsights.mockResolvedValue({ uniqueViewerCount: 12, shareViewCount: 3 })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { fetchTrip, fetchInsights, insights } = useTripDetail('trip-1')
      await fetchTrip()
      await fetchInsights()
      expect(mockSvc.getAnnouncementInsights).toHaveBeenCalledWith('trip-1')
      expect(insights.value).toEqual({ uniqueViewerCount: 12, shareViewCount: 3 })
    })

    it('ne demande rien pour un brouillon', async () => {
      mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', status: 'DRAFT' })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { fetchTrip, fetchInsights, insights } = useTripDetail('trip-1')
      await fetchTrip()
      await fetchInsights()
      expect(mockSvc.getAnnouncementInsights).not.toHaveBeenCalled()
      expect(insights.value).toBeNull()
    })

    it('reste silencieux quand l\'appel échoue', async () => {
      mockSvc.getAnnouncement.mockResolvedValue({ id: 'trip-1', status: 'ACTIVE' })
      mockSvc.getAnnouncementInsights.mockRejectedValue(new Error('500'))
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { fetchTrip, fetchInsights, insights, error } = useTripDetail('trip-1')
      await fetchTrip()
      await fetchInsights()
      expect(insights.value).toBeNull()
      expect(error.value).toBeNull()
    })
  })

  describe('openRecipientChat', () => {
    it('ouvre la conversation avec le destinataire du colis', async () => {
      mockConversations.getRecipientConversation.mockResolvedValue({ id: 'conv-9' })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { openRecipientChat, recipientChatError } = useTripDetail('trip-1')
      await expect(openRecipientChat('bid-1')).resolves.toBe(true)
      expect(mockConversations.getRecipientConversation).toHaveBeenCalledWith('bid-1')
      expect(pushMock).toHaveBeenCalledWith('/messages/conv-9')
      expect(recipientChatError.value).toBeNull()
    })

    it('signale l\'échec sans casser la page du trajet', async () => {
      mockConversations.getRecipientConversation.mockRejectedValue({ status: 403 })
      const { useTripDetail } = await import('@/features/trajets/composables/useTripDetail')
      const { openRecipientChat, recipientChatError, error } = useTripDetail('trip-1')
      await expect(openRecipientChat('bid-1')).resolves.toBe(false)
      expect(pushMock).not.toHaveBeenCalled()
      expect(recipientChatError.value).toMatch(/Impossible d'ouvrir/)
      expect(error.value).toBeNull()
    })
  })
})
