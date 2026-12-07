import { useApi } from '@/composables/useApi'
import { normalizeCurrency, roundToCurrency } from '@/lib/money'
import { useCommissionContext } from '@/composables/useCommissionContext'
import { senderTotalFromNet, type CommissionContext } from '@/lib/commissionGrid'
import type {
  TrackingEvent,
  QrCode,
  Trip,
  TripBid,
  TripPage,
  TripFilter,
  CorridorOption,
  CreateAnnouncementPayload,
  RescheduleTripPayload,
  RescheduleTripResult,
  AnnounceDelayPayload,
  TripDelay,
  TripInsights,
} from '@/features/trajets/types/index'

export interface ListTripsParams {
  filter?: TripFilter
  q?: string | null
  date?: string | null
  dateFrom?: string | null
  dateTo?: string | null
  departure?: string | null
  arrival?: string | null
  page?: number
  size?: number
}

interface BackendAddress {
  label: string
  lat: number
  lng: number
}

interface BackendAnnouncementResponse {
  id: string
  travelerId: string
  departureCity: string
  arrivalCity: string
  departureDate: string
  departureTime: string | null
  arrivalTime: string | null
  /** Jour d'arrivée quand il diffère du départ ; absent = même jour. */
  arrivalDate?: string | null
  remainingReschedules?: number | null
  pickupAddress: BackendAddress
  deliveryAddress: BackendAddress
  /** Nuls pour un trajet bateau au m³ (clés présentes, valeur nulle). */
  availableKg: number | null
  totalKg: number | null
  pricePerKg: number | null
  /** Bateau : fin de la fourchette d'arrivée, volume en m³, prix net au m³ ; nuls hors bateau. */
  arrivalDateMax?: string | null
  latestTripDelay?: TripDelay | null
  volumeCapacityM3?: number | null
  availableVolumeM3?: number | null
  pricePerM3?: number | null
  transportMode: Trip['transportMode']
  status: Trip['status']
  pendingBidCount: number
  confirmedParcelCount: number
  /** Net voyageur des colis confirmés, dans la devise de l'annonce ; absent sur un serveur antérieur. */
  reservedNetAmount?: number | null
  senderNote: string | null
  /** Colis hors Yadony : absents si la fonction est éteinte ou si le lecteur est hors équipe. */
  externalParcelCount?: number | null
  externalParcelKg?: number | string | null
  reservedKg?: number | string | null
  departureCountryCode?: string | null
  arrivalCountryCode?: string | null
  acceptedContentTypes: string[]
  refusedTypes: string[]
  acceptedPaymentMethods: string[]
  cashAccepted: boolean
  capacityUnit?: Trip['capacityUnit']
  pricingMode?: Trip['pricingMode']
  negotiable?: boolean
  currency?: string
  handoverDeadline: string | null
  createdAt: string
  updatedAt: string
}

interface BackendAnnouncementDetailResponse extends BackendAnnouncementResponse {
  bidsCount: number
  traveler: unknown
}

interface BackendBidResponse {
  id: string
  announcementId: string
  senderId: string
  senderName: string | null
  senderTotalShipments: number | null
  weightKg: number
  description: string | null
  contentCategory: string | null
  status: string
  departureCity: string
  arrivalCity: string
  departureDate: string
  pricePerKg: number
  createdAt: string
  paymentMethod: string | null
  proposedGrossEur?: number | null
  netEur?: number | null
  round?: number | null
  myTurn?: boolean | null
  canCounter?: boolean | null
  currency?: string | null
  /** Brut expéditeur et net voyageur calculés par le backend (BidResponse). */
  totalSenderAmountEur?: number | null
  totalNetAmountEur?: number | null
  recipientName?: string | null
  recipientAppStatus?: string | null
  reschedule?: { decisionPending?: boolean } | null
}

interface BackendPage {
  content: BackendAnnouncementResponse[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function mapBackendToTrip(a: BackendAnnouncementResponse): Trip {
  return {
    id: a.id,
    status: a.status,
    departureCity: { placeId: '', label: a.departureCity, lat: 0, lng: 0 },
    arrivalCity: { placeId: '', label: a.arrivalCity, lat: 0, lng: 0 },
    departureDate: a.departureDate,
    departureTime: a.departureTime,
    arrivalTime: a.arrivalTime,
    arrivalDate: a.arrivalDate ?? null,
    remainingReschedules: a.remainingReschedules ?? null,
    transportMode: a.transportMode,
    pickupPlace: { placeId: '', label: a.pickupAddress.label, lat: a.pickupAddress.lat, lng: a.pickupAddress.lng },
    dropoffPlace: { placeId: '', label: a.deliveryAddress.label, lat: a.deliveryAddress.lat, lng: a.deliveryAddress.lng },
    availableWeightKg: numberOrNull(a.availableKg),
    usedWeightKg: a.totalKg == null || a.availableKg == null ? null : Number(a.totalKg) - Number(a.availableKg),
    arrivalDateMax: a.arrivalDateMax ?? null,
    latestTripDelay: a.latestTripDelay ?? null,
    volumeCapacityM3: numberOrNull(a.volumeCapacityM3),
    availableVolumeM3: numberOrNull(a.availableVolumeM3),
    pricePerM3: numberOrNull(a.pricePerM3),
    capacityUnit: a.capacityUnit ?? 'SUITCASE_23KG',
    pricingMode: a.pricingMode ?? 'KG',
    negotiable: a.negotiable ?? false,
    currency: normalizeCurrency(a.currency),
    pricePerKg: numberOrNull(a.pricePerKg),
    acceptedCategories: a.acceptedContentTypes,
    refusedCategories: a.refusedTypes,
    senderNote: a.senderNote ?? null,
    cashAccepted: a.cashAccepted ?? (a.acceptedPaymentMethods?.includes('CASH') ?? false),
    handoverDeadline: a.handoverDeadline ?? null,
    confirmedParcelCount: a.confirmedParcelCount,
    pendingBidCount: a.pendingBidCount,
    // Servi par le backend depuis dony-back #293 ; zéro tant qu'il ne l'est pas (et non un faux montant).
    reservedRevenueEuros: Number.isFinite(Number(a.reservedNetAmount)) && a.reservedNetAmount !== null && a.reservedNetAmount !== undefined ? Number(a.reservedNetAmount) : 0,
    externalParcelCount: numberOrNull(a.externalParcelCount),
    externalParcelKg: numberOrNull(a.externalParcelKg),
    reservedKg: numberOrNull(a.reservedKg),
    departureCountryCode: a.departureCountryCode ?? null,
    arrivalCountryCode: a.arrivalCountryCode ?? null,
    createdAt: a.createdAt,
  }
}

function finiteOrNull(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value)
  return value !== null && value !== undefined && Number.isFinite(n) ? n : null
}

function mapBidResponseToTripBid(b: BackendBidResponse, commission: CommissionContext): TripBid {
  const currency = normalizeCurrency(b.currency)
  const weightKg = Number(b.weightKg) || 0
  const pricePerKg = Number(b.pricePerKg) || 0
  const proposedGrossEuros = typeof b.proposedGrossEur === 'number' ? b.proposedGrossEur : null
  // Le prix au kilo d'un bid vu par le voyageur EST son net. Montants du backend
  // d'abord (accord, grille, commission figée) ; sinon net = prix × poids et total
  // payé déduit de la grille (ou du taux unique sans grille). Dernier recours, si
  // rien n'est connu : le net, sans commission affichée (le backend sert toujours
  // ces montants, ce cas ne couvre qu'une réponse incomplète).
  const localNet = roundToCurrency(pricePerKg * weightKg, currency)
  const earningsEuros = typeof b.netEur === 'number'
    ? b.netEur
    : (finiteOrNull(b.totalNetAmountEur) ?? localNet)
  const paymentAmountEuros =
    proposedGrossEuros
    ?? finiteOrNull(b.totalSenderAmountEur)
    ?? senderTotalFromNet(earningsEuros, currency, commission)
    ?? earningsEuros
  const senderName = b.senderName ?? 'Expéditeur'
  const senderInitials = senderName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('')
  return {
    id: b.id,
    senderId: b.senderId,
    senderName,
    senderInitials,
    senderTotalShipments: b.senderTotalShipments ?? 0,
    weightKg,
    contentDescription: b.description ?? b.contentCategory ?? '',
    status: b.status,
    currency,
    paymentAmountEuros,
    earningsEuros,
    paymentMethod: b.paymentMethod,
    negotiationRound: b.round ?? undefined,
    negotiationMyTurn: b.myTurn ?? undefined,
    negotiationCanCounter: b.canCounter ?? undefined,
    negotiationCurrency: currency,
    negotiationProposedGrossEuros: proposedGrossEuros ?? undefined,
    recipientName: b.recipientName ?? null,
    recipientAppStatus: b.recipientAppStatus ?? null,
    rescheduleDecisionPending: b.reschedule?.decisionPending === true,
    createdAt: b.createdAt,
  }
}

export function tripsService() {
  const api = useApi()
  const { getContext } = useCommissionContext()

  async function getCorridors(): Promise<CorridorOption[]> {
    const result = await api<Array<{ departure: string; arrival: string }>>('/announcements/my/corridors', {})
    return result.map((c) => ({ departure: c.departure, arrival: c.arrival }))
  }

  async function listTrips(params: ListTripsParams = {}): Promise<TripPage> {
    const query: Record<string, string> = {}
    if (params.filter && params.filter !== 'TOUS') query.status = filterToStatus(params.filter)
    if (params.q && params.q.trim()) query.q = params.q.trim()
    if (params.date) query.date = params.date
    if (params.dateFrom) query.dateFrom = params.dateFrom
    if (params.dateTo) query.dateTo = params.dateTo
    if (params.departure) query.departure = params.departure
    if (params.arrival) query.arrival = params.arrival
    if (params.page !== undefined) query.page = String(params.page)
    if (params.size !== undefined) query.size = String(params.size)

    const page = await api<BackendPage>('/announcements/my', { query })
    return {
      content: page.content.map(mapBackendToTrip),
      totalElements: page.totalElements,
      totalPages: page.totalPages,
      number: page.number,
      size: page.size,
    }
  }

  async function createAnnouncement(
    payload: CreateAnnouncementPayload,
    opts?: { saveAsDraft?: boolean },
  ): Promise<Trip> {
    const body = opts?.saveAsDraft ? { ...payload, saveAsDraft: true } : payload
    const result = await api<BackendAnnouncementResponse>('/announcements', { method: 'POST', body })
    return mapBackendToTrip(result)
  }

  async function publishAnnouncement(id: string): Promise<Trip> {
    const result = await api<BackendAnnouncementResponse>(`/announcements/${id}/publish`, { method: 'POST' })
    return mapBackendToTrip(result)
  }

  async function getTemplates(): Promise<Trip[]> {
    const page = await api<BackendPage>('/announcements/my', {
      query: { size: '10', sort: 'createdAt,desc' },
    })
    return page.content.map(mapBackendToTrip)
  }

  async function getAnnouncement(id: string): Promise<Trip> {
    const result = await api<BackendAnnouncementDetailResponse>(`/announcements/${id}`, {})
    return mapBackendToTrip(result)
  }

  async function updateAnnouncement(id: string, payload: CreateAnnouncementPayload): Promise<Trip> {
    const result = await api<BackendAnnouncementDetailResponse>(`/announcements/${id}`, { method: 'PUT', body: payload })
    return mapBackendToTrip(result)
  }

  async function getAnnouncementInsights(id: string): Promise<TripInsights> {
    return api<TripInsights>(`/announcements/${id}/insights`, {})
  }

  async function rescheduleAnnouncement(id: string, payload: RescheduleTripPayload): Promise<RescheduleTripResult> {
    return api<RescheduleTripResult>(`/announcements/${id}/reschedule`, { method: 'POST', body: payload })
  }

  /** Annonce un retard aux expéditeurs ; un rejeu dans les 10 minutes renvoie le retard précédent. */
  async function announceDelay(id: string, payload: AnnounceDelayPayload): Promise<TripDelay> {
    return api<TripDelay>(`/announcements/${id}/delays`, { method: 'POST', body: payload })
  }

  async function deleteAnnouncement(id: string): Promise<void> {
    await api<void>(`/announcements/${id}`, { method: 'DELETE' })
  }

  async function getAnnouncementBids(id: string): Promise<TripBid[]> {
    const [bids, commission] = await Promise.all([
      api<BackendBidResponse[]>(`/announcements/${id}/bids`, {}),
      getContext(),
    ])
    return bids.map((b) => mapBidResponseToTripBid(b, commission))
  }

  async function acceptBid(bidId: string): Promise<void> {
    await api<void>(`/bids/${bidId}/accept`, { method: 'PUT' })
  }

  async function rejectBid(bidId: string): Promise<void> {
    await api<void>(`/bids/${bidId}/reject`, { method: 'PUT' })
  }

  async function counterBidNegotiation(
    bidId: string,
    payload: { proposedTotalEur: number; body?: string | null },
  ): Promise<void> {
    await api<void>(`/bids/${bidId}/negotiation/counter`, { method: 'POST', body: payload })
  }

  async function acceptBidNegotiation(bidId: string): Promise<void> {
    await api<void>(`/bids/${bidId}/negotiation/accept`, { method: 'POST' })
  }

  async function rejectBidNegotiation(bidId: string): Promise<void> {
    await api<void>(`/bids/${bidId}/negotiation/reject`, { method: 'POST' })
  }

  async function confirmDelivery(bidId: string, code: string): Promise<void> {
    await api<void>(`/tracking/${bidId}/confirm-delivery`, { method: 'POST', body: { confirmationCode: code } })
  }

  // Le voyageur confirme sa présence pour la remise (colis ACCEPTED).
  async function confirmPresence(bidId: string): Promise<void> {
    await api<void>(`/bids/${bidId}/confirm-presence`, { method: 'PUT' })
  }

  // Refus du colis à l'inspection (ACCEPTED ou HANDED_OVER) → PARCEL_REFUSED.
  async function refuseParcel(bidId: string, reason: string, refusalPhotoUrl: string | null = null): Promise<void> {
    await api<void>(`/bids/${bidId}/refuse-parcel`, {
      method: 'POST',
      body: { reason, refusalPhotoUrl },
    })
  }

  // Photo de preuve jointe au refus — uploadée sous tracking/{bidId}/.
  async function uploadRefusalPhoto(bidId: string, file: File): Promise<string> {
    const form = new FormData()
    form.append('file', file)
    form.append('bidId', bidId)
    const res = await api<{ key: string; url: string }>('/storage/upload/tracking', {
      method: 'POST',
      body: form,
    })
    return res.url
  }

  // Le voyageur se désiste d'un colis avant remise → CANCELLED (remboursement expéditeur).
  async function cancelBid(bidId: string): Promise<void> {
    await api<void>(`/bids/${bidId}/cancel`, { method: 'PUT' })
  }

  async function postTrackingEvent(bidId: string, eventType: 'DEPART' | 'TRANSIT' | 'ARRIVEE'): Promise<void> {
    // Depuis le portail le voyageur déclare l'étape à la main : le backend garde la provenance (dony-back #337).
    await api<void>('/tracking/events', { method: 'POST', body: { bidId, eventType, scanMethod: 'MANUAL' } })
  }

  async function getTrackingEvents(bidId: string): Promise<TrackingEvent[]> {
    return api<TrackingEvent[]>(`/tracking/${bidId}/events`, {})
  }

  async function getQrCode(bidId: string): Promise<QrCode> {
    return api<QrCode>(`/tracking/${bidId}/qr-code`, {})
  }

  return {
    listTrips, getCorridors, createAnnouncement, publishAnnouncement, getTemplates, getAnnouncement,
    updateAnnouncement, rescheduleAnnouncement, announceDelay, getAnnouncementInsights, deleteAnnouncement, getAnnouncementBids, acceptBid, rejectBid,
    counterBidNegotiation, acceptBidNegotiation, rejectBidNegotiation,
    confirmDelivery, confirmPresence, refuseParcel, uploadRefusalPhoto, cancelBid,
    postTrackingEvent, getTrackingEvents, getQrCode,
  }
}

function filterToStatus(filter: TripFilter): string {
  const map: Record<Exclude<TripFilter, 'TOUS'>, string> = {
    ACTIFS: 'ACTIVE',
    COMPLETS: 'FULL',
    EN_COURS: 'IN_PROGRESS',
    TERMINES: 'COMPLETED',
    ANNULES: 'CANCELLED',
    BROUILLONS: 'DRAFT',
  }
  return map[filter as Exclude<TripFilter, 'TOUS'>]
}
