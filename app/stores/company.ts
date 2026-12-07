import { defineStore } from 'pinia'
import { storesService } from '@/features/societe/services/storesService'
import type { Store } from '@/features/societe/types/index'

export type CompanyStatus = 'unknown' | 'company' | 'not-company'

interface CompanyState {
  status: CompanyStatus
  /** Magasins reçus par la sonde ; les pages rechargent leur propre liste. */
  stores: Store[]
}

// Sonde en cours : plusieurs appelants (menu, garde) n'envoient qu'une requête.
let inflight: Promise<void> | null = null

function httpStatus(e: unknown): number | null {
  const err = e as { status?: unknown; statusCode?: unknown; response?: { status?: unknown } } | null
  const value = err?.status ?? err?.statusCode ?? err?.response?.status
  return typeof value === 'number' ? value : null
}

// Magasins de la société : le back répond 404 quand le drapeau est éteint et 403
// quand le compte n'est pas une société. Dans les deux cas la fonction n'existe
// pas pour ce compte : aucune entrée de menu, aucune page, aucun message.
export const useCompanyStore = defineStore('company', {
  state: (): CompanyState => ({ status: 'unknown', stores: [] }),
  getters: {
    isCompany: (state): boolean => state.status === 'company',
  },
  actions: {
    async probe(): Promise<void> {
      if (this.status !== 'unknown') return
      if (inflight) return inflight
      inflight = (async () => {
        try {
          this.stores = await storesService().listStores()
          this.status = 'company'
        } catch (e) {
          const status = httpStatus(e)
          if (status === 403 || status === 404) {
            this.status = 'not-company'
            this.stores = []
          }
          // Autre erreur (réseau, 5xx) : on reste « inconnu », le prochain appel réessaie.
        } finally {
          inflight = null
        }
      })()
      return inflight
    },
    reset(): void {
      this.status = 'unknown'
      this.stores = []
      inflight = null
    },
  },
})
