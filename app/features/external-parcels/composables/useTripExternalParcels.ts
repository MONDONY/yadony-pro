import { ref } from 'vue'
import { externalParcelsService } from '@/features/external-parcels/services/externalParcelsService'
import type { ExternalParcel, ExternalParcelAction } from '@/features/external-parcels/types'

export type ExternalParcelsStatus = 'idle' | 'loading' | 'loaded' | 'unavailable' | 'error'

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

  /** Déclare un colis livré, rendu ou annulé ; false si l'action n'a pas abouti. */
  async function act(parcelId: string, action: ExternalParcelAction): Promise<boolean> {
    if (busyId.value) return false
    busyId.value = parcelId
    actionError.value = null
    try {
      const updated = await svc.transition(parcelId, action)
      parcels.value = parcels.value.map((p) => (p.id === parcelId ? updated : p))
      return true
    } catch (e) {
      if (httpStatus(e) === 409) {
        actionError.value = 'Ce colis a déjà changé.'
        await load()
      } else {
        actionError.value = 'Action impossible pour le moment. Réessayez.'
      }
      return false
    } finally {
      busyId.value = null
    }
  }

  return { parcels, status, actionError, busyId, load, add, act }
}
