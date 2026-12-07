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
  })

  it('200 : garde la liste des magasins, vidée par reset()', async () => {
    mockApiFn.mockResolvedValue([store1])
    const s = useCompanyStore()
    await s.probe()
    expect(s.stores).toEqual([store1])
    s.reset()
    expect(s.stores).toEqual([])
  })

  it('réponse qui n’est pas une liste : aucun magasin', async () => {
    mockApiFn.mockResolvedValue(null)
    const s = useCompanyStore()
    await s.probe()
    expect(s.status).toBe('company')
    expect(s.stores).toEqual([])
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
  })

  it('la déconnexion (auth.clear) remet la sonde à zéro', async () => {
    mockApiFn.mockResolvedValue([store1])
    const s = useCompanyStore()
    await s.probe()
    useAuthStore().clear()
    expect(s.status).toBe('unknown')
  })

  const userOf = (id: string) => ({
    id, phoneNumber: '+33', displayName: id, isProAccount: true, roles: [], avatarUrl: null,
  })

  it('la connexion d’un autre compte remet la sonde à zéro : B ne reprend pas le statut de A', async () => {
    const auth = useAuthStore()
    const s = useCompanyStore()
    auth.setSession('ta', userOf('A'))
    mockApiFn.mockResolvedValueOnce([store1])
    await s.probe()
    expect(s.status).toBe('company')

    auth.setSession('tb', userOf('B'))
    expect(s.status).toBe('unknown')
    mockApiFn.mockRejectedValueOnce({ status: 403 })
    await s.probe()
    expect(s.status).toBe('not-company')
  })

  it('un renouvellement de jeton du même compte garde la sonde', async () => {
    const auth = useAuthStore()
    const s = useCompanyStore()
    auth.setSession('t1', userOf('A'))
    mockApiFn.mockResolvedValueOnce([store1])
    await s.probe()
    auth.setSession('t2', userOf('A'))
    expect(s.status).toBe('company')
  })

  it('reset pendant une sonde en cours : la réponse de A n’écrit rien et n’efface pas la sonde de B', async () => {
    const s = useCompanyStore()
    let answerA!: (v: unknown) => void
    mockApiFn.mockImplementationOnce(() => new Promise((resolve) => { answerA = resolve }))
    const probeA = s.probe()

    s.reset() // déconnexion de A, connexion de B
    let answerB!: (v: unknown) => void
    mockApiFn.mockImplementationOnce(() => new Promise((_, reject) => { answerB = reject }))
    const probeB = s.probe()
    expect(mockApiFn).toHaveBeenCalledTimes(2)

    answerA([store1]) // A répond « société » en retard
    await probeA
    expect(s.status).toBe('unknown')

    // Le finally de A n'a pas effacé la sonde de B : un appel de plus la rejoint au lieu d'en relancer une.
    const joined = s.probe()
    expect(mockApiFn).toHaveBeenCalledTimes(2)
    answerB({ status: 403 })
    await Promise.all([probeB, joined])
    expect(s.status).toBe('not-company')
  })

  it('une erreur tardive de A n’écrit rien non plus', async () => {
    const s = useCompanyStore()
    let failA!: (e: unknown) => void
    mockApiFn.mockImplementationOnce(() => new Promise((_, reject) => { failA = reject }))
    const probeA = s.probe()
    s.reset()
    failA({ status: 403 })
    await probeA
    expect(s.status).toBe('unknown')
  })
})
