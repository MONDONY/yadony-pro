// app/features/trajets/types/index.ts

export type TripStatus = 'DRAFT' | 'ACTIVE' | 'FULL' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export type TransportMode = 'PLANE' | 'CAR' | 'TRAIN' | 'BUS' | 'BOAT' | 'OTHER'
export type CapacityUnit = 'SUITCASE_23KG' | 'SUITCASE_32KG' | 'KG_FREE' | 'KG_EXACT'
export type PricingMode = 'KG' | 'MIXED'
export type TripFilter = 'TOUS' | 'ACTIFS' | 'COMPLETS' | 'EN_COURS' | 'TERMINES' | 'ANNULES' | 'BROUILLONS'
export type ViewMode = 'list' | 'calendar'
export type DateMode = 'none' | 'day' | 'period'

export interface CorridorOption {
  departure: string
  arrival: string
}

export interface PlaceSuggestion {
  placeId: string
  mainText: string
  secondaryText: string
}

export interface PlaceDetails {
  label: string
  lat: number
  lng: number
  /** Ville et pays (code ISO-2) lus par le back dans la réponse de Google ; absents d'un ancien serveur. */
  city?: string | null
  country?: string | null
}

export interface SelectedPlace {
  placeId: string
  label: string
  lat: number
  lng: number
  city?: string | null
  country?: string | null
}

export interface UserTripTemplate {
  id: string
  label: string
  emoji: string | null
  departureCity: SelectedPlace
  arrivalCity: SelectedPlace
  transportMode: TransportMode
  capacityUnit: CapacityUnit
  availableWeightKg: number
  pricePerKg: number
  pricingMode: PricingMode
  negotiable: boolean
  currency: string
  acceptedCategories: string[]
  refusedCategories: string[]
  cashAccepted: boolean
  handoverDeadline: string | null
  arrivalTime: string | null
  /** Jours entre départ et arrivée (0 à 3). */
  arrivalDayOffset: number
}

export interface SaveTripTemplatePayload {
  label: string
  emoji: string | null
  departureCity: string
  departureLat: number | null
  departureLng: number | null
  arrivalCity: string
  arrivalLat: number | null
  arrivalLng: number | null
  transportMode: TransportMode
  capacityUnit: CapacityUnit
  availableKg: number
  pricePerKg: number
  pricingMode: PricingMode
  negotiable: boolean
  currency: string
  acceptedCategories: string[]
  refusedCategories: string[]
  cashAccepted: boolean
  handoverDeadline: string | null
  arrivalTime: string | null
  /** Jours entre départ et arrivée (0 à 3) ; absent = 0. */
  arrivalDayOffset?: number | null
}

export interface UserTripRecurrence {
  id: string
  sourceTemplateId: string | null
  departureCity: string
  arrivalCity: string
  transportMode: TransportMode
  capacityUnit: CapacityUnit
  availableKg: number
  pricePerKg: number
  pricingMode: PricingMode
  negotiable: boolean
  currency: string
  acceptedCategories: string[]
  refusedCategories: string[]
  pickupAddress: SelectedPlace
  deliveryAddress: SelectedPlace
  departureTime: string | null
  arrivalTime: string | null
  /** Jours entre départ et arrivée (0 à 3). */
  arrivalDayOffset: number
  cashAccepted: boolean
  handoverDeadline: string | null
  weekdays: string
  horizonDays: number
  active: boolean
  lastGeneratedDate: string | null
}

export interface SaveTripRecurrencePayload {
  sourceTemplateId: string | null
  departureCity: string
  arrivalCity: string
  transportMode: TransportMode
  capacityUnit: CapacityUnit
  availableKg: number
  pricePerKg: number
  pricingMode: PricingMode
  negotiable: boolean
  currency: string
  acceptedCategories: string[]
  refusedCategories: string[]
  pickupAddress: { label: string; lat: number; lng: number }
  deliveryAddress: { label: string; lat: number; lng: number }
  departureTime: string | null
  arrivalTime: string | null
  /** Jours entre départ et arrivée (0 à 3) ; absent = 0. */
  arrivalDayOffset?: number | null
  cashAccepted: boolean
  handoverDeadline: string | null
  weekdays: string
  horizonDays: number | null
  active: boolean
}

/** Audience d'un trajet publié (`GET /announcements/{id}/insights`). */
export interface TripInsights {
  /** Personnes distinctes qui ont ouvert le trajet. */
  uniqueViewerCount: number
  /** Parmi elles, celles arrivées par un lien partagé. */
  shareViewCount: number
}

/** Motif d'un retard annoncé aux expéditeurs ; `PORT_CONGESTION` ne vaut que pour le bateau. */
export type TripDelayReason = 'PORT_CONGESTION' | 'WEATHER' | 'EXTENDED_STOPOVER' | 'TRANSPORT_DISRUPTION' | 'OTHER'

export interface TripDelay {
  id: string
  reason: TripDelayReason
  arrivalDate: string
  arrivalDateMax: string
  message: string | null
  announcedAt: string
}

export interface AnnounceDelayPayload {
  reason: TripDelayReason
  arrivalDate: string
  arrivalDateMax: string
  message: string | null
}

export type RescheduleReason = 'FLIGHT_CANCELLED' | 'TRANSPORT_CANCELLED' | 'POSTPONED' | 'OTHER'

export interface RescheduleTripPayload {
  departureDate: string
  departureTime: string
  arrivalDate: string | null
  arrivalTime: string | null
  handoverDeadline: string
  reason: RescheduleReason
  note: string | null
}

export interface RescheduleTripResult {
  rescheduleCount: number
  remainingReschedules: number
  /** Colis acceptés ou remis dont l'expéditeur doit garder ou quitter le trajet reporté. */
  parcelsAwaitingDecision: number
  /** Demandes seulement prévenues du nouveau calendrier. */
  requestsInformed: number
}

export interface Trip {
  id: string
  status: TripStatus
  departureCity: SelectedPlace
  arrivalCity: SelectedPlace
  departureDate: string          // ISO date: "2026-06-01"
  departureTime: string | null   // "14:30" or null
  arrivalTime: string | null
  arrivalDate: string | null
  /** Reports encore possibles (sur 2) ; absent ou null si le backend ne le sert pas. */
  remainingReschedules?: number | null
  transportMode: TransportMode
  pickupPlace: SelectedPlace
  dropoffPlace: SelectedPlace
  /** Nul pour un trajet bateau au m³ : la capacité est alors `volumeCapacityM3`. */
  availableWeightKg: number | null
  usedWeightKg: number | null
  /** Bateau : fin de la fourchette d'arrivée estimée (`arrivalDate` = début) ; absent ou nul hors bateau. */
  arrivalDateMax?: string | null
  /** Dernier retard annoncé aux expéditeurs ; absent ou nul sans retard ou sur un ancien back. */
  latestTripDelay?: TripDelay | null
  /** Bateau : volume proposé et volume restant en m³, prix net voyageur au m³. */
  volumeCapacityM3?: number | null
  availableVolumeM3?: number | null
  pricePerM3?: number | null
  capacityUnit?: CapacityUnit
  pricingMode?: PricingMode
  negotiable?: boolean
  currency?: string
  /** Nul pour un trajet bateau au m³. */
  pricePerKg: number | null
  acceptedCategories: string[]
  refusedCategories: string[]
  senderNote: string | null
  cashAccepted: boolean
  handoverDeadline: string | null      // ISO UTC datetime — date limite de dépôt
  confirmedParcelCount: number
  pendingBidCount: number
  reservedRevenueEuros: number
  /**
   * Colis hors Yadony du trajet : nombre et kilos. Servis seulement quand la fonction est
   * allumée et que le lecteur fait partie de l'équipe ; absents ou nuls sinon (rien à afficher).
   */
  externalParcelCount?: number | null
  externalParcelKg?: number | null
  /** Part réservée à la négociation (trajet dédié) : un colis hors Yadony n'y est pas accepté. */
  reservedKg?: number | null
  /** Pays ISO-2 de départ et d'arrivée ; absents sur un ancien contrat. */
  departureCountryCode?: string | null
  arrivalCountryCode?: string | null
  createdAt: string
}

export interface TripPage {
  content: Trip[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface AnnouncementFormData {
  departureCity: SelectedPlace | null
  departureTime: string
  arrivalCity: SelectedPlace | null
  arrivalTime: string
  arrivalDate: string
  /** Trajet au m³ : fin de la fourchette d'arrivée (`arrivalDate` en est le début). */
  arrivalDateMax: string
  departureDate: string
  transportMode: TransportMode | null
  pickupPlace: SelectedPlace | null
  dropoffPlace: SelectedPlace | null
  /** Trajet au m³ : volume proposé et prix net voyageur au m³. */
  volumeCapacityM3: number | null
  pricePerM3: number | null
  availableWeightKg: number
  capacityUnit: CapacityUnit
  pricingMode: PricingMode
  negotiable: boolean
  currency: string
  pricePerKg: number
  acceptedCategories: string[]
  refusedCategories: string[]
  senderNote: string
  cashAccepted: boolean
  handoverDeadline: string   // <input type="date"> value, ex "2026-06-01"
}

export interface CreateAnnouncementPayload {
  departureCity: string
  arrivalCity: string
  departureDate: string
  departureTime: string | null
  arrivalTime: string | null
  arrivalDate?: string | null
  transportMode: TransportMode
  pickupAddress: { label: string; lat: number; lng: number }
  deliveryAddress: { label: string; lat: number; lng: number }
  /** Nul pour un trajet au m³. */
  availableKg: number | null
  capacityUnit: CapacityUnit
  pricingMode: PricingMode
  negotiable: boolean
  currency: string
  /** Nul pour un trajet au m³. */
  pricePerKg: number | null
  /** Trajet au m³ seulement : absents des autres modes (à la modification, `null` n'efface rien). */
  arrivalDateMax?: string
  volumeCapacityM3?: number
  pricePerM3?: number
  description: string | null
  acceptedContentTypes: string[]
  refusedTypes: string[]
  acceptedPaymentMethods: string[]
  handoverDeadline: string | null      // ISO UTC datetime — date limite de dépôt
}

export interface ValidationErrors {
  departureCity?: string
  arrivalCity?: string
  departureDate?: string
  arrivalDate?: string
  arrivalDateMax?: string
  volumeCapacityM3?: string
  pricePerM3?: string
  transportMode?: string
  pickupPlace?: string
  dropoffPlace?: string
  availableWeightKg?: string
  pricePerKg?: string
  handoverDeadline?: string
  global?: string
}

export interface TripBid {
  id: string
  senderId: string
  senderName: string
  senderInitials: string
  senderTotalShipments: number
  weightKg: number
  contentDescription: string
  status: string
  /** Devise du bid (celle du trajet) : tous les montants ci-dessous s'y expriment. */
  currency: string
  paymentAmountEuros: number
  earningsEuros: number
  paymentMethod: string | null
  negotiationRound?: number
  negotiationMyTurn?: boolean
  negotiationCanCounter?: boolean
  negotiationCurrency?: string
  negotiationProposedGrossEuros?: number
  /** Destinataire du colis (nom saisi par l'expéditeur) ; masqué ou absent selon le statut. */
  recipientName?: string | null
  /** CONFIRMED quand le destinataire suit le colis dans l'app : une conversation avec lui est possible. */
  recipientAppStatus?: string | null
  /** Le trajet a été reporté et l'expéditeur n'a pas encore choisi de garder ou quitter le colis. */
  rescheduleDecisionPending?: boolean
  createdAt: string
}

export interface CounterBidNegotiationPayload {
  proposedTotalEur: number
  body?: string | null
}

export interface TripKpis {
  fillRatePct: number
  grossRevenueEuros: number
  commissionEuros: number
  netRevenueEuros: number
  revenuePerKg: number
}

export type TrackingEventType = 'DEPART' | 'TRANSIT' | 'ARRIVEE'

export interface TrackingEvent {
  id: string
  bidId: string
  eventType: string
  scannedAt: string | null
  gpsLat: number | null
  gpsLon: number | null
  photoUrl: string | null
  createdAt: string
}

export interface QrCode {
  bidId: string
  scanUrl: string
  qrCodeBase64: string
}
