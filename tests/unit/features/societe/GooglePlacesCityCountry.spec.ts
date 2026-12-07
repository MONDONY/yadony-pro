import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const autocomplete = vi.fn()
const getDetails = vi.fn()
vi.mock('@/features/trajets/services/placesService', () => ({ placesService: () => ({ autocomplete, getDetails }) }))

import GooglePlacesInput from '@/features/trajets/components/GooglePlacesInput.vue'

beforeEach(() => {
  vi.useFakeTimers()
  autocomplete.mockReset().mockResolvedValue([{ placeId: 'p1', mainText: 'Genève', secondaryText: 'Suisse' }])
  getDetails.mockReset()
})

async function pick() {
  const w = mount(GooglePlacesInput, { props: { modelValue: null } })
  await w.get('input').setValue('Gen')
  await vi.advanceTimersByTimeAsync(350)
  await flushPromises()
  await w.get('button.w-full').trigger('mousedown')
  await flushPromises()
  return w
}

describe('GooglePlacesInput : ville et pays du back', () => {
  it('transmet la ville et le pays (ISO-2) quand le back les renvoie', async () => {
    getDetails.mockResolvedValue({ label: 'Genève, Suisse', lat: 46.2, lng: 6.15, city: 'Genève', country: 'CH' })
    const w = await pick()
    expect(w.emitted('update:modelValue')![0]).toEqual([
      { placeId: 'p1', label: 'Genève, Suisse', lat: 46.2, lng: 6.15, city: 'Genève', country: 'CH' },
    ])
  })

  it('ancien serveur : aucune clé city ni country, la forme d’avant est conservée', async () => {
    getDetails.mockResolvedValue({ label: 'Genève, Suisse', lat: 46.2, lng: 6.15 })
    const w = await pick()
    expect(w.emitted('update:modelValue')![0]).toEqual([{ placeId: 'p1', label: 'Genève, Suisse', lat: 46.2, lng: 6.15 }])
    expect(Object.keys((w.emitted('update:modelValue')![0] as unknown[])[0] as object)).not.toContain('city')
  })

  it('valeurs nulles du back : omises', async () => {
    getDetails.mockResolvedValue({ label: 'X', lat: 1, lng: 2, city: null, country: null })
    const w = await pick()
    expect(w.emitted('update:modelValue')![0]).toEqual([{ placeId: 'p1', label: 'X', lat: 1, lng: 2 }])
  })
})
