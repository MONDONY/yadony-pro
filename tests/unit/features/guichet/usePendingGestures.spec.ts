import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { usePendingGestures, UNDO_DELAY_MS } from '@/features/guichet/composables/usePendingGestures'

type Api = ReturnType<typeof usePendingGestures<string>>

function setup(opts: Parameters<typeof usePendingGestures<string>>[0] = {}) {
  let api!: Api
  const wrapper = mount(defineComponent({
    setup() { api = usePendingGestures<string>(opts); return () => h('div') },
  }))
  return { api, wrapper }
}

describe('usePendingGestures', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('délai de 8 s', () => {
    expect(UNDO_DELAY_MS).toBe(8000)
  })

  it('le geste part au bout de 8 s, pas avant', async () => {
    const run = vi.fn().mockResolvedValue('ok')
    const onSent = vi.fn()
    const { api } = setup({ onSent })
    api.schedule({ key: 'APP:1', label: 'Colis reçu', detail: 'DON-1', run })
    expect(api.pending.value).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(7999)
    expect(run).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2)
    expect(run).toHaveBeenCalledTimes(1)
    expect(api.pending.value).toHaveLength(0)
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ key: 'APP:1' }), 'ok')
  })

  it('annulé pendant les 8 s : rien n’est envoyé', async () => {
    const run = vi.fn().mockResolvedValue('ok')
    const { api } = setup()
    const id = api.schedule({ key: 'APP:1', label: 'Colis reçu', detail: 'DON-1', run })!
    await vi.advanceTimersByTimeAsync(3000)
    expect(api.undo(id)).toBe(true)
    await vi.advanceTimersByTimeAsync(20000)
    expect(run).not.toHaveBeenCalled()
    expect(api.pending.value).toHaveLength(0)
    expect(api.undo(id)).toBe(false)
  })

  it('page quittée (démontage) : les gestes en attente partent tout de suite', async () => {
    const run = vi.fn().mockResolvedValue('ok')
    const { api, wrapper } = setup()
    api.schedule({ key: 'APP:1', label: 'Colis reçu', detail: 'DON-1', run })
    api.schedule({ key: 'APP:2', label: 'Colis reçu', detail: 'DON-2', run })
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(0)
    expect(run).toHaveBeenCalledTimes(2)
    // Le minuteur d'origine ne renvoie pas une seconde fois.
    await vi.advanceTimersByTimeAsync(20000)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('un geste annulé n’est pas envoyé non plus au démontage', async () => {
    const run = vi.fn().mockResolvedValue('ok')
    const { api, wrapper } = setup()
    const id = api.schedule({ key: 'APP:1', label: 'x', detail: 'y', run })!
    api.undo(id)
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(0)
    expect(run).not.toHaveBeenCalled()
  })

  it('un colis en attente refuse un second geste ; un autre colis passe', () => {
    const { api } = setup()
    const run = vi.fn().mockResolvedValue('ok')
    expect(api.schedule({ key: 'APP:1', label: 'a', detail: 'b', run })).not.toBeNull()
    expect(api.schedule({ key: 'APP:1', label: 'a', detail: 'b', run })).toBeNull()
    expect(api.schedule({ key: 'APP:2', label: 'a', detail: 'b', run })).not.toBeNull()
    expect(api.pending.value).toHaveLength(2)
  })

  it('compte à rebours en secondes', async () => {
    const { api } = setup()
    api.schedule({ key: 'k', label: 'a', detail: 'b', run: vi.fn().mockResolvedValue('ok') })
    const g = api.pending.value[0]!
    expect(api.remaining(g)).toBe(8)
    await vi.advanceTimersByTimeAsync(3000)
    expect(api.remaining(g)).toBe(5)
    await vi.advanceTimersByTimeAsync(4500)
    expect(api.remaining(g)).toBe(1)
    expect(api.remaining({ ...g, deadline: 0 })).toBe(0)
  })

  it('échec d’envoi : message gardé, rejeté par dismissFailure', async () => {
    const onFailed = vi.fn()
    const { api } = setup({ onFailed, errorMessage: () => 'Refusé par le serveur' })
    api.schedule({ key: 'k', label: 'Colis reçu', detail: 'DON-1', run: vi.fn().mockRejectedValue(new Error('x')) })
    await vi.advanceTimersByTimeAsync(8000)
    expect(api.failed.value).toEqual([expect.objectContaining({ label: 'Colis reçu', message: 'Refusé par le serveur' })])
    expect(onFailed).toHaveBeenCalled()
    api.dismissFailure(api.failed.value[0]!.id)
    expect(api.failed.value).toHaveLength(0)
  })

  it('message d’échec par défaut', async () => {
    const { api } = setup()
    api.schedule({ key: 'k', label: 'a', detail: 'b', run: vi.fn().mockRejectedValue(new Error('x')) })
    await vi.advanceTimersByTimeAsync(8000)
    expect(api.failed.value[0]!.message).toContain('pas pu être enregistré')
  })

  it('hors composant : fonctionne sans crochet de démontage', async () => {
    const api = usePendingGestures<string>({ delayMs: 100 })
    const run = vi.fn().mockResolvedValue('ok')
    api.schedule({ key: 'k', label: 'a', detail: 'b', run })
    await api.flush()
    expect(run).toHaveBeenCalledTimes(1)
  })
})
