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
import { formatDateTime } from '@/features/societe/lib/format'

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

  it('le lien créé annonce qu’il ne sera plus affiché ensuite', async () => {
    s.createInviteLink.mockResolvedValue({ url: 'https://y/i/t', expiresAt: '', linkId: 'k1' })
    const w = mountDialog()
    await w.get('[data-test="mode-link"]').trigger('click')
    expect(w.find('[data-test="invite-link-once"]').exists()).toBe(false)
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="invite-link-once"]').text()).toBe('Copiez-le ou envoyez-le maintenant : il ne sera plus affiché ensuite.')
  })

  it('changer de rôle ou de magasin après la création garde le lien ; « Créer un autre lien » en fait un nouveau', async () => {
    s.createInviteLink
      .mockResolvedValueOnce({ url: 'https://y/i/premier', expiresAt: '', linkId: 'k1' })
      .mockResolvedValueOnce({ url: 'https://y/i/second', expiresAt: '', linkId: 'k2' })
    const w = mountDialog()
    await w.get('[data-test="mode-link"]').trigger('click')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="invite-create-link"]').text()).toBe('Créer un autre lien')

    await w.get('[data-test="role-STOREKEEPER"]').setValue(true)
    await w.get('[data-test="invite-store-select"]').setValue('s2')
    expect(w.get('[data-test="invite-link-url"]').text()).toBe('https://y/i/premier')
    expect(w.get('[data-test="invite-link-for"]').text()).toBe('Lien pour : Voyageur.')

    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(s.createInviteLink).toHaveBeenLastCalledWith({ role: 'STOREKEEPER', storeId: 's2' })
    expect(w.get('[data-test="invite-link-url"]').text()).toBe('https://y/i/second')
    expect(w.get('[data-test="invite-link-for"]').text()).toBe('Lien pour : Magasinier, Part-Dieu.')
    const text = decodeURIComponent(w.get('[data-test="invite-link-whatsapp"]').attributes('href')!.split('text=')[1]!)
    expect(text).toContain('magasinier de Part-Dieu')
  })

  it('un échec du second lien garde le premier à l’écran', async () => {
    s.createInviteLink
      .mockResolvedValueOnce({ url: 'https://y/i/premier', expiresAt: '', linkId: 'k1' })
      .mockRejectedValueOnce({ data: { code: 'invite-link-limit-reached' } })
    const w = mountDialog()
    await w.get('[data-test="mode-link"]').trigger('click')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="invite-link-url"]').text()).toBe('https://y/i/premier')
    expect(w.get('[data-test="invite-link-error"]').text()).toContain('Trop de liens actifs')
  })

  it('lien créé : ni le fond ni Échap ne ferment la modale, la croix si', async () => {
    s.createInviteLink.mockResolvedValue({ url: 'https://y/i/t', expiresAt: '', linkId: 'k1' })
    const w = mount(InviteMemberDialog, { props: { stores }, attachTo: document.body, global: { stubs: { NuxtLink } } })
    await w.get('[data-test="mode-link"]').trigger('click')
    await w.get('[data-test="invite-create-link"]').trigger('click')
    await flushPromises()
    await w.get('[data-test="invite-dialog"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toBeUndefined()
    await w.get('[data-test="invite-close"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })

  it('sans lien créé : Échap ferme, et le focus est posé dans la modale', async () => {
    const w = mount(InviteMemberDialog, { props: { stores }, attachTo: document.body, global: { stubs: { NuxtLink } } })
    await flushPromises()
    expect(w.element.contains(document.activeElement)).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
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

  it('les trois statuts renvoyés par le back ont leur libellé ; un statut inattendu s’affiche tel quel', () => {
    const rows = ['ACCEPTED', 'INVITED', 'PENDING_CONFIRMATION', 'REFUSED'].map((st, i) => member(`r${i}`, st))
    const w = mount(MembersTable, { props: { members: rows as never, role: 'TRAVELER', stores } })
    const labels = rows.map(r => w.get(`[data-test="member-status-${r.id}"]`).text())
    expect(labels).toEqual(['Acceptée', 'Invitée', 'À confirmer', 'REFUSED'])
    expect(w.get('[data-test="member-row-r3"]').findAll('button')).toHaveLength(0)
  })

  it('pseudo nul : repli « Utilisateur », sans plantage ni « @null »', () => {
    const w = mount(MembersTable, { props: { members: [member('a', 'ACCEPTED', { username: null })] as never, role: 'TRAVELER', stores } })
    const row = w.get('[data-test="member-row-a"]').text()
    expect(row).toContain('Utilisateur')
    expect(row).not.toContain('@')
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

  it('Changer de magasin aussi pour une invitation sans réponse et un lien à confirmer', async () => {
    const w = mount(MembersTable, {
      props: {
        members: [
          member('a', 'INVITED', { role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville' }),
          member('b', 'PENDING_CONFIRMATION', { role: 'STOREKEEPER', storeId: 's1', storeName: 'Belleville' }),
        ] as never,
        role: 'ALL',
        stores,
      },
    })
    await w.get('[data-test="member-change-a"]').setValue('s2')
    await w.get('[data-test="member-change-b"]').setValue('s2')
    expect(w.emitted('change-store')).toEqual([['a', 's2'], ['b', 's2']])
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

  it('Confirmer et Activité émettent tout de suite', async () => {
    const w = mount(MembersTable, {
      props: { members: [member('a', 'ACCEPTED'), member('b', 'PENDING_CONFIRMATION')] as never, role: 'TRAVELER', stores },
    })
    await w.get('[data-test="member-confirm-b"]').trigger('click')
    await w.get('[data-test="member-activity-a"]').trigger('click')
    expect(w.emitted('confirm')![0]).toEqual(['b'])
    expect((w.emitted('activity')![0] as unknown[])[0]).toMatchObject({ id: 'a' })
  })

  it('Annuler une invitation : confirmation qui annonce le délai de réinvitation', async () => {
    const w = mount(MembersTable, { props: { members: [member('c', 'INVITED')] as never, role: 'TRAVELER', stores } })
    await w.get('[data-test="member-cancel-c"]').trigger('click')
    expect(w.emitted('remove')).toBeUndefined()
    expect(w.get('[data-test="confirm-title"]').text()).toBe('Annuler cette invitation ?')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('Vous ne pourrez pas réinviter cette personne avant 7 jours.')
    await w.get('[data-test="confirm-cancel"]').trigger('click')
    expect(w.emitted('remove')).toBeUndefined()
    await w.get('[data-test="member-cancel-c"]').trigger('click')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('remove')![0]).toEqual(['c'])
  })

  it('Refuser un lien à confirmer : confirmation avec le délai, puis POST reject', async () => {
    const w = mount(MembersTable, { props: { members: [member('b', 'PENDING_CONFIRMATION', { username: 'awa' })] as never, role: 'TRAVELER', stores } })
    await w.get('[data-test="member-reject-b"]').trigger('click')
    expect(w.emitted('reject')).toBeUndefined()
    expect(w.get('[data-test="confirm-title"]').text()).toBe('Refuser awa ?')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('avant 7 jours')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('reject')![0]).toEqual(['b'])
  })

  it('Retirer un voyageur : dit qu’il sera retiré des trajets à venir, et annonce le délai', async () => {
    const w = mount(MembersTable, { props: { members: [member('a', 'ACCEPTED')] as never, role: 'TRAVELER', stores } })
    await w.get('[data-test="member-remove-a"]').trigger('click')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('Il sera retiré des trajets à venir où il est porteur.')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('avant 7 jours')
    expect(w.emitted('remove')).toBeUndefined()
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('remove')![0]).toEqual(['a'])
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
    expect(text).toContain(formatDateTime('2026-12-06T10:30:00'))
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

  it('pseudo nul : pas de « @null » dans l’en-tête', async () => {
    s.memberActivity.mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, last: true })
    const w = mount(MemberActivityDrawer, { props: { member: member('z', 'ACCEPTED', { username: null }) as never } })
    await flushPromises()
    expect(w.text()).toContain('Utilisateur')
    expect(w.text()).not.toContain('@')
  })

  it('Échap ferme le tiroir, le focus y est posé', async () => {
    s.memberActivity.mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, last: true })
    const w = mount(MemberActivityDrawer, { props: { member: m }, attachTo: document.body })
    await flushPromises()
    expect(w.element.contains(document.activeElement)).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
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
