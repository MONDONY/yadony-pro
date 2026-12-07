import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'

const fetchTrip = vi.fn()
const state = { trip: ref<Record<string, unknown> | null>(null) }

vi.mock('@/features/trajets/composables/useTripDetail', () => ({
  useTripDetail: () => ({
    trip: state.trip,
    bids: ref([]), insights: ref(null), isLoading: ref(false), bidsLoading: ref(false), error: ref(null),
    deleteLoading: ref(false), rescheduleLoading: ref(false), rescheduleError: ref(null),
    delayLoading: ref(false), delayError: ref(null), recipientChatError: ref(null),
    publishLoading: ref(false), publishError: ref(null), publishErrorCode: ref(null), kpis: ref({}),
    fetchTrip, fetchBids: vi.fn(), fetchInsights: vi.fn(), deleteTrip: vi.fn(), publishTrip: vi.fn(),
    rescheduleTrip: vi.fn(), announceDelay: vi.fn(), openRecipientChat: vi.fn(),
    acceptBid: vi.fn(), rejectBid: vi.fn(), confirmDelivery: vi.fn(),
    acceptBidNegotiation: vi.fn(), rejectBidNegotiation: vi.fn(), counterBidNegotiation: vi.fn(),
    confirmPresence: vi.fn(), refuseParcel: vi.fn(), cancelBid: vi.fn(), markTrackingEvent: vi.fn(),
    reportNoShow: vi.fn(), cancelAfterHandover: vi.fn(), confirmReturn: vi.fn(), exportBidsCsv: vi.fn(),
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
const TripDetailBids = { name: 'TripDetailBids', template: '<div data-test="bids-stub" />' }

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
  vi.doMock('@/features/trajets/components/TripDetailHeader.vue', () => ({ default: { template: '<div />' } }))
  const { default: Page } = await import('../../../app/pages/trajets/[id]/index.vue')
  const w = mount(Page, { global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } })
  await flushPromises()
  return w
}

describe('page /trajets/[id], onglet Colis', () => {
  beforeEach(() => {
    vi.resetModules()
    fetchTrip.mockReset()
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
})
