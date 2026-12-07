import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const s = {
  listStores: vi.fn(), listMembers: vi.fn(), listInviteLinks: vi.fn(), removeMember: vi.fn(),
  confirmMember: vi.fn(), rejectMember: vi.fn(), changeMemberStore: vi.fn(), revokeInviteLink: vi.fn(),
  inviteMember: vi.fn(), memberActivity: vi.fn(), createInviteLink: vi.fn(),
}
vi.mock('@/features/societe/services/storesService', () => ({ storesService: () => s }))
vi.mock('@/features/societe/services/membersService', () => ({ membersService: () => s }))
vi.mock('@/features/societe/services/inviteLinksService', () => ({ inviteLinksService: () => s }))

const route = { params: {}, query: {} as Record<string, string> }
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ push: vi.fn() }) }))

const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }

const m = (id: string, status: string, over: Record<string, unknown> = {}) => ({
  id, memberId: `m${id}`, username: `user${id}`, firstName: null, status, role: 'TRAVELER',
  storeId: null, storeName: null, invitedAt: null, respondedAt: null, ...over,
})
const link = { id: 'k1', role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville', createdAt: '2026-12-07T09:00:00Z', expiresAt: '2026-12-10T09:00:00Z' }

beforeEach(() => {
  Object.values(s).forEach(f => f.mockReset())
  route.query = {}
  s.listStores.mockResolvedValue([{ id: 's1', name: 'Belleville', city: 'Paris' }, { id: 's2', name: 'Part-Dieu', city: 'Lyon' }])
  s.listMembers.mockResolvedValue([
    m('t1', 'ACCEPTED'),
    m('t2', 'INVITED'),
    m('k1', 'ACCEPTED', { role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville' }),
    m('k2', 'PENDING_CONFIRMATION', { role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville' }),
  ])
  s.listInviteLinks.mockResolvedValue([link])
  s.memberActivity.mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, last: true })
  vi.resetModules()
  vi.stubGlobal('definePageMeta', () => {})
})

async function mountPage() {
  const { default: Page } = await import('../../../app/pages/societe/equipe.vue')
  const w = mount(Page, { global: { stubs: { NuxtLink, GooglePlacesInput: { template: '<div />' } } } })
  await flushPromises()
  return w
}

describe('page /societe/equipe', () => {
  it('onglets avec compteurs : voyageurs, magasiniers, invitations + liens', async () => {
    const w = await mountPage()
    expect(w.get('[data-test="team-count-travelers"]').text()).toBe('2')
    expect(w.get('[data-test="team-count-storekeepers"]').text()).toBe('2')
    expect(w.get('[data-test="team-count-invitations"]').text()).toBe('3') // INVITED + PENDING + 1 lien
  })

  it('Voyageurs : les voyageurs de l’équipe, dans l’ordre du back', async () => {
    const w = await mountPage()
    const ids = w.findAll('[data-test^="member-row-"]').map(r => r.attributes('data-test'))
    expect(ids).toEqual(['member-row-t1', 'member-row-t2'])
  })

  it('onglets accessibles : tablist, aria-controls, panneau étiqueté, flèches gauche et droite', async () => {
    const w = await mountPage()
    expect(w.get('[role="tablist"]').attributes('aria-label')).toBe('Équipe')
    const tab = w.get('[data-test="team-tab-travelers"]')
    expect(tab.attributes('role')).toBe('tab')
    expect(tab.attributes('aria-selected')).toBe('true')
    expect(tab.attributes('aria-controls')).toBe('team-panel')
    expect(w.get('#team-panel').attributes('role')).toBe('tabpanel')
    expect(w.get('#team-panel').attributes('aria-labelledby')).toBe('team-tab-travelers')

    await tab.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(w.get('[data-test="team-tab-storekeepers"]').attributes('aria-selected')).toBe('true')
    expect(w.get('#team-panel').attributes('aria-labelledby')).toBe('team-tab-storekeepers')
    await w.get('[data-test="team-tab-storekeepers"]').trigger('keydown', { key: 'ArrowLeft' })
    await flushPromises()
    expect(w.get('[data-test="team-tab-travelers"]').attributes('aria-selected')).toBe('true')
    // Boucle : flèche gauche sur le premier onglet va au dernier.
    await w.get('[data-test="team-tab-travelers"]').trigger('keydown', { key: 'ArrowLeft' })
    await flushPromises()
    expect(w.get('[data-test="team-tab-invitations"]').attributes('aria-selected')).toBe('true')
  })

  it('Magasiniers : avec leur magasin', async () => {
    const w = await mountPage()
    await w.get('[data-test="team-tab-storekeepers"]').trigger('click')
    expect(w.get('[data-test="member-store-k1"]').text()).toBe('Belleville')
  })

  it('Invitations : invitations par pseudo et liens, Révoquer retire le lien', async () => {
    s.revokeInviteLink.mockResolvedValue(undefined)
    const w = await mountPage()
    await w.get('[data-test="team-tab-invitations"]').trigger('click')
    expect(w.find('[data-test="member-row-t2"]').exists()).toBe(true)
    expect(w.find('[data-test="member-row-k2"]').exists()).toBe(true)
    expect(w.find('[data-test="member-row-t1"]').exists()).toBe(false)
    expect(w.get('[data-test="link-row-k1"]').exists()).toBe(true)
    s.listInviteLinks.mockResolvedValue([])
    await w.get('[data-test="link-revoke-k1"]').trigger('click')
    await flushPromises()
    expect(s.revokeInviteLink).toHaveBeenCalledWith('k1')
    expect(w.find('[data-test="link-row-k1"]').exists()).toBe(false)
    expect(w.get('[data-test="team-count-invitations"]').text()).toBe('2')
  })

  it('bloc « À régler » : à confirmer, sans réponse, liens non utilisés ; ouvre les invitations', async () => {
    const w = await mountPage()
    expect(w.get('[data-test="todo-confirm"]').text()).toBe('1 personne à confirmer')
    expect(w.get('[data-test="todo-unanswered"]').text()).toBe('1 invitation sans réponse')
    expect(w.get('[data-test="todo-links"]').text()).toBe('1 lien non utilisé')
    await w.get('[data-test="todo-open"]').trigger('click')
    expect(w.find('[data-test="invitations-panel"]').exists()).toBe(true)
  })

  it('« À régler » : pluriels et absence quand tout est réglé', async () => {
    s.listMembers.mockResolvedValue([m('a', 'INVITED'), m('b', 'INVITED'), m('c', 'PENDING_CONFIRMATION'), m('d', 'PENDING_CONFIRMATION')])
    s.listInviteLinks.mockResolvedValue([link, { ...link, id: 'k2' }])
    const w = await mountPage()
    expect(w.get('[data-test="todo-confirm"]').text()).toBe('2 personnes à confirmer')
    expect(w.get('[data-test="todo-unanswered"]').text()).toBe('2 invitations sans réponse')
    expect(w.get('[data-test="todo-links"]').text()).toBe('2 liens non utilisés')

    s.listMembers.mockResolvedValue([m('a', 'ACCEPTED')])
    s.listInviteLinks.mockResolvedValue([])
    expect((await mountPage()).find('[data-test="todo-block"]').exists()).toBe(false)
  })

  it('Confirmer / Refuser un lien en attente passe par le back et recharge', async () => {
    s.confirmMember.mockResolvedValue(undefined)
    s.rejectMember.mockResolvedValue(undefined)
    const w = await mountPage()
    await w.get('[data-test="team-tab-storekeepers"]').trigger('click')
    s.listMembers.mockClear()
    await w.get('[data-test="member-confirm-k2"]').trigger('click')
    await flushPromises()
    expect(s.confirmMember).toHaveBeenCalledWith('k2')
    expect(s.listMembers).toHaveBeenCalledTimes(1)
    await w.get('[data-test="member-reject-k2"]').trigger('click')
    expect(s.rejectMember).not.toHaveBeenCalled() // confirmation d'abord
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(s.rejectMember).toHaveBeenCalledWith('k2')
  })

  it('refus du back (confirmer un magasin archivé) : message affiché', async () => {
    s.confirmMember.mockRejectedValue({ status: 409, data: { code: 'store-not-active' } })
    const w = await mountPage()
    await w.get('[data-test="team-tab-storekeepers"]').trigger('click')
    await w.get('[data-test="member-confirm-k2"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="team-action-error"]').text()).toContain('archivé')
  })

  it('retirer, annuler et changer de magasin', async () => {
    s.removeMember.mockResolvedValue(undefined)
    s.changeMemberStore.mockResolvedValue(undefined)
    const w = await mountPage()
    await w.get('[data-test="member-cancel-t2"]').trigger('click')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    await flushPromises()
    expect(s.removeMember).toHaveBeenCalledWith('t2')
    await w.get('[data-test="team-tab-storekeepers"]').trigger('click')
    await w.get('[data-test="member-change-k1"]').setValue('s2')
    await flushPromises()
    expect(s.changeMemberStore).toHaveBeenCalledWith('k1', 's2')
  })

  it('onglet Invitations : changer le magasin d’un magasinier invité appelle le back', async () => {
    s.changeMemberStore.mockResolvedValue(undefined)
    s.listMembers.mockResolvedValue([
      m('k3', 'INVITED', { role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville' }),
      m('k4', 'PENDING_CONFIRMATION', { role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville' }),
    ])
    const w = await mountPage()
    await w.get('[data-test="team-tab-invitations"]').trigger('click')
    await w.get('[data-test="member-change-k3"]').setValue('s2')
    await flushPromises()
    expect(s.changeMemberStore).toHaveBeenCalledWith('k3', 's2')
    await w.get('[data-test="member-change-k4"]').setValue('s2')
    await flushPromises()
    expect(s.changeMemberStore).toHaveBeenCalledWith('k4', 's2')
  })

  it('Activité ouvre le tiroir, qui se ferme', async () => {
    const w = await mountPage()
    await w.get('[data-test="member-activity-t1"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="activity-drawer"]').exists()).toBe(true)
    expect(s.memberActivity).toHaveBeenCalledWith('t1', 0, 20)
    await w.get('[data-test="activity-close"]').trigger('click')
    expect(w.find('[data-test="activity-drawer"]').exists()).toBe(false)
  })

  it('« Inviter une personne » ouvre la modale ; une invitation recharge l’équipe', async () => {
    s.inviteMember.mockResolvedValue({})
    const w = await mountPage()
    expect(w.find('[data-test="invite-dialog"]').exists()).toBe(false)
    await w.get('[data-test="invite-open"]').trigger('click')
    s.listMembers.mockClear()
    await w.get('[data-test="invite-username"]').setValue('awa')
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    await flushPromises()
    expect(s.listMembers).toHaveBeenCalledTimes(1)
    await w.get('[data-test="invite-close"]').trigger('click')
    expect(w.find('[data-test="invite-dialog"]').exists()).toBe(false)
  })

  it('le paramètre ?inviter=1 n’ouvre plus rien : la modale ne s’ouvre que par le bouton', async () => {
    route.query = { inviter: '1', magasin: 's2' }
    const w = await mountPage()
    expect(w.find('[data-test="invite-dialog"]').exists()).toBe(false)
    await w.get('[data-test="invite-open"]').trigger('click')
    expect((w.get('[data-test="role-TRAVELER"]').element as HTMLInputElement).checked).toBe(true)
  })

  it('changer de magasin vers un magasin disparu : message neutre, la page reste', async () => {
    s.changeMemberStore.mockRejectedValue({ status: 404, data: { code: 'store-not-found' } })
    const w = await mountPage()
    await w.get('[data-test="team-tab-storekeepers"]').trigger('click')
    await w.get('[data-test="member-change-k1"]').setValue('s2')
    await flushPromises()
    expect(w.get('[data-test="team-action-error"]').text()).toBe('Ce magasin n’est plus disponible.')
    expect(w.find('[data-test="team-tab-storekeepers"]').exists()).toBe(true)
  })

  it('erreur de chargement : message', async () => {
    s.listMembers.mockRejectedValue(new Error('x'))
    const w = await mountPage()
    expect(w.get('[data-test="team-error"]').text()).toContain('Impossible de charger l’équipe')
  })

  it('liste des magasins ou des liens illisible : la page s’ouvre quand même', async () => {
    s.listStores.mockRejectedValue(new Error('x'))
    s.listInviteLinks.mockRejectedValue(new Error('x'))
    const w = await mountPage()
    expect(w.find('[data-test="team-error"]').exists()).toBe(false)
    expect(w.get('[data-test="team-count-invitations"]').text()).toBe('2')
  })
})
