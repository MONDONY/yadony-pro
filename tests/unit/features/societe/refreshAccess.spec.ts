import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const mockApiFn = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => mockApiFn, _resetApiInstance: vi.fn() }))

import { refreshStoreAccess } from '@/features/societe/lib/refreshAccess'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'
import { useAuthStore } from '@/stores/auth'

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
    useAuthStore().setSession('t', { id: 'p1', phoneNumber: '+33', displayName: 'Awa', isProAccount: true, roles: [], avatarUrl: null })
    mockApiFn.mockImplementation(async (path: string) =>
      path === '/me/memberships' ? [] : [{ id: 's1', name: 'Ancien', status: 'ACTIVE' }, { id: 's2', name: 'Nouveau', status: 'ACTIVE' }])
    await refreshStoreAccess()
    expect(useCompanyStore().stores.map(s => s.id)).toEqual(['s1', 's2'])
    // Le guichet est rechargé aussitôt : les deux magasins sont de nouveau ouvrables.
    await vi.waitFor(() => expect(useGuichetStore().loaded).toBe(true))
    expect(useGuichetStore().stores.map(s => s.storeId)).toEqual(['s1', 's2'])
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

  it('le menu montre de nouveau les liens Guichet après le rafraîchissement', async () => {
    const { mount, flushPromises } = await import('@vue/test-utils')
    const AppSidebar = (await import('@/components/layout/AppSidebar.vue')).default
    useAuthStore().setSession('t', { id: 'p1', phoneNumber: '+33', displayName: 'Awa', isProAccount: true, roles: [], avatarUrl: null })
    let stores = [{ id: 's1', name: 'Ancien', status: 'ACTIVE' }]
    mockApiFn.mockImplementation(async (path: string) => (path === '/me/memberships' ? [] : stores))
    const w = mount(AppSidebar, {
      global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, ClientOnly: { template: '<div><slot /></div>' } } },
    })
    await flushPromises()
    expect(w.get('a[href="/guichet/s1"]').text()).toBe('Guichet')
    stores = [...stores, { id: 's2', name: 'Nouveau', status: 'ACTIVE' }]
    await refreshStoreAccess()
    await flushPromises()
    // Le menu ne recharge le guichet qu'au montage : les liens ne doivent pas disparaître, ni rester périmés.
    expect(w.get('a[href="/guichet/s1"]').text()).toBe('Guichet Ancien')
    expect(w.get('a[href="/guichet/s2"]').text()).toBe('Guichet Nouveau')
  })
})
