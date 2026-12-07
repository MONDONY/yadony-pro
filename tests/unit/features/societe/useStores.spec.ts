import { describe, it, expect, vi, beforeEach } from 'vitest'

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

import { useStores } from '@/features/societe/composables/useStores'
import { useCreateStore } from '@/features/societe/composables/useCreateStore'
import type { CompanyMember } from '@/features/societe/types/index'

const member = (over: Partial<CompanyMember>): CompanyMember => ({
  id: 'l1', memberId: 'm1', username: 'awa', firstName: null, status: 'ACCEPTED',
  invitedAt: null, respondedAt: null, role: 'STOREKEEPER', storeId: 's1', storeName: 'B', ...over,
})

describe('useStores', () => {
  beforeEach(() => {
    listStores.mockReset()
    listMembers.mockReset()
  })

  it('charge magasins et équipe, calcule tuiles et magasiniers par magasin', async () => {
    listStores.mockResolvedValue([{ id: 's1' }, { id: 's2' }])
    listMembers.mockResolvedValue([
      member({ id: 'a', status: 'ACCEPTED' }),
      member({ id: 'b', status: 'INVITED' }),
      member({ id: 'c', status: 'REMOVED' }),
      member({ id: 'd', role: 'TRAVELER', storeId: null }),
      member({ id: 'e', storeId: 's2' }),
    ])
    const s = useStores()
    await s.load()
    expect(s.activeCount.value).toBe(2)
    expect(s.acceptedKeepers.value).toBe(2)
    expect(s.unansweredKeepers.value).toBe(1)
    expect(s.keepersOf('s1').map(m => m.id)).toEqual(['a', 'b'])
    expect(s.keepersOf('s2').map(m => m.id)).toEqual(['e'])
    expect(s.error.value).toBeNull()
    expect(s.isLoading.value).toBe(false)
  })

  it('l’échec de l’équipe ne bloque pas la liste', async () => {
    listStores.mockResolvedValue([{ id: 's1' }])
    listMembers.mockRejectedValue(new Error('x'))
    const s = useStores()
    await s.load()
    expect(s.stores.value).toHaveLength(1)
    expect(s.members.value).toEqual([])
    expect(s.error.value).toBeNull()
  })

  it('l’échec de la liste affiche une erreur', async () => {
    listStores.mockRejectedValue(new Error('x'))
    listMembers.mockResolvedValue([])
    const s = useStores()
    await s.load()
    expect(s.error.value).toBe('Impossible de charger les magasins. Veuillez réessayer.')
  })
})

describe('useCreateStore', () => {
  beforeEach(() => {
    createStore.mockReset()
    inviteMember.mockReset()
  })
  const input = { name: 'B' } as never

  it('crée le magasin puis invite chaque pseudo comme magasinier de ce magasin', async () => {
    createStore.mockResolvedValue({ id: 's9', name: 'B' })
    inviteMember.mockResolvedValue({})
    const c = useCreateStore()
    const store = await c.create(input, ['awa', 'moussa'])
    expect(store?.id).toBe('s9')
    expect(inviteMember).toHaveBeenCalledWith({ username: 'awa', role: 'STOREKEEPER', storeId: 's9' })
    expect(inviteMember).toHaveBeenCalledWith({ username: 'moussa', role: 'STOREKEEPER', storeId: 's9' })
    expect(c.inviteFailures.value).toEqual([])
    expect(c.created.value?.id).toBe('s9')
  })

  it('une invitation refusée est rapportée sans annuler le magasin ni les autres invitations', async () => {
    createStore.mockResolvedValue({ id: 's9', name: 'B' })
    inviteMember.mockRejectedValueOnce({ data: { code: 'user-not-found' } }).mockResolvedValueOnce({})
    const c = useCreateStore()
    const store = await c.create(input, ['inconnu', 'moussa'])
    expect(store).not.toBeNull()
    expect(c.inviteFailures.value).toHaveLength(1)
    expect(c.inviteFailures.value[0]).toMatchObject({ username: 'inconnu' })
    expect(c.inviteFailures.value[0]!.message).toContain('Aucun compte Yadony')
  })

  it('un refus de validation du back s’attache au champ (422 téléphone)', async () => {
    createStore.mockRejectedValue({ status: 422, data: { code: 'store-phone-invalid' } })
    const c = useCreateStore()
    expect(await c.create(input)).toBeNull()
    expect(c.fieldErrors.value.phone).toContain('format international')
    expect(c.error.value).toBeNull()
    expect(inviteMember).not.toHaveBeenCalled()
  })

  it('autre refus : erreur générale', async () => {
    createStore.mockRejectedValue({ status: 409, data: { code: 'store-limit-reached' } })
    const c = useCreateStore()
    await c.create(input)
    expect(c.error.value).toContain('nombre maximal de magasins')
    expect(c.fieldErrors.value).toEqual({})
  })

  it('erreur inattendue : message de repli', async () => {
    createStore.mockRejectedValue(new Error('boom'))
    const c = useCreateStore()
    await c.create(input)
    expect(c.error.value).toBe('Le magasin n’a pas pu être créé. Veuillez réessayer.')
  })
})
