import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import QrScanner from '@/features/trajets/components/QrScanner.vue'

describe('QrScanner', () => {
  it('affiche le message "non supporté" et émet error quand BarcodeDetector est absent', async () => {
    // En environnement de test, ni BarcodeDetector ni getUserMedia ne sont disponibles.
    const wrapper = mount(QrScanner)
    await flushPromises()
    expect(wrapper.find('[data-test="qr-unsupported"]').exists()).toBe(true)
    expect(wrapper.emitted('error')).toBeTruthy()
  })
})

describe('QrScanner : formats lus', () => {
  it('lit les QR codes et les codes-barres code_128 (lecteur du guichet)', async () => {
    const formats: string[][] = []
    class FakeDetector {
      constructor(opts: { formats: string[] }) { formats.push(opts.formats) }
      detect() { return Promise.resolve([{ rawValue: 'DON-77B1MN3P' }]) }
    }
    const track = { stop: vi.fn() }
    vi.stubGlobal('BarcodeDetector', FakeDetector)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) },
    })
    const proto = HTMLVideoElement.prototype as unknown as { play?: () => Promise<void> }
    const original = proto.play
    proto.play = () => Promise.resolve()
    Object.defineProperty(HTMLVideoElement.prototype, 'srcObject', { configurable: true, writable: true, value: null })
    const wrapper = mount(QrScanner)
    await flushPromises()
    await new Promise(r => setTimeout(r, 30))
    expect(formats[0]).toEqual(['qr_code', 'code_128'])
    expect(wrapper.emitted('detected')?.[0]).toEqual(['DON-77B1MN3P'])
    expect(track.stop).toHaveBeenCalled()
    proto.play = original
    vi.unstubAllGlobals()
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
  })
})
