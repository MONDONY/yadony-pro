import { useAuthStore } from '@/stores/auth'
import { getDeviceId } from '@/lib/deviceId'
import type { GestureRequest } from '@/features/guichet/types'

/**
 * Envoie un geste en `fetch` avec `keepalive` : la requête survit à la fermeture de l'onglet (`pagehide`), ce
 * qu'un appel `$fetch` ordinaire ne garantit pas. Jeton Firebase déjà en main, aucune relecture de la réponse.
 */
export function sendKeepalive(req: GestureRequest): void {
  const token = useAuthStore().idToken
  if (!token) return
  const base = String(useRuntimeConfig().public.apiBaseUrl ?? '')
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const deviceId = getDeviceId()
  if (deviceId) headers['X-Device-Id'] = deviceId
  void fetch(`${base}${req.path}`, {
    method: req.method,
    keepalive: true,
    headers,
    body: req.body ? JSON.stringify(req.body) : undefined,
  }).catch(() => {
    // Page déjà fermée : rien d'autre à faire.
  })
}
