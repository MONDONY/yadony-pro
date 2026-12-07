import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

const svc = {
  lookup: vi.fn(), listParcels: vi.fn(), journal: vi.fn(), notifyLink: vi.fn(),
  receive: vi.fn(), handOver: vi.fn(), markArrived: vi.fn(), deliverWithCode: vi.fn(), deliver: vi.fn(), handOverBatch: vi.fn(),
}
vi.mock('@/features/guichet/services/guichetService', async (orig) => ({
  ...(await orig<typeof import('@/features/guichet/services/guichetService')>()),
  guichetService: () => svc,
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { storeId: 's1' } }) }))
vi.stubGlobal('definePageMeta', () => {})

import Page from '../../../app/pages/guichet/[storeId].vue'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'

const QrScanner = {
  name: 'QrScanner',
  emits: ['detected', 'error'],
  template: '<div data-test="qr-scanner-stub" />',
}
const stubs = { QrScanner, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } }

const emptyPage = { content: [], page: 0, size: 100, totalElements: 0, totalPages: 1, last: true }
const found = (over: Record<string, unknown> = {}) => ({
  match: 'FOUND', kind: 'APP', bidId: 'bid-1', externalParcelId: null, trackingNumber: 'DON-1', status: 'ACCEPTED',
  side: 'DEPARTURE', announcementId: 'a1', routeLabel: 'Lyon → Dakar', senderShortName: null, recipientShortName: null,
  actions: ['RECEIVE'], ...over,
})

function mountPage() {
  return mount(Page, { global: { stubs }, attachTo: document.body })
}

beforeEach(() => {
  Object.values(svc).forEach(f => f.mockReset())
  svc.listParcels.mockResolvedValue(emptyPage)
  svc.journal.mockResolvedValue([])
  svc.receive.mockResolvedValue({ replayed: false, at: null, actorName: null })
  setActivePinia(createPinia())
  useAuthStore().setSession('t', {
    id: 'u', phoneNumber: '+33', displayName: 'Moussa D.', isProAccount: false, roles: [], avatarUrl: null,
  })
  useGuichetStore().$patch({
    loaded: true,
    stores: [{ storeId: 's1', storeName: 'Part-Dieu', companyName: 'Dakar Express', role: 'STOREKEEPER' }],
  })
})

afterEach(() => { vi.useRealTimers() })

describe('page /guichet/[storeId]', () => {
  it('en-tête : magasin, puce Magasinier, nom et société ; liste et journal chargés', async () => {
    const w = mountPage()
    await flushPromises()
    expect(w.get('[data-test="header-store"]').text()).toBe('Part-Dieu')
    expect(w.get('[data-test="header-role"]').text()).toBe('Magasinier')
    expect(w.get('[data-test="header-user"]').text()).toBe('Moussa D. · Dakar Express')
    expect(svc.listParcels).toHaveBeenCalledWith('s1', 'TO_RECEIVE', expect.objectContaining({ page: 0 }))
    expect(svc.listParcels).toHaveBeenCalledWith('s1', 'TO_DELIVER', expect.objectContaining({ page: 0 }))
    expect(svc.journal).toHaveBeenCalledWith('s1')
    w.unmount()
  })

  it('patron : ouvert jusqu’à… lu de la fiche du magasin, sans le nom de société', async () => {
    useGuichetStore().$patch({ stores: [{ storeId: 's1', storeName: 'Belleville', companyName: null, role: 'OWNER' }] })
    useCompanyStore().$patch({ status: 'company', stores: [{ id: 's1', name: 'Belleville', openNow: true, nextChangeLabel: 'Ferme à 19:00' } as never] })
    const w = mountPage()
    await flushPromises()
    expect(w.get('[data-test="header-role"]').text()).toBe('Société')
    expect(w.get('[data-test="header-open"]').text()).toBe('Ouvert · Ferme à 19:00')
    w.unmount()
  })

  it('lecteur : deux colis lus coup sur coup, deux recherches, champ vidé, focus gardé', async () => {
    svc.lookup.mockImplementation(async (_s: string, q: string) => found({ bidId: q, trackingNumber: q }))
    const w = mountPage()
    await flushPromises()
    const input = w.get('[data-test="scan-input"]')
    await input.setValue('DON-A')
    await w.get('[data-test="scan-field"] form').trigger('submit')
    await input.setValue('DON-B')
    await w.get('[data-test="scan-field"] form').trigger('submit')
    await flushPromises()
    expect(svc.lookup.mock.calls.map(c => c[1])).toEqual(['DON-A', 'DON-B'])
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(input.element)
    expect(w.findAll('[data-test^="pending-"]').filter(e => /^pending-\d+$/.test(e.attributes('data-test')!))).toHaveLength(2)
    w.unmount()
  })

  async function scan(w: ReturnType<typeof mountPage>, value: string) {
    await w.get('[data-test="scan-input"]').setValue(value)
    await w.get('[data-test="scan-field"] form').trigger('submit')
    await flushPromises()
  }

  it('« Colis reçu » avec « Annuler 8 s » : annulé, rien n’est envoyé', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
    svc.lookup.mockResolvedValue(found())
    const w = mountPage()
    await flushPromises()
    await scan(w, 'DON-1')
    expect(w.get('[data-test="pending-label"]').text()).toBe('Colis reçu')
    expect(w.get('[data-test="pending-undo"]').text()).toBe('Annuler 8 s')
    await vi.advanceTimersByTimeAsync(2000)
    expect(w.get('[data-test="pending-undo"]').text()).toBe('Annuler 6 s')
    await w.get('[data-test="pending-undo"]').trigger('click')
    await vi.advanceTimersByTimeAsync(20000)
    expect(svc.receive).not.toHaveBeenCalled()
    expect(w.find('[data-test="undo-banner"]').exists()).toBe(false)
    w.unmount()
  })

  it('sans annulation, le geste part à l’échéance et le journal est relu', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
    svc.lookup.mockResolvedValue(found())
    const w = mountPage()
    await flushPromises()
    await scan(w, 'DON-1')
    svc.journal.mockClear()
    await vi.advanceTimersByTimeAsync(8000)
    await flushPromises()
    expect(svc.receive).toHaveBeenCalledTimes(1)
    expect(svc.journal).toHaveBeenCalled()
    expect(w.get('[data-test="notice"]').text()).toBe('Colis reçu : DON-1')
    w.unmount()
  })

  it('page quittée : le geste en attente part tout de suite', async () => {
    svc.lookup.mockResolvedValue(found())
    const w = mountPage()
    await flushPromises()
    await scan(w, 'DON-1')
    expect(svc.receive).not.toHaveBeenCalled()
    w.unmount()
    await flushPromises()
    expect(svc.receive).toHaveBeenCalledTimes(1)
  })

  it('colis d’un autre magasin : « Ce colis part de … », aucun geste', async () => {
    svc.lookup.mockResolvedValue({ match: 'OTHER_STORE', kind: 'APP', otherStoreName: 'La Guillotière, Lyon' })
    const w = mountPage()
    await flushPromises()
    await scan(w, 'DON-1')
    expect(w.get('[data-test="result-other-store"]').text()).toBe('Ce colis part de La Guillotière, Lyon')
    expect(w.find('[data-test="undo-banner"]').exists()).toBe(false)
    w.unmount()
  })

  it('introuvable', async () => {
    svc.lookup.mockResolvedValue({ match: 'NOT_FOUND' })
    const w = mountPage()
    await flushPromises()
    await scan(w, 'XX')
    expect(w.get('[data-test="result-not-found"]').text()).toBe('Colis introuvable')
    w.unmount()
  })

  it('geste par bouton depuis la carte (autre onglet) puis journal relu', async () => {
    svc.lookup.mockResolvedValue(found({ actions: ['HAND_OVER'], status: 'HANDED_OVER' }))
    svc.handOver.mockResolvedValue({ replayed: false, at: null, actorName: null })
    const w = mountPage()
    await flushPromises()
    await scan(w, 'DON-1')
    expect(w.get('[data-test="result-elsewhere"]').text()).toBe('Ce colis est à Remise')
    await w.get('[data-test="result-action-HAND_OVER"]').trigger('click')
    await flushPromises()
    expect(svc.handOver).toHaveBeenCalledTimes(1)
    expect(w.get('[data-test="result-done"]').text()).toBe('Remis au voyageur : DON-1')
    w.unmount()
  })

  it('livraison confirmée par le code depuis la carte', async () => {
    svc.lookup.mockResolvedValue(found({ actions: ['DELIVER_WITH_CODE'], status: 'ARRIVED', side: 'ARRIVAL' }))
    svc.deliverWithCode.mockResolvedValue(undefined)
    const w = mountPage()
    await flushPromises()
    await w.get('[data-test="guichet-tab-LIVRAISON"]').trigger('click')
    await scan(w, 'DON-1')
    await w.get('[data-test="code-input"]').setValue('123456')
    await w.get('[data-test="code-form"]').trigger('submit')
    await flushPromises()
    expect(svc.deliverWithCode).toHaveBeenCalledWith('bid-1', '123456', { method: 'MANUAL' })
    expect(w.get('[data-test="result-done"]').text()).toBe('Colis livré : DON-1')
    w.unmount()
  })

  it('caméra : le bouton ouvre le lecteur, une lecture lance la recherche et ferme la caméra', async () => {
    svc.lookup.mockResolvedValue({ match: 'NOT_FOUND' })
    const w = mountPage()
    await flushPromises()
    expect(w.find('[data-test="camera-panel"]').exists()).toBe(false)
    await w.get('[data-test="scan-camera"]').trigger('click')
    expect(w.find('[data-test="camera-panel"]').exists()).toBe(true)
    w.findComponent({ name: 'QrScanner' }).vm.$emit('detected', 'DON-CAM')
    await flushPromises()
    expect(svc.lookup).toHaveBeenCalledWith('s1', 'DON-CAM')
    expect(w.find('[data-test="camera-panel"]').exists()).toBe(false)
    w.unmount()
  })

  it('caméra indisponible : message, et le bouton referme le panneau', async () => {
    const w = mountPage()
    await flushPromises()
    await w.get('[data-test="scan-camera"]').trigger('click')
    w.findComponent({ name: 'QrScanner' }).vm.$emit('error', 'Lecture QR non supportée par ce navigateur.')
    await flushPromises()
    expect(w.get('[data-test="camera-error"]').text()).toBe('Lecture QR non supportée par ce navigateur.')
    await w.get('[data-test="scan-camera"]').trigger('click')
    expect(w.find('[data-test="camera-panel"]').exists()).toBe(false)
    w.unmount()
  })

  it('changement d’onglet : placeholder du champ', async () => {
    const w = mountPage()
    await flushPromises()
    await w.get('[data-test="guichet-tab-REMISE"]').trigger('click')
    expect(w.get('[data-test="scan-input"]').attributes('placeholder')).toContain('à remettre')
    w.unmount()
  })

  it('journal indisponible (ancien back) : pas de section journal', async () => {
    svc.journal.mockResolvedValue(null)
    const w = mountPage()
    await flushPromises()
    expect(w.find('[data-test="journal"]').exists()).toBe(false)
    w.unmount()
  })
})
