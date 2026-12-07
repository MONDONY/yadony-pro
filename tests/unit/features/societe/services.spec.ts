import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockApiFn = vi.fn()

vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))

import { storesService } from '@/features/societe/services/storesService'
import { membersService } from '@/features/societe/services/membersService'
import { inviteLinksService } from '@/features/societe/services/inviteLinksService'
import type { StoreInput } from '@/features/societe/types/index'

const input: StoreInput = {
  name: 'Boutique Belleville',
  addressLabel: '12 rue de Belleville, Paris',
  city: 'Paris',
  country: 'FR',
  lat: 48.87,
  lng: 2.38,
  phoneE164: '+33612345678',
  timezone: 'Europe/Paris',
  openingHours: { monday: [{ open: '10:00', close: '18:00' }] },
}

describe('storesService', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    mockApiFn.mockResolvedValue(undefined)
  })

  it('listStores : GET /company/stores', async () => {
    await storesService().listStores()
    expect(mockApiFn).toHaveBeenCalledWith('/company/stores')
  })

  it('createStore : POST /company/stores avec le corps tel quel', async () => {
    await storesService().createStore(input)
    expect(mockApiFn).toHaveBeenCalledWith('/company/stores', { method: 'POST', body: input })
  })

  it('updateStore : PUT /company/stores/{id}', async () => {
    await storesService().updateStore('s1', input)
    expect(mockApiFn).toHaveBeenCalledWith('/company/stores/s1', { method: 'PUT', body: input })
  })

  it('archiveStore : POST /company/stores/{id}/archive', async () => {
    await storesService().archiveStore('s1')
    expect(mockApiFn).toHaveBeenCalledWith('/company/stores/s1/archive', { method: 'POST' })
  })

  it('listStoreParcels : onglet, recherche, page et taille en query', async () => {
    await storesService().listStoreParcels('s1', { tab: 'TO_DELIVER', q: 'DNY', page: 2, size: 10 })
    expect(mockApiFn).toHaveBeenCalledWith('/company/stores/s1/parcels', {
      query: { tab: 'TO_DELIVER', q: 'DNY', page: 2, size: 10 },
    })
  })

  it('listStoreParcels : valeurs par défaut et recherche vide omise', async () => {
    await storesService().listStoreParcels('s1', { tab: 'TO_RECEIVE', q: '' })
    expect(mockApiFn).toHaveBeenCalledWith('/company/stores/s1/parcels', {
      query: { tab: 'TO_RECEIVE', q: undefined, page: 0, size: 50 },
    })
  })
})

describe('membersService', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    mockApiFn.mockResolvedValue(undefined)
  })

  it('listMembers : GET /company/members', async () => {
    await membersService().listMembers()
    expect(mockApiFn).toHaveBeenCalledWith('/company/members')
  })

  it('inviteMember : POST avec pseudo, rôle et magasin', async () => {
    await membersService().inviteMember({ username: 'awa', role: 'STOREKEEPER', storeId: 's1' })
    expect(mockApiFn).toHaveBeenCalledWith('/company/members', {
      method: 'POST',
      body: { username: 'awa', role: 'STOREKEEPER', storeId: 's1' },
    })
  })

  it('inviteMember : un voyageur part sans magasin (storeId nul)', async () => {
    await membersService().inviteMember({ username: 'moussa', role: 'TRAVELER' })
    expect(mockApiFn).toHaveBeenCalledWith('/company/members', {
      method: 'POST',
      body: { username: 'moussa', role: 'TRAVELER', storeId: null },
    })
  })

  it('changeMemberStore : PUT /company/members/{id}/store', async () => {
    await membersService().changeMemberStore('l1', 's2')
    expect(mockApiFn).toHaveBeenCalledWith('/company/members/l1/store', {
      method: 'PUT',
      body: { storeId: 's2' },
    })
  })

  it('memberActivity : GET paginé', async () => {
    await membersService().memberActivity('l1', 3, 25)
    expect(mockApiFn).toHaveBeenCalledWith('/company/members/l1/activity', { query: { page: 3, size: 25 } })
  })

  it('memberActivity : première page de 20 par défaut', async () => {
    await membersService().memberActivity('l1')
    expect(mockApiFn).toHaveBeenCalledWith('/company/members/l1/activity', { query: { page: 0, size: 20 } })
  })

  it('confirmMember, rejectMember, removeMember : bons verbes et chemins', async () => {
    const svc = membersService()
    await svc.confirmMember('l1')
    await svc.rejectMember('l1')
    await svc.removeMember('l1')
    expect(mockApiFn).toHaveBeenNthCalledWith(1, '/company/members/l1/confirm', { method: 'POST' })
    expect(mockApiFn).toHaveBeenNthCalledWith(2, '/company/members/l1/reject', { method: 'POST' })
    expect(mockApiFn).toHaveBeenNthCalledWith(3, '/company/members/l1', { method: 'DELETE' })
  })
})

describe('inviteLinksService', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    mockApiFn.mockResolvedValue(undefined)
  })

  it('createInviteLink : POST /company/invite-links', async () => {
    await inviteLinksService().createInviteLink({ role: 'STOREKEEPER', storeId: 's1' })
    expect(mockApiFn).toHaveBeenCalledWith('/company/invite-links', {
      method: 'POST',
      body: { role: 'STOREKEEPER', storeId: 's1' },
    })
  })

  it('createInviteLink : voyageur sans magasin', async () => {
    await inviteLinksService().createInviteLink({ role: 'TRAVELER' })
    expect(mockApiFn).toHaveBeenCalledWith('/company/invite-links', {
      method: 'POST',
      body: { role: 'TRAVELER', storeId: null },
    })
  })

  it('listInviteLinks : GET /company/invite-links', async () => {
    await inviteLinksService().listInviteLinks()
    expect(mockApiFn).toHaveBeenCalledWith('/company/invite-links')
  })

  it('revokeInviteLink : POST /company/invite-links/{id}/revoke', async () => {
    await inviteLinksService().revokeInviteLink('k1')
    expect(mockApiFn).toHaveBeenCalledWith('/company/invite-links/k1/revoke', { method: 'POST' })
  })
})
