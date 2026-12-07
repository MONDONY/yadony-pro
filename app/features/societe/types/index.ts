// Types de l'espace Société, calqués sur les DTO du paquet `company` du back
// (StoreRequest/StoreResponse, CompanyMemberResponse, MemberActivityResponse,
// InviteLinkResponse/ActiveInviteLinkResponse, StoreParcelResponse).

export type MemberRole = 'TRAVELER' | 'STOREKEEPER'

export type MemberStatus =
  | 'INVITED'
  | 'PENDING_CONFIRMATION'
  | 'ACCEPTED'
  | 'REFUSED'
  | 'REMOVED'
  | 'LEFT'

export type DayKey =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday'

/** Plage d'ouverture « HH:mm » ; une fermeture à minuit s'écrit « 00:00 » ou « 24:00 ». */
export interface TimeRange {
  open: string
  close: string
}

/** Horaires tels que le back les stocke : un jour absent ou vide est fermé. */
export type OpeningHours = Partial<Record<DayKey, TimeRange[]>>

export interface Store {
  id: string
  name: string
  addressLabel: string
  city: string
  country: string
  lat: number
  lng: number
  phoneE164: string | null
  timezone: string
  openingHours: OpeningHours | null
  status: string
  openNow: boolean
  nextChangeLabel: string | null
}

export interface StoreInput {
  name: string
  addressLabel: string
  city: string
  country: string
  lat: number
  lng: number
  phoneE164: string | null
  timezone: string
  openingHours: OpeningHours
}

export interface CompanyMember {
  /** Identifiant du lien d'équipe (celui des routes `/company/members/{linkId}`). */
  id: string
  memberId: string
  /** Peut manquer si le compte n'a pas de pseudo. */
  username: string | null
  firstName: string | null
  status: MemberStatus
  invitedAt: string | null
  respondedAt: string | null
  role: MemberRole
  storeId: string | null
  storeName: string | null
}

export interface InviteMemberInput {
  username: string
  role: MemberRole
  storeId?: string | null
}

export interface MemberActivity {
  bidId: string
  trackingNumber: string
  step: string
  stepLabel: string
  scannedAt: string
  storeName: string | null
}

/** Page du back (`PageResponse`) : `page` commence à 0. */
export interface Page<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  last: boolean
}

export interface CreateInviteLinkInput {
  role: MemberRole
  storeId?: string | null
}

/** Lien tout juste créé : l'URL (avec son jeton) n'est renvoyée qu'ici, une seule fois. */
export interface CreatedInviteLink {
  url: string
  expiresAt: string
  linkId: string
}

/** Lien actif de la liste : jamais l'URL ni le jeton. */
export interface InviteLink {
  id: string
  role: MemberRole
  storeId: string | null
  storeName: string | null
  createdAt: string
  expiresAt: string
}

export type ParcelTab = 'TO_RECEIVE' | 'TO_DELIVER'

export interface StoreParcel {
  bidId: string
  trackingNumber: string
  content: string | null
  weightKg: number | null
  senderShortName: string | null
  recipientShortName: string | null
  status: string
  departureDate: string | null
  routeLabel: string | null
  canNotifyRecipient: boolean
  side: 'DEPARTURE' | 'ARRIVAL'
  announcementId: string | null
  tripParcelCount: number | null
}

export interface ParcelQuery {
  tab: ParcelTab
  q?: string
  page?: number
  size?: number
}
