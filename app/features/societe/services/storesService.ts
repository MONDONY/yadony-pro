import { useApi } from '@/composables/useApi'
import type { Page, ParcelQuery, Store, StoreInput, StoreParcel } from '@/features/societe/types/index'

export function storesService() {
  const api = useApi()

  return {
    listStores: (): Promise<Store[]> => api<Store[]>('/company/stores'),

    createStore: (input: StoreInput): Promise<Store> =>
      api<Store>('/company/stores', { method: 'POST', body: input }),

    updateStore: (id: string, input: StoreInput): Promise<Store> =>
      api<Store>(`/company/stores/${id}`, { method: 'PUT', body: input }),

    archiveStore: (id: string): Promise<void> =>
      api<void>(`/company/stores/${id}/archive`, { method: 'POST' }),

    listStoreParcels: (storeId: string, query: ParcelQuery): Promise<Page<StoreParcel>> =>
      api<Page<StoreParcel>>(`/company/stores/${storeId}/parcels`, {
        query: {
          tab: query.tab,
          q: query.q || undefined,
          page: query.page ?? 0,
          size: query.size ?? 50,
        },
      }),
  }
}
