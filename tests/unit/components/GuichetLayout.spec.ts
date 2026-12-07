import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

const mockApiFn = vi.fn()
vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))
const flushPending = vi.fn()
vi.mock('@/features/guichet/composables/usePendingGestures', () => ({ flushPendingGestures: () => flushPending() }))
const signOut = vi.fn()
vi.mock('@/features/auth/composables/useFirebaseAuth', () => ({ useFirebaseAuth: () => ({ signOut }) }))

import GuichetSidebar from '@/components/layout/GuichetSidebar.vue'
import GuichetLayout from '@/layouts/guichet.vue'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'
import { useSidebar } from '@/composables/useSidebar'

const stubs = {
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
  ClientOnly: { template: '<div><slot /></div>' },
}

function login(isPro: boolean) {
  useAuthStore().setSession('t', {
    id: 'u', phoneNumber: '+33', displayName: 'Moussa Diop', isProAccount: isPro, roles: [], avatarUrl: null,
  })
}

describe('barre latérale du guichet', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    mockApiFn.mockResolvedValue([])
    signOut.mockReset()
    flushPending.mockReset()
    flushPending.mockResolvedValue(0)
    setActivePinia(createPinia())
    useCompanyStore().reset()
    useGuichetStore().reset()
    useSidebar().close()
  })

  it('n’offre que Guichet et Mon profil, avec la mention sans abonnement', () => {
    login(false)
    const w = mount(GuichetSidebar, { global: { stubs } })
    const links = w.findAll('nav a').map(a => a.attributes('href'))
    expect(links).toEqual(['/guichet', '/guichet/profil'])
    expect(w.get('[data-test="guichet-sidebar-note"]').text())
      .toBe('Accès magasinier, sans abonnement. Vous ne voyez que le guichet de votre magasin.')
    expect(w.text()).toContain('Magasinier')
    expect(w.text()).not.toContain('Abonnement')
    expect(w.text()).not.toContain('Mes Trajets')
  })

  it('« Se déconnecter » ferme la session', async () => {
    login(false)
    const w = mount(GuichetSidebar, { global: { stubs } })
    await w.get('[data-test="guichet-logout"]').trigger('click')
    expect(signOut).toHaveBeenCalled()
  })

  it('déconnexion : les gestes en attente partent d’abord, puis la session se ferme', async () => {
    login(false)
    const order: string[] = []
    flushPending.mockImplementation(async () => { order.push('flush'); return 0 })
    signOut.mockImplementation(async () => { order.push('signOut') })
    const w = mount(GuichetSidebar, { global: { stubs } })
    await w.get('[data-test="guichet-logout"]').trigger('click')
    await flushPromises()
    expect(order).toEqual(['flush', 'signOut'])
  })

  it('déconnexion : un geste en échec demande confirmation ; refusée, la session reste ouverte', async () => {
    login(false)
    flushPending.mockResolvedValue(1)
    const confirm = vi.fn().mockReturnValue(false)
    window.confirm = confirm
    const w = mount(GuichetSidebar, { global: { stubs } })
    await w.get('[data-test="guichet-logout"]').trigger('click')
    await flushPromises()
    expect(confirm).toHaveBeenCalled()
    expect(signOut).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await w.get('[data-test="guichet-logout"]').trigger('click')
    await flushPromises()
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('le menu mobile s’ouvre et se ferme', async () => {
    login(false)
    const { open, isOpen } = useSidebar()
    open()
    const w = mount(GuichetSidebar, { global: { stubs } })
    await w.get('[data-test="sidebar-backdrop"]').trigger('click')
    expect(isOpen.value).toBe(false)
    open()
    await w.vm.$nextTick()
    await w.get('button[aria-label="Fermer le menu"]').trigger('click')
    expect(isOpen.value).toBe(false)
    open()
    await w.vm.$nextTick()
    await w.get('nav').trigger('click')
    expect(isOpen.value).toBe(false)
  })
})

describe('layout guichet', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    mockApiFn.mockResolvedValue([])
    setActivePinia(createPinia())
    useCompanyStore().reset()
    useSidebar().close()
  })

  it('magasinier : barre réduite, contenu de la page dans le slot', () => {
    login(false)
    const w = mount(GuichetLayout, { global: { stubs }, slots: { default: '<p data-test="slot">page</p>' } })
    expect(w.find('[data-test="guichet-sidebar"]').exists()).toBe(true)
    expect(w.find('a[href="/trajets"]').exists()).toBe(false)
    expect(w.get('[data-test="slot"]').text()).toBe('page')
  })

  it('patron PRO : navigation complète', async () => {
    login(true)
    const w = mount(GuichetLayout, { global: { stubs }, slots: { default: '<p>page</p>' } })
    await flushPromises()
    expect(w.find('[data-test="guichet-sidebar"]').exists()).toBe(false)
    expect(w.find('a[href="/trajets"]').exists()).toBe(true)
  })

  it('le bouton menu ouvre la barre sur mobile', async () => {
    login(false)
    const w = mount(GuichetLayout, { global: { stubs }, slots: { default: '<p>page</p>' } })
    await w.get('[data-test="guichet-menu"]').trigger('click')
    expect(useSidebar().isOpen.value).toBe(true)
  })
})
