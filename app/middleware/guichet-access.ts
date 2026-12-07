import { useAuthStore } from '@/stores/auth'
import { useGuichetStore } from '@/stores/guichet'

// Garde des pages /guichet/[storeId] : un magasinier ACCEPTED du magasin ou la société propriétaire.
// Aucune exigence d'abonnement : `pro-only` ne s'applique pas à ces pages.
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return
  const auth = useAuthStore()
  if (!auth.isAuthenticated) return navigateTo('/login')
  const guichet = useGuichetStore()
  await guichet.load()
  if (!guichet.canOpen(String(to.params.storeId))) {
    return navigateTo('/guichet')
  }
})
