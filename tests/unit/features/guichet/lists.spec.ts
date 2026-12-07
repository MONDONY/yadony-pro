import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const svc = { deliverWithCode: vi.fn(), notifyLink: vi.fn() }
vi.mock('@/features/guichet/services/guichetService', () => ({ guichetService: () => svc }))
const shareSvc = { share: vi.fn(), listForTrip: vi.fn(), uploadPhoto: vi.fn(), create: vi.fn(), transition: vi.fn() }
vi.mock('@/features/external-parcels/services/externalParcelsService', async (orig) => ({
  ...(await orig<typeof import('@/features/external-parcels/services/externalParcelsService')>()),
  externalParcelsService: () => shareSvc,
}))
vi.mock('@/features/trajets/services/configService', () => ({
  configService: () => ({ fetchContentCategories: vi.fn().mockResolvedValue([]) }),
}))

import ReceptionList from '@/features/guichet/components/ReceptionList.vue'
import RemiseTrips from '@/features/guichet/components/RemiseTrips.vue'
import DeliveryList from '@/features/guichet/components/DeliveryList.vue'
import NotifyButton from '@/features/guichet/components/NotifyButton.vue'
import NewParcelFlow from '@/features/guichet/components/NewParcelFlow.vue'
import DeliveryCodeDialog from '@/features/guichet/components/DeliveryCodeDialog.vue'
import { departureTrips, groupByTrip } from '@/features/guichet/lib/trips'
import type { GuichetParcel } from '@/features/guichet/types'

function row(over: Partial<GuichetParcel> = {}): GuichetParcel {
  return {
    bidId: 'b1', externalParcelId: null, kind: 'APP', trackingNumber: 'DON-1', content: 'Vêtements', weightKg: 5,
    senderShortName: 'Awa D.', recipientShortName: 'Moussa K.', status: 'HANDED_OVER', departureDate: '2026-12-10',
    routeLabel: 'Lyon → Dakar', canNotifyRecipient: false, side: 'DEPARTURE', announcementId: 'a1', tripParcelCount: null,
    ...over,
  }
}
const ext = (over: Partial<GuichetParcel> = {}) =>
  row({ kind: 'EXTERNAL', bidId: null, externalParcelId: 'e1', trackingNumber: 'YD-EXT-1', status: 'AT_DEPARTURE_STORE', ...over })

beforeEach(() => {
  Object.values(svc).forEach(f => f.mockReset())
  Object.values(shareSvc).forEach(f => f.mockReset())
})

describe('trips', () => {
  it('groupByTrip : regroupe par trajet, compte = max(tripParcelCount, lignes), trié par date', () => {
    const groups = groupByTrip([
      row({ bidId: '1', announcementId: 'late', departureDate: '2026-12-20', tripParcelCount: 14 }),
      row({ bidId: '2', announcementId: 'soon', departureDate: '2026-12-10', tripParcelCount: null }),
      row({ bidId: '3', announcementId: 'soon', departureDate: '2026-12-10', tripParcelCount: null }),
      row({ bidId: '4', announcementId: null }),
    ])
    expect(groups.map(g => [g.announcementId, g.count, g.rows.length])).toEqual([['soon', 2, 2], ['late', 14, 1]])
  })

  it('départage deux trajets de même date par le libellé', () => {
    const groups = groupByTrip([
      row({ bidId: '1', announcementId: 'b', routeLabel: 'Z' }),
      row({ bidId: '2', announcementId: 'a', routeLabel: 'A' }),
      row({ bidId: '3', announcementId: 'c', routeLabel: null, departureDate: null }),
    ])
    expect(groups.map(g => g.announcementId)).toEqual(['c', 'a', 'b'])
  })

  it('departureTrips : trajets du côté départ seulement, sans doublon', () => {
    const trips = departureTrips([
      row({ announcementId: 'a1' }), row({ announcementId: 'a1' }),
      row({ announcementId: 'a2', side: 'ARRIVAL' }), row({ announcementId: null }),
      row({ announcementId: 'a3', departureDate: '2026-12-01' }),
    ])
    expect(trips.map(t => t.announcementId)).toEqual(['a3', 'a1'])
  })
})

describe('ReceptionList', () => {
  const props = { rows: [] as GuichetParcel[], loading: false, error: null as string | null }

  it('liste des deux types avec badge', () => {
    const w = mount(ReceptionList, { props: { ...props, rows: [row({ status: 'ACCEPTED' }), ext({ bidId: null })] } })
    const rows = w.findAll('[data-test="reception-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('App')
    expect(rows[0]!.text()).toContain('Accepté')
    expect(rows[1]!.text()).toContain('Hors Yadony')
    expect(rows[0]!.text()).toContain('Lyon → Dakar')
  })

  it('états : vide, chargement, erreur avec « Réessayer »', async () => {
    expect(mount(ReceptionList, { props }).text()).toContain('Aucun colis à recevoir')
    expect(mount(ReceptionList, { props: { ...props, loading: true } }).find('[data-test="list-loading"]').exists()).toBe(true)
    const w = mount(ReceptionList, { props: { ...props, error: 'Panne' } })
    expect(w.get('[data-test="list-error"]').text()).toContain('Panne')
    await w.get('[data-test="list-retry"]').trigger('click')
    expect(w.emitted('retry')).toHaveLength(1)
  })

  it('une ligne sans date ni expéditeur', () => {
    const w = mount(ReceptionList, { props: { ...props, rows: [row({ senderShortName: null, routeLabel: null, departureDate: null })] } })
    expect(w.get('[data-test="reception-row"]').text()).toContain('-')
  })
})

describe('RemiseTrips', () => {
  const props = { rows: [] as GuichetParcel[], loading: false, error: null as string | null }

  it('une carte par trajet, « Remettre les 14 colis », confirmation puis lot', async () => {
    const rows = [row({ bidId: '1', tripParcelCount: 14 }), row({ bidId: '2', tripParcelCount: 14 })]
    const w = mount(RemiseTrips, { props: { ...props, rows }, attachTo: document.body })
    expect(w.get('[data-test="trip-route"]').text()).toBe('Lyon → Dakar')
    expect(w.get('[data-test="trip-date"]').text()).toBe('10/12/2026')
    expect(w.get('[data-test="trip-batch"]').text()).toBe('Remettre les 14 colis')
    await w.get('[data-test="trip-batch"]').trigger('click')
    expect(document.body.querySelector('[data-test="external-confirm"]')).not.toBeNull()
    expect(w.emitted('batch')).toBeUndefined()
    ;(document.body.querySelector('[data-test="external-confirm-ok"]') as HTMLElement).click()
    await flushPromises()
    const [group] = w.emitted('batch')![0] as [{ announcementId: string; count: number }]
    expect(group).toMatchObject({ announcementId: 'a1', count: 14 })
    w.unmount()
  })

  it('confirmation annulée : aucun lot', async () => {
    const w = mount(RemiseTrips, { props: { ...props, rows: [row()] }, attachTo: document.body })
    await w.get('[data-test="trip-batch"]').trigger('click')
    ;(document.body.querySelector('[data-test="external-confirm-cancel"]') as HTMLElement).click()
    await flushPromises()
    expect(w.emitted('batch')).toBeUndefined()
    expect(document.body.querySelector('[data-test="external-confirm"]')).toBeNull()
    w.unmount()
  })

  it('remise un par un', async () => {
    const r = row()
    const w = mount(RemiseTrips, { props: { ...props, rows: [r, ext()] } })
    const buttons = w.findAll('[data-test="row-hand-over"]')
    expect(buttons).toHaveLength(2)
    await buttons[0]!.trigger('click')
    expect(w.emitted('hand-over')![0]).toEqual([r])
    expect(w.findAll('[data-test="remise-row"]')[1]!.text()).toContain('Hors Yadony')
  })

  it('trajet sans libellé : « Trajet » ; vide et erreur', async () => {
    expect(mount(RemiseTrips, { props: { ...props, rows: [row({ routeLabel: null })] } }).get('[data-test="trip-route"]').text()).toBe('Trajet')
    expect(mount(RemiseTrips, { props }).text()).toContain('Aucun colis à remettre')
    const w = mount(RemiseTrips, { props: { ...props, error: 'Panne' } })
    await w.get('[data-test="list-retry"]').trigger('click')
    expect(w.emitted('retry')).toHaveLength(1)
  })

  it('chargement en cours', () => {
    expect(mount(RemiseTrips, { props: { ...props, loading: true } }).find('[data-test="list-loading"]').exists()).toBe(true)
  })
})

describe('DeliveryList', () => {
  const base = { storeId: 's1', rows: [] as GuichetParcel[], loading: false, error: null as string | null }
  const yadony = row({ status: 'ARRIVED', side: 'ARRIVAL' })
  const hors = ext({ status: 'ARRIVED', side: 'ARRIVAL' })

  it('« À livrer aujourd’hui » : code pour Yadony, « Colis livré » pour hors Yadony', () => {
    const w = mount(DeliveryList, { props: { ...base, rows: [yadony, hors] } })
    expect(w.text()).toContain('À livrer aujourd\'hui')
    const rows = w.findAll('[data-test="delivery-row"]')
    expect(rows[0]!.find('[data-test="row-code"]').text()).toBe('Saisir le code')
    expect(rows[0]!.find('[data-test="row-deliver"]').exists()).toBe(false)
    expect(rows[1]!.find('[data-test="row-deliver"]').text()).toBe('Colis livré')
    expect(rows[1]!.find('[data-test="row-code"]').exists()).toBe(false)
    expect(rows[0]!.text()).toContain('Pour Moussa K.')
  })

  it('code valide dans le dialogue : livré remonte, dialogue fermé', async () => {
    svc.deliverWithCode.mockResolvedValue(undefined)
    const w = mount(DeliveryList, { props: { ...base, rows: [yadony] }, attachTo: document.body })
    await w.get('[data-test="row-code"]').trigger('click')
    const input = document.body.querySelector('[data-test="code-input"]') as HTMLInputElement
    input.value = '123456'
    input.dispatchEvent(new Event('input'))
    ;(document.body.querySelector('[data-test="code-form"]') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(svc.deliverWithCode).toHaveBeenCalledWith('b1', '123456', undefined)
    expect(w.emitted('delivered')![0]).toEqual([yadony])
    expect(document.body.querySelector('[data-test="code-dialog"]')).toBeNull()
    w.unmount()
  })

  it('code faux trois fois : message du back puis plus de saisie, dialogue fermable', async () => {
    svc.deliverWithCode
      .mockRejectedValueOnce({ status: 422, data: { code: 'code-incorrect', detail: 'Code incorrect, 2 tentatives restantes' } })
      .mockRejectedValueOnce({ status: 422, data: { code: 'code-incorrect', detail: 'Code incorrect, 1 tentative restante' } })
      .mockRejectedValueOnce({ status: 422, data: { code: 'code-blocked', detail: 'Code bloqué : demandez-en un nouveau à l’expéditeur' } })
    const w = mount(DeliveryList, { props: { ...base, rows: [yadony] }, attachTo: document.body })
    await w.get('[data-test="row-code"]').trigger('click')
    for (const code of ['111111', '222222', '333333']) {
      const input = document.body.querySelector('[data-test="code-input"]') as HTMLInputElement
      input.value = code
      input.dispatchEvent(new Event('input'))
      ;(document.body.querySelector('[data-test="code-form"]') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }))
      await flushPromises()
    }
    expect(document.body.querySelector('[data-test="code-message"]')!.textContent).toBe('Code bloqué : demandez-en un nouveau à l’expéditeur')
    expect((document.body.querySelector('[data-test="code-input"]') as HTMLInputElement).disabled).toBe(true)
    expect(w.emitted('delivered')).toBeUndefined()
    ;(document.body.querySelector('[data-test="code-dialog-close"]') as HTMLElement).click()
    await flushPromises()
    expect(document.body.querySelector('[data-test="code-dialog"]')).toBeNull()
    w.unmount()
  })

  it('« Colis livré » demande une confirmation, sans code', async () => {
    const w = mount(DeliveryList, { props: { ...base, rows: [hors] }, attachTo: document.body })
    await w.get('[data-test="row-deliver"]').trigger('click')
    expect(w.emitted('deliver')).toBeUndefined()
    expect(document.body.querySelector('[data-test="code-input"]')).toBeNull()
    ;(document.body.querySelector('[data-test="external-confirm-ok"]') as HTMLElement).click()
    await flushPromises()
    expect(w.emitted('deliver')![0]).toEqual([hors])
    w.unmount()
  })

  it('« Colis livré » annulé', async () => {
    const w = mount(DeliveryList, { props: { ...base, rows: [hors] }, attachTo: document.body })
    await w.get('[data-test="row-deliver"]').trigger('click')
    ;(document.body.querySelector('[data-test="external-confirm-cancel"]') as HTMLElement).click()
    await flushPromises()
    expect(w.emitted('deliver')).toBeUndefined()
    w.unmount()
  })

  it('« Prévenir » seulement quand le destinataire peut l’être', () => {
    const w = mount(DeliveryList, { props: { ...base, rows: [{ ...yadony, canNotifyRecipient: true }, hors] } })
    expect(w.findAll('[data-test="notify-btn"]')).toHaveLength(1)
  })

  it('vide, erreur', async () => {
    expect(mount(DeliveryList, { props: base }).text()).toContain('Aucun colis à livrer')
    const w = mount(DeliveryList, { props: { ...base, error: 'Panne' } })
    await w.get('[data-test="list-retry"]').trigger('click')
    expect(w.emitted('retry')).toHaveLength(1)
  })
})

describe('DeliveryCodeDialog', () => {
  it('Échap ferme', async () => {
    const w = mount(DeliveryCodeDialog, { props: { parcel: row() }, attachTo: document.body })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })

  it('fond cliquable', async () => {
    const w = mount(DeliveryCodeDialog, { props: { parcel: row({ bidId: null }) }, attachTo: document.body })
    ;(document.body.querySelector('[data-test="code-dialog"] > div') as HTMLElement).click()
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })
})

describe('NotifyButton', () => {
  let open: ReturnType<typeof vi.fn>
  let tab: { location: { href: string }; close: ReturnType<typeof vi.fn>; opener: unknown }
  beforeEach(() => {
    tab = { location: { href: '' }, close: vi.fn(), opener: 'x' }
    open = vi.fn().mockReturnValue(tab)
    vi.stubGlobal('open', open)
  })

  it('colis Yadony : l’onglet s’ouvre au clic, avant l’appel, puis reçoit le lien WhatsApp du back', async () => {
    let release!: (v: string) => void
    svc.notifyLink.mockReturnValue(new Promise<string>((r) => { release = r }))
    const w = mount(NotifyButton, { props: { storeId: 's1', parcel: row({ canNotifyRecipient: true }) } })
    await w.get('[data-test="notify-btn"]').trigger('click')
    // Onglet déjà ouvert, lien pas encore connu : Safari et Firefox ne le bloquent pas.
    expect(open).toHaveBeenCalledWith('', '_blank')
    expect(tab.opener).toBeNull()
    expect(tab.location.href).toBe('')
    release('https://wa.me/221771234567?text=x')
    await flushPromises()
    expect(svc.notifyLink).toHaveBeenCalledWith('s1', 'b1')
    expect(tab.location.href).toBe('https://wa.me/221771234567?text=x')
  })

  it('colis Yadony : erreur du lien, onglet refermé, message', async () => {
    svc.notifyLink.mockRejectedValue({ status: 422, data: { code: 'recipient-not-notifiable' } })
    const w = mount(NotifyButton, { props: { storeId: 's1', parcel: row() } })
    await w.get('[data-test="notify-btn"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="notify-error"]').text()).toBe('Impossible de préparer le message. Réessayez.')
    expect(tab.close).toHaveBeenCalled()
  })

  it('onglet bloqué (open rend null) : le lien s’ouvre quand même', async () => {
    open.mockReturnValue(null)
    svc.notifyLink.mockResolvedValue('https://wa.me/1')
    const w = mount(NotifyButton, { props: { storeId: 's1', parcel: row() } })
    await w.get('[data-test="notify-btn"]').trigger('click')
    await flushPromises()
    expect(open).toHaveBeenLastCalledWith('https://wa.me/1', '_blank', 'noopener,noreferrer')
  })

  it('colis hors Yadony : dialogue de partage (WhatsApp, copie du lien), `share` demandé, aucun onglet vide', async () => {
    shareSvc.share.mockResolvedValue({
      trackingUrl: 'https://yadony.com/c/abc', appUrl: '', senderMessage: 'Bonjour exp',
      recipientArrivalMessage: 'Bonjour, votre colis est arrivé.', senderPhone: null, recipientPhone: '+221771234567',
    })
    const w = mount(NotifyButton, { props: { storeId: 's1', parcel: ext({ status: 'ARRIVED', side: 'ARRIVAL' }) }, attachTo: document.body })
    await w.get('[data-test="notify-btn"]').trigger('click')
    await flushPromises()
    expect(svc.notifyLink).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(shareSvc.share).toHaveBeenCalledWith('e1')
    expect(document.body.querySelector('[data-test="share-whatsapp"]')).not.toBeNull()
    expect(document.body.querySelector('[data-test="share-message"]')!.textContent).toContain('votre colis est arrivé')
    ;(document.body.querySelector('[data-test="share-close"]') as HTMLElement).click()
    await flushPromises()
    expect(document.body.querySelector('[data-test="share-dialog"]')).toBeNull()
    w.unmount()
  })

  it('un seul appel pendant le chargement', async () => {
    let resolve!: (v: string) => void
    svc.notifyLink.mockReturnValue(new Promise<string>((r) => { resolve = r }))
    const w = mount(NotifyButton, { props: { storeId: 's1', parcel: row() } })
    await w.get('[data-test="notify-btn"]').trigger('click')
    await w.get('[data-test="notify-btn"]').trigger('click')
    expect(svc.notifyLink).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledTimes(1)
    resolve('https://wa.me/1')
    await flushPromises()
  })
})

describe('NewParcelFlow', () => {
  const trips = [{ announcementId: 'a1', routeLabel: 'Lyon → Dakar', departureDate: '2026-12-10' }]

  it('aucun trajet : message, pas de formulaire', async () => {
    const w = mount(NewParcelFlow, { props: { trips: [] }, attachTo: document.body })
    expect(document.body.querySelector('[data-test="new-parcel-none"]')!.textContent).toContain('Aucun trajet ne part de ce magasin pour l\'instant')
    expect(document.body.querySelector('[data-test="ext-panel"]')).toBeNull()
    ;(document.body.querySelector('[data-test="new-parcel-close"]') as HTMLElement).click()
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })

  it('un trajet choisi ouvre le formulaire du colis hors Yadony sur ce trajet', async () => {
    const w = mount(NewParcelFlow, { props: { trips }, attachTo: document.body })
    ;(document.body.querySelector('[data-test="new-parcel-trip-a1"]') as HTMLElement).click()
    await flushPromises()
    expect(document.body.querySelector('[data-test="ext-panel"]')).not.toBeNull()
    expect(document.body.querySelector('[data-test="new-parcel-trips"]')).toBeNull()
    w.unmount()
  })

  it('le fond et Échap ferment le choix du trajet', () => {
    const w = mount(NewParcelFlow, { props: { trips }, attachTo: document.body })
    ;(document.body.querySelector('[data-test="new-parcel-trips"] > div') as HTMLElement).click()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(2)
    w.unmount()
  })

  it('colis créé : remonte', async () => {
    const w = mount(NewParcelFlow, { props: { trips }, attachTo: document.body })
    ;(document.body.querySelector('[data-test="new-parcel-trip-a1"]') as HTMLElement).click()
    await flushPromises()
    w.findComponent({ name: 'NewExternalParcelPanel' }).vm.$emit('created', { trackingNumber: 'YD-1' })
    expect(w.emitted('created')![0]).toEqual([{ trackingNumber: 'YD-1' }])
    w.findComponent({ name: 'NewExternalParcelPanel' }).vm.$emit('close')
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })
})
