import { defineStore } from 'pinia'
import { membershipsService } from '@/features/guichet/services/membershipsService'
import { httpStatusOf } from '@/features/societe/lib/errors'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import type { GuichetStore } from '@/features/guichet/types'

interface GuichetState {
  stores: GuichetStore[]
  loaded: boolean
}

// Chargement en cours : plusieurs appelants (garde, page, connexion) n'envoient qu'une requête.
let inflight: Promise<void> | null = null
// Génération : `reset()` l'incrémente. Une réponse arrivée après un reset (déconnexion, autre compte)
// n'écrit rien et ne touche pas au chargement du compte suivant.
let generation = 0

/**
 * Magasins dont le compte peut ouvrir le guichet : ceux d'un magasinier `ACCEPTED` (lus par
 * `GET /me/memberships`) et, pour un patron, ses magasins actifs (lus par la sonde société).
 * Aucune notion d'abonnement : le guichet n'en demande pas.
 */
export const useGuichetStore = defineStore('guichet', {
  state: (): GuichetState => ({ stores: [], loaded: false }),
  getters: {
    hasStorekeeperAccess: (state): boolean => state.stores.some(s => s.role === 'STOREKEEPER'),
  },
  // Méthodes sans type de retour : l'auto-import de Nuxt prend sinon `actions` pour un export du fichier.
  actions: {
    canOpen(storeId: string) {
      return this.stores.some(s => s.storeId === storeId)
    },
    async load() {
      if (this.loaded) return
      if (inflight) return inflight
      const mine = generation
      const run = (async () => {
        try {
          const found = new Map<string, GuichetStore>()
          const company = useCompanyStore()
          let reachable = true
          // Patron : la société est PRO, un magasinier non PRO n'a pas à la sonder.
          if (useAuthStore().isProAccount) {
            await company.probe()
            // Sonde en échec réseau ou 5xx : ne pas conclure « aucun magasin », le prochain accès réessaie.
            if (company.status === 'unknown') reachable = false
            for (const s of company.stores) {
              if (s.status === 'ACTIVE') {
                found.set(s.id, { storeId: s.id, storeName: s.name, companyName: null, role: 'OWNER' })
              }
            }
          }
          try {
            for (const m of await membershipsService().list()) {
              if (m.role === 'STOREKEEPER' && m.storeId && !found.has(m.storeId)) {
                found.set(m.storeId, {
                  storeId: m.storeId,
                  storeName: m.storeName ?? '',
                  companyName: m.companyName,
                  companyId: m.companyId,
                  role: 'STOREKEEPER',
                })
              }
            }
          } catch (e) {
            const status = httpStatusOf(e)
            // 403/404 : la fonction n'existe pas pour ce compte (back ancien, drapeau éteint).
            // Autre erreur (réseau, 5xx) : on ne conclut pas, le prochain appel réessaie.
            if (status !== 403 && status !== 404) reachable = false
          }
          if (mine === generation) {
            this.stores = [...found.values()]
            this.loaded = reachable
          }
        } finally {
          if (mine === generation) inflight = null
        }
      })()
      inflight = run
      return run
    },
    reset() {
      generation += 1
      this.stores = []
      this.loaded = false
      inflight = null
    },
  },
})
