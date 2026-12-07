import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const mockApiFn = vi.fn()
vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))

import { useGuichetStore } from '@/stores/guichet'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'

const userOf = (id: string, isProAccount = false) => ({
  id, phoneNumber: '+33', displayName: `Nom ${id}`, isProAccount, roles: [], avatarUrl: null,
})
const keeperLink = (storeId: string, storeName = 'Part-Dieu') => ({
  linkId: `l-${storeId}`, companyId: 'c1', companyName: 'Dakar Express', role: 'STOREKEEPER', storeId, storeName,
})
const store = (id: string, name: string, status = 'ACTIVE') => ({ id, name, status })

/** Route les appels du faux client API par chemin. */
function routes(map: Record<string, unknown>) {
  mockApiFn.mockImplementation(async (path: string) => {
    const v = map[path]
    if (v instanceof Error || (typeof v === 'object' && v !== null && 'status' in v && !Array.isArray(v))) throw v
    if (v === undefined) throw { status: 404 }
    return v
  })
}

describe('useGuichetStore', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    setActivePinia(createPinia())
    useCompanyStore().reset()
    useGuichetStore().reset()
  })

  it('un magasinier : ses magasins viennent de /me/memberships, sans sonde société', async () => {
    useAuthStore().setSession('t', userOf('k1'))
    routes({ '/me/memberships': [keeperLink('s1'), { ...keeperLink('s9'), role: 'TRAVELER', storeId: null }] })
    const g = useGuichetStore()
    await g.load()
    expect(g.stores).toEqual([{ storeId: 's1', storeName: 'Part-Dieu', companyName: 'Dakar Express', companyId: 'c1', role: 'STOREKEEPER' }])
    expect(g.hasStorekeeperAccess).toBe(true)
    expect(mockApiFn).not.toHaveBeenCalledWith('/company/stores')
  })

  it('le patron (PRO, société) : tous ses magasins actifs en OWNER', async () => {
    useAuthStore().setSession('t', userOf('p1', true))
    routes({ '/me/memberships': [], '/company/stores': [store('s1', 'Belleville'), store('s2', 'Ancien', 'ARCHIVED')] })
    const g = useGuichetStore()
    await g.load()
    expect(g.stores.map(s => [s.storeId, s.role])).toEqual([['s1', 'OWNER']])
    expect(g.hasStorekeeperAccess).toBe(false)
    expect(g.canOpen('s1')).toBe(true)
    expect(g.canOpen('s2')).toBe(false)
  })

  it('un magasin à la fois magasinier et propriétaire : une seule entrée, OWNER', async () => {
    useAuthStore().setSession('t', userOf('p1', true))
    routes({ '/me/memberships': [keeperLink('s1')], '/company/stores': [store('s1', 'Belleville')] })
    const g = useGuichetStore()
    await g.load()
    expect(g.stores).toHaveLength(1)
    expect(g.stores[0]!.role).toBe('OWNER')
  })

  it('canOpen : faux pour un magasin inconnu', async () => {
    useAuthStore().setSession('t', userOf('k1'))
    routes({ '/me/memberships': [keeperLink('s1')] })
    const g = useGuichetStore()
    await g.load()
    expect(g.canOpen('s1')).toBe(true)
    expect(g.canOpen('autre')).toBe(false)
  })

  it('back sans lot 3a (404) ou compte sans appartenance (403) : aucun magasin, chargé une fois', async () => {
    useAuthStore().setSession('t', userOf('k1'))
    routes({ '/me/memberships': { status: 404 } })
    const g = useGuichetStore()
    await g.load()
    await g.load()
    expect(g.stores).toEqual([])
    expect(g.loaded).toBe(true)
    expect(mockApiFn).toHaveBeenCalledTimes(1)
  })

  it('erreur 500 : pas marqué chargé, le prochain appel réessaie', async () => {
    useAuthStore().setSession('t', userOf('k1'))
    routes({ '/me/memberships': { status: 500 } })
    const g = useGuichetStore()
    await g.load()
    expect(g.loaded).toBe(false)
    routes({ '/me/memberships': [keeperLink('s1')] })
    await g.load()
    expect(g.loaded).toBe(true)
    expect(g.stores).toHaveLength(1)
  })

  it('une seule requête même appelée plusieurs fois à la fois', async () => {
    useAuthStore().setSession('t', userOf('k1'))
    routes({ '/me/memberships': [keeperLink('s1')] })
    const g = useGuichetStore()
    await Promise.all([g.load(), g.load()])
    expect(mockApiFn).toHaveBeenCalledTimes(1)
  })

  it('la déconnexion remet le store à zéro', async () => {
    const auth = useAuthStore()
    auth.setSession('t', userOf('k1'))
    routes({ '/me/memberships': [keeperLink('s1')] })
    const g = useGuichetStore()
    await g.load()
    auth.clear()
    expect(g.stores).toEqual([])
    expect(g.loaded).toBe(false)
  })

  it('un autre compte ne reprend pas les magasins du précédent ; le même compte les garde', async () => {
    const auth = useAuthStore()
    auth.setSession('ta', userOf('A'))
    routes({ '/me/memberships': [keeperLink('s1')] })
    const g = useGuichetStore()
    await g.load()
    auth.setSession('ta2', userOf('A'))
    expect(g.loaded).toBe(true)
    auth.setSession('tb', userOf('B'))
    expect(g.loaded).toBe(false)
    expect(g.stores).toEqual([])
  })

  it('une réponse arrivée après un reset n’écrit rien', async () => {
    useAuthStore().setSession('t', userOf('A'))
    const g = useGuichetStore()
    let answer!: (v: unknown) => void
    mockApiFn.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
    const pending = g.load()
    g.reset()
    answer([keeperLink('s1')])
    await pending
    expect(g.stores).toEqual([])
    expect(g.loaded).toBe(false)
  })

  it('une erreur tardive d’avant un reset n’écrit rien non plus', async () => {
    useAuthStore().setSession('t', userOf('A'))
    const g = useGuichetStore()
    let fail!: (e: unknown) => void
    mockApiFn.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
    const pending = g.load()
    g.reset()
    fail({ status: 403 })
    await pending
    expect(g.loaded).toBe(false)
  })

  it('patron : sonde société en échec réseau ou 5xx = pas chargé, le prochain accès réessaie', async () => {
    useAuthStore().setSession('t', userOf('p1', true))
    routes({ '/me/memberships': [], '/company/stores': { status: 500 } })
    const g = useGuichetStore()
    await g.load()
    expect(g.loaded).toBe(false)
    routes({ '/me/memberships': [], '/company/stores': [store('s1', 'Belleville')] })
    await g.load()
    expect(g.loaded).toBe(true)
    expect(g.canOpen('s1')).toBe(true)
  })

  it('un abonné PRO qui est aussi magasinier d’une autre société voit les deux', async () => {
    useAuthStore().setSession('t', userOf('p1', true))
    routes({ '/me/memberships': [keeperLink('s9', 'Plateau')], '/company/stores': { status: 403 } })
    const g = useGuichetStore()
    await g.load()
    expect(g.stores.map(s => [s.storeId, s.role])).toEqual([['s9', 'STOREKEEPER']])
    expect(g.loaded).toBe(true)
  })
})
