import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import type { ExternalParcel } from '@/features/external-parcels/types'

const svc = {
  listForTrip: vi.fn(),
  uploadPhoto: vi.fn(),
  create: vi.fn(),
  share: vi.fn(),
  transition: vi.fn(),
}
const fetchContentCategories = vi.fn()

vi.mock('@/features/external-parcels/services/externalParcelsService', async (orig) => ({
  ...(await orig<typeof import('@/features/external-parcels/services/externalParcelsService')>()),
  externalParcelsService: () => svc,
}))
vi.mock('@/features/trajets/services/configService', () => ({
  configService: () => ({ fetchContentCategories }),
}))

const prepareMock = vi.fn()
vi.mock('@/features/external-parcels/lib/photo', async (orig) => ({
  ...(await orig<typeof import('@/features/external-parcels/lib/photo')>()),
  preparePhoto: (f: File) => prepareMock(f),
}))

import { PhotoError } from '@/features/external-parcels/lib/photo'
import NewExternalParcelPanel from '@/features/external-parcels/components/NewExternalParcelPanel.vue'

const CATEGORIES = [
  { code: 'CLOTHES', label: 'Vêtements', emoji: '' },
  { code: 'FOOD', label: 'Nourriture', emoji: '' },
]

function created(over: Partial<ExternalParcel> = {}): ExternalParcel {
  return {
    id: 'p1', announcementId: 't1', trackingNumber: 'N1', status: 'WITH_TRAVELER', weightKg: 12.5,
    contentCategory: 'Vêtements', photoUrl: null, senderName: 'Awa Diop', senderPhone: '+33612345678',
    recipientName: 'Moussa Diop', recipientPhone: '+221771234567', createdAt: '2026-12-01T00:00:00',
    arrivedAt: null, deliveredAt: null, ...over,
  }
}

function photo(name = 'colis.jpg', type = 'image/jpeg', size = 2000) {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

async function choosePhoto(w: VueWrapper, file: File) {
  const input = w.get('[data-test="ext-photo-input"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

async function fillText(w: VueWrapper) {
  await w.get('[data-test="ext-weight"]').setValue('12,5')
  await w.get('[data-test="ext-category"]').setValue('Vêtements')
  await w.get('[data-test="ext-sender-name"]').setValue('Awa Diop')
  await w.get('[data-test="ext-sender-phone"]').setValue('06 12 34 56 78')
  await w.get('[data-test="ext-recipient-name"]').setValue('Moussa Diop')
  await w.get('[data-test="ext-recipient-phone"]').setValue('+221 77 123 45 67')
}

async function fillAll(w: VueWrapper) {
  await choosePhoto(w, photo())
  await fillText(w)
}

async function mountPanel(extra: Record<string, unknown> = {}, attachTo?: HTMLElement) {
  const w = mount(NewExternalParcelPanel, {
    props: { tripId: 't1', ...extra },
    global: { stubs: { teleport: true } },
    attachTo,
  })
  await flushPromises()
  return w
}

describe('NewExternalParcelPanel', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    fetchContentCategories.mockResolvedValue(CATEGORIES)
    prepareMock.mockImplementation(async (f: File) => new File(['j'], `${f.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }))
    svc.uploadPhoto.mockResolvedValue('external/t1/1.jpg')
    svc.create.mockResolvedValue(created())
  })

  it('affiche le titre, les champs et la mention sous le bouton', async () => {
    const w = await mountPanel()
    expect(w.text()).toContain('Nouveau colis hors Yadony')
    expect(w.text()).toContain('Déposer une photo')
    expect(w.get('[data-test="ext-submit"]').text()).toBe('Enregistrer le colis')
    expect(w.text()).toContain('Ensuite : WhatsApp, SMS depuis votre téléphone, ou copier le lien.')
    expect(w.text()).not.toMatch(/€|prix|commission|code de retrait/i)
  })

  it('la photo part dès qu\'elle est choisie, avec un indicateur pendant l\'envoi', async () => {
    let release!: (k: string) => void
    svc.uploadPhoto.mockReturnValue(new Promise<string>((r) => { release = r }))
    const w = await mountPanel()
    const file = photo()
    const input = w.get('[data-test="ext-photo-input"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
    expect(prepareMock).toHaveBeenCalledWith(file)
    expect(svc.uploadPhoto).toHaveBeenCalledWith('t1', expect.objectContaining({ name: 'colis.jpg', type: 'image/jpeg' }))
    expect(w.find('[data-test="ext-photo-uploading"]').exists()).toBe(true)
    expect(w.get('[data-test="ext-submit"]').attributes('disabled')).toBeDefined()
    release('external/t1/1.jpg')
    await flushPromises()
    expect(w.find('[data-test="ext-photo-uploading"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-photo-ready"]').text()).toContain('colis.jpg')
  })

  it('une photo glissée dans la zone est envoyée aussi', async () => {
    const w = await mountPanel()
    const file = photo('glisse.png', 'image/png')
    await w.get('[data-test="ext-photo-zone"]').trigger('drop', { dataTransfer: { files: [file] } })
    await flushPromises()
    expect(svc.uploadPhoto).toHaveBeenCalledWith('t1', expect.objectContaining({ name: 'glisse.jpg' }))
  })

  it('photo de plus de 30 Mo : message, aucun envoi', async () => {
    const w = await mountPanel()
    await choosePhoto(w, photo('gros.jpg', 'image/jpeg', 31 * 1024 * 1024))
    expect(prepareMock).not.toHaveBeenCalled()
    expect(svc.uploadPhoto).not.toHaveBeenCalled()
    expect(w.get('[data-test="ext-photo-error"]').text()).toContain('30 Mo')
  })

  it('ce qui n\'est pas une image est refusé ; WebP accepté', async () => {
    const w = await mountPanel()
    await choosePhoto(w, photo('doc.pdf', 'application/pdf'))
    expect(svc.uploadPhoto).not.toHaveBeenCalled()
    expect(w.get('[data-test="ext-photo-error"]').text()).toBe('Format non pris en charge, choisissez une photo JPEG, PNG ou WebP.')
    await choosePhoto(w, photo('a.webp', 'image/webp'))
    expect(svc.uploadPhoto).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="ext-photo-error"]').exists()).toBe(false)
  })

  it('HEIC que le navigateur ne sait pas lire : message clair, aucun envoi', async () => {
    prepareMock.mockRejectedValueOnce(new PhotoError('Format non pris en charge, choisissez une photo JPEG, PNG ou WebP.'))
    const w = await mountPanel()
    await choosePhoto(w, photo('IMG_1.HEIC', 'image/heic'))
    expect(svc.uploadPhoto).not.toHaveBeenCalled()
    expect(w.get('[data-test="ext-photo-error"]').text()).toContain('JPEG, PNG ou WebP')
    expect(w.find('[data-test="ext-photo-ready"]').exists()).toBe(false)
  })

  it('le fichier envoyé est celui réduit par le navigateur, pas l\'original', async () => {
    const w = await mountPanel()
    await choosePhoto(w, photo('grosse.png', 'image/png', 9_000_000))
    const sent = svc.uploadPhoto.mock.calls[0]![1] as File
    expect(sent.type).toBe('image/jpeg')
    expect(sent.name).toBe('grosse.jpg')
  })

  it.each([
    [{ status: 413 }, '5 Mo'],
    [{ status: 422, data: { code: 'FILE_TOO_LARGE' } }, '5 Mo'],
    [{ status: 422, data: { code: 'INVALID_FILE_TYPE' } }, 'JPEG, PNG ou WebP'],
  ])('refus du back à l\'envoi %j : message précis', async (err, fragment) => {
    svc.uploadPhoto.mockRejectedValueOnce(err)
    const w = await mountPanel()
    await choosePhoto(w, photo())
    expect(w.get('[data-test="ext-photo-error"]').text()).toContain(fragment)
    expect(w.find('[data-test="ext-photo-ready"]').exists()).toBe(false)
  })

  it('deux photos coup sur coup : la réponse périmée est ignorée, l\'ancien aperçu libéré', async () => {
    const created: string[] = []
    const revoked: string[] = []
    const orig = { c: URL.createObjectURL, r: URL.revokeObjectURL }
    let n = 0
    URL.createObjectURL = () => { const u = `blob:${++n}`; created.push(u); return u }
    URL.revokeObjectURL = (u: string) => { revoked.push(u) }
    try {
      const releases: Array<(k: string) => void> = []
      svc.uploadPhoto.mockImplementation(() => new Promise<string>((r) => { releases.push(r) }))
      const w = await mountPanel()
      await choosePhoto(w, photo('premiere.jpg'))
      await choosePhoto(w, photo('seconde.jpg'))
      expect(releases).toHaveLength(2)
      // La seconde finit d'abord ; la première arrive après et ne doit rien écraser.
      releases[1]!('key-seconde')
      await flushPromises()
      expect(w.find('[data-test="ext-photo-uploading"]').exists()).toBe(true) // le premier envoi court encore
      releases[0]!('key-premiere')
      await flushPromises()
      expect(w.find('[data-test="ext-photo-uploading"]').exists()).toBe(false)
      expect(w.get('[data-test="ext-photo-ready"]').text()).toContain('seconde.jpg')
      await fillText(w)
      await w.get('[data-test="ext-form"]').trigger('submit')
      await flushPromises()
      expect(svc.create.mock.calls[0]![1].photoKey).toBe('key-seconde')
      expect(created).toEqual(['blob:1'])
    } finally {
      URL.createObjectURL = orig.c
      URL.revokeObjectURL = orig.r
    }
    expect(revoked).toEqual([])
  })

  it('un nouveau choix libère l\'aperçu de la photo précédente', async () => {
    const revoked: string[] = []
    const orig = { c: URL.createObjectURL, r: URL.revokeObjectURL }
    let n = 0
    URL.createObjectURL = () => `blob:${++n}`
    URL.revokeObjectURL = (u: string) => { revoked.push(u) }
    try {
      const w = await mountPanel()
      await choosePhoto(w, photo('a.jpg'))
      await choosePhoto(w, photo('b.jpg'))
      expect(revoked).toEqual(['blob:1'])
    } finally {
      URL.createObjectURL = orig.c
      URL.revokeObjectURL = orig.r
    }
  })

  it('échec d\'envoi de la photo : message et nouvel essai possible', async () => {
    svc.uploadPhoto.mockRejectedValueOnce({ status: 500 })
    const w = await mountPanel()
    await choosePhoto(w, photo())
    expect(w.get('[data-test="ext-photo-error"]').text()).toContain("Envoi de la photo impossible")
    await choosePhoto(w, photo())
    expect(w.find('[data-test="ext-photo-error"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-photo-ready"]').exists()).toBe(true)
  })

  it('formulaire vide : une erreur sous chaque champ, aucun appel', async () => {
    const w = await mountPanel()
    await w.get('[data-test="ext-form"]').trigger('submit')
    expect(w.find('[data-test="ext-photo-error"]').exists()).toBe(true)
    for (const key of ['weight', 'category', 'sender-name', 'sender-phone', 'recipient-name', 'recipient-phone']) {
      expect(w.find(`[data-test="ext-field-${key}"] [data-test="field-error"]`).exists(), key).toBe(true)
    }
    expect(svc.create).not.toHaveBeenCalled()
  })

  it.each(['0', 'abc', '0,05', '10000'])('poids « %s » refusé', async (raw) => {
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-weight"]').setValue(raw)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.find('[data-test="ext-field-weight"] [data-test="field-error"]').exists()).toBe(true)
    expect(svc.create).not.toHaveBeenCalled()
  })

  it('noms trop longs refusés (80 caractères) et nature (40)', async () => {
    fetchContentCategories.mockRejectedValue(new Error('x'))
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-sender-name"]').setValue('a'.repeat(81))
    await w.get('[data-test="ext-category"]').setValue('b'.repeat(41))
    await w.get('[data-test="ext-form"]').trigger('submit')
    expect(w.find('[data-test="ext-field-sender-name"] [data-test="field-error"]').text()).toContain('80')
    expect(w.find('[data-test="ext-field-category"] [data-test="field-error"]').text()).toContain('40')
    expect(svc.create).not.toHaveBeenCalled()
  })

  it('numéro invalide refusé avant l\'appel', async () => {
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-sender-phone"]').setValue('12')
    await w.get('[data-test="ext-form"]').trigger('submit')
    expect(w.get('[data-test="ext-field-sender-phone"] [data-test="field-error"]').text()).toContain('invalide')
    expect(w.find('[data-test="ext-field-recipient-phone"] [data-test="field-error"]').exists()).toBe(false)
    expect(svc.create).not.toHaveBeenCalled()
  })

  it('succès : poids avec virgule, téléphones en E.164, émet created', async () => {
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(svc.create).toHaveBeenCalledWith('t1', {
      photoKey: 'external/t1/1.jpg',
      weightKg: 12.5,
      contentCategory: 'Vêtements',
      senderName: 'Awa Diop',
      senderPhone: '+33612345678',
      recipientName: 'Moussa Diop',
      recipientPhone: '+221771234567',
    })
    expect(w.emitted('created')?.[0]).toEqual([created()])
  })

  it('le sélecteur d\'indicatif impose le pays du numéro saisi sans indicatif', async () => {
    const w = await mountPanel()
    await fillAll(w)
    const recipient = w.get('[data-test="ext-field-recipient-phone"]')
    await recipient.get('button[aria-haspopup="listbox"]').trigger('click')
    const sn = recipient.findAll('li[role="option"]').find((li) => li.text().includes('Sénégal'))!
    await sn.trigger('click')
    await w.get('[data-test="ext-recipient-phone"]').setValue('77 123 45 67')
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(svc.create.mock.calls[0]![1].recipientPhone).toBe('+221771234567')
  })

  it('422 weight-exceeds-capacity : « Il reste 4,5 kg », saisie et photo conservées', async () => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code: 'weight-exceeds-capacity', remainingKg: 4.5 } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.get('[data-test="ext-field-weight"] [data-test="field-error"]').text()).toBe('Il reste 4,5 kg sur ce trajet')
    expect((w.get('[data-test="ext-weight"]').element as HTMLInputElement).value).toBe('12,5')
    expect((w.get('[data-test="ext-sender-name"]').element as HTMLInputElement).value).toBe('Awa Diop')
    expect(w.find('[data-test="ext-photo-ready"]').exists()).toBe(true)
    expect(w.emitted('created')).toBeUndefined()

    // Nouvel essai avec un poids plus faible : même photo, aucun nouvel envoi.
    await w.get('[data-test="ext-weight"]').setValue('4')
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(svc.uploadPhoto).toHaveBeenCalledTimes(1)
    expect(svc.create).toHaveBeenCalledTimes(2)
    expect(svc.create.mock.calls[1]![1]).toMatchObject({ photoKey: 'external/t1/1.jpg', weightKg: 4 })
    expect(w.emitted('created')).toHaveLength(1)
  })

  it('422 weight-exceeds-capacity sans extension : message générique sous le poids', async () => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code: 'weight-exceeds-capacity' } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.get('[data-test="ext-field-weight"] [data-test="field-error"]').text()).toBe('Ce poids dépasse la place restante sur ce trajet')
  })

  it('422 invalid-phone : erreur sur les deux téléphones', async () => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code: 'invalid-phone' } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.find('[data-test="ext-field-sender-phone"] [data-test="field-error"]').exists()).toBe(true)
    expect(w.find('[data-test="ext-field-recipient-phone"] [data-test="field-error"]').exists()).toBe(true)
  })

  it.each([
    ['external-parcel-trip-not-eligible', 'Ce trajet ne peut pas recevoir de colis hors Yadony.'],
    ['something-else', "Impossible d'enregistrer le colis. Réessayez."],
  ])('422 %s : message du formulaire', async (code, message) => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.get('[data-test="ext-form-error"]').text()).toBe(message)
  })

  it('plafond de colis : le message du back, sans chiffre en dur', async () => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code: 'external-parcel-trip-limit', detail: 'Ce trajet a atteint 80 colis hors Yadony.' } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.get('[data-test="ext-form-error"]').text()).toBe('Ce trajet a atteint 80 colis hors Yadony.')
  })

  it('plafond de colis sans détail : repli sans chiffre', async () => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code: 'external-parcel-trip-limit' } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.get('[data-test="ext-form-error"]').text()).toBe('Ce trajet a atteint la limite de colis hors Yadony.')
  })

  it('422 invalid-photo-key : la photo est à renvoyer', async () => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code: 'invalid-photo-key' } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.find('[data-test="ext-photo-ready"]').exists()).toBe(false)
    expect(w.get('[data-test="ext-photo-error"]').text()).toContain('photo')
  })

  it('422 invalid-content-category : erreur sous la nature', async () => {
    svc.create.mockRejectedValueOnce({ status: 422, data: { code: 'invalid-content-category' } })
    const w = await mountPanel()
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(w.get('[data-test="ext-field-category"] [data-test="field-error"]').text()).toContain('nature')
  })

  it('double clic sur « Enregistrer le colis » : une seule création', async () => {
    let release!: (p: ExternalParcel) => void
    svc.create.mockReturnValue(new Promise<ExternalParcel>((r) => { release = r }))
    const w = await mountPanel()
    await fillAll(w)
    const form = w.get('[data-test="ext-form"]')
    await form.trigger('submit')
    await form.trigger('submit')
    expect(svc.create).toHaveBeenCalledTimes(1)
    expect(w.get('[data-test="ext-submit"]').attributes('disabled')).toBeDefined()
    release(created())
    await flushPromises()
    expect(w.emitted('created')).toHaveLength(1)
  })

  it('catégories indisponibles : saisie libre de la nature', async () => {
    fetchContentCategories.mockRejectedValue(new Error('x'))
    const w = await mountPanel()
    expect(w.get('[data-test="ext-category"]').element.tagName).toBe('INPUT')
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(svc.create).toHaveBeenCalledTimes(1)
  })

  it('catégories chargées : liste déroulante des natures', async () => {
    const w = await mountPanel()
    const select = w.get('[data-test="ext-category"]')
    expect(select.element.tagName).toBe('SELECT')
    expect(select.findAll('option').map((o) => o.text())).toEqual(['Choisir', 'Vêtements', 'Nourriture'])
  })

  it('fermer : émet close', async () => {
    const w = await mountPanel()
    await w.get('[data-test="ext-panel-close"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('indicatifs par défaut : expéditeur sur le pays de départ, destinataire sur celui d\'arrivée', async () => {
    const w = await mountPanel({ senderCountryCode: 'FR', recipientCountryCode: 'SN' })
    expect(w.get('[data-test="ext-field-sender-phone"] button[aria-haspopup="listbox"]').text()).toContain('+33')
    expect(w.get('[data-test="ext-field-recipient-phone"] button[aria-haspopup="listbox"]').text()).toContain('+221')
    await fillAll(w)
    await w.get('[data-test="ext-recipient-phone"]').setValue('77 123 45 67')
    await w.get('[data-test="ext-form"]').trigger('submit')
    await flushPromises()
    expect(svc.create.mock.calls[0]![1].recipientPhone).toBe('+221771234567')
  })

  it('pays absent ou inconnu : la France', async () => {
    const w = await mountPanel({ senderCountryCode: null, recipientCountryCode: 'ZZ' })
    expect(w.get('[data-test="ext-field-sender-phone"] button[aria-haspopup="listbox"]').text()).toContain('+33')
    expect(w.get('[data-test="ext-field-recipient-phone"] button[aria-haspopup="listbox"]').text()).toContain('+33')
  })

  it('impossible de fermer pendant l\'enregistrement (fond, X, Échap), puis created est émis', async () => {
    let release!: (p: ExternalParcel) => void
    svc.create.mockReturnValue(new Promise<ExternalParcel>((r) => { release = r }))
    const w = await mountPanel({}, document.body)
    await fillAll(w)
    await w.get('[data-test="ext-form"]').trigger('submit')
    expect(w.get('[data-test="ext-panel-close"]').attributes('disabled')).toBeDefined()
    await w.get('[data-test="ext-panel-backdrop"]').trigger('click')
    await w.get('[data-test="ext-panel-close"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(w.emitted('close')).toBeUndefined()
    release(created())
    await flushPromises()
    expect(w.emitted('created')).toHaveLength(1)
    w.unmount()
  })

  it('fond et Échap ferment hors enregistrement', async () => {
    const w = await mountPanel({}, document.body)
    await w.get('[data-test="ext-panel-backdrop"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(2)
    w.unmount()
  })

  it('focus posé à l\'ouverture, piégé dans le panneau, rendu à l\'élément d\'origine', async () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const w = await mountPanel({}, document.body)
    await flushPromises()
    const panel = w.get('[role="dialog"]').element as HTMLElement
    expect(panel.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).toBe(w.get('[data-test="ext-panel-close"]').element)

    // Tab depuis le dernier élément focalisable revient au premier ; Maj+Tab depuis le premier va au dernier.
    const items = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.hasAttribute('disabled'))
    items[items.length - 1]!.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }))
    expect(document.activeElement).toBe(items[0])
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }))
    expect(document.activeElement).toBe(items[items.length - 1])
    // Focus hors du panneau : Tab le ramène dedans.
    opener.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }))
    expect(panel.contains(document.activeElement)).toBe(true)

    w.unmount()
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })
})
