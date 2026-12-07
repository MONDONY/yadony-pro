import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const s = {
  listStores: vi.fn(), updateStore: vi.fn(), archiveStore: vi.fn(), listStoreParcels: vi.fn(),
  listMembers: vi.fn(), removeMember: vi.fn(), confirmMember: vi.fn(), rejectMember: vi.fn(),
  changeMemberStore: vi.fn(), memberActivity: vi.fn(), listInviteLinks: vi.fn(), revokeInviteLink: vi.fn(),
  createInviteLink: vi.fn(), inviteMember: vi.fn(),
}
vi.mock('@/features/societe/services/storesService', () => ({ storesService: () => s }))
vi.mock('@/features/societe/services/membersService', () => ({ membersService: () => s }))
vi.mock('@/features/societe/services/inviteLinksService', () => ({ inviteLinksService: () => s }))

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 's1' }, query: {} }),
  useRouter: () => ({ push }),
}))

const NuxtLink = {
  props: ['to'],
  computed: {
    href(): string {
      const to = (this as unknown as { to: string | { path: string; query: Record<string, string> } }).to
      return typeof to === 'string' ? to : `${to.path}?${new URLSearchParams(to.query).toString()}`
    },
  },
  template: '<a :href="href"><slot /></a>',
}
const GooglePlacesInput = { props: ['modelValue'], template: '<div />' }

const store = (id: string, name: string) => ({
  id, name, addressLabel: '12 rue X', city: 'Paris', country: 'FR', lat: 1, lng: 2, phoneE164: null,
  timezone: 'Europe/Paris', openingHours: null, status: 'ACTIVE', openNow: true, nextChangeLabel: null,
})
const keeper = (id: string, status: string) => ({
  id, memberId: `m${id}`, username: `u${id}`, firstName: 'Awa', status, role: 'STOREKEEPER', storeId: 's1',
  storeName: 'Belleville', invitedAt: null, respondedAt: null,
})
const emptyPage = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, last: true }

beforeEach(() => {
  Object.values(s).forEach(f => f.mockReset())
  push.mockReset()
  s.listStores.mockResolvedValue([store('s1', 'Belleville'), store('s2', 'Part-Dieu')])
  s.listMembers.mockResolvedValue([keeper('a', 'ACCEPTED'), keeper('b', 'PENDING_CONFIRMATION')])
  s.listInviteLinks.mockResolvedValue([])
  s.memberActivity.mockResolvedValue(emptyPage)
  s.listStoreParcels.mockResolvedValue(emptyPage)
  vi.resetModules()
  vi.stubGlobal('definePageMeta', () => {})
})

async function mountPage() {
  const { default: Page } = await import('../../../app/pages/societe/magasins/[id].vue')
  const w = mount(Page, { global: { stubs: { NuxtLink, GooglePlacesInput } } })
  await flushPromises()
  return w
}

describe('page /societe/magasins/[id]', () => {
  it('en-tête et onglet Équipe par défaut', async () => {
    const w = await mountPage()
    expect(w.get('[data-test="detail-name"]').text()).toBe('Belleville')
    expect(w.get('[data-test="detail-open"]').text()).toBe('Ouvert')
    expect(w.find('[data-test="store-team-tab"]').exists()).toBe(true)
    expect(w.findAll('[data-test^="team-row-"]')).toHaveLength(2)
  })

  it('« Ouvrir le guichet » mène au guichet de ce magasin', async () => {
    const w = await mountPage()
    expect(w.get('[data-test="detail-guichet"]').attributes('href')).toBe('/guichet/s1')
    expect(w.get('[data-test="detail-guichet"]').text()).toBe('Ouvrir le guichet')
  })

  it('« Inviter » ouvre la modale réglée sur Magasinier et ce magasin ; l’invitation recharge l’équipe', async () => {
    s.inviteMember.mockResolvedValue({})
    const w = await mountPage()
    await w.get('[data-test="detail-invite"]').trigger('click')
    expect((w.get('[data-test="role-STOREKEEPER"]').element as HTMLInputElement).checked).toBe(true)
    expect((w.get('[data-test="invite-store-select"]').element as HTMLSelectElement).value).toBe('s1')
    s.listMembers.mockClear()
    await w.get('[data-test="invite-username"]').setValue('moussa')
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    await flushPromises()
    expect(s.inviteMember).toHaveBeenCalledWith({ username: 'moussa', role: 'STOREKEEPER', storeId: 's1' })
    expect(s.listMembers).toHaveBeenCalledTimes(1)
    await w.get('[data-test="invite-close"]').trigger('click')
    expect(w.find('[data-test="invite-dialog"]').exists()).toBe(false)
  })

  it('les quatre onglets s’ouvrent', async () => {
    const w = await mountPage()
    await w.get('[data-test="detail-tab-parcels"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="store-parcels-tab"]').exists()).toBe(true)
    await w.get('[data-test="detail-tab-links"]').trigger('click')
    expect(w.find('[data-test="store-links-tab"]').exists()).toBe(true)
    await w.get('[data-test="detail-tab-settings"]').trigger('click')
    expect(w.find('[data-test="store-settings-tab"]').exists()).toBe(true)
    await w.get('[data-test="detail-tab-team"]').trigger('click')
    expect(w.find('[data-test="store-team-tab"]').exists()).toBe(true)
  })

  it('« Modifier » ouvre les réglages', async () => {
    const w = await mountPage()
    await w.get('[data-test="detail-edit"]').trigger('click')
    expect(w.find('[data-test="store-settings-tab"]').exists()).toBe(true)
  })

  it('Confirmer un magasinier en attente appelle le back et recharge', async () => {
    s.confirmMember.mockResolvedValue(undefined)
    const w = await mountPage()
    await w.get('[data-test="team-confirm-b"]').trigger('click')
    await flushPromises()
    expect(s.confirmMember).toHaveBeenCalledWith('b')
    expect(s.listMembers).toHaveBeenCalledTimes(2)
  })

  it('refus d’une action : message sur la fiche', async () => {
    s.confirmMember.mockRejectedValue({ status: 409, data: { code: 'store-not-active' } })
    const w = await mountPage()
    await w.get('[data-test="team-confirm-b"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="detail-action-error"]').text()).toContain('archivé')
  })

  it('magasin inconnu (store-not-found) : retour à la liste avec message', async () => {
    s.listStores.mockResolvedValue([store('s2', 'Part-Dieu')])
    await mountPage()
    expect(push).toHaveBeenCalledWith({ path: '/societe/magasins', query: { notice: 'store-not-found' } })
  })

  it('erreur de chargement : message', async () => {
    s.listStores.mockRejectedValue(new Error('x'))
    const w = await mountPage()
    expect(w.get('[data-test="detail-error"]').text()).toContain('Impossible de charger ce magasin')
  })

  it('archiver : la confirmation cite magasiniers et colis, puis retour à la liste', async () => {
    s.listStoreParcels
      .mockResolvedValueOnce({ ...emptyPage, content: [{ bidId: 'p1' }, { bidId: 'p2' }], totalElements: 2 })
      .mockResolvedValueOnce({ ...emptyPage, content: [{ bidId: 'p2' }, { bidId: 'p3' }], totalElements: 2 })
    s.archiveStore.mockResolvedValue(undefined)
    const w = await mountPage()
    await w.get('[data-test="detail-edit"]').trigger('click')
    await w.get('[data-test="archive-start"]').trigger('click')
    await flushPromises()
    const text = w.get('[data-test="archive-summary"]').text()
    expect(text).toContain('2 magasiniers seront retirés')
    expect(text).toContain('3 colis sont à recevoir ou à livrer')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(s.archiveStore).toHaveBeenCalledWith('s1')
    expect(push).toHaveBeenCalledWith({ path: '/societe/magasins', query: { notice: 'archived' } })
  })

  it('archiver : le refus 409 du back s’affiche dans la confirmation, la fiche reste', async () => {
    s.archiveStore.mockRejectedValue({ status: 409, data: { code: 'store-in-use' } })
    const w = await mountPage()
    await w.get('[data-test="detail-edit"]').trigger('click')
    await w.get('[data-test="archive-start"]').trigger('click')
    await flushPromises()
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="confirm-error"]').text()).toContain('trajet en cours')
    expect(push).not.toHaveBeenCalled()
    await w.get('[data-test="confirm-cancel"]').trigger('click')
    expect(w.find('[data-test="confirm-dialog"]').exists()).toBe(false)
  })

  it('enregistrer les réglages met à jour l’en-tête', async () => {
    s.updateStore.mockResolvedValue({ ...store('s1', 'Belleville 2'), openNow: false })
    const w = await mountPage()
    await w.get('[data-test="detail-edit"]').trigger('click')
    await w.get('[data-test="store-name"]').setValue('Belleville 2')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(s.updateStore).toHaveBeenCalledWith('s1', expect.objectContaining({ name: 'Belleville 2' }))
    expect(w.get('[data-test="detail-name"]').text()).toBe('Belleville 2')
    expect(w.get('[data-test="detail-open"]').text()).toBe('Fermé')
    expect(w.get('[data-test="settings-saved"]').exists()).toBe(true)
  })

  it('changer de magasin vers un magasin disparu : message sur la fiche, sans quitter', async () => {
    s.changeMemberStore.mockRejectedValue({ status: 404, data: { code: 'store-not-found' } })
    const w = await mountPage()
    await w.get('[data-test="team-change-a"]').setValue('s2')
    await flushPromises()
    expect(w.get('[data-test="detail-action-error"]').text()).toBe('Ce magasin n’est plus disponible.')
    expect(push).not.toHaveBeenCalled()
  })

  it('onglets accessibles : flèche droite passe de Équipe à Colis', async () => {
    const w = await mountPage()
    expect(w.get('#detail-panel').attributes('aria-labelledby')).toBe('detail-tab-team')
    await w.get('[data-test="detail-tab-team"]').trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(w.get('[data-test="detail-tab-parcels"]').attributes('aria-selected')).toBe('true')
    expect(w.find('[data-test="store-parcels-tab"]').exists()).toBe(true)
  })

  it('liens : révoquer appelle le back', async () => {
    s.listInviteLinks.mockResolvedValue([{ id: 'k1', role: 'STOREKEEPER', storeId: 's1', storeName: 'B', createdAt: '2026-12-07T09:00:00Z', expiresAt: '2026-12-10T09:00:00Z' }])
    s.revokeInviteLink.mockResolvedValue(undefined)
    const w = await mountPage()
    await w.get('[data-test="detail-tab-links"]').trigger('click')
    await w.get('[data-test="link-revoke-k1"]').trigger('click')
    await flushPromises()
    expect(s.revokeInviteLink).toHaveBeenCalledWith('k1')
  })

  it('liens : un lien créé recharge la liste de la fiche', async () => {
    s.createInviteLink.mockResolvedValue({ url: 'https://y/i/t', expiresAt: '2026-12-10T09:00:00Z', linkId: 'k9' })
    const w = await mountPage()
    await w.get('[data-test="detail-tab-links"]').trigger('click')
    s.listInviteLinks.mockClear()
    await w.get('[data-test="links-create"]').trigger('click')
    await flushPromises()
    expect(s.listInviteLinks).toHaveBeenCalledTimes(1)
  })

  it('retirer, refuser et changer de magasin passent par le back', async () => {
    s.removeMember.mockResolvedValue(undefined)
    s.rejectMember.mockResolvedValue(undefined)
    s.changeMemberStore.mockResolvedValue(undefined)
    const w = await mountPage()
    await w.get('[data-test="team-reject-b"]').trigger('click')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    await w.get('[data-test="team-change-a"]').setValue('s2')
    await flushPromises()
    await w.get('[data-test="team-remove-a"]').trigger('click')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(s.rejectMember).toHaveBeenCalledWith('b')
    expect(s.changeMemberStore).toHaveBeenCalledWith('a', 's2')
    expect(s.removeMember).toHaveBeenCalledWith('a')
  })
})
