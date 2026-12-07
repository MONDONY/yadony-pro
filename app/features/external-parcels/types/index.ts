// app/features/external-parcels/types/index.ts
// Colis hors Yadony : colis que le voyageur prend sur un trajet sans passer par l'app.

export type ExternalParcelStatus =
  | 'AT_DEPARTURE_STORE'
  | 'WITH_TRAVELER'
  | 'ARRIVED'
  | 'DELIVERED'
  | 'RETURNED'
  | 'CANCELLED'
  | 'UNKNOWN'

export type ExternalParcelAction = 'handover' | 'arrive' | 'deliver' | 'return' | 'cancel'

export interface ExternalParcel {
  id: string
  announcementId: string
  trackingNumber: string
  status: ExternalParcelStatus
  weightKg: number
  contentCategory: string
  photoUrl: string | null
  /** Nuls une fois les données personnelles effacées (colis ancien). */
  senderName: string | null
  senderPhone: string | null
  recipientName: string | null
  recipientPhone: string | null
  createdAt: string
  arrivedAt: string | null
  deliveredAt: string | null
}

/** Messages et liens prêts à partager (`GET /external-parcels/{id}/share`). */
export interface ExternalParcelShare {
  trackingUrl: string
  appUrl: string
  senderMessage: string
  recipientArrivalMessage: string
  senderPhone: string | null
  recipientPhone: string | null
}

/** Corps de `POST /announcements/{id}/external-parcels` ; téléphones en E.164. */
export interface ExternalParcelDraft {
  photoKey: string
  weightKg: number
  contentCategory: string
  senderName: string
  senderPhone: string
  recipientName: string
  recipientPhone: string
}
