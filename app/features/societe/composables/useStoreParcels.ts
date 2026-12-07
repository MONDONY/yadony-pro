import { ref } from 'vue'
import { storesService } from '@/features/societe/services/storesService'
import { societeErrorMessage } from '@/features/societe/lib/errors'
import type { ParcelTab, StoreParcel } from '@/features/societe/types/index'

const PAGE_SIZE = 20

/** « Colis du magasin » : onglets À recevoir / À livrer, recherche et pagination (page 1 = première). */
export function useStoreParcels(storeId: string) {
  const tab = ref<ParcelTab>('TO_RECEIVE')
  const q = ref('')
  const parcels = ref<StoreParcel[]>([])
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function load(): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const result = await storesService().listStoreParcels(storeId, {
        tab: tab.value, q: q.value.trim(), page: page.value - 1, size: PAGE_SIZE,
      })
      parcels.value = result.content
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
    } catch (e) {
      parcels.value = []
      error.value = societeErrorMessage(e, 'Impossible de charger les colis. Veuillez réessayer.')
    } finally {
      isLoading.value = false
    }
  }

  async function setTab(next: ParcelTab): Promise<void> {
    tab.value = next
    page.value = 1
    await load()
  }

  async function search(): Promise<void> {
    page.value = 1
    await load()
  }

  async function goToPage(next: number): Promise<void> {
    page.value = next
    await load()
  }

  return { tab, q, parcels, page, totalPages, totalElements, pageSize: PAGE_SIZE, isLoading, error, load, setTab, search, goToPage }
}
