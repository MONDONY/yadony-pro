export type NegotiationStatus =
  | 'OPEN'
  | 'AWAITING_TRIP'
  | 'AWAITING_PAYMENT'
  | 'AWAITING_COMMISSION'
  | 'AWAITING_DEPOSIT'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'AUTO_REJECTED'
  | 'EXPIRED'

export type NegotiationMessageKind = 'PROPOSAL' | 'COUNTER' | 'ACCEPT' | 'REJECT'

export interface NegotiationMessage {
  id: string
  threadId: string
  fromUserId: string
  kind: NegotiationMessageKind
  proposedPriceEur: number | null
  body: string | null
  createdAt: string
}

export interface LinkedTripSummary {
  announcementId: string
  departureCity: string
  arrivalCity: string
  departureDate: string | null
  departureTime: string | null
  transportMode: string | null
  pickupAddressLabel: string | null
  deliveryAddressLabel: string | null
  /** Nul pour un trajet bateau au m³ (clé absente ou nulle). */
  availableKg?: number | null
  /** Bateau : volume restant en m³ ; absent hors bateau. */
  availableVolumeM3?: number | null
  description: string | null
}

export interface NegotiationThread {
  id: string
  packageRequestId: string
  travelerId: string
  travelerAnnouncementId: string | null
  travelerTravelDate: string
  travelerAvailableKg: number
  status: NegotiationStatus
  /** Prix courant, dans la devise du fil (le nom historique du champ dit « Eur »). */
  currentPriceEur: number
  /** Devise du fil (ISO 4217), servie par le backend ; EUR en repli. */
  currency?: string
  roundsCount: number
  lastActivityAt: string
  createdAt: string
  messages: NegotiationMessage[]
  paymentIntentClientSecret: string | null
  travelerName: string
  travelerRating: number | null
  travelerTripsCount: number
  travelerPhotoUrl: string | null
  departureCity: string
  arrivalCity: string
  weightKg: number
  senderName: string
  // Champs calculés par le backend selon le callerId
  isMyTurn: boolean
  canAccept: boolean
  canCounter: boolean
  roundsRemaining: number
  linkedTrip: LinkedTripSummary | null
}

export interface StartNegotiationPayload {
  packageRequestId: string
  proposedPriceEur: number
  travelerTravelDate: string
  /** Absent pour un trajet bateau au m³ (pas de kilos). */
  travelerAvailableKg?: number
  travelerAnnouncementId: string
  body?: string
}

export interface CounterPayload {
  proposedPriceEur: number
  body?: string
}

export interface CreateDedicatedTripPayload {
  departureDate: string   // format ISO 'YYYY-MM-DD'
  availableKg: number
  body?: string
}
