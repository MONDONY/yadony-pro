import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { nextTick } from 'vue'

const apiMock = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => apiMock }))
vi.stubGlobal('defineNuxtPlugin', (fn: () => void) => fn)

const firebaseAuth: { currentUser: { getIdToken: () => Promise<string> } | null } = { currentUser: null }
vi.stubGlobal('useNuxtApp', () => ({ $firebaseAuth: firebaseAuth }))

import { useAuthStore } from '@/stores/auth'

const user = {
  id: 'u', phoneNumber: null, displayName: 'X', isProAccount: true, roles: [], avatarUrl: null,
}

describe('plugin présence', () => {
  let visibility: DocumentVisibilityState
  let listeners: Array<() => void>

  beforeEach(() => {
    setActivePinia(createPinia())
    apiMock.mockReset().mockResolvedValue(undefined)
    vi.useFakeTimers()
    visibility = 'visible'
    listeners = []
    firebaseAuth.currentUser = null
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
    // Captés au lieu d'être posés : ceux d'un test n'atteignent pas le suivant.
    vi.spyOn(document, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'visibilitychange') listeners.push(listener as () => void)
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  async function install() {
    const mod = await import('@/plugins/presence.client')
    ;(mod.default as unknown as () => void)()
    return mod
  }

  async function signIn() {
    useAuthStore().setSession('t', user)
    await nextTick()
  }

  async function show(state: DocumentVisibilityState) {
    visibility = state
    listeners.forEach(listener => listener())
    await nextTick()
  }

  it('signale dès la connexion puis toutes les 50 s', async () => {
    const { PRESENCE_SIGNAL_MS } = await install()
    expect(PRESENCE_SIGNAL_MS).toBe(50_000)
    await vi.advanceTimersByTimeAsync(PRESENCE_SIGNAL_MS * 2)
    expect(apiMock).not.toHaveBeenCalled()

    await signIn()
    expect(apiMock).toHaveBeenCalledTimes(1)
    expect(apiMock).toHaveBeenCalledWith('/auth/me/presence', expect.objectContaining({ method: 'POST' }))
    await vi.advanceTimersByTimeAsync(PRESENCE_SIGNAL_MS * 2)
    expect(apiMock).toHaveBeenCalledTimes(3)
  })

  it('session restaurée avant le plugin : signale tout de suite', async () => {
    await signIn()
    await install()
    await vi.advanceTimersByTimeAsync(0)
    expect(apiMock).toHaveBeenCalledTimes(1)
  })

  it('un jeton renouvelé ne compte pas pour une connexion', async () => {
    await install()
    await signIn()
    useAuthStore().setSession('t2', user)
    await nextTick()
    expect(apiMock).toHaveBeenCalledTimes(1)
  })

  it('onglet masqué : silence, puis signal immédiat au retour', async () => {
    const { PRESENCE_SIGNAL_MS } = await install()
    await signIn()
    await show('hidden')
    await vi.advanceTimersByTimeAsync(PRESENCE_SIGNAL_MS * 5)
    expect(apiMock).toHaveBeenCalledTimes(1)

    await show('visible')
    expect(apiMock).toHaveBeenCalledTimes(2)
  })

  it('déconnexion : silence', async () => {
    const { PRESENCE_SIGNAL_MS } = await install()
    await signIn()
    useAuthStore().idToken = null
    await nextTick()
    await vi.advanceTimersByTimeAsync(PRESENCE_SIGNAL_MS * 5)
    expect(apiMock).toHaveBeenCalledTimes(1)
  })

  it.each([404, 405])('ancien back (%i) : plus aucun signal', async (status) => {
    apiMock.mockRejectedValue({ response: { status } })
    const { PRESENCE_SIGNAL_MS } = await install()
    await signIn()
    await vi.advanceTimersByTimeAsync(PRESENCE_SIGNAL_MS * 5)
    expect(apiMock).toHaveBeenCalledTimes(1)
  })

  it('jeton expiré au bout d’une heure : renouvelé avant le signal', async () => {
    firebaseAuth.currentUser = { getIdToken: async () => 'frais' }
    let sentWith: string | null = null
    apiMock.mockImplementation(async () => { sentWith = useAuthStore().idToken })
    await install()
    await signIn()
    await vi.advanceTimersByTimeAsync(0)

    expect(sentWith).toBe('frais')
    expect(apiMock).toHaveBeenCalledTimes(1)
  })

  it('déconnexion pendant le renouvellement : la session n’est pas rouverte', async () => {
    let release!: (token: string) => void
    firebaseAuth.currentUser = { getIdToken: () => new Promise((resolve) => { release = resolve }) }
    await install()
    await signIn()
    useAuthStore().clear()
    await nextTick()
    release('frais')
    await vi.advanceTimersByTimeAsync(0)

    expect(useAuthStore().idToken).toBeNull()
    expect(apiMock).not.toHaveBeenCalled()
  })

  it('un refus du signal ne déconnecte pas : le traitement commun des erreurs est neutralisé', async () => {
    await install()
    await signIn()
    // `useApi` renvoie à la connexion sur un 401 et ouvre la page de maintenance sur un 503 :
    // une option passée à l'appel remplace ce traitement (ofetch).
    const options = apiMock.mock.calls[0]![1] as { onResponseError?: () => unknown }
    expect(options.onResponseError).toBeTypeOf('function')
    expect(options.onResponseError!()).toBeUndefined()
    expect(useAuthStore().idToken).toBe('t')
  })

  it('panne passagère : silencieuse, et le signal suivant repart', async () => {
    apiMock.mockRejectedValueOnce({ response: { status: 503 } })
    const { PRESENCE_SIGNAL_MS } = await install()
    await signIn()
    await vi.advanceTimersByTimeAsync(PRESENCE_SIGNAL_MS)
    expect(apiMock).toHaveBeenCalledTimes(2)
    expect(useAuthStore().idToken).toBe('t')
  })
})
