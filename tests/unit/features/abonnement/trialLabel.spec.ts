import { describe, it, expect } from 'vitest'
import { trialLabel, trialDurationLabel } from '@/features/abonnement/lib/trialLabel'

describe('trialLabel', () => {
  it('90 jours se disent « 3 mois »', () => {
    expect(trialLabel(90)).toBe('3 mois')
  })

  it('30 jours se disent « 1 mois »', () => {
    expect(trialLabel(30)).toBe('1 mois')
  })

  it("les autres durées restent en jours, sans arrondi (60 n'est pas « 2 mois »)", () => {
    expect(trialLabel(7)).toBe('7 jours')
    expect(trialLabel(60)).toBe('60 jours')
    expect(trialLabel(1)).toBe('1 jour')
  })
})

describe('trialDurationLabel', () => {
  it('une société voit la durée en mois', () => {
    expect(trialDurationLabel(90, 'COMPANY')).toBe('3 mois')
  })

  it('un compte standard garde les jours, même à 90', () => {
    expect(trialDurationLabel(7, 'STANDARD')).toBe('7 jours')
    expect(trialDurationLabel(90, 'STANDARD')).toBe('90 jours')
  })

  it('une nature absente (back ancien) garde les jours', () => {
    expect(trialDurationLabel(7)).toBe('7 jours')
    expect(trialDurationLabel(7, null)).toBe('7 jours')
  })
})
