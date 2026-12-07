import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

const mockApiFn = vi.fn()
vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))
const navigateToMock = vi.fn()
vi.stubGlobal('navigateTo', navigateToMock)
vi.stubGlobal('definePageMeta', () => {})

import Index from '../../../app/pages/guichet/index.vue'
import Profil from '../../../app/pages/guichet/profil.vue'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'

const stubs = { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } }
const link = (storeId: string, storeName: string) => ({
  linkId: storeId, companyId: 'c', companyName: 'Dakar Express', role: 'STOREKEEPER', storeId, storeName,
})

function login(isPro = false) {
  useAuthStore().setSession('t', {
    id: 'u', phoneNumber: '+33612345678', email: 'm@x.fr', displayName: 'Moussa Diop',
    isProAccount: isPro, roles: [], avatarUrl: null,
  })
}

beforeEach(() => {
  mockApiFn.mockReset()
  navigateToMock.mockReset()
  setActivePinia(createPinia())
  useCompanyStore().reset()
  useGuichetStore().reset()
})

describe('page /guichet', () => {
  it('un seul magasin : redirection directe', async () => {
    login()
    mockApiFn.mockResolvedValue([link('s1', 'Part-Dieu')])
    mount(Index, { global: { stubs } })
    await flushPromises()
    expect(navigateToMock).toHaveBeenCalledWith('/guichet/s1', { replace: true })
  })

  it('plusieurs magasins : liste à choisir', async () => {
    login()
    mockApiFn.mockResolvedValue([link('s1', 'Part-Dieu'), link('s2', 'Belleville')])
    const w = mount(Index, { global: { stubs } })
    await flushPromises()
    expect(navigateToMock).not.toHaveBeenCalled()
    expect(w.get('[data-test="guichet-choice-s1"]').attributes('href')).toBe('/guichet/s1')
    expect(w.get('[data-test="guichet-choice-s2"]').text()).toContain('Belleville')
  })

  it('aucun magasin : message et lien vers l’accueil', async () => {
    login()
    mockApiFn.mockResolvedValue([])
    const w = mount(Index, { global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('Aucun guichet pour ce compte')
    expect(w.get('[data-test="guichet-index-home"]').attributes('href')).toBe('/')
  })

  it('aucun magasin pour un patron PRO : lien vers le cockpit', async () => {
    login(true)
    mockApiFn.mockResolvedValue([])
    const w = mount(Index, { global: { stubs } })
    await flushPromises()
    expect(w.get('[data-test="guichet-index-home"]').attributes('href')).toBe('/cockpit')
  })

  it('affiche « Chargement » avant la réponse', () => {
    login()
    mockApiFn.mockReturnValue(new Promise(() => {}))
    const w = mount(Index, { global: { stubs } })
    expect(w.find('[data-test="guichet-index-loading"]').exists()).toBe(true)
  })
})

describe('page /guichet/profil', () => {
  it('nom, contacts et guichets du compte', async () => {
    login()
    mockApiFn.mockResolvedValue([link('s1', 'Part-Dieu')])
    const w = mount(Profil, { global: { stubs } })
    await flushPromises()
    expect(w.get('[data-test="profil-name"]').text()).toBe('Moussa Diop')
    expect(w.get('[data-test="profil-phone"]').text()).toBe('+33612345678')
    expect(w.get('[data-test="profil-email"]').text()).toBe('m@x.fr')
    expect(w.get('[data-test="profil-store-s1"]').text()).toContain('Part-Dieu')
    expect(w.get('[data-test="profil-store-s1"]').text()).toContain('Dakar Express')
  })

  it('sans téléphone, e-mail ni magasin : rien de plus que le nom', async () => {
    useAuthStore().setSession('t', {
      id: 'u', phoneNumber: null, displayName: 'Sans', isProAccount: false, roles: [], avatarUrl: null,
    })
    mockApiFn.mockResolvedValue([])
    const w = mount(Profil, { global: { stubs } })
    await flushPromises()
    expect(w.find('[data-test="profil-phone"]').exists()).toBe(false)
    expect(w.find('[data-test="profil-email"]').exists()).toBe(false)
    expect(w.text()).not.toContain('Mes guichets')
  })
})
