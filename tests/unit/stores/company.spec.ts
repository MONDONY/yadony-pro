import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const mockApiFn = vi.fn()

vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))

import { useCompanyStore } from '@/stores/company'
import { useAuthStore } from '@/stores/auth'

const store1 = { id: 's1', name: 'Belleville' }

describe('useCompanyStore', () => {
  beforeEach(() => {
    mockApiFn.mockReset()
    setActivePinia(createPinia())
    // Réinitialise la sonde en cours du module entre deux tests.
    useCompanyStore().reset()
  })

  it('commence « inconnu », pas société', () => {
    const s = useCompanyStore()
    expect(s.status).toBe('unknown')
    expect(s.isCompany).toBe(false)
  })

  it('200 : société, garde la liste', async () => {
    mockApiFn.mockResolvedValue([store1])
    const s = useCompanyStore()
    await s.probe()
    expect(mockApiFn).toHaveBeenCalledWith('/company/stores')
    expect(s.status).toBe('company')
    expect(s.isCompany).toBe(true)
    expect(s.stores).toEqual([store1])
  })

  it('403 (compte non société) : pas société, sans erreur', async () => {
    mockApiFn.mockRejectedValue({ status: 403, data: { code: 'company-required' } })
    const s = useCompanyStore()
    await s.probe()
    expect(s.status).toBe('not-company')
    expect(s.isCompany).toBe(false)
  })

  it('404 (drapeau éteint) : pas société', async () => {
    mockApiFn.mockRejectedValue({ statusCode: 404 })
    const s = useCompanyStore()
    await s.probe()
    expect(s.status).toBe('not-company')
  })

  it('statut lu aussi dans response.status', async () => {
    mockApiFn.mockRejectedValue({ response: { status: 404 } })
    const s = useCompanyStore()
    await s.probe()
    expect(s.status).toBe('not-company')
  })

  it('500 : reste inconnu et réessaie au prochain appel', async () => {
    mockApiFn.mockRejectedValueOnce({ status: 500 })
    const s = useCompanyStore()
    await s.probe()
    expect(s.status).toBe('unknown')
    mockApiFn.mockResolvedValueOnce([store1])
    await s.probe()
    expect(s.status).toBe('company')
    expect(mockApiFn).toHaveBeenCalledTimes(2)
  })

  it('erreur sans statut (réseau) : reste inconnu', async () => {
    mockApiFn.mockRejectedValue(new Error('network'))
    const s = useCompanyStore()
    await s.probe()
    expect(s.status).toBe('unknown')
  })

  it('une seule requête par session, même appelée plusieurs fois à la fois', async () => {
    mockApiFn.mockResolvedValue([store1])
    const s = useCompanyStore()
    await Promise.all([s.probe(), s.probe()])
    await s.probe()
    expect(mockApiFn).toHaveBeenCalledTimes(1)
  })

  it('reset() remet la sonde à zéro', async () => {
    mockApiFn.mockResolvedValue([store1])
    const s = useCompanyStore()
    await s.probe()
    s.reset()
    expect(s.status).toBe('unknown')
    expect(s.stores).toEqual([])
  })

  it('la déconnexion (auth.clear) remet la sonde à zéro', async () => {
    mockApiFn.mockResolvedValue([store1])
    const s = useCompanyStore()
    await s.probe()
    useAuthStore().clear()
    expect(s.status).toBe('unknown')
  })
})
