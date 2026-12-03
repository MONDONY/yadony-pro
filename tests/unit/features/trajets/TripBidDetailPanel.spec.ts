import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TripBidDetailPanel from '@/features/trajets/components/TripBidDetailPanel.vue'
import type { TripBid } from '@/features/trajets/types/index'

function bid(over: Partial<TripBid> = {}): TripBid {
  return {
    id: 'b1',
    senderId: 's1',
    senderName: 'abou DIAKITE',
    senderInitials: 'AD',
    senderTotalShipments: 3,
    weightKg: 8,
    currency: 'EUR',
    contentDescription: 'tee short',
    status: 'ACCEPTED',
    paymentAmountEuros: 64,
    earningsEuros: 56.32,
    paymentMethod: 'STRIPE',
    createdAt: '2026-07-01T10:00:00',
    ...over,
  }
}

// Le composant téléporte dans <body> ; on stub le teleport pour rendre inline
// et pouvoir interroger le contenu via wrapper.find.
function mountPanel(b: TripBid | null) {
  return mount(TripBidDetailPanel, {
    props: { bid: b },
    global: { stubs: { teleport: true } },
  })
}

describe('TripBidDetailPanel', () => {
  it('ne rend rien quand bid est null', () => {
    const wrapper = mountPanel(null)
    expect(wrapper.find('[data-test="trip-bid-detail"]').exists()).toBe(false)
  })

  it('ACCEPTED : montre confirmer présence, refuser, annuler', () => {
    const wrapper = mountPanel(bid({ status: 'ACCEPTED' }))
    expect(wrapper.find('[data-test="detail-confirm-presence"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="detail-refuse-parcel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="detail-cancel"]').exists()).toBe(true)
  })

  it('ARRIVED : affiche « Arrivé » et propose de confirmer la livraison', () => {
    const wrapper = mountPanel(bid({ status: 'ARRIVED' }))
    expect(wrapper.text()).toContain('Arrivé')
    expect(wrapper.find('[data-test="detail-request-delivery"]').exists()).toBe(true)
  })

  it('émet confirm-presence au clic', async () => {
    const wrapper = mountPanel(bid({ status: 'ACCEPTED' }))
    await wrapper.find('[data-test="detail-confirm-presence"]').trigger('click')
    expect(wrapper.emitted('confirm-presence')?.[0]).toEqual(['b1'])
  })

  it('refuser : révèle le champ raison puis émet refuse-parcel avec la raison (photo nulle)', async () => {
    const wrapper = mountPanel(bid({ status: 'ACCEPTED' }))
    await wrapper.find('[data-test="detail-refuse-parcel"]').trigger('click')
    const input = wrapper.find('[data-test="refuse-reason-input"]')
    expect(input.exists()).toBe(true)
    await input.setValue('contenu non conforme')
    await wrapper.find('[data-test="refuse-submit"]').trigger('click')
    expect(wrapper.emitted('refuse-parcel')?.[0]).toEqual(['b1', 'contenu non conforme', null])
  })

  it('refuser : propose un champ photo optionnel et émet le fichier choisi', async () => {
    const wrapper = mountPanel(bid({ status: 'ACCEPTED' }))
    await wrapper.find('[data-test="detail-refuse-parcel"]').trigger('click')
    const photoInput = wrapper.find('[data-test="refuse-photo-input"]')
    expect(photoInput.exists()).toBe(true)
    const file = new File(['x'], 'preuve.jpg', { type: 'image/jpeg' })
    Object.defineProperty(photoInput.element, 'files', { value: [file] })
    await photoInput.trigger('change')
    await wrapper.find('[data-test="refuse-reason-input"]').setValue('colis endommagé')
    await wrapper.find('[data-test="refuse-submit"]').trigger('click')
    expect(wrapper.emitted('refuse-parcel')?.[0]).toEqual(['b1', 'colis endommagé', file])
  })

  it('PAYMENT_ESCROWED : montre accepter et refuser', () => {
    const wrapper = mountPanel(bid({ status: 'PAYMENT_ESCROWED' }))
    expect(wrapper.find('[data-test="detail-accept"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="detail-reject"]').exists()).toBe(true)
  })

  it('NEGOTIATING : affiche la proposition et permet accepter/refuser', async () => {
    const wrapper = mountPanel(bid({
      status: 'NEGOTIATING',
      paymentAmountEuros: 44,
      negotiationProposedGrossEuros: 44,
      negotiationCurrency: 'EUR',
      negotiationRound: 2,
      negotiationMyTurn: true,
      negotiationCanCounter: true,
    }))
    expect(wrapper.text()).toContain('Proposition expéditeur')
    expect(wrapper.text().replace(/[\s  ]/g, '')).toContain('44,00€')
    expect(wrapper.find('[data-test="detail-open-counter-negotiation"]').exists()).toBe(true)

    await wrapper.find('[data-test="detail-accept-negotiation"]').trigger('click')
    await wrapper.find('[data-test="detail-reject-negotiation"]').trigger('click')

    expect(wrapper.emitted('accept-negotiation')?.[0]).toEqual(['b1'])
    expect(wrapper.emitted('reject-negotiation')?.[0]).toEqual(['b1'])
  })

  it('NEGOTIATING : envoie une contre-proposition avec message optionnel', async () => {
    const wrapper = mountPanel(bid({
      status: 'NEGOTIATING',
      paymentAmountEuros: 44,
      negotiationProposedGrossEuros: 44,
      negotiationMyTurn: true,
      negotiationCanCounter: true,
    }))
    await wrapper.find('[data-test="detail-open-counter-negotiation"]').trigger('click')
    await wrapper.find('[data-test="counter-negotiation-amount"]').setValue(48.5)
    await wrapper.find('[data-test="counter-negotiation-body"]').setValue('Possible à ce montant')
    await wrapper.find('[data-test="counter-negotiation-submit"]').trigger('click')
    expect(wrapper.emitted('counter-negotiation')?.[0]).toEqual(['b1', 48.5, 'Possible à ce montant'])
  })

  it("NEGOTIATING : affiche l'attente quand ce n'est pas au voyageur de répondre", () => {
    const wrapper = mountPanel(bid({
      status: 'NEGOTIATING',
      paymentAmountEuros: 44,
      negotiationMyTurn: false,
      negotiationCanCounter: true,
    }))
    expect(wrapper.text()).toContain("En attente de la réponse de l'expéditeur.")
    expect(wrapper.find('[data-test="detail-accept-negotiation"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="detail-open-counter-negotiation"]').exists()).toBe(false)
  })

  it('ACCEPTED : « Expéditeur absent » demande confirmation puis émet report-noshow', async () => {
    const wrapper = mountPanel(bid({ status: 'ACCEPTED' }))
    await wrapper.find('[data-test="detail-report-noshow"]').trigger('click')
    expect(wrapper.emitted('report-noshow')).toBeUndefined() // pas encore : confirmation d'abord
    await wrapper.find('[data-test="noshow-submit"]').trigger('click')
    expect(wrapper.emitted('report-noshow')?.[0]).toEqual(['b1'])
  })

  it('IN_TRANSIT : « Annuler après remise » demande confirmation puis émet cancel-after-handover', async () => {
    const wrapper = mountPanel(bid({ status: 'IN_TRANSIT' }))
    await wrapper.find('[data-test="detail-cancel-after-handover"]').trigger('click')
    expect(wrapper.emitted('cancel-after-handover')).toBeUndefined()
    await wrapper.find('[data-test="cancel-after-handover-submit"]').trigger('click')
    expect(wrapper.emitted('cancel-after-handover')?.[0]).toEqual(['b1'])
  })

  it('CANCELLED : saisie du code de retour à 6 chiffres puis émet confirm-return', async () => {
    const wrapper = mountPanel(bid({ status: 'CANCELLED' }))
    await wrapper.find('[data-test="detail-confirm-return"]').trigger('click')
    const input = wrapper.find('[data-test="return-code-input"]')
    expect(input.exists()).toBe(true)
    await input.setValue('123456')
    await wrapper.find('[data-test="return-submit"]').trigger('click')
    expect(wrapper.emitted('confirm-return')?.[0]).toEqual(['b1', '123456'])
  })

  it('CANCELLED : le bouton retour est désactivé tant que le code n’a pas 6 chiffres', async () => {
    const wrapper = mountPanel(bid({ status: 'CANCELLED' }))
    await wrapper.find('[data-test="detail-confirm-return"]').trigger('click')
    await wrapper.find('[data-test="return-code-input"]').setValue('123')
    expect(wrapper.find('[data-test="return-submit"]').attributes('disabled')).toBeDefined()
  })

  it('IN_TRANSIT : émet request-delivery', async () => {
    const wrapper = mountPanel(bid({ status: 'IN_TRANSIT' }))
    await wrapper.find('[data-test="detail-request-delivery"]').trigger('click')
    expect(wrapper.emitted('request-delivery')).toBeTruthy()
  })

  it('émet close', async () => {
    const wrapper = mountPanel(bid())
    await wrapper.find('[data-test="detail-close"]').trigger('click')
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('destinataire confirmé : affiche son nom et ouvre la conversation', async () => {
    const wrapper = mountPanel(bid({ recipientName: 'Moussa', recipientAppStatus: 'CONFIRMED' }))
    expect(wrapper.find('[data-test="detail-recipient"]').text()).toContain('Moussa')
    await wrapper.find('[data-test="detail-recipient-chat"]').trigger('click')
    expect(wrapper.emitted('open-recipient-chat')?.[0]).toEqual(['b1'])
  })

  it('sans destinataire confirmé : pas de bouton d\'écriture', () => {
    expect(mountPanel(bid()).find('[data-test="detail-recipient"]').exists()).toBe(false)
    expect(mountPanel(bid({ recipientAppStatus: 'PENDING' })).find('[data-test="detail-recipient"]').exists()).toBe(false)
  })

  it('prévient quand l\'expéditeur n\'a pas encore tranché après un report', () => {
    const wrapper = mountPanel(bid({ rescheduleDecisionPending: true }))
    expect(wrapper.find('[data-test="detail-reschedule-pending"]').text()).toContain('garder ce colis')
    expect(mountPanel(bid()).find('[data-test="detail-reschedule-pending"]').exists()).toBe(false)
  })
})
