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

import { useCompanyStore } from '@/stores/company'

type Middleware = () => Promise<unknown>

async function importMiddleware() {
  return (await import('@/middleware/company-only')).default as Middleware
}

describe('company-only middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockApiFn.mockReset()
    setActivePinia(createPinia())
    useCompanyStore().reset()
  })

  it('laisse passer une société', async () => {
    mockApiFn.mockResolvedValue([])
    await (await importMiddleware())()
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('renvoie au cockpit un compte qui n’est pas une société (403)', async () => {
    mockApiFn.mockRejectedValue({ status: 403 })
    await (await importMiddleware())()
    expect(navigateToMock).toHaveBeenCalledWith('/cockpit')
  })

  it('renvoie au cockpit quand le drapeau est éteint (404)', async () => {
    mockApiFn.mockRejectedValue({ status: 404 })
    await (await importMiddleware())()
    expect(navigateToMock).toHaveBeenCalledWith('/cockpit')
  })

  it('renvoie au cockpit si la sonde échoue (statut non confirmé)', async () => {
    mockApiFn.mockRejectedValue({ status: 500 })
    await (await importMiddleware())()
    expect(navigateToMock).toHaveBeenCalledWith('/cockpit')
  })
})
