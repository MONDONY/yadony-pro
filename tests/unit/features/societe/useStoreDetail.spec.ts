import { describe, it, expect, vi, beforeEach } from 'vitest'

const s = {
  listStores: vi.fn(), updateStore: vi.fn(), archiveStore: vi.fn(), listStoreParcels: vi.fn(),
  listMembers: vi.fn(), removeMember: vi.fn(), confirmMember: vi.fn(), rejectMember: vi.fn(),
  changeMemberStore: vi.fn(), memberActivity: vi.fn(), listInviteLinks: vi.fn(), revokeInviteLink: vi.fn(),
  createInviteLink: vi.fn(),
}
vi.mock('@/features/societe/services/storesService', () => ({ storesService: () => s }))
vi.mock('@/features/societe/services/membersService', () => ({ membersService: () => s }))
vi.mock('@/features/societe/services/inviteLinksService', () => ({ inviteLinksService: () => s }))

import { useStoreDetail } from '@/features/societe/composables/useStoreDetail'
import { useStoreParcels } from '@/features/societe/composables/useStoreParcels'
import { useInviteLink } from '@/features/societe/composables/useInviteLink'

const store = (id: string) => ({ id, name: `Magasin ${id}` })
const member = (id: string, over: Record<string, unknown> = {}) => ({
  id, memberId: `m${id}`, username: `u${id}`, firstName: null, status: 'ACCEPTED', role: 'STOREKEEPER',
  storeId: 's1', storeName: 'x', invitedAt: null, respondedAt: null, ...over,
})
const pageOf = (content: unknown[], totalElements = content.length) =>
  ({ content, page: 0, size: 20, totalElements, totalPages: Math.ceil(totalElements / 20), last: true })

beforeEach(() => {
  Object.values(s).forEach(f => f.mockReset())
  s.listStores.mockResolvedValue([store('s1'), store('s2')])
  s.listMembers.mockResolvedValue([
    member('a'),
    member('b', { status: 'INVITED' }),
    member('d', { storeId: 's2' }),
    member('e', { role: 'TRAVELER', storeId: null }),
  ])
  s.listInviteLinks.mockResolvedValue([
    { id: 'k1', role: 'STOREKEEPER', storeId: 's1', storeName: 'x', createdAt: '', expiresAt: '' },
    { id: 'k2', role: 'STOREKEEPER', storeId: 's2', storeName: 'y', createdAt: '', expiresAt: '' },
  ])
  s.memberActivity.mockResolvedValue(pageOf([{ scannedAt: '2026-12-06T10:00:00' }]))
})

describe('useStoreDetail', () => {
  it('charge le magasin, ses magasiniers, ses liens et leur dernière activité', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    expect(d.store.value?.id).toBe('s1')
    expect(d.otherStores.value.map(x => x.id)).toEqual(['s2'])
    expect(d.keepers.value.map(m => m.id)).toEqual(['a', 'b'])
    expect(d.links.value.map(l => l.id)).toEqual(['k1'])
    expect(d.lastActivity.value).toEqual({ a: '2026-12-06T10:00:00' })
    expect(s.memberActivity).toHaveBeenCalledWith('a', 0, 1)
    expect(d.notFound.value).toBe(false)
  })

  it('dernière activité : nul si aucune étape ou lecture en échec', async () => {
    s.listMembers.mockResolvedValue([member('a'), member('z')])
    s.memberActivity.mockResolvedValueOnce(pageOf([])).mockRejectedValueOnce(new Error('x'))
    const d = useStoreDetail('s1')
    await d.load()
    expect(d.lastActivity.value).toEqual({ a: null, z: null })
  })

  it('magasin absent de la liste : notFound', async () => {
    const d = useStoreDetail('inconnu')
    await d.load()
    expect(d.notFound.value).toBe(true)
    expect(d.store.value).toBeNull()
  })

  it('échec de la liste des magasins : erreur', async () => {
    s.listStores.mockRejectedValue(new Error('x'))
    const d = useStoreDetail('s1')
    await d.load()
    expect(d.error.value).toBe('Impossible de charger ce magasin. Veuillez réessayer.')
  })

  it('échec de l’équipe : la fiche reste ouverte avec un message', async () => {
    s.listMembers.mockRejectedValue(new Error('x'))
    const d = useStoreDetail('s1')
    await d.load()
    expect(d.store.value).not.toBeNull()
    expect(d.keepers.value).toEqual([])
    expect(d.actionError.value).toContain('équipe')
  })

  it('liens illisibles : liste vide sans erreur', async () => {
    s.listInviteLinks.mockRejectedValue(new Error('x'))
    const d = useStoreDetail('s1')
    await d.load()
    expect(d.links.value).toEqual([])
    expect(d.keepers.value).toHaveLength(2)
  })

  it('actions d’équipe : bon appel puis équipe rechargée', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.listMembers.mockClear()
    for (const [fn, svc, args] of [
      [d.removeMember, s.removeMember, ['a']],
      [d.confirmMember, s.confirmMember, ['a']],
      [d.rejectMember, s.rejectMember, ['a']],
      [d.changeMemberStore, s.changeMemberStore, ['a', 's2']],
      [d.revokeLink, s.revokeInviteLink, ['k1']],
    ] as const) {
      svc.mockResolvedValue(undefined)
      expect(await (fn as (...a: string[]) => Promise<boolean>)(...(args as unknown as string[]))).toBe(true)
      expect(svc).toHaveBeenCalledWith(...args)
    }
    expect(s.listMembers).toHaveBeenCalledTimes(5)
    expect(d.busy.value).toBe(false)
  })

  it('refus d’une action : message du back, équipe non rechargée', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.listMembers.mockClear()
    s.confirmMember.mockRejectedValue({ status: 409, data: { code: 'store-not-active' } })
    expect(await d.confirmMember('a')).toBe(false)
    expect(d.actionError.value).toContain('archivé')
    expect(s.listMembers).not.toHaveBeenCalled()
  })

  it('store-not-found pendant une action : notFound', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.removeMember.mockRejectedValue({ status: 404, data: { code: 'store-not-found' } })
    await d.removeMember('a')
    expect(d.notFound.value).toBe(true)
    expect(d.actionError.value).toBeNull()
  })

  it('action faite mais rechargement en échec : message prudent', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.removeMember.mockResolvedValue(undefined)
    s.listMembers.mockRejectedValue(new Error('x'))
    expect(await d.removeMember('a')).toBe(true)
    expect(d.actionError.value).toContain('Action faite')
  })

  it('save : met à jour le magasin affiché', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.updateStore.mockResolvedValue({ id: 's1', name: 'Nouveau' })
    expect(await d.save({ name: 'Nouveau' } as never)).toBe(true)
    expect(d.store.value?.name).toBe('Nouveau')
    expect(d.saved.value).toBe(true)
  })

  it('save : refus de champ, erreur générale, introuvable', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.updateStore.mockRejectedValueOnce({ data: { code: 'store-hours-invalid' } })
    expect(await d.save({} as never)).toBe(false)
    expect(d.saveFieldErrors.value.hours).toBeDefined()
    s.updateStore.mockRejectedValueOnce(new Error('x'))
    await d.save({} as never)
    expect(d.saveError.value).toContain('pas pu être enregistrées')
    expect(d.saveFieldErrors.value).toEqual({})
    s.updateStore.mockRejectedValueOnce({ data: { code: 'store-not-found' } })
    await d.save({} as never)
    expect(d.notFound.value).toBe(true)
  })

  it('askArchive : compte les magasiniers et les colis distincts des deux onglets', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.listStoreParcels
      .mockResolvedValueOnce(pageOf([{ bidId: 'p1' }, { bidId: 'p2' }, { bidId: 'p3' }]))
      .mockResolvedValueOnce(pageOf([{ bidId: 'p4' }, { bidId: 'p5' }, { bidId: 'p6' }, { bidId: 'p7' }]))
    await d.askArchive()
    expect(d.archiveSummary.value).toEqual({ keepers: 2, parcels: 7, atLeast: false })
    d.cancelArchive()
    expect(d.archiveSummary.value).toBeNull()
  })

  it('askArchive : un colis présent dans les deux onglets n’est compté qu’une fois', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.listStoreParcels
      .mockResolvedValueOnce(pageOf([{ bidId: 'p1' }, { bidId: 'p2' }]))
      .mockResolvedValueOnce(pageOf([{ bidId: 'p2' }, { bidId: 'p3' }]))
    await d.askArchive()
    expect(d.archiveSummary.value?.parcels).toBe(3)
    expect(s.listStoreParcels).toHaveBeenCalledWith('s1', { tab: 'TO_RECEIVE', page: 0, size: 100 })
  })

  it('askArchive : une liste plus longue que la page lue donne un minimum', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.listStoreParcels
      .mockResolvedValueOnce({ ...pageOf([{ bidId: 'p1' }]), totalElements: 250, totalPages: 3 })
      .mockResolvedValueOnce(pageOf([]))
    await d.askArchive()
    expect(d.archiveSummary.value).toEqual({ keepers: 2, parcels: 1, atLeast: true })
  })

  it('changer de magasin vers un magasin disparu : message sur la fiche, la fiche reste, magasins relus', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.changeMemberStore.mockRejectedValue({ status: 404, data: { code: 'store-not-found' } })
    s.listStores.mockResolvedValue([store('s1')])
    expect(await d.changeMemberStore('a', 's2')).toBe(false)
    expect(d.actionError.value).toBe('Ce magasin n’est plus disponible.')
    expect(d.notFound.value).toBe(false)
    expect(d.otherStores.value).toEqual([])
  })

  it('changer de magasin : autre refus affiché normalement', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.changeMemberStore.mockRejectedValue({ status: 422, data: { code: 'store-not-allowed-for-traveler' } })
    s.listStores.mockRejectedValue(new Error('x'))
    await d.changeMemberStore('a', 's2')
    expect(d.actionError.value).toContain('voyageur')
  })

  it('askArchive : décompte des colis illisible = nul', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.listStoreParcels.mockRejectedValue(new Error('x'))
    await d.askArchive()
    expect(d.archiveSummary.value).toEqual({ keepers: 2, parcels: null, atLeast: false })
  })

  it('archive : succès', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.archiveStore.mockResolvedValue(undefined)
    expect(await d.archive()).toBe(true)
    expect(d.archived.value).toBe(true)
  })

  it('archive : 409 store-in-use affiché, la fiche reste', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.archiveStore.mockRejectedValue({ status: 409, data: { code: 'store-in-use' } })
    expect(await d.archive()).toBe(false)
    expect(d.archiveError.value).toContain('trajet en cours')
    expect(d.archived.value).toBe(false)
    expect(d.notFound.value).toBe(false)
  })

  it('archive : introuvable', async () => {
    const d = useStoreDetail('s1')
    await d.load()
    s.archiveStore.mockRejectedValue({ status: 404, data: { code: 'store-not-found' } })
    await d.archive()
    expect(d.notFound.value).toBe(true)
  })
})

describe('useStoreParcels', () => {
  it('charge la première page de « À recevoir »', async () => {
    s.listStoreParcels.mockResolvedValue(pageOf([{ bidId: 'p1' }], 45))
    const p = useStoreParcels('s1')
    await p.load()
    expect(s.listStoreParcels).toHaveBeenCalledWith('s1', { tab: 'TO_RECEIVE', q: '', page: 0, size: 20 })
    expect(p.parcels.value).toHaveLength(1)
    expect(p.totalElements.value).toBe(45)
    expect(p.totalPages.value).toBe(3)
  })

  it('changer d’onglet, chercher et paginer rechargent depuis la page 1', async () => {
    s.listStoreParcels.mockResolvedValue(pageOf([]))
    const p = useStoreParcels('s1')
    await p.goToPage(3)
    expect(s.listStoreParcels).toHaveBeenLastCalledWith('s1', expect.objectContaining({ page: 2 }))
    await p.setTab('TO_DELIVER')
    expect(s.listStoreParcels).toHaveBeenLastCalledWith('s1', expect.objectContaining({ tab: 'TO_DELIVER', page: 0 }))
    p.q.value = ' DNY '
    await p.search()
    expect(s.listStoreParcels).toHaveBeenLastCalledWith('s1', expect.objectContaining({ q: 'DNY', page: 0 }))
  })

  it('erreur : message et liste vide', async () => {
    s.listStoreParcels.mockRejectedValue({ status: 403, data: { code: 'wrong-store' } })
    const p = useStoreParcels('s1')
    await p.load()
    expect(p.error.value).toBe('Ce magasin n’est pas le vôtre.')
    expect(p.parcels.value).toEqual([])
  })
})

describe('useInviteLink', () => {
  it('crée le lien et garde l’URL', async () => {
    s.createInviteLink.mockResolvedValue({ url: 'https://x/i/tok', expiresAt: '2026-12-10T00:00:00Z', linkId: 'k9' })
    const l = useInviteLink()
    expect(await l.create('STOREKEEPER', 's1')).not.toBeNull()
    expect(s.createInviteLink).toHaveBeenCalledWith({ role: 'STOREKEEPER', storeId: 's1' })
    expect(l.created.value?.url).toBe('https://x/i/tok')
    l.reset()
    expect(l.created.value).toBeNull()
  })

  it('refus du back : message, pas de lien', async () => {
    s.createInviteLink.mockRejectedValue({ status: 409, data: { code: 'invite-link-limit-reached' } })
    const l = useInviteLink()
    expect(await l.create('TRAVELER')).toBeNull()
    expect(l.error.value).toContain('Trop de liens actifs')
  })

  it('copie dans le presse-papiers', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    s.createInviteLink.mockResolvedValue({ url: 'https://x/i/tok', expiresAt: '', linkId: 'k9' })
    const l = useInviteLink()
    expect(await l.copy()).toBe(false) // rien à copier
    await l.create('TRAVELER')
    expect(await l.copy()).toBe(true)
    expect(writeText).toHaveBeenCalledWith('https://x/i/tok')
    expect(l.copied.value).toBe(true)
  })

  it('copie impossible : message', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    s.createInviteLink.mockResolvedValue({ url: 'u', expiresAt: '', linkId: 'k9' })
    const l = useInviteLink()
    await l.create('TRAVELER')
    expect(await l.copy()).toBe(false)
    expect(l.error.value).toContain('Copie impossible')
  })
})
