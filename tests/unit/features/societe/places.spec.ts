import { describe, it, expect } from 'vitest'
import { findCountry, parsePlaceLabel, timezoneForCountry, TIMEZONES } from '@/features/societe/lib/places'
import { societeErrorMessage, storeFieldFor, problemCode, httpStatusOf } from '@/features/societe/lib/errors'

describe('parsePlaceLabel', () => {
  it('adresse complète : ville sans code postal, pays reconnu', () => {
    expect(parsePlaceLabel('12 rue de Belleville, 75020 Paris, France')).toEqual({ city: 'Paris', countryCode: 'FR' })
  })
  it('ville et pays', () => {
    expect(parsePlaceLabel('Dakar, Sénégal')).toEqual({ city: 'Dakar', countryCode: 'SN' })
  })
  it('pays avec apostrophe typographique ou droite, et variante anglaise', () => {
    expect(parsePlaceLabel('Abidjan, Côte d’Ivoire').countryCode).toBe('CI')
    expect(parsePlaceLabel("Abidjan, Cote d'Ivoire").countryCode).toBe('CI')
    expect(parsePlaceLabel('Dakar, Senegal').countryCode).toBe('SN')
  })
  it('pays inconnu : la ville est le dernier segment', () => {
    expect(parsePlaceLabel('Rue 12, Quelque part')).toEqual({ city: 'Quelque part', countryCode: null })
  })
  it('libellé réduit au pays : pas de ville', () => {
    expect(parsePlaceLabel('France')).toEqual({ city: '', countryCode: 'FR' })
  })
  it('libellé vide', () => {
    expect(parsePlaceLabel('')).toEqual({ city: '', countryCode: null })
  })
})

describe('pays et fuseaux', () => {
  it('findCountry par code, nom ou vide', () => {
    expect(findCountry('sn')?.code).toBe('SN')
    expect(findCountry('Mali')?.code).toBe('ML')
    expect(findCountry('')).toBeNull()
    expect(findCountry('Atlantide')).toBeNull()
  })
  it('timezoneForCountry', () => {
    expect(timezoneForCountry('CI')).toBe('Africa/Abidjan')
    expect(timezoneForCountry('ZZ')).toBeNull()
  })
  it('TIMEZONES sans doublon', () => {
    expect(new Set(TIMEZONES).size).toBe(TIMEZONES.length)
    expect(TIMEZONES).toContain('Europe/Paris')
  })
})

describe('erreurs du back', () => {
  it('code connu : message en français', () => {
    expect(societeErrorMessage({ data: { code: 'user-not-found' } }, 'x')).toContain('Aucun compte Yadony')
  })
  it('code inconnu : detail non technique', () => {
    expect(societeErrorMessage({ data: { code: 'zzz', detail: 'Magasin plein.' } }, 'x')).toBe('Magasin plein.')
  })
  it('detail technique : repli', () => {
    expect(societeErrorMessage({ data: { detail: '[POST] https://api/x: 500' } }, 'Repli')).toBe('Repli')
  })
  it('aucune donnée : repli', () => {
    expect(societeErrorMessage(new Error('boom'), 'Repli')).toBe('Repli')
  })
  it('storeFieldFor et problemCode', () => {
    expect(storeFieldFor({ data: { code: 'store-hours-invalid' } })).toBe('hours')
    expect(storeFieldFor({ data: { code: 'store-phone-invalid' } })).toBe('phone')
    expect(storeFieldFor({ data: { code: 'store-timezone-invalid' } })).toBe('timezone')
    expect(storeFieldFor({ data: { code: 'autre' } })).toBeNull()
    expect(storeFieldFor({})).toBeNull()
    expect(problemCode({ data: { code: 'a' } })).toBe('a')
  })
  it('httpStatusOf', () => {
    expect(httpStatusOf({ status: 409 })).toBe(409)
    expect(httpStatusOf({ statusCode: 404 })).toBe(404)
    expect(httpStatusOf({ response: { status: 403 } })).toBe(403)
    expect(httpStatusOf(null)).toBeNull()
    expect(httpStatusOf({ status: 'x' })).toBeNull()
  })
})
