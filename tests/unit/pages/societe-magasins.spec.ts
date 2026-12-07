import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const listStores = vi.fn()
const listMembers = vi.fn()
const createStore = vi.fn()
const inviteMember = vi.fn()
vi.mock('@/features/societe/services/storesService', () => ({
  storesService: () => ({ listStores, createStore }),
}))
vi.mock('@/features/societe/services/membersService', () => ({
  membersService: () => ({ listMembers, inviteMember }),
}))

const push = vi.fn()
const route = { params: {} as Record<string, string>, query: {} as Record<string, string> }
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push }),
}))

const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const StoreFormStub = {
  name: 'StoreForm',
  props: ['mode', 'isSaving', 'error', 'fieldErrors'],
  emits: ['submit'],
  template: '<div data-test="form-stub" />',
}

const store = {
  id: 's1', name: 'Belleville', addressLabel: '12 rue X', city: 'Paris', country: 'FR', lat: 1, lng: 2,
  phoneE164: null, timezone: 'Europe/Paris', openingHours: null, status: 'ACTIVE', openNow: false, nextChangeLabel: null,
}

beforeEach(() => {
  vi.resetModules()
  listStores.mockReset()
  listMembers.mockReset()
  createStore.mockReset()
  inviteMember.mockReset()
  push.mockReset()
  route.query = {}
  vi.stubGlobal('definePageMeta', () => {})
})

async function mountIndex() {
  const { default: Page } = await import('../../../app/pages/societe/magasins/index.vue')
  const w = mount(Page, { global: { stubs: { NuxtLink } } })
  await flushPromises()
  return w
}

async function mountNew() {
  vi.doMock('@/features/societe/components/StoreForm.vue', () => ({ default: StoreFormStub }))
  const { default: Page } = await import('../../../app/pages/societe/magasins/nouveau.vue')
  const w = mount(Page, { global: { stubs: { NuxtLink } } })
  await flushPromises()
  return w
}

describe('page /societe/magasins', () => {
  it('liste vide : la carte « Ajouter un magasin » est seule', async () => {
    listStores.mockResolvedValue([])
    listMembers.mockResolvedValue([])
    const w = await mountIndex()
    expect(w.findAll('[data-test="store-card"]')).toHaveLength(0)
    expect(w.get('[data-test="add-store-card"]').text()).toContain('Ajouter un magasin')
    expect(w.get('[data-test="tile-stores"]').text()).toContain('0')
  })

  it('cartes et tuiles : magasins actifs, magasiniers acceptés et invitations sans réponse', async () => {
    listStores.mockResolvedValue([store])
    listMembers.mockResolvedValue([
      { id: 'a', username: 'awa', firstName: null, status: 'ACCEPTED', role: 'STOREKEEPER', storeId: 's1' },
      { id: 'b', username: 'omar', firstName: null, status: 'INVITED', role: 'STOREKEEPER', storeId: 's1' },
    ])
    const w = await mountIndex()
    expect(w.findAll('[data-test="store-card"]')).toHaveLength(1)
    expect(w.get('[data-test="tile-stores"]').text()).toContain('1')
    expect(w.get('[data-test="tile-keepers"]').text()).toContain('1 invitation sans réponse')
    expect(w.get('[data-test="create-store"]').text()).toContain('Créer un magasin')
  })

  it('plusieurs invitations : pluriel', async () => {
    listStores.mockResolvedValue([store])
    listMembers.mockResolvedValue([
      { id: 'a', username: 'a', status: 'INVITED', role: 'STOREKEEPER', storeId: 's1' },
      { id: 'b', username: 'b', status: 'INVITED', role: 'STOREKEEPER', storeId: 's1' },
    ])
    const w = await mountIndex()
    expect(w.get('[data-test="tile-keepers"]').text()).toContain('2 invitations sans réponse')
  })

  it('message de retour après un magasin introuvable ou archivé', async () => {
    listStores.mockResolvedValue([])
    listMembers.mockResolvedValue([])
    route.query = { notice: 'store-not-found' }
    expect((await mountIndex()).get('[data-test="stores-notice"]').text()).toContain('n’existe plus')
    route.query = { notice: 'archived' }
    expect((await mountIndex()).get('[data-test="stores-notice"]').text()).toContain('archivé')
    route.query = {}
    expect((await mountIndex()).find('[data-test="stores-notice"]').exists()).toBe(false)
  })

  it('erreur de chargement : message, pas de grille', async () => {
    listStores.mockRejectedValue(new Error('x'))
    listMembers.mockResolvedValue([])
    const w = await mountIndex()
    expect(w.get('[data-test="stores-error"]').text()).toContain('Impossible de charger')
    expect(w.find('[data-test="stores-grid"]').exists()).toBe(false)
  })
})

describe('page /societe/magasins/nouveau', () => {
  const input = { name: 'B' }

  it('création réussie : redirection vers la fiche du magasin', async () => {
    createStore.mockResolvedValue({ id: 's9', name: 'B' })
    const w = await mountNew()
    w.findComponent(StoreFormStub).vm.$emit('submit', input, [])
    await flushPromises()
    expect(push).toHaveBeenCalledWith('/societe/magasins/s9')
  })

  it('invitations échouées : on reste, avec le détail et un lien vers la fiche', async () => {
    createStore.mockResolvedValue({ id: 's9', name: 'B' })
    inviteMember.mockRejectedValue({ data: { code: 'user-not-found' } })
    const w = await mountNew()
    w.findComponent(StoreFormStub).vm.$emit('submit', input, ['inconnu'])
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
    expect(w.get('[data-test="invite-failures"]').text()).toContain('@inconnu')
    expect(w.get('[data-test="open-created-store"]').attributes('href')).toBe('/societe/magasins/s9')
  })

  it('refus 422 du back : transmis au formulaire, pas de redirection', async () => {
    createStore.mockRejectedValue({ status: 422, data: { code: 'store-hours-invalid' } })
    const w = await mountNew()
    w.findComponent(StoreFormStub).vm.$emit('submit', input, [])
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
    expect(w.findComponent(StoreFormStub).props('fieldErrors')).toHaveProperty('hours')
  })
})
