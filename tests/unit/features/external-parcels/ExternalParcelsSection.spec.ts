import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import type { ExternalParcel, ExternalParcelStatus } from '@/features/external-parcels/types'
import type { Trip } from '@/features/trajets/types/index'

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

vi.mock('@/features/trajets/services/configService', () => ({
  configService: () => ({ fetchContentCategories: async () => [] }),
}))

import NewExternalParcelPanel from '@/features/external-parcels/components/NewExternalParcelPanel.vue'
import ExternalParcelsSection from '@/features/external-parcels/components/ExternalParcelsSection.vue'

function trip(over: Partial<Trip> = {}): Trip {
  return {
    id: 't1', status: 'ACTIVE',
    departureCity: { placeId: '', label: 'Paris', lat: 0, lng: 0 },
    arrivalCity: { placeId: '', label: 'Dakar', lat: 0, lng: 0 },
    departureDate: '2099-12-20', departureTime: null, arrivalTime: null, arrivalDate: null,
    transportMode: 'PLANE',
    pickupPlace: { placeId: '', label: 'a', lat: 0, lng: 0 },
    dropoffPlace: { placeId: '', label: 'b', lat: 0, lng: 0 },
    availableWeightKg: 14, usedWeightKg: 26, volumeCapacityM3: null, availableVolumeM3: null, pricePerM3: null,
    capacityUnit: 'KG_EXACT', pricingMode: 'KG', negotiable: false, currency: 'EUR', pricePerKg: 8,
    acceptedCategories: [], refusedCategories: [], senderNote: null, cashAccepted: false,
    handoverDeadline: null, confirmedParcelCount: 0, pendingBidCount: 0, reservedRevenueEuros: 0,
    createdAt: '2026-12-01T00:00:00Z',
    externalParcelCount: 2, externalParcelKg: 18,
    ...over,
  } as Trip
}

function parcel(id: string, status: ExternalParcelStatus, over: Partial<ExternalParcel> = {}): ExternalParcel {
  return {
    id, announcementId: 't1', trackingNumber: `YD-${id}`, status, weightKg: 12.5,
    contentCategory: 'Vêtements', photoUrl: null, senderName: 'Awa Diop', senderPhone: '+221771234567',
    recipientName: 'Moussa Diop', recipientPhone: '+33612345678', createdAt: '2026-12-01T00:00:00',
    arrivedAt: null, deliveredAt: null, ...over,
  }
}

async function mountSection(t: Trip) {
  const w = mount(ExternalParcelsSection, {
    props: { trip: t },
    global: { stubs: { teleport: true } },
  })
  await flushPromises()
  return w
}

describe('ExternalParcelsSection', () => {
  beforeEach(() => vi.resetAllMocks())

  it('fonction éteinte : aucune section, aucun appel', async () => {
    const w = await mountSection(trip({ externalParcelCount: undefined, externalParcelKg: undefined }))
    expect(w.find('[data-test="external-parcels-section"]').exists()).toBe(false)
    expect(w.find('[data-test="btn-new-external-parcel"]').exists()).toBe(false)
    expect(svc.listForTrip).not.toHaveBeenCalled()
  })

  it('liste : une ligne par colis avec badge Hors Yadony, nature, poids, destinataire, numéro, statut', async () => {
    svc.listForTrip.mockResolvedValue([
      parcel('a', 'AT_DEPARTURE_STORE'),
      parcel('b', 'WITH_TRAVELER', { weightKg: 3, contentCategory: 'Chaussures' }),
      parcel('c', 'ARRIVED'),
      parcel('d', 'DELIVERED'),
      parcel('e', 'RETURNED'),
      parcel('f', 'CANCELLED'),
    ])
    const w = await mountSection(trip())
    expect(svc.listForTrip).toHaveBeenCalledWith('t1')
    const rows = w.findAll('[data-test^="external-row-"]')
    expect(rows).toHaveLength(6)
    const first = rows[0]!
    expect(first.find('[data-test="external-badge"]').text()).toBe('Hors Yadony')
    expect(first.text()).toContain('Vêtements')
    expect(first.text()).toContain('12,5 kg')
    expect(first.text()).toContain('Moussa Diop')
    expect(first.text()).toContain('YD-a')
    expect(first.text()).toContain('Au magasin')
    expect(rows[1]!.text()).toContain('3 kg')
    expect(rows[1]!.text()).toContain('Remis au voyageur')
    expect(rows[2]!.text()).toContain('Arrivé')
    expect(rows[3]!.text()).toContain('Livré')
    expect(rows[4]!.text()).toContain("Rendu à l'expéditeur")
    expect(rows[5]!.text()).toContain('Annulé')
  })

  it('aucun montant, prix, commission ni code de retrait', async () => {
    svc.listForTrip.mockResolvedValue([parcel('a', 'ARRIVED')])
    const w = await mountSection(trip())
    expect(w.text()).not.toMatch(/€|XOF|FCFA|commission|code de retrait|prix/i)
  })

  it('résumé : « 26 kg pris sur 40, dont 18 kg de colis hors Yadony »', async () => {
    svc.listForTrip.mockResolvedValue([parcel('a', 'WITH_TRAVELER')])
    const w = await mountSection(trip())
    expect(w.find('[data-test="external-summary"]').text()).toBe('26 kg pris sur 40, dont 18 kg de colis hors Yadony')
  })

  it('résumé absent sans kilos hors Yadony', async () => {
    svc.listForTrip.mockResolvedValue([])
    const w = await mountSection(trip({ externalParcelCount: 0, externalParcelKg: 0 }))
    expect(w.find('[data-test="external-summary"]').exists()).toBe(false)
    expect(w.text()).toContain('Aucun colis hors Yadony')
  })

  it('actions selon l\'état : livré si arrivé, rendu, annuler', async () => {
    svc.listForTrip.mockResolvedValue([
      parcel('a', 'AT_DEPARTURE_STORE'), parcel('c', 'ARRIVED'), parcel('d', 'DELIVERED'),
    ])
    const w = await mountSection(trip())
    expect(w.find('[data-test="ext-deliver-a"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-return-a"]').exists()).toBe(true)
    expect(w.find('[data-test="ext-cancel-a"]').exists()).toBe(true)
    expect(w.find('[data-test="ext-deliver-c"]').exists()).toBe(true)
    expect(w.find('[data-test="ext-return-c"]').exists()).toBe(true)
    expect(w.find('[data-test="ext-cancel-c"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-deliver-d"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-return-d"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-cancel-d"]').exists()).toBe(false)
  })

  it('annuler : pas d\'annulation sur un trajet en cours', async () => {
    svc.listForTrip.mockResolvedValue([parcel('b', 'WITH_TRAVELER')])
    const w = await mountSection(trip({ status: 'IN_PROGRESS' }))
    expect(w.find('[data-test="ext-cancel-b"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-return-b"]').exists()).toBe(true)
  })

  it('« J\'ai livré » agit sans confirmation, puis le parent relit le trajet', async () => {
    svc.listForTrip.mockResolvedValue([parcel('c', 'ARRIVED')])
    svc.transition.mockResolvedValue(parcel('c', 'DELIVERED'))
    const w = await mountSection(trip())
    await w.get('[data-test="ext-deliver-c"]').trigger('click')
    await flushPromises()
    expect(svc.transition).toHaveBeenCalledWith('c', 'deliver')
    expect(w.get('[data-test="external-row-c"]').text()).toContain('Livré')
    expect(w.emitted('changed')).toHaveLength(1)
  })

  it('« Rendu » et « Annuler » demandent confirmation', async () => {
    svc.listForTrip.mockResolvedValue([parcel('a', 'WITH_TRAVELER')])
    svc.transition.mockResolvedValue(parcel('a', 'RETURNED'))
    const w = await mountSection(trip())
    await w.get('[data-test="ext-return-a"]').trigger('click')
    expect(svc.transition).not.toHaveBeenCalled()
    expect(w.get('[data-test="external-confirm"]').text()).toContain("Rendre ce colis à l'expéditeur")
    expect(w.get('[role="dialog"]').attributes('aria-labelledby')).toBeTruthy()
    await w.get('[data-test="external-confirm-cancel"]').trigger('click')
    expect(w.find('[data-test="external-confirm"]').exists()).toBe(false)
    expect(svc.transition).not.toHaveBeenCalled()

    await w.get('[data-test="ext-return-a"]').trigger('click')
    await w.get('[data-test="external-confirm-ok"]').trigger('click')
    await flushPromises()
    expect(svc.transition).toHaveBeenCalledWith('a', 'return')
    expect(w.find('[data-test="external-confirm"]').exists()).toBe(false)
  })

  it('annuler : confirmation puis appel cancel', async () => {
    svc.listForTrip.mockResolvedValue([parcel('a', 'WITH_TRAVELER')])
    svc.transition.mockResolvedValue(parcel('a', 'CANCELLED'))
    const w = await mountSection(trip())
    await w.get('[data-test="ext-cancel-a"]').trigger('click')
    expect(w.get('[data-test="external-confirm"]').text()).toContain('Annuler ce colis')
    await w.get('[data-test="external-confirm-ok"]').trigger('click')
    await flushPromises()
    expect(svc.transition).toHaveBeenCalledWith('a', 'cancel')
  })

  it('409 : message « Ce colis a déjà changé. » et liste relue', async () => {
    svc.listForTrip
      .mockResolvedValueOnce([parcel('c', 'ARRIVED')])
      .mockResolvedValueOnce([parcel('c', 'DELIVERED')])
    svc.transition.mockRejectedValue({ status: 409, data: { code: 'external-parcel-invalid-transition' } })
    const w = await mountSection(trip())
    await w.get('[data-test="ext-deliver-c"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="external-error"]').text()).toBe('Ce colis a déjà changé.')
    expect(w.get('[data-test="external-row-c"]').text()).toContain('Livré')
    // Les kilos du trajet ont pu bouger : le parent relit aussi le trajet.
    expect(w.emitted('changed')).toHaveLength(1)
  })

  it('409 avec un détail du back : ce détail est affiché', async () => {
    svc.listForTrip.mockResolvedValue([parcel('c', 'ARRIVED')])
    svc.transition.mockRejectedValue({ status: 409, data: { code: 'external-parcel-invalid-transition', detail: 'Ce colis est déjà livré.' } })
    const w = await mountSection(trip())
    await w.get('[data-test="ext-deliver-c"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="external-error"]').text()).toBe('Ce colis est déjà livré.')
  })

  it('une action en échec ne prévient pas le parent', async () => {
    svc.listForTrip.mockResolvedValue([parcel('c', 'ARRIVED')])
    svc.transition.mockRejectedValue({ status: 500 })
    const w = await mountSection(trip())
    await w.get('[data-test="ext-deliver-c"]').trigger('click')
    await flushPromises()
    expect(w.emitted('changed')).toBeUndefined()
  })

  it('« Annuler » disparaît quand le jour de départ est passé', async () => {
    svc.listForTrip.mockResolvedValue([parcel('b', 'WITH_TRAVELER')])
    const w = await mountSection(trip({ departureDate: '2020-01-01' }))
    expect(w.find('[data-test="ext-cancel-b"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-return-b"]').exists()).toBe(true)
  })

  it('données effacées : libellé de repli, jamais « Pour  · »', async () => {
    svc.listForTrip.mockResolvedValue([parcel('z', 'WITH_TRAVELER', { recipientName: null, senderName: null, recipientPhone: null, senderPhone: null })])
    const w = await mountSection(trip())
    const text = w.get('[data-test="external-row-z"]').text()
    expect(text).toContain('Destinataire effacé')
    expect(text).not.toMatch(/Pour\s+·/)
    expect(text).not.toContain('null')
  })

  it('le panneau reçoit les pays du trajet : Paris vers Dakar, destinataire en +221', async () => {
    svc.listForTrip.mockResolvedValue([])
    const w = await mountSection(trip({ departureCountryCode: 'FR', arrivalCountryCode: 'SN' }))
    await w.get('[data-test="btn-new-external-parcel"]').trigger('click')
    const sender = w.get('[data-test="ext-field-sender-phone"]').get('button[aria-haspopup="listbox"]')
    const recipient = w.get('[data-test="ext-field-recipient-phone"]').get('button[aria-haspopup="listbox"]')
    expect(sender.text()).toContain('+33')
    expect(recipient.text()).toContain('+221')
  })

  it('404 : la section est masquée sans erreur', async () => {
    svc.listForTrip.mockRejectedValue({ status: 404, data: { code: 'feature-disabled' } })
    const w = await mountSection(trip())
    expect(w.find('[data-test="external-parcels-section"]').exists()).toBe(false)
    expect(w.find('[data-test="external-error"]').exists()).toBe(false)
  })

  it('erreur de chargement : message et bouton Réessayer', async () => {
    svc.listForTrip.mockRejectedValueOnce({ status: 500 }).mockResolvedValueOnce([parcel('a', 'WITH_TRAVELER')])
    const w = await mountSection(trip())
    expect(w.get('[data-test="external-load-error"]').text()).toContain('Impossible de charger')
    await w.get('[data-test="external-retry"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="external-load-error"]').exists()).toBe(false)
    expect(w.find('[data-test="external-row-a"]').exists()).toBe(true)
  })

  it('« Nouveau colis » seulement si le trajet peut en recevoir', async () => {
    svc.listForTrip.mockResolvedValue([])
    expect((await mountSection(trip())).find('[data-test="btn-new-external-parcel"]').exists()).toBe(true)
    expect((await mountSection(trip({ status: 'COMPLETED' }))).find('[data-test="btn-new-external-parcel"]').exists()).toBe(false)
  })

  it('« Nouveau colis » ouvre le panneau ; le colis créé arrive en tête et le parent est prévenu', async () => {
    svc.listForTrip.mockResolvedValue([parcel('a', 'WITH_TRAVELER')])
    const w = await mountSection(trip())
    expect(w.find('[data-test="ext-panel"]').exists()).toBe(false)
    await w.get('[data-test="btn-new-external-parcel"]').trigger('click')
    expect(w.find('[data-test="ext-panel"]').exists()).toBe(true)
    w.findComponent(NewExternalParcelPanel).vm.$emit('created', parcel('n', 'WITH_TRAVELER'))
    await flushPromises()
    expect(w.find('[data-test="ext-panel"]').exists()).toBe(false)
    const rows = w.findAll('[data-test^="external-row-"]')
    expect(rows.map((r) => r.attributes('data-test'))).toEqual(['external-row-n', 'external-row-a'])
    expect(w.find('[data-test="share-dialog"]').exists()).toBe(true)
    expect(w.text()).toContain("Prévenir l'expéditeur")
    expect(w.emitted('changed')).toHaveLength(1)
  })

  it('le panneau se ferme sans rien créer', async () => {
    svc.listForTrip.mockResolvedValue([])
    const w = await mountSection(trip())
    await w.get('[data-test="btn-new-external-parcel"]').trigger('click')
    w.findComponent(NewExternalParcelPanel).vm.$emit('close')
    await flushPromises()
    expect(w.find('[data-test="ext-panel"]').exists()).toBe(false)
    expect(w.emitted('changed')).toBeUndefined()
  })

  it('« Prévenir » (colis arrivé) ouvre le partage au destinataire, « Partager » à l\'expéditeur', async () => {
    svc.listForTrip.mockResolvedValue([parcel('c', 'ARRIVED'), parcel('a', 'WITH_TRAVELER'), parcel('d', 'DELIVERED')])
    svc.share.mockResolvedValue({
      trackingUrl: 'https://yadony.com/c/x', appUrl: 'u', senderMessage: 'm1', recipientArrivalMessage: 'm2',
      senderPhone: '+33612345678', recipientPhone: '+221771234567',
    })
    const w = await mountSection(trip())
    expect(w.find('[data-test="ext-notify-a"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-share-c"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-notify-d"]').exists()).toBe(false)
    expect(w.find('[data-test="ext-share-d"]').exists()).toBe(false)
    await w.get('[data-test="ext-notify-c"]').trigger('click')
    await flushPromises()
    expect(svc.share).toHaveBeenCalledWith('c')
    expect(w.text()).toContain('Prévenir le destinataire')
    await w.get('[data-test="share-close"]').trigger('click')
    expect(w.find('[data-test="share-dialog"]').exists()).toBe(false)
    await w.get('[data-test="ext-share-a"]').trigger('click')
    await flushPromises()
    expect(w.text()).toContain("Prévenir l'expéditeur")
  })
})
