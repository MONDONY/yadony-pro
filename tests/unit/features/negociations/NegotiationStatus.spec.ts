// tests/unit/features/negociations/NegotiationStatus.spec.ts
// Statuts de fil servis par le back (NegotiationThreadStatus) : chacun a son libellé sur la carte.
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import NegotiationCard from '@/features/negociations/components/NegotiationCard.vue'
import type { NegotiationThread } from '@/features/negociations/types'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const base: NegotiationThread = {
  id: 'th-1',
  packageRequestId: 'pr-1',
  travelerId: 'trav-1',
  travelerAnnouncementId: 'ann-1',
  travelerTravelDate: '2026-06-15',
  travelerAvailableKg: 20,
  status: 'OPEN',
  currentPriceEur: 30000,
  currency: 'XOF',
  roundsCount: 1,
  lastActivityAt: '2026-05-16T08:00:00Z',
  createdAt: '2026-05-16T08:00:00Z',
  messages: [],
  paymentIntentClientSecret: null,
  travelerName: 'Moussa',
  travelerRating: 4.5,
  travelerTripsCount: 3,
  travelerPhotoUrl: null,
  departureCity: 'Bamako',
  arrivalCity: 'Abidjan',
  weightKg: 5,
  senderName: 'Fatou',
  isMyTurn: false,
  canAccept: false,
  canCounter: false,
  roundsRemaining: 2,
  linkedTrip: null,
}

describe('NegotiationCard : statuts du back', () => {
  it.each([
    ['AWAITING_COMMISSION', 'COMMISSION', 'accord espèces'],
    ['AWAITING_DEPOSIT', 'DÉPÔT', 'dépôt en cours'],
    ['CANCELLED', 'ANNULÉE', 'terminé'],
  ] as const)('%s : badge « %s » et prix « %s »', (status, badge, price) => {
    const wrapper = mount(NegotiationCard, { props: { thread: { ...base, status } } })
    expect(wrapper.text()).toContain(badge)
    expect(wrapper.text()).toContain(price)
  })
})
