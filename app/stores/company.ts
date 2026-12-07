import { defineStore } from 'pinia'
import { storesService } from '@/features/societe/services/storesService'
import { httpStatusOf } from '@/features/societe/lib/errors'
import type { Store } from '@/features/societe/types/index'

export type CompanyStatus = 'unknown' | 'company' | 'not-company'

interface CompanyState {
  status: CompanyStatus
  /** Magasins lus par la sonde : le guichet et le menu s'en servent sans second appel. */
  stores: Store[]
}

// Sonde en cours : plusieurs appelants (menu, garde) n'envoient qu'une requête.
let inflight: Promise<void> | null = null
// Génération de la sonde : `reset()` l'incrémente. Une réponse arrivée après un reset (déconnexion, autre compte)
// appartient à l'ancienne génération : elle n'écrit rien et ne touche pas à la sonde du compte suivant.
let generation = 0

// Magasins de la société : le back répond 404 quand le drapeau est éteint et 403 quand le compte n'est pas une
// société. Dans les deux cas la fonction n'existe pas pour ce compte : aucune entrée de menu, aucune page, aucun message.
export const useCompanyStore = defineStore('company', {
  state: (): CompanyState => ({ status: 'unknown', stores: [] }),
  getters: {
    isCompany: (state): boolean => state.status === 'company',
  },
  actions: {
    async probe(): Promise<void> {
      if (this.status !== 'unknown') return
      if (inflight) return inflight
      const mine = generation
      const run = (async () => {
        try {
          const stores = await storesService().listStores()
          if (mine === generation) {
            this.status = 'company'
            this.stores = Array.isArray(stores) ? stores : []
          }
        } catch (e) {
          const status = httpStatusOf(e)
          if (mine === generation && (status === 403 || status === 404)) this.status = 'not-company'
          // Autre erreur (réseau, 5xx) : on reste « inconnu », le prochain appel réessaie.
        } finally {
          if (mine === generation) inflight = null
        }
      })()
      inflight = run
      return run
    },
    /**
     * Relit les magasins après une création, une modification ou un archivage : le menu et le guichet les lisent ici.
     * Échec réseau ou 5xx : on garde l'état connu, une relecture ultérieure corrigera.
     */
    async reload(): Promise<void> {
      const mine = generation
      try {
        const stores = await storesService().listStores()
        if (mine === generation) {
          this.status = 'company'
          this.stores = Array.isArray(stores) ? stores : []
        }
      } catch (e) {
        const status = httpStatusOf(e)
        if (mine === generation && (status === 403 || status === 404)) {
          this.status = 'not-company'
          this.stores = []
        }
      }
    },
    reset(): void {
      generation += 1
      this.status = 'unknown'
      this.stores = []
      inflight = null
    },
  },
})
