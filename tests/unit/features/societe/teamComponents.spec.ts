import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const s = {
  inviteMember: vi.fn(), memberActivity: vi.fn(), createInviteLink: vi.fn(),
}
vi.mock('@/features/societe/services/membersService', () => ({ membersService: () => s }))
vi.mock('@/features/societe/services/inviteLinksService', () => ({ inviteLinksService: () => s }))

import InviteMemberDialog from '@/features/societe/components/InviteMemberDialog.vue'
import MembersTable from '@/features/societe/components/MembersTable.vue'
import MemberActivityDrawer from '@/features/societe/components/MemberActivityDrawer.vue'
import ActiveLinksList from '@/features/societe/components/ActiveLinksList.vue'

const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const stores = [
  { id: 's1', name: 'Belleville', city: 'Paris' },
  { id: 's2', name: 'Part-Dieu', city: 'Lyon' },
] as never

const member = (id: string, status: string, over: Record<string, unknown> = {}) => ({
  id, memberId: `m${id}`, username: `user${id}`, firstName: null, status, role: 'TRAVELER',
  storeId: null, storeName: null, invitedAt: null, respondedAt: null, ...over,
})

beforeEach(() => {
  Object.values(s).forEach(f => f.mockReset())
})

function mountDialog(props: Record<string, unknown> = {}) {
  return mount(InviteMemberDialog, { props: { stores, ...props }, global: { stubs: { NuxtLink } } })
}

describe('InviteMemberDialog : par pseudo', () => {
  it('rôles Voyageur et Magasinier seulement, avec leur note ; pas de rôle Expéditeur', () => {
    const w = mountDialog()
    expect(w.findAll('input[name="invite-role"]')).toHaveLength(2)
    expect(w.text()).toContain('Porte des colis sur vos trajets.')
    expect(w.text()).toContain('Reçoit et remet les colis dans un magasin.')
    expect(w.text()).not.toContain('Expéditeur')
    expect(w.find('[data-test="invite-store"]').exists()).toBe(false)
  })

  it('voyageur : envoie le pseudo sans magasin, annonce l’envoi et prévient la page', async () => {
    s.inviteMember.mockResolvedValue({})
    const w = mountDialog()
    await w.get('[data-test="invite-username"]').setValue('@moussa')
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    await flushPromises()
    expect(s.inviteMember).toHaveBeenCalledWith({ username: 'moussa', role: 'TRAVELER', storeId: null })
    expect(w.get('[data-test="invite-sent"]').text()).toContain('@moussa')
    expect(w.emitted('changed')).toHaveLength(1)
    expect((w.get('[data-test="invite-username"]').element as HTMLInputElement).value).toBe('')
  })

  it('pseudo inconnu : message sous le champ, la modale reste ouverte', async () => {
    s.inviteMember.mockRejectedValue({ status: 404, data: { code: 'user-not-found' } })
    const w = mountDialog()
    await w.get('[data-test="invite-username"]').setValue('fantome')
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Aucun compte Yadony ne correspond à ce pseudo.')
    expect(w.find('[data-test="invite-dialog"]').exists()).toBe(true)
    expect(w.emitted('close')).toBeUndefined()
    expect(w.emitted('changed')).toBeUndefined()
    expect((w.get('[data-test="invite-username"]').element as HTMLInputElement).value).toBe('fantome')
  })

  it('déjà membre : message sous le champ, la modale reste ouverte', async () => {
    s.inviteMember.mockRejectedValue({ status: 409, data: { code: 'company-member-exists' } })
    const w = mountDialog()
    await w.get('[data-test="invite-username"]').setValue('awa')
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('fait déjà partie de votre équipe')
    expect(w.find('[data-test="invite-dialog"]').exists()).toBe(true)
  })

  it('pseudo vide : refusé avant l’appel', async () => {
    const w = mountDialog()
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    expect(s.inviteMember).not.toHaveBeenCalled()
    expect(w.text()).toContain('Saisissez le pseudo Yadony')
  })

  it('magasinier sans magasin : refusé avant l’appel', async () => {
    const w = mountDialog()
    await w.get('[data-test="role-STOREKEEPER"]').setValue(true)
    await w.get('[data-test="invite-username"]').setValue('awa')
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    expect(s.inviteMember).not.toHaveBeenCalled()
    expect(w.text()).toContain('Choisissez le magasin de ce magasinier.')
  })

  it('magasinier avec magasin : part avec le rôle et le magasin', async () => {
    s.inviteMember.mockResolvedValue({})
    const w = mountDialog()
    await w.get('[data-test="role-STOREKEEPER"]').setValue(true)
    await w.get('[data-test="invite-store-select"]').setValue('s2')
    await w.get('[data-test="invite-username"]').setValue('awa')
    await w.get('[data-test="invite-username-form"]').trigger('submit')
    await flushPromises()
    expect(s.inviteMember).toHaveBeenCalledWith({ username: 'awa', role: 'STOREKEEPER', storeId: 's2' })
  })

  it('préréglé (depuis la fiche d’un magasin) : Magasinier et magasin choisis', () => {
    const w = mountDialog({ initialRole: 'STOREKEEPER', initialStoreId: 's1' })
    expect((w.get('[data-test="role-STOREKEEPER"]').element as HTMLInputElement).checked).toBe(true)
    expect((w.get('[data-test="invite-store-select"]').element as HTMLSelectElement).value).toBe('s1')
  })

  it('repasser à Voyageur oublie le magasin', async () => {
    const w = mountDialog({ initialRole: 'STOREKEEPER', initialStoreId: 's1' })
    await w.get('[data-test="role-TRAVELER"]').setValue(true)
    expect(w.find('[data-test="invite-store"]').exists()).toBe(false)
    await w.get('[data-test="role-STOREKEEPER"]').setValue(true)
    expect((w.get('[data-test="invite-store-select"]').element as HTMLSelectElement).value).toBe('')
  })

  it('aucun magasin : renvoie vers la création', async () => {
    const w = mountDialog({ stores: [], initialRole: 'STOREKEEPER' })
    expect(w.get('[data-test="invite-no-store"]').text()).toContain('Créer un magasin')
  })

  it('fermer : par la croix et par le fond', async () => {
    const w = mountDialog()
    await w.get('[data-test="invite-close"]').trigger('click')
    await w.get('[data-test="invite-dialog"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(2)
  })
})

describe('InviteMemberDialog : par lien WhatsApp', () => {
  it('créer le lien : boutons WhatsApp (wa.me + URL encodée) et Copier, mention « ne sert qu’une fois »', async () => {
    s.createInviteLink.mockResolvedValue({ url: 'https://yadony.com/i/abc', expiresAt: '2026-12-10T09:00:00Z', linkId: 'k1' })
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const w = mountDialog()
    await w.get('[data-test="mode-link"]').trigger('click')
    expect(w.text()).toContain('Un lien ne sert qu’une fois')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(s.createInviteLink).toHaveBeenCalledWith({ role: 'TRAVELER', storeId: null })
    const href = w.get('[data-test="invite-link-whatsapp"]').attributes('href')!
    expect(href).toContain('https://wa.me/?text=')
    expect(href).toContain(encodeURIComponent('https://yadony.com/i/abc'))
    expect(w.emitted('changed')).toHaveLength(1)
    await w.get('[data-test="invite-link-copy"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('https://yadony.com/i/abc')
    expect(w.get('[data-test="invite-link-copy"]').text()).toContain('Lien copié')
  })

  it('lien de magasinier sans magasin : refusé avant l’appel ; avec magasin : le nomme dans WhatsApp', async () => {
    s.createInviteLink.mockResolvedValue({ url: 'https://y/i/t', expiresAt: '', linkId: 'k1' })
    const w = mountDialog()
    await w.get('[data-test="role-STOREKEEPER"]').setValue(true)
    await w.get('[data-test="mode-link"]').trigger('click')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    expect(s.createInviteLink).not.toHaveBeenCalled()
    expect(w.text()).toContain('Choisissez le magasin de ce magasinier.')
    await w.get('[data-test="invite-store-select"]').setValue('s2')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(s.createInviteLink).toHaveBeenCalledWith({ role: 'STOREKEEPER', storeId: 's2' })
    const text = decodeURIComponent(w.get('[data-test="invite-link-whatsapp"]').attributes('href')!.split('text=')[1]!)
    expect(text).toContain('magasinier de Part-Dieu')
  })

  it('changer de rôle après la création efface le lien affiché', async () => {
    s.createInviteLink.mockResolvedValue({ url: 'https://y/i/t', expiresAt: '', linkId: 'k1' })
    const w = mountDialog()
    await w.get('[data-test="mode-link"]').trigger('click')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="invite-link-share"]').exists()).toBe(true)
    await w.get('[data-test="role-STOREKEEPER"]').setValue(true)
    expect(w.find('[data-test="invite-link-share"]').exists()).toBe(false)
  })

  it('refus du back à la création : message, pas de lien', async () => {
    s.createInviteLink.mockRejectedValue({ data: { code: 'invite-link-limit-reached' } })
    const w = mountDialog()
    await w.get('[data-test="mode-link"]').trigger('click')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="invite-link-error"]').text()).toContain('Trop de liens actifs')
    expect(w.emitted('changed')).toBeUndefined()
    await w.get('[data-test="mode-username"]').trigger('click')
    expect(w.find('[data-test="invite-username-form"]').exists()).toBe(true)
  })
})

describe('MembersTable', () => {
  it('vide : titre selon l’onglet', () => {
    expect(mount(MembersTable, { props: { members: [], role: 'TRAVELER', stores } }).text()).toContain('Aucun voyageur')
    expect(mount(MembersTable, { props: { members: [], role: 'STOREKEEPER', stores } }).text()).toContain('Aucun magasinier')
    expect(mount(MembersTable, { props: { members: [], role: 'ALL', stores } }).text()).toContain('Aucune invitation en attente')
  })

  it('tous les statuts ont leur libellé', () => {
    const rows = ['ACCEPTED', 'INVITED', 'PENDING_CONFIRMATION', 'REFUSED', 'REMOVED', 'LEFT'].map((st, i) => member(`r${i}`, st))
    const w = mount(MembersTable, { props: { members: rows as never, role: 'TRAVELER', stores } })
    const labels = rows.map(r => w.get(`[data-test="member-status-${r.id}"]`).text())
    expect(labels).toEqual(['Acceptée', 'Invitée', 'À confirmer', 'Refusée', 'Retirée', 'Partie'])
    // Refusée, Retirée, Partie : de l'histoire, aucune action.
    expect(w.get('[data-test="member-row-r3"]').findAll('button')).toHaveLength(0)
    expect(w.get('[data-test="member-row-r5"]').findAll('button')).toHaveLength(0)
  })

  it('magasiniers : colonne Magasin et changement de magasin vers un autre', async () => {
    const w = mount(MembersTable, {
      props: { members: [member('a', 'ACCEPTED', { role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville' })] as never, role: 'STOREKEEPER', stores },
    })
    expect(w.get('[data-test="member-store-a"]').text()).toBe('Belleville')
    const options = w.get('[data-test="member-change-a"]').findAll('option').map(o => o.text())
    expect(options).toEqual(['Changer de magasin', 'Part-Dieu'])
    await w.get('[data-test="member-change-a"]').setValue('s2')
    expect(w.emitted('change-store')![0]).toEqual(['a', 's2'])
  })

  it('un seul magasin : pas de changement possible ; voyageurs : jamais', () => {
    const k = mount(MembersTable, {
      props: { members: [member('a', 'ACCEPTED', { role: 'STOREKEEPER', storeId: 's1' })] as never, role: 'STOREKEEPER', stores: [stores[0]] as never },
    })
    expect(k.find('[data-test="member-change-a"]').exists()).toBe(false)
    const t = mount(MembersTable, { props: { members: [member('b', 'ACCEPTED')] as never, role: 'TRAVELER', stores } })
    expect(t.find('[data-test="member-change-b"]').exists()).toBe(false)
  })

  it('invitations (ALL) : colonne Rôle et Magasin', () => {
    const w = mount(MembersTable, {
      props: { members: [member('a', 'INVITED', { role: 'STOREKEEPER', storeName: 'Belleville' })] as never, role: 'ALL', stores },
    })
    expect(w.get('[data-test="member-role-a"]').text()).toBe('Magasinier')
    expect(w.get('[data-test="member-store-a"]').text()).toBe('Belleville')
  })

  it('Confirmer, Refuser, Annuler, Activité émettent ; Retirer passe par la confirmation', async () => {
    const w = mount(MembersTable, {
      props: { members: [member('a', 'ACCEPTED'), member('b', 'PENDING_CONFIRMATION'), member('c', 'INVITED')] as never, role: 'TRAVELER', stores },
    })
    await w.get('[data-test="member-confirm-b"]').trigger('click')
    await w.get('[data-test="member-reject-b"]').trigger('click')
    await w.get('[data-test="member-cancel-c"]').trigger('click')
    await w.get('[data-test="member-activity-a"]').trigger('click')
    expect(w.emitted('confirm')![0]).toEqual(['b'])
    expect(w.emitted('reject')![0]).toEqual(['b'])
    expect(w.emitted('remove')![0]).toEqual(['c'])
    expect((w.emitted('activity')![0] as unknown[])[0]).toMatchObject({ id: 'a' })

    await w.get('[data-test="member-remove-a"]').trigger('click')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('porter de colis sur vos trajets')
    expect(w.emitted('remove')).toHaveLength(1)
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('remove')![1]).toEqual(['a'])
  })

  it('retirer un magasinier : message propre au rôle, annulable', async () => {
    const w = mount(MembersTable, {
      props: { members: [member('a', 'ACCEPTED', { role: 'STOREKEEPER', storeId: 's1' })] as never, role: 'STOREKEEPER', stores },
    })
    await w.get('[data-test="member-remove-a"]').trigger('click')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('recevoir ni remettre de colis')
    await w.get('[data-test="confirm-cancel"]').trigger('click')
    expect(w.emitted('remove')).toBeUndefined()
  })
})

describe('MemberActivityDrawer', () => {
  const m = member('a', 'ACCEPTED', { firstName: 'Awa' }) as never
  const entry = (n: number) => ({ bidId: `b${n}`, trackingNumber: `DNY-00${n}`, step: 'STORE_ARRIVAL', stepLabel: 'Arrivé au magasin', scannedAt: '2026-12-06T10:30:00', storeName: 'Belleville' })

  it('affiche les étapes avec numéro, heure et magasin', async () => {
    s.memberActivity.mockResolvedValue({ content: [entry(1), { ...entry(2), storeName: null }], page: 0, size: 20, totalElements: 2, totalPages: 1, last: true })
    const w = mount(MemberActivityDrawer, { props: { member: m } })
    await flushPromises()
    expect(s.memberActivity).toHaveBeenCalledWith('a', 0, 20)
    const text = w.get('[data-test="activity-list"]').text()
    expect(text).toContain('Arrivé au magasin')
    expect(text).toContain('DNY-001')
    expect(text).toContain('06/12/2026 10:30')
    expect(text).toContain('Belleville')
    expect(w.text()).toContain('Awa')
    expect(w.find('[data-test="pagination-next"]').exists()).toBe(false)
  })

  it('paginé : la page suivante charge page + 1', async () => {
    s.memberActivity.mockResolvedValue({ content: [entry(1)], page: 0, size: 20, totalElements: 45, totalPages: 3, last: false })
    const w = mount(MemberActivityDrawer, { props: { member: m } })
    await flushPromises()
    await w.get('[data-test="pagination-next"]').trigger('click')
    await flushPromises()
    expect(s.memberActivity).toHaveBeenLastCalledWith('a', 1, 20)
  })

  it('vide, erreur et fermeture', async () => {
    s.memberActivity.mockResolvedValueOnce({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, last: true })
    const w = mount(MemberActivityDrawer, { props: { member: m } })
    await flushPromises()
    expect(w.find('[data-test="activity-empty"]').exists()).toBe(true)
    await w.get('[data-test="activity-close"]').trigger('click')
    await w.get('[data-test="activity-drawer"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(2)

    s.memberActivity.mockRejectedValueOnce({ data: { code: 'company-member-not-found' } })
    const e = mount(MemberActivityDrawer, { props: { member: m } })
    await flushPromises()
    expect(e.get('[data-test="activity-error"]').text()).toContain('n’existe plus')
  })
})

describe('ActiveLinksList', () => {
  const links = [{ id: 'k1', role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville', createdAt: '2026-12-07T09:00:00Z', expiresAt: '2026-12-10T09:00:00Z' }] as never

  it('rôle, magasin (si demandé), expiration ; Révoquer émet', async () => {
    const w = mount(ActiveLinksList, { props: { links, showStore: true } })
    expect(w.get('[data-test="link-row-k1"]').text()).toContain('Magasinier · Belleville')
    expect(w.get('[data-test="link-expiry-k1"]').text()).toMatch(/^10\/12\/2026 \d{2}:\d{2}$/)
    await w.get('[data-test="link-revoke-k1"]').trigger('click')
    expect(w.emitted('revoke')![0]).toEqual(['k1'])
    expect(mount(ActiveLinksList, { props: { links } }).text()).not.toContain('Belleville')
  })

  it('vide', () => {
    expect(mount(ActiveLinksList, { props: { links: [] } }).find('[data-test="links-empty"]').exists()).toBe(true)
  })
})
