import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const fetchTrip = vi.fn()
const state = { trip: ref<Record<string, unknown> | null>(null) }
const act = {
  acceptBid: vi.fn(), rejectBid: vi.fn(), confirmDelivery: vi.fn(),
  acceptBidNegotiation: vi.fn(), rejectBidNegotiation: vi.fn(), counterBidNegotiation: vi.fn(),
  confirmPresence: vi.fn(), refuseParcel: vi.fn(), cancelBid: vi.fn(), markTrackingEvent: vi.fn(),
  reportNoShow: vi.fn(), cancelAfterHandover: vi.fn(), confirmReturn: vi.fn(), openRecipientChat: vi.fn(),
  exportBidsCsv: vi.fn(), deleteTrip: vi.fn(), rescheduleTrip: vi.fn(), announceDelay: vi.fn(),
}

vi.mock('@/features/trajets/composables/useTripDetail', () => ({
  useTripDetail: () => ({
    trip: state.trip,
    bids: ref([]), insights: ref(null), isLoading: ref(false), bidsLoading: ref(false), error: ref(null),
    deleteLoading: ref(false), rescheduleLoading: ref(false), rescheduleError: ref(null),
    delayLoading: ref(false), delayError: ref(null), recipientChatError: ref(null),
    publishLoading: ref(false), publishError: ref(null), publishErrorCode: ref(null), kpis: ref({}),
    fetchTrip, fetchBids: vi.fn(), fetchInsights: vi.fn(), publishTrip: vi.fn(),
    ...act,
  }),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 't1' }, query: { tab: 'bids' } }),
  useRouter: () => ({ push: vi.fn() }),
}))

const ExternalParcelsSection = {
  name: 'ExternalParcelsSection',
  props: ['trip'],
  emits: ['changed'],
  template: '<div data-test="ext-section-stub" />',
}
const BID_EVENTS = [
  'accept', 'reject', 'accept-negotiation', 'reject-negotiation', 'counter-negotiation', 'confirm-delivery',
  'confirm-presence', 'refuse-parcel', 'cancel', 'report-noshow', 'cancel-after-handover', 'confirm-return',
  'tracking-event', 'open-recipient-chat', 'export-csv',
]
const TripDetailBids = { name: 'TripDetailBids', emits: BID_EVENTS, template: '<div data-test="bids-stub" />' }

function baseTrip(over: Record<string, unknown> = {}) {
  return {
    id: 't1', status: 'ACTIVE', transportMode: 'PLANE',
    departureCity: { label: 'Paris' }, arrivalCity: { label: 'Dakar' },
    ...over,
  }
}

async function mountPage() {
  vi.doMock('@/features/external-parcels/components/ExternalParcelsSection.vue', () => ({ default: ExternalParcelsSection }))
  vi.doMock('@/features/trajets/components/TripDetailBids.vue', () => ({ default: TripDetailBids }))
  vi.doMock('@/features/trajets/components/TripDetailHeader.vue', () => ({
    default: { name: 'TripDetailHeader', emits: ['delete', 'reschedule', 'announce-delay'], template: '<div />' },
  }))
  const { default: Page } = await import('../../../app/pages/trajets/[id]/index.vue')
  const w = mount(Page, { global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } })
  await flushPromises()
  return w
}

describe('page /trajets/[id], onglet Colis', () => {
  beforeEach(() => {
    vi.resetModules()
    fetchTrip.mockReset()
    for (const fn of Object.values(act)) fn.mockReset()
    vi.stubGlobal('definePageMeta', () => {})
  })

  it('fonction éteinte (pas de externalParcelCount) : aucune section Colis hors Yadony', async () => {
    state.trip.value = baseTrip()
    const w = await mountPage()
    expect(w.find('[data-test="bids-stub"]').exists()).toBe(true)
    expect(w.find('[data-test="ext-section-stub"]').exists()).toBe(false)
  })

  it('fonction allumée : la section est sous la liste des colis', async () => {
    state.trip.value = baseTrip({ externalParcelCount: 1, externalParcelKg: 18 })
    const w = await mountPage()
    expect(w.find('[data-test="bids-stub"]').exists()).toBe(true)
    const section = w.findComponent(ExternalParcelsSection)
    expect(section.exists()).toBe(true)
    expect(section.props('trip')).toEqual(state.trip.value)
  })

  it('changed relit le trajet en silence, sans squelette', async () => {
    state.trip.value = baseTrip({ externalParcelCount: 0 })
    const w = await mountPage()
    fetchTrip.mockClear()
    w.findComponent(ExternalParcelsSection).vm.$emit('changed')
    expect(fetchTrip).toHaveBeenCalledWith(true)
  })

  it('chaque action sur un colis du trajet est transmise au composable avec ses arguments', async () => {
    state.trip.value = baseTrip()
    const w = await mountPage()
    const bids = w.findComponent(TripDetailBids)
    const file = new File(['x'], 'p.jpg')
    const cases: Array<[string, unknown[], ReturnType<typeof vi.fn>, unknown[]]> = [
      ['accept', ['b1'], act.acceptBid, ['b1']],
      ['reject', ['b1'], act.rejectBid, ['b1']],
      ['accept-negotiation', ['b1'], act.acceptBidNegotiation, ['b1']],
      ['reject-negotiation', ['b1'], act.rejectBidNegotiation, ['b1']],
      ['counter-negotiation', ['b1', 40, 'ok'], act.counterBidNegotiation, ['b1', 40, 'ok']],
      ['confirm-delivery', ['b1', '123456'], act.confirmDelivery, ['b1', '123456']],
      ['confirm-presence', ['b1'], act.confirmPresence, ['b1']],
      ['refuse-parcel', ['b1', 'abîmé', file], act.refuseParcel, ['b1', 'abîmé', file]],
      ['cancel', ['b1'], act.cancelBid, ['b1']],
      ['report-noshow', ['b1'], act.reportNoShow, ['b1']],
      ['cancel-after-handover', ['b1'], act.cancelAfterHandover, ['b1']],
      ['confirm-return', ['b1', '654321'], act.confirmReturn, ['b1', '654321']],
      ['tracking-event', ['b1', 'TRANSIT'], act.markTrackingEvent, ['b1', 'TRANSIT']],
      ['open-recipient-chat', ['b1'], act.openRecipientChat, ['b1']],
    ]
    for (const [event, args, fn, expected] of cases) {
      bids.vm.$emit(event, ...args)
      await flushPromises()
      expect(fn, event).toHaveBeenCalledWith(...expected)
    }
  })

  it('export CSV : télécharge le fichier des colis', async () => {
    state.trip.value = baseTrip()
    act.exportBidsCsv.mockReturnValue('id,expéditeur')
    const create = vi.fn(() => 'blob:csv')
    const revoke = vi.fn()
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }
    URL.createObjectURL = create
    URL.revokeObjectURL = revoke
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const w = await mountPage()
    w.findComponent(TripDetailBids).vm.$emit('export-csv')
    expect(create).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:csv')
    click.mockRestore()
    URL.createObjectURL = original.create
    URL.revokeObjectURL = original.revoke
  })
})
