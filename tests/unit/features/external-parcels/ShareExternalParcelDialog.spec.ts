import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import type { ExternalParcel } from '@/features/external-parcels/types'

const svc = {
  listForTrip: vi.fn(),
  uploadPhoto: vi.fn(),
  create: vi.fn(),
  share: vi.fn(),
  transition: vi.fn(),
}

vi.mock('@/features/external-parcels/services/externalParcelsService', async (orig) => ({
  ...(await orig<typeof import('@/features/external-parcels/services/externalParcelsService')>()),
  externalParcelsService: () => svc,
}))

import ShareExternalParcelDialog from '@/features/external-parcels/components/ShareExternalParcelDialog.vue'

const parcel: ExternalParcel = {
  id: 'p1', announcementId: 't1', trackingNumber: 'N1', status: 'WITH_TRAVELER', weightKg: 5,
  contentCategory: 'Vêtements', photoUrl: null, senderName: 'Awa Diop', senderPhone: '+33612345678',
  recipientName: 'Moussa Diop', recipientPhone: '+221771234567', createdAt: '2026-12-01T00:00:00',
  arrivedAt: null, deliveredAt: null,
}

const SHARE = {
  trackingUrl: 'https://yadony.com/c/abc',
  appUrl: 'https://yadony.com/app',
  senderMessage: 'Bonjour Awa, suivez votre colis : https://yadony.com/c/abc',
  recipientArrivalMessage: 'Bonjour Moussa, votre colis est arrivé : https://yadony.com/c/abc',
  senderPhone: '+33612345678',
  recipientPhone: '+221771234567',
}

async function mountDialog(audience: 'sender' | 'recipient' = 'sender') {
  const w = mount(ShareExternalParcelDialog, {
    props: { parcel, audience },
    global: { stubs: { teleport: true } },
  })
  await flushPromises()
  return w
}

const DESKTOP = { userAgentData: { mobile: false }, userAgent: 'Mozilla/5.0 (Macintosh) Chrome/126', clipboard: { writeText: vi.fn() } }
const MOBILE = { userAgentData: { mobile: true }, userAgent: 'Mozilla/5.0 (iPhone)', clipboard: { writeText: vi.fn() } }

describe('ShareExternalParcelDialog', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    svc.share.mockResolvedValue(SHARE)
    vi.stubGlobal('navigator', { ...DESKTOP, clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('expéditeur : titre, message prêt et appel du partage du colis', async () => {
    const w = await mountDialog('sender')
    expect(svc.share).toHaveBeenCalledWith('p1')
    expect(w.text()).toContain("Prévenir l'expéditeur")
    expect(w.get('[data-test="share-message"]').text()).toBe(SHARE.senderMessage)
  })

  it('destinataire : titre et message d\'arrivée', async () => {
    const w = await mountDialog('recipient')
    expect(w.text()).toContain('Prévenir le destinataire')
    expect(w.get('[data-test="share-message"]').text()).toBe(SHARE.recipientArrivalMessage)
  })

  it('WhatsApp ouvre wa.me avec le message, dans un nouvel onglet', async () => {
    const w = await mountDialog('sender')
    const link = w.get('[data-test="share-whatsapp"]')
    expect(link.attributes('href')).toBe(`https://wa.me/33612345678?text=${encodeURIComponent(SHARE.senderMessage)}`)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
  })

  it('destinataire : WhatsApp vise le téléphone du destinataire', async () => {
    const w = await mountDialog('recipient')
    expect(w.get('[data-test="share-whatsapp"]').attributes('href')).toContain('https://wa.me/221771234567?text=')
  })

  it('navigateur de bureau : pas de bouton SMS', async () => {
    const w = await mountDialog('sender')
    expect(w.find('[data-test="share-sms"]').exists()).toBe(false)
    expect(w.find('[data-test="share-whatsapp"]').exists()).toBe(true)
    expect(w.find('[data-test="share-copy"]').exists()).toBe(true)
  })

  it('appareil mobile : SMS ouvert depuis le téléphone', async () => {
    vi.stubGlobal('navigator', { ...MOBILE })
    const w = await mountDialog('sender')
    expect(w.get('[data-test="share-sms"]').attributes('href')).toBe(
      `sms:+33612345678?&body=${encodeURIComponent(SHARE.senderMessage)}`,
    )
  })

  it('Copier met le lien de suivi dans le presse-papiers et affiche « Lien copié »', async () => {
    const w = await mountDialog('sender')
    await w.get('[data-test="share-copy"]').trigger('click')
    await flushPromises()
    expect((navigator.clipboard.writeText as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('https://yadony.com/c/abc')
    expect(w.get('[data-test="share-copied"]').text()).toBe('Lien copié')
  })

  it('Copier : si le presse-papiers refuse, le lien reste lisible', async () => {
    vi.stubGlobal('navigator', { ...DESKTOP, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    const w = await mountDialog('sender')
    await w.get('[data-test="share-copy"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="share-copied"]').exists()).toBe(false)
    expect(w.get('[data-test="share-copy-error"]').text()).toContain('Copie impossible')
    expect((w.get('[data-test="share-link"]').element as HTMLInputElement).value).toBe('https://yadony.com/c/abc')
  })

  it('Copier sans API presse-papiers : même repli', async () => {
    vi.stubGlobal('navigator', { userAgent: DESKTOP.userAgent })
    const w = await mountDialog('sender')
    await w.get('[data-test="share-copy"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="share-copy-error"]').exists()).toBe(true)
  })

  it('410 : « Ce colis n\'est plus partageable. »', async () => {
    svc.share.mockRejectedValue({ status: 410, data: { code: 'external-parcel-anonymized' } })
    const w = await mountDialog('sender')
    expect(w.get('[data-test="share-gone"]').text()).toBe("Ce colis n'est plus partageable.")
    expect(w.find('[data-test="share-whatsapp"]').exists()).toBe(false)
  })

  it('autre erreur : « Réessayer » relit le partage', async () => {
    svc.share.mockRejectedValueOnce({ status: 500 })
    const w = await mountDialog('sender')
    expect(w.find('[data-test="share-error"]').exists()).toBe(true)
    await w.get('[data-test="share-retry"]').trigger('click')
    await flushPromises()
    expect(svc.share).toHaveBeenCalledTimes(2)
    expect(w.find('[data-test="share-error"]').exists()).toBe(false)
    expect(w.find('[data-test="share-message"]').exists()).toBe(true)
  })

  it('Fermer émet close', async () => {
    const w = await mountDialog('sender')
    await w.get('[data-test="share-close"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('pas de montant ni de code de retrait', async () => {
    const w = await mountDialog('sender')
    expect(w.text()).not.toMatch(/€|prix|commission|code de retrait/i)
  })

  it('téléphone effacé : ni WhatsApp ni SMS, la copie du lien reste', async () => {
    vi.stubGlobal('navigator', { ...MOBILE })
    svc.share.mockResolvedValue({ ...SHARE, senderPhone: null })
    const w = await mountDialog('sender')
    expect(w.find('[data-test="share-whatsapp"]').exists()).toBe(false)
    expect(w.find('[data-test="share-sms"]').exists()).toBe(false)
    expect(w.find('[data-test="share-copy"]').exists()).toBe(true)
  })

  it('Échap ferme, le focus est posé dans le dialogue puis rendu à l\'ouverture', async () => {
    // Réponse en attente : happy-dom perd le focus quand le contenu change, un vrai navigateur le garde.
    svc.share.mockReturnValue(new Promise(() => {}))
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const w = mount(ShareExternalParcelDialog, {
      props: { parcel, audience: 'sender' },
      global: { stubs: { teleport: true } },
      attachTo: document.body,
    })
    await flushPromises()
    const dialog = w.get('[role="dialog"]')
    expect(dialog.attributes('aria-labelledby')).toBeTruthy()
    expect((dialog.element as HTMLElement).contains(document.activeElement)).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })
})
