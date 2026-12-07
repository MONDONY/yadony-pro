import { useApi } from '@/composables/useApi'
import { extractProblem } from '@/lib/apiError'
import type {
  ExternalParcel,
  ExternalParcelAction,
  ExternalParcelDraft,
  ExternalParcelShare,
  ExternalParcelStatus,
} from '@/features/external-parcels/types'

const KNOWN_STATUSES: ReadonlySet<string> = new Set([
  'AT_DEPARTURE_STORE', 'WITH_TRAVELER', 'ARRIVED', 'DELIVERED', 'RETURNED', 'CANCELLED',
])

interface BackendExternalParcel {
  id: string
  announcementId: string
  trackingNumber: string
  status: string
  weightKg: number | string
  contentCategory: string
  photoUrl?: string | null
  senderName?: string | null
  senderPhone?: string | null
  recipientName?: string | null
  recipientPhone?: string | null
  createdAt: string
  arrivedAt?: string | null
  deliveredAt?: string | null
}

function mapParcel(p: BackendExternalParcel): ExternalParcel {
  const weight = Number(p.weightKg)
  return {
    id: p.id,
    announcementId: p.announcementId,
    trackingNumber: p.trackingNumber,
    status: (KNOWN_STATUSES.has(p.status) ? p.status : 'UNKNOWN') as ExternalParcelStatus,
    weightKg: Number.isFinite(weight) ? weight : 0,
    contentCategory: p.contentCategory,
    photoUrl: p.photoUrl ?? null,
    senderName: p.senderName ?? null,
    senderPhone: p.senderPhone ?? null,
    recipientName: p.recipientName ?? null,
    recipientPhone: p.recipientPhone ?? null,
    createdAt: p.createdAt,
    arrivedAt: p.arrivedAt ?? null,
    deliveredAt: p.deliveredAt ?? null,
  }
}

/** Code du problème RFC 7807 d'une erreur `$fetch`, ou null. */
export function problemCode(err: unknown): string | null {
  return extractProblem(err).code
}

/** Extension du problème RFC 7807 (ex. `remainingKg`), undefined si absente. */
export function problemExtension(err: unknown, key: string): unknown {
  const data = (err as { data?: unknown } | null | undefined)?.data
  if (typeof data !== 'object' || data === null) return undefined
  return (data as Record<string, unknown>)[key]
}

export function externalParcelsService() {
  const api = useApi()

  async function listForTrip(tripId: string): Promise<ExternalParcel[]> {
    const list = await api<BackendExternalParcel[]>(`/announcements/${tripId}/external-parcels`)
    return list.map(mapParcel)
  }

  /** Envoie la photo du colis ; rend la clé à joindre à la création. */
  async function uploadPhoto(tripId: string, file: File): Promise<string> {
    const form = new FormData()
    form.append('file', file)
    const res = await api<{ key: string; url: string }>('/external-parcels/photos', {
      method: 'POST',
      query: { announcementId: tripId },
      body: form,
    })
    return res.key
  }

  async function create(tripId: string, draft: ExternalParcelDraft): Promise<ExternalParcel> {
    const created = await api<BackendExternalParcel>(`/announcements/${tripId}/external-parcels`, {
      method: 'POST',
      body: draft,
    })
    return mapParcel(created)
  }

  async function share(parcelId: string): Promise<ExternalParcelShare> {
    return api<ExternalParcelShare>(`/external-parcels/${parcelId}/share`)
  }

  async function transition(parcelId: string, action: ExternalParcelAction): Promise<ExternalParcel> {
    const updated = await api<BackendExternalParcel>(`/external-parcels/${parcelId}/${action}`, { method: 'POST' })
    return mapParcel(updated)
  }

  return { listForTrip, uploadPhoto, create, share, transition }
}
