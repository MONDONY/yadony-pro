import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

const subscription = ref<Record<string, unknown> | null>(null)
const error = ref<string | null>(null)
const fetchSubscription = vi.fn()
vi.mock('@/features/abonnement/composables/useSubscription', () => ({
  useSubscription: () => ({
    subscription,
    actionLoading: ref(false),
    error,
    subscribe: vi.fn(),
    fetchSubscription,
  }),
}))

const listStores = vi.fn()
vi.mock('@/features/societe/services/storesService', () => ({
  storesService: () => ({ listStores }),
}))

const route = { query: {} as Record<string, string> }
vi.mock('vue-router', () => ({ useRoute: () => route }))
vi.stubGlobal('definePageMeta', () => {})
vi.stubGlobal('useRoute', () => route)
const navigateTo = vi.fn()
vi.stubGlobal('navigateTo', navigateTo)

import Page from '../../../app/pages/upgrade.vue'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'

function mountPage() {
  return mount(Page, { global: { stubs: { NuxtLink: { props: ['to'], template: '<a><slot /></a>' } } } })
}

const withTrial = (over: Record<string, unknown> = {}) => ({
  active: false, status: 'NONE', trialEligible: true, trialDays: 7, ...over,
})
const withoutTrial = (over: Record<string, unknown> = {}) => ({
  active: false, status: 'NONE', trialEligible: false, ...over,
})

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().setSession('t', {
    id: 'u', phoneNumber: '+33', displayName: 'Moussa D.', isProAccount: false, roles: [], avatarUrl: null,
  })
  subscription.value = null
  error.value = null
  fetchSubscription.mockReset()
  fetchSubscription.mockResolvedValue(undefined)
  listStores.mockReset()
  route.query = {}
  navigateTo.mockReset()
})

describe('page /upgrade : essai', () => {
  it('société avec 90 jours : « 3 mois d\'essai, sans engagement » et « 3 mois offerts, puis »', async () => {
    subscription.value = withTrial({ trialDays: 90, trialKind: 'COMPANY' })
    const w = mountPage()
    await flushPromises()

    expect(w.get('[data-test="upgrade-trial-badge"]').text()).toContain("3 mois d'essai, sans engagement")
    const cards = w.findAll('[data-test="pricing-card-trial"]')
    expect(cards).toHaveLength(2)
    cards.forEach(c => expect(c.text()).toContain('3 mois offerts, puis'))
    expect(w.get('[data-test="upgrade-trial-note"]').text()).toContain('essai de 3 mois')
    expect(w.get('[data-test="upgrade-trial-note"]').text()).toContain('carte est demandée au départ')
    // Un compte qui a un essai n'a pas besoin de la sonde de société.
    expect(listStores).not.toHaveBeenCalled()
  })

  it('compte standard : les libellés en jours restent inchangés', async () => {
    subscription.value = withTrial({ trialDays: 7, trialKind: 'STANDARD' })
    const w = mountPage()
    await flushPromises()

    expect(w.get('[data-test="upgrade-trial-badge"]').text()).toContain("7 jours d'essai, sans engagement")
    expect(w.findAll('[data-test="pricing-card-trial"]')[0]!.text()).toContain('7 jours offerts, puis')
    expect(w.get('[data-test="upgrade-trial-note"]').text()).toContain('Rien n\'est prélevé pendant les 7 premiers jours')
  })

  it('back ancien (ni trialKind) : comportement actuel, en jours', async () => {
    subscription.value = withTrial({ trialDays: 7 })
    const w = mountPage()
    await flushPromises()

    expect(w.get('[data-test="upgrade-trial-badge"]').text()).toContain("7 jours d'essai, sans engagement")
    expect(w.get('[data-test="upgrade-trial-note"]').text()).toContain('7 premiers jours')
  })

  it("sans essai, une société lit « une fois par compte » et plus la condition de trajet", async () => {
    subscription.value = withoutTrial()
    listStores.mockResolvedValue([])
    const w = mountPage()
    await flushPromises()

    expect(listStores).toHaveBeenCalledTimes(1)
    const note = w.get('[data-test="upgrade-no-trial-note"]').text()
    expect(note).toContain("L'essai gratuit n'est proposé qu'une fois par compte.")
    expect(note).not.toContain('déjà réalisé un trajet')
    expect(note).toContain("Tu peux t'abonner dès maintenant")
  })

  it("sans essai, un compte qui n'est pas une société garde la condition de trajet", async () => {
    subscription.value = withoutTrial()
    listStores.mockRejectedValue({ response: { status: 403 } })
    const w = mountPage()
    await flushPromises()

    expect(useCompanyStore().status).toBe('not-company')
    const note = w.get('[data-test="upgrade-no-trial-note"]').text()
    expect(note).toContain("réservé aux voyageurs ayant déjà réalisé un trajet")
    expect(note).not.toContain('une fois par compte')
  })

  it("lecture de l'abonnement échouée : aucun texte sur l'essai, même pour une société déjà sondée", async () => {
    useCompanyStore().$patch({ status: 'company' })
    fetchSubscription.mockImplementation(async () => { error.value = 'Impossible de charger votre abonnement.' })
    const w = mountPage()
    await flushPromises()

    expect(fetchSubscription).toHaveBeenCalled()
    expect(listStores).not.toHaveBeenCalled()
    expect(w.find('[data-test="upgrade-no-trial-note"]').exists()).toBe(false)
    expect(w.find('[data-test="upgrade-trial-note"]').exists()).toBe(false)
    expect(w.text()).not.toContain('une fois par compte')
    expect(w.text()).not.toContain('déjà réalisé un trajet')
    // La grille tarifaire reste utilisable : s'abonner n'a pas besoin de connaître l'essai.
    expect(w.find('[data-test="upgrade-pricing"]').exists()).toBe(true)
  })

  it("rechargement en erreur avec un abonnement encore en mémoire : aucun texte sur l'essai, pas de sonde", async () => {
    subscription.value = withoutTrial()
    useCompanyStore().$patch({ status: 'company' })
    fetchSubscription.mockImplementation(async () => { error.value = 'Impossible de charger votre abonnement.' })
    const w = mountPage()
    await flushPromises()

    expect(listStores).not.toHaveBeenCalled()
    expect(w.find('[data-test="upgrade-no-trial-note"]').exists()).toBe(false)
    expect(w.text()).not.toContain('une fois par compte')
  })

  it("sans essai et sonde sans réponse (réseau), la condition de trajet reste affichée", async () => {
    subscription.value = withoutTrial()
    listStores.mockRejectedValue(new Error('réseau'))
    const w = mountPage()
    await flushPromises()

    expect(w.get('[data-test="upgrade-no-trial-note"]').text()).toContain('déjà réalisé un trajet')
  })

  it("un visiteur non connecté ne lit rien et ne lance aucune sonde", async () => {
    useAuthStore().clear()
    const w = mountPage()
    await flushPromises()

    expect(fetchSubscription).not.toHaveBeenCalled()
    expect(listStores).not.toHaveBeenCalled()
    expect(w.get('[data-test="upgrade-no-trial-note"]').text()).toContain('déjà réalisé un trajet')
  })
})

describe('page /upgrade : parcours', () => {
  it("un visiteur non connecté qui clique sur l'essai est renvoyé se connecter", async () => {
    useAuthStore().clear()
    const w = mountPage()
    await flushPromises()

    await w.findAll('[data-test="pricing-card-subscribe-button"]')[0]!.trigger('click')
    expect(navigateTo).toHaveBeenCalledWith('/login')
  })

  it("retour de paiement : l'état d'attente est seul à l'écran, puis la vérification relance le profil", async () => {
    route.query = { success: '1' }
    const auth = useAuthStore()
    const refreshUser = vi.spyOn(auth, 'refreshUser').mockResolvedValue(undefined)
    const w = mountPage()
    await flushPromises()

    expect(w.find('[data-test="upgrade-payment-pending"]').exists()).toBe(true)
    expect(w.find('[data-test="upgrade-pricing"]').exists()).toBe(false)

    await w.get('[data-test="upgrade-check-activation-button"]').trigger('click')
    await flushPromises()
    expect(refreshUser).toHaveBeenCalled()
    expect(w.find('[data-test="upgrade-still-pending"]').exists()).toBe(true)
  })
})
