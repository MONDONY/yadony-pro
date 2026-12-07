import { useApi } from '@/composables/useApi'
import { extractProblem } from '@/lib/apiError'
import { httpStatusOf } from '@/features/societe/lib/errors'
import { externalParcelsService } from '@/features/external-parcels/services/externalParcelsService'
import type { ParcelTab } from '@/features/societe/types/index'
import type {
  BatchResult,
  FoundLookup,
  GestureOutcome,
  GestureRequest,
  GuichetAction,
  GuichetParcel,
  JournalEntry,
  LookupResult,
  ParcelPage,
  ParcelRef,
  ScanContext,
} from '@/features/guichet/types'

/** 429 de `lookup` : plus de 120 lectures par minute. */
export class LookupRateLimitedError extends Error {
  constructor() {
    super('lookup-rate-limited')
    this.name = 'LookupRateLimitedError'
  }
}

/** Route absente d'un back sans le lot 3a : 404 ou 405 sans code de problème (RFC 7807). */
function isMissingRoute(e: unknown): boolean {
  const status = httpStatusOf(e)
  return (status === 404 || status === 405) && extractProblem(e).code === null
}

interface RawParcel extends Omit<Partial<GuichetParcel>, 'kind'> {
  kind?: string
}

function mapParcel(p: RawParcel): GuichetParcel {
  return {
    bidId: p.bidId ?? null,
    externalParcelId: p.externalParcelId ?? null,
    // Back sans le lot 3a : pas de `kind`, tout est Yadony.
    kind: p.kind === 'EXTERNAL' ? 'EXTERNAL' : 'APP',
    trackingNumber: p.trackingNumber ?? '',
    content: p.content ?? null,
    weightKg: p.weightKg ?? null,
    senderShortName: p.senderShortName ?? null,
    recipientShortName: p.recipientShortName ?? null,
    status: p.status ?? '',
    departureDate: p.departureDate ?? null,
    routeLabel: p.routeLabel ?? null,
    canNotifyRecipient: p.canNotifyRecipient ?? false,
    side: p.side === 'ARRIVAL' ? 'ARRIVAL' : 'DEPARTURE',
    announcementId: p.announcementId ?? null,
    tripParcelCount: p.tripParcelCount ?? null,
  }
}

interface RawLookup {
  match?: string
  kind?: string
  otherStoreName?: string | null
  bidId?: string | null
  externalParcelId?: string | null
  trackingNumber?: string
  status?: string
  side?: string
  announcementId?: string | null
  routeLabel?: string | null
  senderShortName?: string | null
  recipientShortName?: string | null
  actions?: GuichetAction[]
}

function mapLookup(r: RawLookup): LookupResult {
  const kind = r.kind === 'EXTERNAL' ? 'EXTERNAL' : 'APP'
  if (r.match === 'OTHER_STORE') return { match: 'OTHER_STORE', kind, otherStoreName: r.otherStoreName ?? null }
  if (r.match !== 'FOUND') return { match: 'NOT_FOUND' }
  const found: FoundLookup = {
    match: 'FOUND',
    kind,
    bidId: r.bidId ?? null,
    externalParcelId: r.externalParcelId ?? null,
    trackingNumber: r.trackingNumber ?? '',
    status: r.status ?? '',
    side: r.side === 'ARRIVAL' ? 'ARRIVAL' : 'DEPARTURE',
    announcementId: r.announcementId ?? null,
    routeLabel: r.routeLabel ?? null,
    senderShortName: r.senderShortName ?? null,
    recipientShortName: r.recipientShortName ?? null,
    actions: Array.isArray(r.actions) ? r.actions : [],
  }
  return found
}

function appId(ref: ParcelRef): string {
  if (ref.kind !== 'APP' || !ref.bidId) throw new Error('Colis Yadony attendu')
  return ref.bidId
}

function externalId(ref: ParcelRef): string {
  if (ref.kind !== 'EXTERNAL' || !ref.externalParcelId) throw new Error('Colis hors Yadony attendu')
  return ref.externalParcelId
}

type EventAction = 'RECEIVE' | 'HAND_OVER' | 'MARK_ARRIVED'
const EVENT_TYPE = { RECEIVE: 'DEPART', HAND_OVER: 'TRANSIT', MARK_ARRIVED: 'STORE_ARRIVAL' } as const
const EXTERNAL_PATH = { HAND_OVER: 'handover', MARK_ARRIVED: 'arrive' } as const

/**
 * Requête HTTP d'un geste automatique. Colis Yadony : `POST /tracking/events` ; le numéro n'est envoyé qu'à la
 * remise saisie à la main (DEPART), le jeton du QR qu'à un DEPART lu au QR. Colis hors Yadony : `POST
 * /external-parcels/{id}/handover|arrive`, sans corps.
 */
export function gestureRequest(ref: ParcelRef, action: EventAction, ctx: ScanContext): GestureRequest {
  if (ref.kind === 'EXTERNAL') {
    if (action === 'RECEIVE') throw new Error('Réception impossible pour un colis hors Yadony')
    return { path: `/external-parcels/${externalId(ref)}/${EXTERNAL_PATH[action]}`, method: 'POST' }
  }
  const depart = action === 'RECEIVE'
  return {
    path: '/tracking/events',
    method: 'POST',
    body: {
      bidId: appId(ref),
      eventType: EVENT_TYPE[action],
      scanMethod: ctx.method,
      trackingNumber: depart && ctx.method === 'MANUAL' ? ref.trackingNumber : undefined,
      qrToken: depart && ctx.method === 'QR' ? ctx.qrToken : undefined,
    },
  }
}

export function guichetService() {
  const api = useApi()
  const external = externalParcelsService()

  /** Une étape d'un colis Yadony : `POST /tracking/events`. Le numéro n'est envoyé qu'à la remise saisie à la main. */
  async function postEvent(ref: ParcelRef, action: EventAction, ctx: ScanContext): Promise<GestureOutcome> {
    const req = gestureRequest(ref, action, ctx)
    const res = await api.raw<{ scannedAt?: string | null; actorName?: string | null }>(req.path, {
      method: req.method,
      body: req.body,
    })
    // 201 : étape créée ; 200 : elle existait déjà (rejeu idempotent), avec l'heure et l'auteur d'une arrivée.
    return { replayed: res.status === 200, at: res._data?.scannedAt ?? null, actorName: res._data?.actorName ?? null }
  }

  const done: GestureOutcome = { replayed: false, at: null, actorName: null }

  return {
    /** Reconnaît une saisie. Back sans le lot 3a (404 ou 405 sans code) : `UNSUPPORTED`. */
    async lookup(storeId: string, q: string): Promise<LookupResult> {
      try {
        const raw = await api<RawLookup>(`/company/stores/${storeId}/lookup`, { method: 'POST', body: { q } })
        return mapLookup(raw ?? {})
      } catch (e) {
        if (httpStatusOf(e) === 429) throw new LookupRateLimitedError()
        if (isMissingRoute(e)) return { match: 'UNSUPPORTED' }
        throw e
      }
    },

    /** Colis du magasin des deux types (`includeExternal` toujours demandé). */
    async listParcels(
      storeId: string,
      tab: ParcelTab,
      opts: { q?: string; page?: number; size?: number } = {},
    ): Promise<ParcelPage> {
      const page = await api<ParcelPage>(`/company/stores/${storeId}/parcels`, {
        query: {
          tab,
          q: opts.q || undefined,
          page: opts.page ?? 0,
          size: opts.size ?? 50,
          includeExternal: true,
        },
      })
      return { ...page, content: (page.content ?? []).map(mapParcel) }
    },

    /** Journal du jour ; `null` quand le back ne l'a pas (sans le lot 3a). */
    async journal(storeId: string, date?: string): Promise<JournalEntry[] | null> {
      try {
        const rows = await api<Array<Partial<JournalEntry>>>(`/company/stores/${storeId}/journal`, {
          query: { date: date || undefined },
        })
        return (rows ?? []).map(r => ({
          at: r.at ?? '',
          kind: r.kind === 'EXTERNAL' ? 'EXTERNAL' : 'APP',
          bidId: r.bidId ?? null,
          externalParcelId: r.externalParcelId ?? null,
          trackingNumber: r.trackingNumber ?? '',
          step: r.step ?? '',
          stepLabel: r.stepLabel ?? '',
          actorFirstName: r.actorFirstName ?? null,
        }))
      } catch (e) {
        if (isMissingRoute(e)) return null
        throw e
      }
    },

    /** Lien WhatsApp qui prévient le destinataire d'un colis Yadony arrivé (audité côté back). */
    async notifyLink(storeId: string, bidId: string): Promise<string> {
      const res = await api<{ url?: string }>(`/company/stores/${storeId}/parcels/${bidId}/notify-link`)
      const url = res?.url?.trim()
      if (!url) throw new Error('notify-link sans url')
      return url
    },

    /** Reçu au magasin de départ : `DEPART`. Réservé aux colis Yadony. */
    receive: (ref: ParcelRef, ctx: ScanContext): Promise<GestureOutcome> => postEvent(ref, 'RECEIVE', ctx),

    /** Remis au voyageur : `TRANSIT` (Yadony) ou `POST /external-parcels/{id}/handover`. */
    async handOver(ref: ParcelRef, ctx: ScanContext): Promise<GestureOutcome> {
      if (ref.kind === 'EXTERNAL') {
        await external.transition(externalId(ref), 'handover')
        return done
      }
      return postEvent(ref, 'HAND_OVER', ctx)
    },

    /** Arrivé au magasin : `STORE_ARRIVAL` (Yadony) ou `POST /external-parcels/{id}/arrive`. */
    async markArrived(ref: ParcelRef, ctx: ScanContext): Promise<GestureOutcome> {
      if (ref.kind === 'EXTERNAL') {
        await external.transition(externalId(ref), 'arrive')
        return done
      }
      return postEvent(ref, 'MARK_ARRIVED', ctx)
    },

    /** Horaires publics d'un magasin (profil public de la société) ; null si illisibles. Aucun effet de bord côté back. */
    async storeHours(companyId: string, storeId: string): Promise<{ openNow: boolean; nextChangeLabel: string | null } | null> {
      try {
        const profile = await api<{ stores?: Array<{ id: string; openNow?: boolean; nextChangeLabel?: string | null }> }>(
          `/users/${companyId}/profile-public`,
        )
        const s = profile?.stores?.find(x => x.id === storeId)
        return s && typeof s.openNow === 'boolean' ? { openNow: s.openNow, nextChangeLabel: s.nextChangeLabel ?? null } : null
      } catch {
        // Confort : un profil bloqué, une fonction éteinte ou une panne n'empêchent pas le guichet.
        return null
      }
    },

    /** Livraison d'un colis Yadony avec le code de retrait (3 essais, puis le back bloque le colis). */
    async deliverWithCode(bidId: string, code: string, ctx: ScanContext = { method: 'MANUAL' }): Promise<void> {
      await api(`/tracking/${bidId}/confirm-delivery`, {
        method: 'POST',
        body: { confirmationCode: code, scanMethod: ctx.method },
      })
    },

    /** « Colis livré » d'un colis hors Yadony : pas de code. */
    async deliver(externalParcelId: string): Promise<GestureOutcome> {
      await external.transition(externalParcelId, 'deliver')
      return done
    },

    /** « Remettre les N colis » : tous les colis Yadony du trajet reçus au départ passent en route. */
    handOverBatch: (announcementId: string): Promise<BatchResult> =>
      api<BatchResult>(`/tracking/announcements/${announcementId}/handover-to-carrier`, { method: 'POST', body: {} }),
  }
}
