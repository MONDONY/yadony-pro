import { ref } from 'vue'
import { membersService } from '@/features/societe/services/membersService'
import { societeErrorMessage } from '@/features/societe/lib/errors'
import type { MemberActivity } from '@/features/societe/types/index'

const PAGE_SIZE = 20

/** Activité d'un membre (étapes du suivi), plus récentes d'abord ; `page` commence à 1 côté écran. */
export function useMemberActivity(linkId: string) {
  const items = ref<MemberActivity[]>([])
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function load(target = 1): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const result = await membersService().memberActivity(linkId, target - 1, PAGE_SIZE)
      items.value = result.content
      page.value = target
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
    } catch (e) {
      items.value = []
      error.value = societeErrorMessage(e, 'Impossible de charger l’activité. Veuillez réessayer.')
    } finally {
      isLoading.value = false
    }
  }

  return { items, page, totalPages, totalElements, pageSize: PAGE_SIZE, isLoading, error, load }
}
