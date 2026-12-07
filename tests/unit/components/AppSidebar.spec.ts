import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

const mockApiFn = vi.fn()
vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))

import AppSidebar from '@/components/layout/AppSidebar.vue'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'

const stubs = {
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
  ClientOnly: { template: '<div><slot /></div>' },
}

function login(isPro = true) {
  useAuthStore().setSession('t', {
    id: 'u', phoneNumber: '+33', displayName: 'Awa Diop',
    isProAccount: isPro, roles: [], avatarUrl: null,
  })
}

describe('AppSidebar : groupe Société', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    setActivePinia(createPinia())
    useCompanyStore().reset()
    useGuichetStore().reset()
  })

  it('affiche Magasins et Équipe quand le back répond à la sonde', async () => {
    login()
    mockApiFn.mockResolvedValue([])
    const w = mount(AppSidebar, { global: { stubs } })
    await flushPromises()
    expect(w.find('[data-test="nav-societe-label"]').exists()).toBe(true)
    expect(w.find('a[href="/societe/magasins"]').exists()).toBe(true)
    expect(w.find('a[href="/societe/equipe"]').exists()).toBe(true)
  })

  it('aucune entrée Société pour un compte qui n’est pas une société (403)', async () => {
    login()
    mockApiFn.mockRejectedValue({ status: 403 })
    const w = mount(AppSidebar, { global: { stubs } })
    await flushPromises()
    expect(w.find('[data-test="nav-societe-label"]').exists()).toBe(false)
    expect(w.find('a[href="/societe/magasins"]').exists()).toBe(false)
    expect(w.text()).not.toContain('Société')
  })

  it('aucune entrée Société drapeau éteint (404)', async () => {
    login()
    mockApiFn.mockRejectedValue({ status: 404 })
    const w = mount(AppSidebar, { global: { stubs } })
    await flushPromises()
    expect(w.find('a[href="/societe/equipe"]').exists()).toBe(false)
  })

  it('un lien Guichet par magasin actif, nommé quand il y en a plusieurs', async () => {
    login()
    mockApiFn.mockResolvedValue([
      { id: 's1', name: 'Belleville', status: 'ACTIVE' },
      { id: 's2', name: 'Part-Dieu', status: 'ACTIVE' },
      { id: 's3', name: 'Ancien', status: 'ARCHIVED' },
    ])
    const w = mount(AppSidebar, { global: { stubs } })
    await flushPromises()
    expect(w.get('a[href="/guichet/s1"]').text()).toBe('Guichet Belleville')
    expect(w.get('a[href="/guichet/s2"]').text()).toBe('Guichet Part-Dieu')
    expect(w.find('a[href="/guichet/s3"]').exists()).toBe(false)
  })

  it('un seul magasin : le lien s’appelle simplement Guichet', async () => {
    login()
    mockApiFn.mockResolvedValue([{ id: 's1', name: 'Belleville', status: 'ACTIVE' }])
    const w = mount(AppSidebar, { global: { stubs } })
    await flushPromises()
    expect(w.get('a[href="/guichet/s1"]').text()).toBe('Guichet')
  })

  it('un abonné PRO qui n’est pas patron mais magasinier : lien Guichet sous son propre titre', async () => {
    login()
    mockApiFn.mockImplementation(async (path: string) => {
      if (path === '/me/memberships') {
        return [{ linkId: 'l', companyId: 'c', companyName: 'Dakar Express', role: 'STOREKEEPER', storeId: 's9', storeName: 'Plateau' }]
      }
      throw { status: 403 }
    })
    const w = mount(AppSidebar, { global: { stubs } })
    await flushPromises()
    expect(w.find('[data-test="nav-societe-label"]').exists()).toBe(false)
    expect(w.get('[data-test="nav-guichet-label"]').text()).toBe('Guichet')
    expect(w.get('a[href="/guichet/s9"]').text()).toBe('Guichet')
  })

  it('pas de sonde pour un compte non connecté ou non PRO', async () => {
    login(false)
    mount(AppSidebar, { global: { stubs } })
    await flushPromises()
    expect(mockApiFn).not.toHaveBeenCalled()
  })
})
