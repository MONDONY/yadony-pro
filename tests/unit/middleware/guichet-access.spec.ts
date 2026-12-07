import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const navigateToMock = vi.fn()
vi.stubGlobal('navigateTo', navigateToMock)
vi.stubGlobal('defineNuxtRouteMiddleware', (fn: unknown) => fn)

const mockApiFn = vi.fn()
vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))

import { useAuthStore } from '@/stores/auth'
import { useGuichetStore } from '@/stores/guichet'
import { useCompanyStore } from '@/stores/company'

type Middleware = (to: { params: Record<string, string> }) => Promise<unknown>
async function middleware() {
  return (await import('@/middleware/guichet-access')).default as Middleware
}

const link = (storeId: string) => ({
  linkId: 'l', companyId: 'c', companyName: 'Dakar Express', role: 'STOREKEEPER', storeId, storeName: 'Part-Dieu',
})

describe('guichet-access middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockApiFn.mockReset()
    setActivePinia(createPinia())
    useCompanyStore().reset()
    useGuichetStore().reset()
  })

  function login(isProAccount = false) {
    useAuthStore().setSession('t', {
      id: 'u1', phoneNumber: '+33', displayName: 'Moussa', isProAccount, roles: [], avatarUrl: null,
    })
  }

  it('sans session : renvoie à la connexion', async () => {
    await (await middleware())({ params: { storeId: 's1' } })
    expect(navigateToMock).toHaveBeenCalledWith('/login')
  })

  it('un magasinier ACCEPTED du magasin passe, sans abonnement', async () => {
    login(false)
    mockApiFn.mockResolvedValue([link('s1')])
    await (await middleware())({ params: { storeId: 's1' } })
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('un magasin qui n’est pas le sien : renvoie à /guichet', async () => {
    login(false)
    mockApiFn.mockResolvedValue([link('s1')])
    await (await middleware())({ params: { storeId: 's2' } })
    expect(navigateToMock).toHaveBeenCalledWith('/guichet')
  })

  it('la société propriétaire passe', async () => {
    login(true)
    mockApiFn.mockImplementation(async (path: string) =>
      path === '/me/memberships' ? [] : [{ id: 's1', name: 'Belleville', status: 'ACTIVE' }])
    await (await middleware())({ params: { storeId: 's1' } })
    expect(navigateToMock).not.toHaveBeenCalled()
  })
})
