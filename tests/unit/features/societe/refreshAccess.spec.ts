import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const mockApiFn = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => mockApiFn, _resetApiInstance: vi.fn() }))

import { refreshStoreAccess } from '@/features/societe/lib/refreshAccess'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'

describe('refreshStoreAccess', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    setActivePinia(createPinia())
    useCompanyStore().reset()
    useGuichetStore().reset()
  })

  it('relit les magasins de la société et oublie l’accès du guichet', async () => {
    useCompanyStore().$patch({ status: 'company', stores: [{ id: 's1', name: 'Ancien', status: 'ACTIVE' } as never] })
    useGuichetStore().$patch({ loaded: true, stores: [{ storeId: 's1', storeName: 'Ancien', companyName: null, role: 'OWNER' }] })
    mockApiFn.mockResolvedValue([{ id: 's1', name: 'Ancien', status: 'ACTIVE' }, { id: 's2', name: 'Nouveau', status: 'ACTIVE' }])
    await refreshStoreAccess()
    expect(useCompanyStore().stores.map(s => s.id)).toEqual(['s1', 's2'])
    expect(useGuichetStore().loaded).toBe(false)
    expect(useGuichetStore().stores).toEqual([])
  })

  it('panne réseau : l’état connu est gardé', async () => {
    useCompanyStore().$patch({ status: 'company', stores: [{ id: 's1', name: 'A', status: 'ACTIVE' } as never] })
    mockApiFn.mockRejectedValue({ status: 500 })
    await refreshStoreAccess()
    expect(useCompanyStore().status).toBe('company')
    expect(useCompanyStore().stores).toHaveLength(1)
  })

  it('403 : plus une société', async () => {
    useCompanyStore().$patch({ status: 'company', stores: [{ id: 's1' } as never] })
    mockApiFn.mockRejectedValue({ status: 403 })
    await refreshStoreAccess()
    expect(useCompanyStore().status).toBe('not-company')
    expect(useCompanyStore().stores).toEqual([])
  })

  it('une réponse arrivée après un reset (déconnexion) n’écrit rien', async () => {
    let answer!: (v: unknown) => void
    mockApiFn.mockImplementation(() => new Promise((r) => { answer = r }))
    const pending = refreshStoreAccess()
    useCompanyStore().reset()
    answer([{ id: 's1', name: 'A', status: 'ACTIVE' }])
    await pending
    expect(useCompanyStore().stores).toEqual([])
  })

  it('sans Pinia actif : ne lève rien', async () => {
    setActivePinia(undefined as never)
    await expect(refreshStoreAccess()).resolves.toBeUndefined()
  })
})
