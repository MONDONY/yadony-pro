import { watch } from 'vue'
import { useApi } from '@/composables/useApi'
import { useAuthStore } from '@/stores/auth'

/** Le back tient quelqu'un pour en ligne pendant 2 minutes : un signal perdu ne se voit pas. */
export const PRESENCE_SIGNAL_MS = 50_000

/**
 * « Je suis là », tant que la session est ouverte et l'onglet visible : un voyageur qui répond
 * depuis le portail apparaît en ligne dans la messagerie de l'application.
 *
 * Un confort : aucun échec n'est montré. Un back sans la route n'est sollicité qu'une fois par
 * chargement de la page.
 */
export default defineNuxtPlugin(() => {
  const auth = useAuthStore()
  const { $firebaseAuth } = useNuxtApp()
  let timer: ReturnType<typeof setInterval> | null = null
  let unsupported = false

  /**
   * Un jeton Firebase vit une heure et rien d'autre ne le renouvelle sur un onglet inactif : sans
   * ceci, le signal serait refusé et la personne paraîtrait absente. Sans réseau tant qu'il est valable.
   */
  async function refreshToken() {
    const token = await $firebaseAuth?.currentUser?.getIdToken()
    // Déconnexion pendant l'attente : ne pas rouvrir la session.
    if (token && auth.isAuthenticated) auth.idToken = token
  }

  async function signal() {
    try {
      await refreshToken()
      if (!auth.isAuthenticated) return
      await useApi()('/auth/me/presence', {
        method: 'POST',
        // Remplace le traitement commun de `useApi` : un signal de fond ne doit ni déconnecter
        // (401) ni ouvrir la page de maintenance (503).
        onResponseError: () => {},
      })
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status
      if (status === 404 || status === 405) {
        unsupported = true
        sync()
      }
    }
  }

  function sync() {
    const present = !unsupported && auth.isAuthenticated && document.visibilityState === 'visible'
    if (!present) {
      if (timer) clearInterval(timer)
      timer = null
    } else if (!timer) {
      timer = setInterval(() => void signal(), PRESENCE_SIGNAL_MS)
      void signal()
    }
  }

  document.addEventListener('visibilitychange', sync)
  watch(() => auth.isAuthenticated, sync)
  sync()
})
