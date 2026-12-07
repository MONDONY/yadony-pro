import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const listStoreParcels = vi.fn()
vi.mock('@/features/societe/services/storesService', () => ({ storesService: () => ({ listStoreParcels }) }))
const createInviteLink = vi.fn()
vi.mock('@/features/societe/services/inviteLinksService', () => ({ inviteLinksService: () => ({ createInviteLink }) }))

import { formatDateTime } from '@/features/societe/lib/format'
import StoreTeamTab from '@/features/societe/components/StoreTeamTab.vue'
import StoreParcelsTab from '@/features/societe/components/StoreParcelsTab.vue'
import StoreLinksTab from '@/features/societe/components/StoreLinksTab.vue'
import StoreSettingsTab from '@/features/societe/components/StoreSettingsTab.vue'
import ConfirmDialog from '@/features/societe/components/ConfirmDialog.vue'
import InviteLinkShare from '@/features/societe/components/InviteLinkShare.vue'

const member = (id: string, status: string, over: Record<string, unknown> = {}) => ({
  id, memberId: `m${id}`, username: `user${id}`, firstName: null, status, role: 'STOREKEEPER',
  storeId: 's1', storeName: 'B', invitedAt: null, respondedAt: null, ...over,
})
const otherStores = [{ id: 's2', name: 'Part-Dieu' }] as never

describe('StoreTeamTab', () => {
  it('vide : message', () => {
    const w = mount(StoreTeamTab, { props: { members: [], otherStores: [], lastActivity: {} } })
    expect(w.find('[data-test="team-empty"]').exists()).toBe(true)
  })

  it('statuts, dernière activité et actions propres à chaque statut', async () => {
    const w = mount(StoreTeamTab, {
      props: {
        members: [member('a', 'ACCEPTED', { firstName: 'Awa' }), member('b', 'INVITED'), member('c', 'PENDING_CONFIRMATION')] as never,
        otherStores,
        lastActivity: { a: '2026-12-06T10:30:00' },
      },
    })
    expect(w.get('[data-test="team-row-a"]').text()).toContain('Awa')
    expect(w.get('[data-test="team-row-a"]').text()).toContain('Acceptée')
    expect(w.get('[data-test="team-last-a"]').text()).toBe(formatDateTime('2026-12-06T10:30:00'))
    expect(w.get('[data-test="team-last-b"]').text()).toBe('-')
    expect(w.find('[data-test="team-cancel-b"]').exists()).toBe(true)
    expect(w.find('[data-test="team-confirm-c"]').exists()).toBe(true)
    expect(w.find('[data-test="team-reject-c"]').exists()).toBe(true)
    expect(w.find('[data-test="team-remove-b"]').exists()).toBe(false)

    expect(w.text()).toContain('Dernière activité')
    expect(w.text()).not.toContain('Dernier passage')

    await w.get('[data-test="team-confirm-c"]').trigger('click')
    expect(w.emitted('confirm')![0]).toEqual(['c'])

    // Annuler et Refuser passent par une confirmation qui annonce le délai de réinvitation.
    await w.get('[data-test="team-cancel-b"]').trigger('click')
    expect(w.emitted('remove')).toBeUndefined()
    expect(w.get('[data-test="confirm-body"]').text()).toContain('Vous ne pourrez pas réinviter cette personne avant 7 jours.')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('remove')![0]).toEqual(['b'])

    await w.get('[data-test="team-reject-c"]').trigger('click')
    expect(w.emitted('reject')).toBeUndefined()
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('reject')![0]).toEqual(['c'])
  })

  it('Changer de magasin aussi pour une invitation sans réponse et un lien à confirmer', async () => {
    const w = mount(StoreTeamTab, {
      props: { members: [member('b', 'INVITED'), member('c', 'PENDING_CONFIRMATION')] as never, otherStores, lastActivity: {} },
    })
    await w.get('[data-test="team-change-b"]').setValue('s2')
    await w.get('[data-test="team-change-c"]').setValue('s2')
    expect(w.emitted('change-store')).toEqual([['b', 's2'], ['c', 's2']])
  })

  it('pseudo nul : repli « Utilisateur »', () => {
    const w = mount(StoreTeamTab, { props: { members: [member('a', 'ACCEPTED', { username: null })] as never, otherStores: [], lastActivity: {} } })
    expect(w.get('[data-test="team-row-a"]').text()).toContain('Utilisateur')
    expect(w.get('[data-test="team-row-a"]').text()).not.toContain('@')
  })

  it('Retirer demande confirmation avant d’émettre', async () => {
    const w = mount(StoreTeamTab, { props: { members: [member('a', 'ACCEPTED')] as never, otherStores: [], lastActivity: {} } })
    await w.get('[data-test="team-remove-a"]').trigger('click')
    expect(w.get('[data-test="confirm-title"]').text()).toContain('Retirer usera')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('recevoir ni remettre de colis')
    expect(w.emitted('remove')).toBeUndefined()
    await w.get('[data-test="confirm-cancel"]').trigger('click')
    expect(w.find('[data-test="confirm-dialog"]').exists()).toBe(false)
    await w.get('[data-test="team-remove-a"]').trigger('click')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('remove')![0]).toEqual(['a'])
  })

  it('Changer de magasin émet le lien et le magasin choisi ; sans autre magasin, pas de liste', async () => {
    const w = mount(StoreTeamTab, { props: { members: [member('a', 'ACCEPTED')] as never, otherStores, lastActivity: {} } })
    const select = w.get('[data-test="team-change-a"]')
    await select.setValue('s2')
    expect(w.emitted('change-store')![0]).toEqual(['a', 's2'])
    await select.setValue('')
    expect(w.emitted('change-store')).toHaveLength(1)

    const alone = mount(StoreTeamTab, { props: { members: [member('a', 'ACCEPTED')] as never, otherStores: [], lastActivity: {} } })
    expect(alone.find('[data-test="team-change-a"]').exists()).toBe(false)
  })
})

describe('StoreParcelsTab', () => {
  beforeEach(() => { listStoreParcels.mockReset() })
  const parcel = {
    bidId: 'p1', trackingNumber: 'DNY-001', content: 'Vêtements', weightKg: 4.5, senderShortName: 'Awa S.',
    recipientShortName: null, status: 'ARRIVED', departureDate: '2026-12-10', routeLabel: 'Paris → Dakar',
    canNotifyRecipient: false, side: 'ARRIVAL', announcementId: 'a1', tripParcelCount: null,
  }

  it('chargé : tableau avec numéro, statut lisible et trajet', async () => {
    listStoreParcels.mockResolvedValue({ content: [parcel], page: 0, size: 20, totalElements: 1, totalPages: 1, last: true })
    const w = mount(StoreParcelsTab, { props: { storeId: 's1' } })
    await flushPromises()
    const row = w.get('[data-test="parcel-row-p1"]')
    expect(row.text()).toContain('DNY-001')
    expect(row.text()).toContain('4.5 kg')
    expect(row.text()).toContain('Arrivé')
    expect(row.text()).toContain('Paris → Dakar')
    expect(row.text()).toContain('10/12/2026')
  })

  it('vide : message selon l’onglet', async () => {
    listStoreParcels.mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, last: true })
    const w = mount(StoreParcelsTab, { props: { storeId: 's1' } })
    await flushPromises()
    expect(w.get('[data-test="parcels-empty"]').text()).toContain('attendu dans ce magasin')
    await w.get('[data-test="parcels-tab-TO_DELIVER"]').trigger('click')
    await flushPromises()
    expect(listStoreParcels).toHaveBeenLastCalledWith('s1', expect.objectContaining({ tab: 'TO_DELIVER' }))
    expect(w.get('[data-test="parcels-empty"]').text()).toContain('attend d’être remis')
  })

  it('erreur : message', async () => {
    listStoreParcels.mockRejectedValue(new Error('x'))
    const w = mount(StoreParcelsTab, { props: { storeId: 's1' } })
    await flushPromises()
    expect(w.get('[data-test="parcels-error"]').text()).toContain('Impossible de charger les colis')
  })

  it('recherche et pagination', async () => {
    listStoreParcels.mockResolvedValue({ content: [{ ...parcel, content: null, weightKg: null, senderShortName: null, departureDate: null, routeLabel: null }], page: 0, size: 20, totalElements: 45, totalPages: 3, last: false })
    const w = mount(StoreParcelsTab, { props: { storeId: 's1' } })
    await flushPromises()
    expect(w.get('[data-test="parcel-row-p1"]').text()).toContain('-')
    await w.get('[data-test="parcels-search"]').setValue('DNY')
    await w.get('form[role="search"]').trigger('submit')
    await flushPromises()
    expect(listStoreParcels).toHaveBeenLastCalledWith('s1', expect.objectContaining({ q: 'DNY', page: 0 }))
    await w.get('[data-test="pagination-next"]').trigger('click')
    await flushPromises()
    expect(listStoreParcels).toHaveBeenLastCalledWith('s1', expect.objectContaining({ page: 1 }))
  })
})

describe('StoreLinksTab', () => {
  beforeEach(() => { createInviteLink.mockReset() })
  const links = [{ id: 'k1', role: 'STOREKEEPER', storeId: 's1', storeName: 'B', createdAt: '2026-12-07T09:00:00Z', expiresAt: '2026-12-10T09:00:00Z' }] as never

  it('liste : rôle, expiration, Révoquer', async () => {
    const w = mount(StoreLinksTab, { props: { storeId: 's1', storeName: 'B', links } })
    expect(w.get('[data-test="link-row-k1"]').text()).toContain('Magasinier')
    expect(w.get('[data-test="link-expiry-k1"]').text()).toMatch(/^10\/12\/2026 \d{2}:\d{2}$/)
    await w.get('[data-test="link-revoke-k1"]').trigger('click')
    expect(w.emitted('revoke')![0]).toEqual(['k1'])
  })

  it('vide : message', () => {
    const w = mount(StoreLinksTab, { props: { storeId: 's1', storeName: 'B', links: [] } })
    expect(w.find('[data-test="links-empty"]').exists()).toBe(true)
  })

  it('Créer un lien : montre l’URL avec WhatsApp et Copier, et prévient la fiche', async () => {
    createInviteLink.mockResolvedValue({ url: 'https://yadony.com/i/tok', expiresAt: '2026-12-10T09:00:00Z', linkId: 'k9' })
    const w = mount(StoreLinksTab, { props: { storeId: 's1', storeName: 'Belleville', links: [] } })
    await w.get('[data-test="links-create"]').trigger('click')
    await flushPromises()
    expect(createInviteLink).toHaveBeenCalledWith({ role: 'STOREKEEPER', storeId: 's1' })
    expect(w.get('[data-test="invite-link-url"]').text()).toBe('https://yadony.com/i/tok')
    expect(w.get('[data-test="invite-link-whatsapp"]').attributes('href')).toContain('https://wa.me/?text=')
    expect(w.emitted('created')).toHaveLength(1)
  })

  it('refus à la création : message', async () => {
    createInviteLink.mockRejectedValue({ data: { code: 'invite-link-limit-reached' } })
    const w = mount(StoreLinksTab, { props: { storeId: 's1', storeName: 'B', links: [] } })
    await w.get('[data-test="links-create"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="links-error"]').text()).toContain('Trop de liens actifs')
    expect(w.emitted('created')).toBeUndefined()
  })
})

describe('InviteLinkShare', () => {
  it('WhatsApp : https://wa.me/?text= + message encodé contenant l’URL ; Copier émet', async () => {
    const w = mount(InviteLinkShare, {
      props: { link: { url: 'https://yadony.com/i/a b', expiresAt: '2026-12-10T09:00:00Z', linkId: 'k' }, role: 'STOREKEEPER', storeName: 'Belleville' },
    })
    const href = w.get('[data-test="invite-link-whatsapp"]').attributes('href')!
    expect(href.startsWith('https://wa.me/?text=')).toBe(true)
    const text = decodeURIComponent(href.replace('https://wa.me/?text=', ''))
    expect(text).toContain('https://yadony.com/i/a b')
    expect(text).toContain('magasinier de Belleville')
    expect(href).toContain(encodeURIComponent('https://yadony.com/i/a b'))
    expect(w.text()).toContain('Un lien ne sert qu’une fois')
    await w.get('[data-test="invite-link-copy"]').trigger('click')
    expect(w.emitted('copy')).toHaveLength(1)
    await w.setProps({ copied: true })
    expect(w.get('[data-test="invite-link-copy"]').text()).toContain('Lien copié')
  })

  it('voyageur : message sans magasin', () => {
    const w = mount(InviteLinkShare, { props: { link: { url: 'https://y/i/t', expiresAt: '', linkId: 'k' }, role: 'TRAVELER' } })
    const text = decodeURIComponent(w.get('[data-test="invite-link-whatsapp"]').attributes('href')!.split('text=')[1]!)
    expect(text).toContain('comme voyageur')
    expect(w.get('[data-test="invite-link-expiry"]').text()).toBe('-')
  })
})

describe('StoreSettingsTab', () => {
  const store = {
    id: 's1', name: 'Belleville', addressLabel: '12 rue X', city: 'Paris', country: 'FR', lat: 1, lng: 2,
    phoneE164: null, timezone: 'Europe/Paris', openingHours: null, status: 'ACTIVE', openNow: false, nextChangeLabel: null,
  } as never
  const stubs = { GooglePlacesInput: { props: ['modelValue'], template: '<div />' } }

  it('formulaire prérempli ; enregistrer émet les nouvelles valeurs', async () => {
    const w = mount(StoreSettingsTab, { props: { store, archiveSummary: null, saved: true }, global: { stubs } })
    expect((w.get('[data-test="store-name"]').element as HTMLInputElement).value).toBe('Belleville')
    expect(w.get('[data-test="settings-saved"]').exists()).toBe(true)
    await w.get('form').trigger('submit')
    const input = w.emitted('save')![0]![0] as { name: string; openingHours: Record<string, unknown[]> }
    expect(input.name).toBe('Belleville')
    expect(input.openingHours.monday).toEqual([]) // horaires absents = tous les jours fermés
  })

  it('Archiver : demande la confirmation, qui cite magasiniers et colis', async () => {
    const w = mount(StoreSettingsTab, { props: { store, archiveSummary: null }, global: { stubs } })
    await w.get('[data-test="archive-start"]').trigger('click')
    expect(w.emitted('ask-archive')).toHaveLength(1)
    await w.setProps({ archiveSummary: { keepers: 2, parcels: 3, atLeast: false } })
    const text = w.get('[data-test="archive-summary"]').text()
    expect(text).toContain('2 magasiniers seront retirés')
    expect(text).toContain('3 colis sont à recevoir ou à livrer')
    await w.get('[data-test="confirm-ok"]').trigger('click')
    expect(w.emitted('confirm-archive')).toHaveLength(1)
    await w.get('[data-test="confirm-cancel"]').trigger('click')
    expect(w.emitted('cancel-archive')).toHaveLength(1)
  })

  it('singulier, aucun, décompte illisible et refus 409 affiché', async () => {
    const w = mount(StoreSettingsTab, {
      props: { store, archiveSummary: { keepers: 1, parcels: 1, atLeast: false }, archiveError: 'Ce magasin est le départ ou l’arrivée d’un trajet en cours.' },
      global: { stubs },
    })
    expect(w.get('[data-test="archive-summary"]').text()).toContain('1 magasinier sera retiré')
    expect(w.get('[data-test="archive-summary"]').text()).toContain('1 colis est à recevoir')
    expect(w.get('[data-test="confirm-error"]').text()).toContain('trajet en cours')
    await w.setProps({ archiveSummary: { keepers: 0, parcels: 0, atLeast: false }, archiveError: null })
    expect(w.get('[data-test="archive-summary"]').text()).toContain('Aucun magasinier')
    expect(w.get('[data-test="archive-summary"]').text()).toContain('Aucun colis')
    await w.setProps({ archiveSummary: { keepers: 3, parcels: 100, atLeast: true } })
    expect(w.get('[data-test="archive-summary"]').text()).toContain('Au moins 100 colis sont à recevoir ou à livrer')
    expect(w.get('[data-test="confirm-body"]').text()).toContain('L’archivage peut être refusé si un trajet non terminé')
    expect(w.get('[data-test="confirm-body"]').text()).not.toContain('ne peut pas être archivé')
    await w.setProps({ archiveSummary: { keepers: 0, parcels: null, atLeast: false } })
    expect(w.get('[data-test="archive-summary"]').text()).toContain('pas pu être comptés')
  })
})

describe('ConfirmDialog', () => {
  it('clic sur le fond annule ; libellé d’annulation personnalisable', async () => {
    const w = mount(ConfirmDialog, { props: { title: 'T', confirmLabel: 'Oui', cancelLabel: 'Non' }, slots: { default: 'Corps' } })
    expect(w.get('[data-test="confirm-cancel"]').text()).toBe('Non')
    expect(w.get('[data-test="confirm-body"]').text()).toBe('Corps')
    await w.get('[data-test="confirm-dialog"]').trigger('click')
    expect(w.emitted('cancel')).toHaveLength(1)
  })
})
