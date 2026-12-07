import { describe, it, expect } from 'vitest'
import {
  DAYS,
  defaultHoursDraft,
  toDraft,
  toOpeningHours,
  validateOpeningHours,
  formatTime,
  formatRanges,
  dayKeyIn,
  todayLabel,
  type HoursDraft,
} from '@/features/societe/lib/openingHours'

function draftWith(patch: Partial<HoursDraft>): HoursDraft {
  return { ...defaultHoursDraft(), ...patch }
}

describe('validateOpeningHours', () => {
  it('le brouillon par défaut est valide', () => {
    expect(validateOpeningHours(defaultHoursDraft())).toEqual({})
  })

  it('refuse une fermeture avant l’ouverture, avec un message sur le jour', () => {
    const errors = validateOpeningHours(draftWith({
      monday: { closed: false, ranges: [{ open: '18:00', close: '10:00' }] },
    }))
    expect(errors.monday).toBe('La fermeture doit être après l’ouverture.')
    expect(Object.keys(errors)).toEqual(['monday'])
  })

  it('refuse ouverture égale à la fermeture', () => {
    const errors = validateOpeningHours(draftWith({
      tuesday: { closed: false, ranges: [{ open: '10:00', close: '10:00' }] },
    }))
    expect(errors.tuesday).toContain('après l’ouverture')
  })

  it('refuse un jour ouvert sans plage (jour vide)', () => {
    const errors = validateOpeningHours(draftWith({ friday: { closed: false, ranges: [] } }))
    expect(errors.friday).toBe('Ajoutez une plage horaire ou marquez ce jour fermé.')
  })

  it('accepte un jour fermé sans plage', () => {
    expect(validateOpeningHours(draftWith({ friday: { closed: true, ranges: [] } }))).toEqual({})
  })

  it('refuse une heure manquante ou mal formée', () => {
    const errors = validateOpeningHours(draftWith({
      monday: { closed: false, ranges: [{ open: '', close: '18:00' }] },
      tuesday: { closed: false, ranges: [{ open: '25:00', close: '18:00' }] },
      wednesday: { closed: false, ranges: [{ open: '10:00', close: '9h' }] },
    }))
    expect(errors.monday).toContain('heure')
    expect(errors.tuesday).toContain('heure')
    expect(errors.wednesday).toContain('heure')
  })

  it('refuse plus de 3 plages', () => {
    const r = (a: string, b: string) => ({ open: a, close: b })
    const errors = validateOpeningHours(draftWith({
      monday: { closed: false, ranges: [r('06:00', '07:00'), r('08:00', '09:00'), r('10:00', '11:00'), r('12:00', '13:00')] },
    }))
    expect(errors.monday).toBe('3 plages au plus par jour.')
  })

  it('refuse des plages qui se chevauchent, même saisies dans le désordre', () => {
    const errors = validateOpeningHours(draftWith({
      monday: { closed: false, ranges: [{ open: '14:00', close: '18:00' }, { open: '10:00', close: '15:00' }] },
    }))
    expect(errors.monday).toBe('Les plages ne doivent pas se chevaucher.')
  })

  it('accepte deux plages qui se touchent', () => {
    expect(validateOpeningHours(draftWith({
      monday: { closed: false, ranges: [{ open: '10:00', close: '12:00' }, { open: '12:00', close: '18:00' }] },
    }))).toEqual({})
  })

  it('une fermeture à minuit (00:00 ou 24:00) est la fin de journée', () => {
    expect(validateOpeningHours(draftWith({
      monday: { closed: false, ranges: [{ open: '18:00', close: '00:00' }] },
      tuesday: { closed: false, ranges: [{ open: '18:00', close: '24:00' }] },
    }))).toEqual({})
  })

  it('24:00 n’est pas une heure d’ouverture valide', () => {
    const errors = validateOpeningHours(draftWith({
      monday: { closed: false, ranges: [{ open: '24:00', close: '00:00' }] },
    }))
    expect(errors.monday).toContain('heure')
  })
})

describe('conversions', () => {
  it('toOpeningHours envoie les 7 jours, un jour fermé étant une liste vide', () => {
    const hours = toOpeningHours(defaultHoursDraft())
    expect(Object.keys(hours)).toHaveLength(7)
    expect(hours.sunday).toEqual([])
    expect(hours.monday).toEqual([{ open: '10:00', close: '18:00' }])
  })

  it('toDraft relit les horaires du back : jour sans plage = fermé', () => {
    const draft = toDraft({ monday: [{ open: '09:00', close: '12:00' }], tuesday: [] })
    expect(draft.monday).toEqual({ closed: false, ranges: [{ open: '09:00', close: '12:00' }] })
    expect(draft.tuesday.closed).toBe(true)
    expect(draft.sunday.closed).toBe(true)
  })

  it('toDraft accepte des horaires absents', () => {
    expect(DAYS.every(d => toDraft(null)[d.key].closed)).toBe(true)
  })

  it('aller-retour sans perte', () => {
    const hours = { monday: [{ open: '10:00', close: '12:30' }, { open: '14:00', close: '18:00' }] }
    expect(toOpeningHours(toDraft(hours)).monday).toEqual(hours.monday)
  })
})

describe('affichage', () => {
  it('formatTime', () => {
    expect(formatTime('10:00')).toBe('10h')
    expect(formatTime('09:30')).toBe('9h30')
    expect(formatTime('00:00', true)).toBe('minuit')
    expect(formatTime('24:00', true)).toBe('minuit')
    expect(formatTime('00:00')).toBe('0h')
  })

  it('formatRanges trie les plages', () => {
    expect(formatRanges([{ open: '14:00', close: '18:00' }, { open: '10:00', close: '12:30' }]))
      .toBe('10h-12h30, 14h-18h')
  })

  it('dayKeyIn lit le jour dans le fuseau du magasin, pas en UTC', () => {
    // Dimanche 6 décembre 2026 23:30 UTC = lundi 7 à Dakar ? non (UTC+0) ; = lundi 7 00:30 à Paris.
    const now = new Date('2026-12-06T23:30:00Z')
    expect(dayKeyIn('Europe/Paris', now)).toBe('monday')
    expect(dayKeyIn('Africa/Dakar', now)).toBe('sunday')
  })

  it('dayKeyIn : fuseau inconnu, repli sur le fuseau local sans planter', () => {
    expect(DAYS.map(d => d.key)).toContain(dayKeyIn('Nope/Nowhere', new Date()))
  })

  it('todayLabel : plages du jour ou « Fermé aujourd’hui »', () => {
    const hours = {
      monday: [{ open: '10:00', close: '12:30' }, { open: '14:00', close: '18:00' }],
      sunday: [],
    }
    expect(todayLabel(hours, 'Europe/Paris', new Date('2026-12-07T10:00:00Z'))).toBe('10h-12h30, 14h-18h')
    expect(todayLabel(hours, 'Europe/Paris', new Date('2026-12-06T10:00:00Z'))).toBe('Fermé aujourd’hui')
    expect(todayLabel(null, 'Europe/Paris', new Date('2026-12-07T10:00:00Z'))).toBe('Fermé aujourd’hui')
  })
})
