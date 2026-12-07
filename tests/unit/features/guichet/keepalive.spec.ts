import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.stubGlobal('useRuntimeConfig', () => ({ public: { apiBaseUrl: 'https://api.test/api/v1' } }))

import { sendKeepalive } from '@/features/guichet/lib/keepalive'
import { useAuthStore } from '@/stores/auth'

describe('sendKeepalive', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    setActivePinia(createPinia())
    fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('useRuntimeConfig', () => ({ public: { apiBaseUrl: 'https://api.test/api/v1' } })) })

  it('fetch keepalive avec le jeton Firebase et le corps JSON', () => {
    useAuthStore().idToken = 'tok-123'
    sendKeepalive({ path: '/tracking/events', method: 'POST', body: { bidId: 'b1', eventType: 'DEPART', qrToken: undefined } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://api.test/api/v1/tracking/events')
    expect(init.keepalive).toBe(true)
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer tok-123')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ bidId: 'b1', eventType: 'DEPART' })
  })

  it('geste sans corps (colis hors Yadony) : pas de body', () => {
    useAuthStore().idToken = 'tok'
    sendKeepalive({ path: '/external-parcels/e1/handover', method: 'POST' })
    expect(fetchMock.mock.calls[0]![1].body).toBeUndefined()
  })

  it('sans jeton : rien n’est envoyé', () => {
    sendKeepalive({ path: '/tracking/events', method: 'POST' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('un envoi refusé après la fermeture ne lève rien', async () => {
    useAuthStore().idToken = 'tok'
    fetchMock.mockRejectedValue(new Error('page fermée'))
    expect(() => sendKeepalive({ path: '/x', method: 'POST' })).not.toThrow()
    await Promise.resolve()
  })
})
