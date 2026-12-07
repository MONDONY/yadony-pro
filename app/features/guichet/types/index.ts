// Types du guichet d'un magasin, calqués sur les DTO du paquet `company` du back (lot 3a).

export type ParcelKind = 'APP' | 'EXTERNAL'
export type ParcelSide = 'DEPARTURE' | 'ARRIVAL'
export type GuichetAction = 'RECEIVE' | 'HAND_OVER' | 'MARK_ARRIVED' | 'DELIVER_WITH_CODE' | 'DELIVER'

/** Onglets du guichet. */
export type GuichetTab = 'RECEPTION' | 'REMISE' | 'LIVRAISON'

/** Appartenance acceptée de `GET /me/memberships`. */
export interface Membership {
  linkId: string
  companyId: string
  companyName: string
  role: 'TRAVELER' | 'STOREKEEPER'
  storeId: string | null
  storeName: string | null
}

/** Magasin ouvrable au guichet : celui d'un magasinier, ou l'un des magasins du patron. */
export interface GuichetStore {
  storeId: string
  storeName: string
  companyName: string | null
  /** Société du magasin (lecture des horaires publics d'un magasinier) ; absent pour le patron. */
  companyId?: string | null
  role: 'STOREKEEPER' | 'OWNER'
}

/** Ligne de `GET /company/stores/{storeId}/parcels` (colis Yadony ou hors Yadony). */
export interface GuichetParcel {
  /** Absent pour un colis hors Yadony. */
  bidId: string | null
  /** Absent pour un colis Yadony. */
  externalParcelId: string | null
  kind: ParcelKind
  trackingNumber: string
  content: string | null
  weightKg: number | null
  senderShortName: string | null
  recipientShortName: string | null
  status: string
  departureDate: string | null
  routeLabel: string | null
  canNotifyRecipient: boolean
  side: ParcelSide
  announcementId: string | null
  tripParcelCount: number | null
}

/** Colis reconnu par `lookup`. */
export interface FoundLookup {
  match: 'FOUND'
  kind: ParcelKind
  bidId: string | null
  externalParcelId: string | null
  trackingNumber: string
  status: string
  side: ParcelSide
  announcementId: string | null
  routeLabel: string | null
  senderShortName: string | null
  recipientShortName: string | null
  actions: GuichetAction[]
}

export type LookupResult =
  | FoundLookup
  | { match: 'NOT_FOUND' }
  | { match: 'OTHER_STORE'; kind: ParcelKind; otherStoreName: string | null }
  /** Back sans le lot 3a : la recherche se fait dans la liste de l'onglet. */
  | { match: 'UNSUPPORTED' }

export interface JournalEntry {
  at: string
  kind: ParcelKind
  bidId: string | null
  externalParcelId: string | null
  trackingNumber: string
  step: string
  stepLabel: string
  actorFirstName: string | null
}

/** Comment le colis a été identifié : lu dans un QR (URL) ou saisi / lu au lecteur (numéro). */
export interface ScanContext {
  method: 'QR' | 'MANUAL'
  /** Jeton secret `k` de l'URL d'un QR (colis payé au dépôt). */
  qrToken?: string
}

/** Colis visé par un geste. */
export interface ParcelRef {
  kind: ParcelKind
  bidId?: string | null
  externalParcelId?: string | null
  trackingNumber: string
}

/** Réponse d'un lot (`handover-to-carrier`). */
export interface BatchResult {
  handedOver: number
  alreadyDone: number
}

export interface ParcelPage {
  content: GuichetParcel[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  last: boolean
}

/** Issue d'un geste : `replayed` quand le colis avait déjà cette étape (le back répond 200 au lieu de 201). */
export interface GestureOutcome {
  replayed: boolean
  /** Heure de l'étape déjà enregistrée (rejeu d'une arrivée au magasin). */
  at: string | null
  /** Prénom de l'auteur de l'étape déjà enregistrée (rejeu d'une arrivée au magasin). */
  actorName: string | null
}

/** Requête HTTP d'un geste, rejouable en `fetch` avec `keepalive` quand la page se ferme. */
export interface GestureRequest {
  path: string
  method: 'POST'
  body?: Record<string, unknown>
}
