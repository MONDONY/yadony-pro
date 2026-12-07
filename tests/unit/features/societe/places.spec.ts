import { describe, it, expect, vi } from 'vitest'
import {
  allCountries, allTimezones, countryName, findCountry, parsePlaceLabel, resolvePlace, splitComplement,
  timezoneForCountry,
} from '@/features/societe/lib/places'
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
  it('Genève, Suisse : ville et pays reconnus (pays hors de l’ancienne liste fermée)', () => {
    expect(parsePlaceLabel('Genève, Suisse')).toEqual({ city: 'Genève', countryCode: 'CH' })
  })
  it('code Plus collé devant la ville : « XQ5G+2F Dakar »', () => {
    expect(parsePlaceLabel('XQ5G+2F Dakar, Sénégal')).toEqual({ city: 'Dakar', countryCode: 'SN' })
    expect(parsePlaceLabel('XQ5G+2F Dakar')).toEqual({ city: 'Dakar', countryCode: null })
  })
  it('libellé vide', () => {
    expect(parsePlaceLabel('')).toEqual({ city: '', countryCode: null })
  })
})

describe('pays et fuseaux', () => {
  it('liste complète : des centaines de pays en français, sans doublon ni code retiré', () => {
    const all = allCountries()
    expect(all.length).toBeGreaterThan(200)
    expect(all.find(c => c.code === 'CH')?.name).toBe('Suisse')
    expect(all.find(c => c.code === 'SN')?.name).toBe('Sénégal')
    expect(new Set(all.map(c => c.name)).size).toBe(all.length)
    expect(all.some(c => ['FX', 'UK', 'ZZ', 'EU'].includes(c.code))).toBe(false)
    expect([...all].sort((a, b) => a.name.localeCompare(b.name, 'fr'))).toEqual(all)
  })
  it('countryName : nom français, ou le code s’il est inconnu', () => {
    expect(countryName('CI')).toBe('Côte d’Ivoire')
    expect(countryName('QQ')).toBe('QQ')
  })
  it('findCountry par code, nom français ou anglais, apostrophes et accents indifférents', () => {
    expect(findCountry('sn')?.code).toBe('SN')
    expect(findCountry('Mali')?.code).toBe('ML')
    expect(findCountry('Switzerland')?.code).toBe('CH')
    expect(findCountry('Ivory Coast')?.code).toBe('CI')
    expect(findCountry('RDC')?.code).toBe('CD')
    expect(findCountry('')).toBeNull()
    expect(findCountry('Atlantide')).toBeNull()
  })
  it('timezoneForCountry : un fuseau pour les pays qui n’en ont qu’un, sinon rien', () => {
    expect(timezoneForCountry('CI')).toBe('Africa/Abidjan')
    expect(timezoneForCountry('CH')).toBe('Europe/Zurich')
    expect(timezoneForCountry('US')).toBeNull()
    expect(timezoneForCountry('ZZ')).toBeNull()
  })
  it('allTimezones : liste du navigateur, triée, sans doublon, avec les fuseaux des pays', () => {
    const tz = allTimezones()
    expect(tz.length).toBeGreaterThan(300)
    expect(new Set(tz).size).toBe(tz.length)
    expect(tz).toContain('Europe/Paris')
    expect(tz).toContain('Africa/Douala')
  })
})

describe('repli sans Intl.DisplayNames ni supportedValuesOf', () => {
  it('liste courte de pays et fuseaux des pays', async () => {
    vi.resetModules()
    const display = Intl.DisplayNames
    const supported = (Intl as unknown as { supportedValuesOf?: unknown }).supportedValuesOf
    ;(Intl as unknown as { DisplayNames?: unknown }).DisplayNames = undefined
    ;(Intl as unknown as { supportedValuesOf?: unknown }).supportedValuesOf = undefined
    try {
      const mod = await import('@/features/societe/lib/places')
      expect(mod.allCountries().map(c => c.code)).toContain('CH')
      expect(mod.allCountries().length).toBeLessThan(40)
      expect(mod.findCountry('Suisse')?.code).toBe('CH')
      expect(mod.allTimezones()).toContain('Europe/Zurich')
      expect(mod.allTimezones().length).toBeLessThan(60)
    } finally {
      ;(Intl as unknown as { DisplayNames?: unknown }).DisplayNames = display
      ;(Intl as unknown as { supportedValuesOf?: unknown }).supportedValuesOf = supported
    }
  })

  it('supportedValuesOf qui lève : repli', async () => {
    vi.resetModules()
    const supported = (Intl as unknown as { supportedValuesOf?: unknown }).supportedValuesOf
    ;(Intl as unknown as { supportedValuesOf?: unknown }).supportedValuesOf = () => { throw new Error('x') }
    try {
      const mod = await import('@/features/societe/lib/places')
      expect(mod.allTimezones()).toContain('Europe/Paris')
    } finally {
      ;(Intl as unknown as { supportedValuesOf?: unknown }).supportedValuesOf = supported
    }
  })
})

describe('resolvePlace : le back d’abord, le libellé en repli', () => {
  it('ville et pays du back (Genève, Suisse), fuseau du pays', () => {
    expect(resolvePlace({ label: 'Rue du Rhône 1, 1204 Genève, Suisse', city: 'Genève', country: 'CH' }))
      .toEqual({ city: 'Genève', country: 'CH', timezone: 'Europe/Zurich' })
  })
  it('le pays du back l’emporte sur le libellé, en minuscules aussi', () => {
    expect(resolvePlace({ label: 'Dakar, France', city: 'Dakar', country: 'sn' }).country).toBe('SN')
  })
  it('sans ville ni pays du back : analyse du libellé (« XQ5G+2F Dakar, Sénégal »)', () => {
    expect(resolvePlace({ label: 'XQ5G+2F Dakar, Sénégal' }))
      .toEqual({ city: 'Dakar', country: 'SN', timezone: 'Africa/Dakar' })
  })
  it('pays du back inconnu : repli sur le libellé', () => {
    expect(resolvePlace({ label: 'Lyon, France', country: '??' }).country).toBe('FR')
  })
  it('pays introuvable partout : pays et fuseau vides, jamais ceux d’avant', () => {
    expect(resolvePlace({ label: 'Rue 12, Quelque part' })).toEqual({ city: 'Quelque part', country: '', timezone: '' })
  })
  it('pays connu mais à plusieurs fuseaux : fuseau vide', () => {
    expect(resolvePlace({ label: 'Montréal, Canada', city: 'Montréal', country: 'CA' }))
      .toEqual({ city: 'Montréal', country: 'CA', timezone: '' })
  })
})

describe('splitComplement', () => {
  it('sépare le complément entre parenthèses de fin de libellé', () => {
    expect(splitComplement('12 rue X, Paris (Porte B)')).toEqual({ label: '12 rue X, Paris', complement: 'Porte B' })
  })
  it('sans parenthèse finale : rien à séparer', () => {
    expect(splitComplement('12 rue X, Paris')).toEqual({ label: '12 rue X, Paris', complement: '' })
    expect(splitComplement('12 rue (bis) X')).toEqual({ label: '12 rue (bis) X', complement: '' })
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
  it('délai de réinvitation : message neutre, sans durée ni reproche', () => {
    expect(societeErrorMessage({ data: { code: 'company-invitation-cooldown' } }, 'x'))
      .toBe('Cette personne ne peut pas être réinvitée pour l’instant. Réessayez dans quelques jours.')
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
