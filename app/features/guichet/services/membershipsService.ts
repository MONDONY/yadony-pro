import { useApi } from '@/composables/useApi'
import type { Membership } from '@/features/guichet/types'

export function membershipsService() {
  const api = useApi()
  return {
    /** Liens `ACCEPTED` du compte ; un magasinier n'y figure que si son magasin est actif. */
    list: (): Promise<Membership[]> => api<Membership[]>('/me/memberships'),
  }
}
