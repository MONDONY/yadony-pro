import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'

export interface AuthUser {
  id: string
  phoneNumber: string | null
  email?: string | null
  displayName: string
  isProAccount: boolean
  /** Badge GP Pro (transporteur vérifié) ; absent d'un serveur antérieur. */
  gpPro?: boolean
  roles: string[]
  avatarUrl: string | null
  /** Langue des notifications, e-mails et messages du serveur ; absente d'un serveur antérieur. */
  preferredLanguage?: 'fr' | 'en' | null
}

interface AuthState {
  idToken: string | null
  user: AuthUser | null
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    idToken: null,
    user: null,
  }),
  getters: {
    isAuthenticated: (state): boolean =>
      state.idToken !== null && state.user !== null,
    isProAccount: (state): boolean =>
      state.user?.isProAccount ?? false,
    /** Copie de `BoatCapacity` côté back : badge GP Pro ou compte PRO. Champ absent : non vérifié. */
    isVerifiedCarrier: (state): boolean =>
      (state.user?.gpPro ?? false) || (state.user?.isProAccount ?? false),
    carrierProfile: (state): { gpPro: boolean; proAccount: boolean } => ({
      gpPro: state.user?.gpPro ?? false,
      proAccount: state.user?.isProAccount ?? false,
    }),
  },
  actions: {
    setSession(token: string, user: AuthUser) {
      // Un autre compte ne reprend pas la sonde « société » du précédent.
      if (this.user?.id !== user.id) {
        useCompanyStore().reset()
        useGuichetStore().reset()
      }
      this.idToken = token
      this.user = user
    },
    clear() {
      this.idToken = null
      this.user = null
      // La sonde « société » appartient à la session : le prochain compte la refait.
      useCompanyStore().reset()
      useGuichetStore().reset()
    },
    async refreshUser() {
      if (!this.idToken) return
      try {
        const api = useApi()
        const user = await api<AuthUser>('/auth/me')
        this.user = user
      } catch {
        // Un échec de rafraîchissement ne doit jamais vider la session existante :
        // perdre la session parce que /auth/me a échoué serait pire que ne pas rafraîchir.
      }
    },
  },
})
