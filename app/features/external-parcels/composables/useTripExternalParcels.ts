import { ref } from 'vue'
import { extractProblem } from '@/lib/apiError'
import { externalParcelsService } from '@/features/external-parcels/services/externalParcelsService'
import type { ExternalParcel, ExternalParcelAction } from '@/features/external-parcels/types'

export type ExternalParcelsStatus = 'idle' | 'loading' | 'loaded' | 'unavailable' | 'error'

/** `done` : fait ; `conflict` : le colis avait déjà changé (liste relue) ; `failed` : échec. */
export type ActionResult = 'done' | 'conflict' | 'failed'

function httpStatus(err: unknown): number | null {
  const e = err as { status?: number; statusCode?: number; response?: { status?: number } } | null | undefined
  return e?.status ?? e?.statusCode ?? e?.response?.status ?? null
}

/** Colis hors Yadony d'un trajet : liste, création locale et passages d'état. */
export function useTripExternalParcels(tripId: string) {
  const svc = externalParcelsService()
  const parcels = ref<ExternalParcel[]>([])
  const status = ref<ExternalParcelsStatus>('idle')
  const actionError = ref<string | null>(null)
  /** Colis dont une action est en cours : un second clic est ignoré. */
  const busyId = ref<string | null>(null)

  async function load(): Promise<void> {
    status.value = 'loading'
    try {
      parcels.value = await svc.listForTrip(tripId)
      status.value = 'loaded'
    } catch (e) {
      // 404 (fonction éteinte côté back) : état silencieux, la section disparaît.
      status.value = httpStatus(e) === 404 ? 'unavailable' : 'error'
    }
  }

  /** Place un colis tout juste créé en tête de liste. */
  function add(parcel: ExternalParcel): void {
    parcels.value = [parcel, ...parcels.value]
  }

  /** Déclare un colis livré, rendu ou annulé. */
  async function act(parcelId: string, action: ExternalParcelAction): Promise<ActionResult> {
    if (busyId.value) return 'failed'
    busyId.value = parcelId
    actionError.value = null
    try {
      const updated = await svc.transition(parcelId, action)
      parcels.value = parcels.value.map((p) => (p.id === parcelId ? updated : p))
      return 'done'
    } catch (e) {
      if (httpStatus(e) === 409) {
        // Le back dit pourquoi (colis déjà livré, trajet parti…) : son message prime.
        actionError.value = extractProblem(e).detail || 'Ce colis a déjà changé.'
        await load()
        return 'conflict'
      }
      actionError.value = 'Action impossible pour le moment. Réessayez.'
      return 'failed'
    } finally {
      busyId.value = null
    }
  }

  return { parcels, status, actionError, busyId, load, add, act }
}
