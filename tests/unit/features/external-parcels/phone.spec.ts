import { describe, it, expect } from 'vitest'
import { toE164, DIAL_CODES } from '@/features/external-parcels/lib/phone'

describe('toE164 (colis hors Yadony)', () => {
  it('compose le numéro avec l\'indicatif choisi', () => {
    expect(toE164('+221', '77 123 45 67')).toBe('+221771234567')
  })

  it('retire le zéro de tête là où c\'est un préfixe interurbain', () => {
    expect(toE164('+33', '06 12 34 56 78')).toBe('+33612345678')
  })

  it('garde le zéro de tête là où il fait partie du numéro (Côte d\'Ivoire)', () => {
    expect(toE164('+225', '07 48 84 08 74')).toBe('+2250748840874')
  })

  it('retire espaces, points, tirets et parenthèses', () => {
    expect(toE164('+1', '(514) 555-0123')).toBe('+15145550123')
    expect(toE164('+33', '06.12.34.56.78')).toBe('+33612345678')
  })

  it('accepte une saisie déjà internationale', () => {
    expect(toE164('+33', '+221 77 123 45 67')).toBe('+221771234567')
    expect(toE164('+33', '00221771234567')).toBe('+221771234567')
  })

  it('refuse un numéro trop court', () => {
    expect(toE164('+33', '12')).toBeNull()
    expect(toE164('+33', '')).toBeNull()
  })

  it('refuse un numéro trop long ou avec des lettres', () => {
    expect(toE164('+33', '1234567890123456')).toBeNull()
    expect(toE164('+33', '06 12 ab 56 78')).toBeNull()
  })
})

describe('DIAL_CODES', () => {
  it('reprend les pays du portail, avec France, Sénégal, Côte d\'Ivoire en tête', () => {
    expect(DIAL_CODES.length).toBeGreaterThan(10)
    expect(DIAL_CODES.slice(0, 3).map((c) => c.dial)).toEqual(['+33', '+221', '+225'])
  })
})
