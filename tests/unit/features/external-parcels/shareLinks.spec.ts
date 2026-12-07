import { describe, it, expect, afterEach, vi } from 'vitest'
import { whatsAppUrl, smsUrl, canOpenSms } from '@/features/external-parcels/lib/shareLinks'

describe('shareLinks', () => {
  it('whatsAppUrl : wa.me avec les chiffres du numéro et le texte encodé', () => {
    expect(whatsAppUrl('+221771234567', 'Bonjour Awa & merci')).toBe(
      'https://wa.me/221771234567?text=Bonjour%20Awa%20%26%20merci',
    )
  })

  it('smsUrl : schéma sms: avec le corps encodé', () => {
    expect(smsUrl('+33612345678', 'Salut, ça va ?')).toBe('sms:+33612345678?&body=Salut%2C%20%C3%A7a%20va%20%3F')
  })

  describe('canOpenSms', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('vrai quand le navigateur se déclare mobile', () => {
      vi.stubGlobal('navigator', { userAgentData: { mobile: true }, userAgent: 'X11' })
      expect(canOpenSms()).toBe(true)
    })

    it.each([
      'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)',
    ])('vrai pour le user agent %s', (userAgent) => {
      vi.stubGlobal('navigator', { userAgent })
      expect(canOpenSms()).toBe(true)
    })

    it('faux sur un navigateur de bureau', () => {
      vi.stubGlobal('navigator', {
        userAgentData: { mobile: false },
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0',
      })
      expect(canOpenSms()).toBe(false)
      vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/127.0' })
      expect(canOpenSms()).toBe(false)
    })

    it('faux sans navigator', () => {
      vi.stubGlobal('navigator', undefined)
      expect(canOpenSms()).toBe(false)
    })
  })
})
