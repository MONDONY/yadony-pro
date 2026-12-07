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
  it('par défaut : QR seulement (usage de TripDetailBids inchangé)', async () => {
    const formats: string[][] = []
    class FakeDetector {
      constructor(opts: { formats: string[] }) { formats.push(opts.formats) }
      detect() { return Promise.resolve([]) }
    }
    vi.stubGlobal('BarcodeDetector', FakeDetector)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockRejectedValue(new Error('refusé')) },
    })
    const wrapper = mount(QrScanner)
    await flushPromises()
    expect(formats[0]).toEqual(['qr_code'])
    // Refus de la caméra, texte historique au tutoiement.
    expect(wrapper.get('[data-test="qr-denied"]').text()).toBe('Accès à la caméra refusé. Autorise la caméra ou confirme manuellement.')
    vi.unstubAllGlobals()
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
  })

  it('guichet (formal) : vouvoiement, sans renvoi à une confirmation manuelle', async () => {
    const wrapper = mount(QrScanner, { props: { formal: true } })
    await flushPromises()
    const text = wrapper.get('[data-test="qr-unsupported"]').text()
    expect(text).toBe('La caméra ne peut pas lire les codes sur ce navigateur. Saisissez le numéro du colis dans le champ.')
    expect(text).not.toContain('manuelle')
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn().mockRejectedValue(new Error('x')) } })
    vi.stubGlobal('BarcodeDetector', class { detect() { return Promise.resolve([]) } })
    const denied = mount(QrScanner, { props: { formal: true } })
    await flushPromises()
    expect(denied.get('[data-test="qr-denied"]').text()).toBe('Accès à la caméra refusé. Autorisez la caméra ou saisissez le numéro du colis dans le champ.')
    vi.unstubAllGlobals()
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
  })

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
    const wrapper = mount(QrScanner, { props: { formats: ['qr_code', 'code_128'] } })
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
