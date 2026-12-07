import { computed, ref } from 'vue'
import { storesService } from '@/features/societe/services/storesService'
import { membersService } from '@/features/societe/services/membersService'
import { isLive } from '@/features/societe/lib/members'
import { societeErrorMessage } from '@/features/societe/lib/errors'
import type { CompanyMember, Store } from '@/features/societe/types/index'

/** Liste des magasins de la société et de leurs magasiniers (cartes et tuiles de /societe/magasins). */
export function useStores() {
  const stores = ref<Store[]>([])
  const members = ref<CompanyMember[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const [list, team] = await Promise.all([
        storesService().listStores(),
        // L'équipe n'est qu'un complément d'affichage : son échec ne bloque pas la liste.
        membersService().listMembers().catch(() => [] as CompanyMember[]),
      ])
      stores.value = list
      members.value = team
    } catch (e) {
      error.value = societeErrorMessage(e, 'Impossible de charger les magasins. Veuillez réessayer.')
    } finally {
      isLoading.value = false
    }
  }

  function keepersOf(storeId: string): CompanyMember[] {
    return members.value.filter(m => m.role === 'STOREKEEPER' && m.storeId === storeId && isLive(m.status))
  }

  const activeCount = computed(() => stores.value.length)
  const acceptedKeepers = computed(() =>
    members.value.filter(m => m.role === 'STOREKEEPER' && m.status === 'ACCEPTED').length,
  )
  const unansweredKeepers = computed(() =>
    members.value.filter(m => m.role === 'STOREKEEPER' && m.status === 'INVITED').length,
  )

  return { stores, members, isLoading, error, load, keepersOf, activeCount, acceptedKeepers, unansweredKeepers }
}
