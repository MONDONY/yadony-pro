import { describe, it, expect, vi, beforeEach } from 'vitest'

const s = {
  listStores: vi.fn(), createStore: vi.fn(), updateStore: vi.fn(), archiveStore: vi.fn(), inviteMember: vi.fn(),
  listMembers: vi.fn(), listInviteLinks: vi.fn(),
}
vi.mock('@/features/societe/services/storesService', () => ({ storesService: () => s }))
vi.mock('@/features/societe/services/membersService', () => ({ membersService: () => s }))
vi.mock('@/features/societe/services/inviteLinksService', () => ({ inviteLinksService: () => s }))
const refresh = vi.fn()
vi.mock('@/features/societe/lib/refreshAccess', () => ({ refreshStoreAccess: () => refresh() }))

import { useCreateStore } from '@/features/societe/composables/useCreateStore'
import { useStoreDetail } from '@/features/societe/composables/useStoreDetail'

const input = {
  name: 'X', addressLabel: 'a', city: 'Lyon', country: 'FR', lat: 1, lng: 2, phoneE164: null,
  timezone: 'Europe/Paris', openingHours: {},
}

beforeEach(() => {
  Object.values(s).forEach(f => f.mockReset())
  refresh.mockReset()
  s.listStores.mockResolvedValue([{ id: 's1', name: 'A' }])
  s.listMembers.mockResolvedValue([])
  s.listInviteLinks.mockResolvedValue([])
})

describe('relecture du menu et du guichet après un changement de magasin', () => {
  it('création réussie : accès relu ; création refusée : rien', async () => {
    s.createStore.mockResolvedValueOnce({ id: 's2' })
    await useCreateStore().create(input)
    expect(refresh).toHaveBeenCalledTimes(1)
    s.createStore.mockRejectedValueOnce({ status: 500 })
    await useCreateStore().create(input)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('modification réussie : accès relu', async () => {
    s.updateStore.mockResolvedValue({ id: 's1' })
    expect(await useStoreDetail('s1').save(input)).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('archivage réussi : accès relu ; refusé : rien', async () => {
    s.archiveStore.mockResolvedValueOnce(undefined)
    expect(await useStoreDetail('s1').archive()).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
    s.archiveStore.mockRejectedValueOnce({ status: 409, data: { code: 'store-in-use' } })
    expect(await useStoreDetail('s1').archive()).toBe(false)
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
