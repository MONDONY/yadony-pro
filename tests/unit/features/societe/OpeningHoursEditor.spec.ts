import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import OpeningHoursEditor from '@/features/societe/components/OpeningHoursEditor.vue'
import { defaultHoursDraft } from '@/features/societe/lib/openingHours'

function lastEmit(w: ReturnType<typeof mount>) {
  const events = w.emitted('update:modelValue')!
  return events[events.length - 1]![0] as ReturnType<typeof defaultHoursDraft>
}

describe('OpeningHoursEditor', () => {
  it('affiche les 7 jours, dimanche fermé', () => {
    const w = mount(OpeningHoursEditor, { props: { modelValue: defaultHoursDraft() } })
    expect(w.findAll('li[data-test^="hours-day-"]')).toHaveLength(7)
    expect(w.get('[data-test="hours-day-sunday"]').text()).toContain('Fermé')
  })

  it('décocher un jour le ferme et vide ses plages', async () => {
    const w = mount(OpeningHoursEditor, { props: { modelValue: defaultHoursDraft() } })
    await w.get('[data-test="hours-toggle-monday"]').setValue(false)
    expect(lastEmit(w).monday).toEqual({ closed: true, ranges: [] })
  })

  it('cocher un jour fermé propose une plage par défaut', async () => {
    const w = mount(OpeningHoursEditor, { props: { modelValue: defaultHoursDraft() } })
    await w.get('[data-test="hours-toggle-sunday"]').setValue(true)
    expect(lastEmit(w).sunday).toEqual({ closed: false, ranges: [{ open: '10:00', close: '18:00' }] })
  })

  it('cocher un jour ouvert sans plage en ajoute une ; un jour avec plages les garde', async () => {
    const draft = defaultHoursDraft()
    draft.monday = { closed: true, ranges: [{ open: '09:00', close: '11:00' }] }
    const w = mount(OpeningHoursEditor, { props: { modelValue: draft } })
    await w.get('[data-test="hours-toggle-monday"]').setValue(true)
    expect(lastEmit(w).monday).toEqual({ closed: false, ranges: [{ open: '09:00', close: '11:00' }] })
  })

  it('modifie l’ouverture et la fermeture d’une plage', async () => {
    const w = mount(OpeningHoursEditor, { props: { modelValue: defaultHoursDraft() } })
    await w.get('[data-test="hours-monday-0-open"]').setValue('09:30')
    expect(lastEmit(w).monday.ranges[0]).toEqual({ open: '09:30', close: '18:00' })
    await w.get('[data-test="hours-monday-0-close"]').setValue('17:00')
    expect(lastEmit(w).monday.ranges[0]).toEqual({ open: '10:00', close: '17:00' })
  })

  it('ajoute puis retire une plage, jusqu’à 3 au plus', async () => {
    const w = mount(OpeningHoursEditor, { props: { modelValue: defaultHoursDraft() } })
    await w.get('[data-test="hours-monday-add"]').trigger('click')
    expect(lastEmit(w).monday.ranges).toHaveLength(2)

    await w.setProps({ modelValue: lastEmit(w) })
    await w.get('[data-test="hours-monday-add"]').trigger('click')
    await w.setProps({ modelValue: lastEmit(w) })
    expect(w.find('[data-test="hours-monday-add"]').exists()).toBe(false)

    await w.get('[data-test="hours-monday-1-remove"]').trigger('click')
    expect(lastEmit(w).monday.ranges).toHaveLength(2)
  })

  it('affiche le message d’un jour fautif sur sa ligne', () => {
    const w = mount(OpeningHoursEditor, {
      props: { modelValue: defaultHoursDraft(), errors: { tuesday: 'La fermeture doit être après l’ouverture.' } },
    })
    expect(w.get('[data-test="hours-error-tuesday"]').text()).toContain('après l’ouverture')
    expect(w.find('[data-test="hours-error-monday"]').exists()).toBe(false)
  })
})
