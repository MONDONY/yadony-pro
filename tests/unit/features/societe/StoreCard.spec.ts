import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import StoreCard from '@/features/societe/components/StoreCard.vue'
import type { CompanyMember, Store } from '@/features/societe/types/index'

const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }

const store: Store = {
  id: 's1',
  name: 'Boutique Belleville',
  addressLabel: '12 rue de Belleville, 75020 Paris',
  city: 'Paris',
  country: 'FR',
  lat: 48.87,
  lng: 2.38,
  phoneE164: null,
  timezone: 'Europe/Paris',
  openingHours: { monday: [{ open: '10:00', close: '12:30' }, { open: '14:00', close: '18:00' }] },
  status: 'ACTIVE',
  openNow: true,
  nextChangeLabel: 'Ferme à 18h',
}

const keeper = (id: string, username: string): CompanyMember => ({
  id, memberId: `m-${id}`, username, firstName: null, status: 'ACCEPTED',
  invitedAt: null, respondedAt: null, role: 'STOREKEEPER', storeId: 's1', storeName: 'Boutique Belleville',
})

describe('StoreCard', () => {
  afterEach(() => vi.useRealTimers())

  it('affiche nom, ville, adresse, horaires du jour, Ouvert et prochain changement', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-07T10:00:00Z')) // lundi
    const w = mount(StoreCard, { props: { store, keepers: [keeper('k1', 'awa')] }, global: { stubs: { NuxtLink } } })
    expect(w.get('[data-test="store-card-name"]').text()).toBe('Boutique Belleville')
    expect(w.get('[data-test="store-card-city"]').text()).toBe('Paris')
    expect(w.text()).toContain('12 rue de Belleville')
    expect(w.get('[data-test="store-card-hours"]').text()).toBe('10h-12h30, 14h-18h')
    expect(w.get('[data-test="store-card-open"]').text()).toBe('Ouvert')
    expect(w.get('[data-test="store-card-next"]').text()).toBe('Ferme à 18h')
    expect(w.get('[data-test="store-card-keepers"]').text()).toContain('AW')
    expect(w.get('a').attributes('href')).toBe('/societe/magasins/s1')
  })

  it('fermé, sans magasinier ni prochain changement', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z')) // dimanche
    const w = mount(StoreCard, {
      props: { store: { ...store, openNow: false, nextChangeLabel: null } },
      global: { stubs: { NuxtLink } },
    })
    expect(w.get('[data-test="store-card-open"]').text()).toBe('Fermé')
    expect(w.get('[data-test="store-card-hours"]').text()).toBe('Fermé aujourd’hui')
    expect(w.find('[data-test="store-card-next"]').exists()).toBe(false)
    expect(w.get('[data-test="store-card-keepers"]').text()).toBe('Aucun magasinier')
  })

  it('plus de 4 magasiniers : 4 avatars et un compteur', () => {
    const keepers = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'].map((u, i) => keeper(`k${i}`, u))
    const w = mount(StoreCard, { props: { store, keepers }, global: { stubs: { NuxtLink } } })
    expect(w.get('[data-test="store-card-keepers"]').text()).toContain('+2')
  })
})
