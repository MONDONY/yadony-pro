// Pays, fuseaux et lecture d'une adresse pour un magasin.
// Le back (`/addresses/details`) renvoie la ville et le pays (code ISO-2) lus dans la réponse de Google :
// on s'en sert d'abord. L'analyse du libellé n'est qu'un repli (ancien serveur, composant absent).

export interface CountryOption {
  code: string
  name: string
}

// Repli si `Intl.DisplayNames` manque : les pays de la diaspora servie par Yadony.
const FALLBACK_COUNTRIES: CountryOption[] = [
  ['FR', 'France'], ['BE', 'Belgique'], ['CH', 'Suisse'], ['SN', 'Sénégal'], ['CI', 'Côte d’Ivoire'],
  ['ML', 'Mali'], ['CM', 'Cameroun'], ['GN', 'Guinée'], ['BF', 'Burkina Faso'], ['TG', 'Togo'],
  ['BJ', 'Bénin'], ['NE', 'Niger'], ['MR', 'Mauritanie'], ['GA', 'Gabon'], ['CG', 'Congo'],
  ['CD', 'RD Congo'], ['MA', 'Maroc'], ['DZ', 'Algérie'], ['TN', 'Tunisie'], ['ES', 'Espagne'],
  ['IT', 'Italie'], ['DE', 'Allemagne'], ['GB', 'Royaume-Uni'],
].map(([code, name]) => ({ code: code!, name: name! }))

// Régions « techniques » et codes ISO retirés (FX, UK, SU...) que `Intl.DisplayNames` sait nommer mais qui ne sont
// pas des pays à proposer : ils feraient doublon avec FR, GB, RU...
const NOT_COUNTRIES = new Set([
  'AC', 'CP', 'DG', 'EA', 'EU', 'EZ', 'IC', 'QO', 'TA', 'UN', 'XA', 'XB', 'ZZ',
  'AN', 'BU', 'CS', 'DD', 'DY', 'FX', 'HV', 'NH', 'RH', 'SU', 'TP', 'UK', 'VD', 'YD', 'YU', 'ZR',
])

// Noms usuels qui ne figurent pas dans les noms officiels français et anglais.
const COUNTRY_ALIASES: Record<string, string> = { 'ivory coast': 'CI', 'republique democratique du congo': 'CD', 'rdc': 'CD' }

let countriesCache: CountryOption[] | null = null
let displayFr: Intl.DisplayNames | null = null
let displayEn: Intl.DisplayNames | null = null

function displayNames(locale: 'fr' | 'en'): Intl.DisplayNames | null {
  if (typeof Intl === 'undefined' || typeof Intl.DisplayNames !== 'function') return null
  try {
    if (locale === 'fr') return (displayFr ??= new Intl.DisplayNames(['fr'], { type: 'region' }))
    return (displayEn ??= new Intl.DisplayNames(['en'], { type: 'region' }))
  } catch {
    return null
  }
}

/** Tous les pays (code ISO-2 et nom français), triés par nom. */
export function allCountries(): CountryOption[] {
  if (countriesCache) return countriesCache
  const fr = displayNames('fr')
  if (!fr) {
    countriesCache = FALLBACK_COUNTRIES
    return countriesCache
  }
  const list: CountryOption[] = []
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b)
      if (NOT_COUNTRIES.has(code)) continue
      let name: string | undefined
      try {
        name = fr.of(code)
      } catch {
        continue
      }
      if (name && name !== code) list.push({ code, name })
    }
  }
  countriesCache = list.sort((x, y) => x.name.localeCompare(y.name, 'fr'))
  return countriesCache
}

/** Nom français d'un pays ; le code lui-même si on ne le connaît pas. */
export function countryName(code: string): string {
  return allCountries().find(c => c.code === code)?.name ?? code
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .toLowerCase()
    .trim()
}

let nameIndex: Map<string, string> | null = null

function countryByName(): Map<string, string> {
  if (nameIndex) return nameIndex
  const index = new Map<string, string>()
  const en = displayNames('en')
  for (const c of allCountries()) {
    index.set(normalize(c.name), c.code)
    index.set(c.code.toLowerCase(), c.code)
    const english = en?.of(c.code)
    if (english) index.set(normalize(english), c.code)
  }
  for (const [alias, code] of Object.entries(COUNTRY_ALIASES)) index.set(alias, code)
  nameIndex = index
  return index
}

/** Pays par code ISO-2 ou par nom (français ou anglais, accents et apostrophes indifférents). */
export function findCountry(nameOrCode: string): CountryOption | null {
  const wanted = normalize(nameOrCode)
  if (!wanted) return null
  const code = countryByName().get(wanted)
  return code ? (allCountries().find(c => c.code === code) ?? null) : null
}

// Fuseau par défaut des pays qui n'en ont qu'un. Les autres (États-Unis, Canada, Russie...) : à choisir à la main.
const DEFAULT_TIMEZONE: Record<string, string> = {
  FR: 'Europe/Paris', BE: 'Europe/Brussels', CH: 'Europe/Zurich', LU: 'Europe/Luxembourg', NL: 'Europe/Amsterdam',
  MC: 'Europe/Monaco', ES: 'Europe/Madrid', PT: 'Europe/Lisbon', IT: 'Europe/Rome', DE: 'Europe/Berlin',
  GB: 'Europe/London', TR: 'Europe/Istanbul',
  SN: 'Africa/Dakar', CI: 'Africa/Abidjan', ML: 'Africa/Bamako', CM: 'Africa/Douala', GN: 'Africa/Conakry',
  BF: 'Africa/Ouagadougou', TG: 'Africa/Lome', BJ: 'Africa/Porto-Novo', NE: 'Africa/Niamey',
  MR: 'Africa/Nouakchott', GA: 'Africa/Libreville', CG: 'Africa/Brazzaville', MA: 'Africa/Casablanca',
  DZ: 'Africa/Algiers', TN: 'Africa/Tunis', GM: 'Africa/Banjul', GW: 'Africa/Bissau', SL: 'Africa/Freetown',
  LR: 'Africa/Monrovia', GH: 'Africa/Accra', NG: 'Africa/Lagos', TD: 'Africa/Ndjamena', CF: 'Africa/Bangui',
  GQ: 'Africa/Malabo', DJ: 'Africa/Djibouti', EG: 'Africa/Cairo', CV: 'Atlantic/Cape_Verde',
  MG: 'Indian/Antananarivo', MU: 'Indian/Mauritius', KM: 'Indian/Comoro',
}

export function timezoneForCountry(code: string): string | null {
  return DEFAULT_TIMEZONE[code] ?? null
}

const FALLBACK_TIMEZONES = [...new Set(Object.values(DEFAULT_TIMEZONE))]

let timezonesCache: string[] | null = null

/** Tous les fuseaux IANA connus du navigateur ; repli sur ceux des pays ci-dessus si l'API manque. */
export function allTimezones(): string[] {
  if (timezonesCache) return timezonesCache
  let supported: string[] = []
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    if (typeof intl.supportedValuesOf === 'function') supported = intl.supportedValuesOf('timeZone')
  } catch {
    supported = []
  }
  // Les fuseaux par défaut des pays sont toujours proposés, même si le navigateur les range sous un autre nom.
  timezonesCache = [...new Set([...supported, ...FALLBACK_TIMEZONES])].sort()
  return timezonesCache
}

export interface ParsedPlace {
  city: string
  countryCode: string | null
}

// Code Plus de Google (« XQ5G+2F ») collé devant le nom de la ville.
const PLUS_CODE = /^[A-Z0-9]{4,8}\+[A-Z0-9]{2,3}\s*/i

/**
 * Repli : « 12 rue X, 69001 Lyon, France » donne la ville « Lyon » et le pays « FR ». Le dernier segment est le
 * pays s'il est connu ; la ville est le segment qui le précède, sans code postal ni code Plus.
 */
export function parsePlaceLabel(label: string): ParsedPlace {
  const parts = label.split(',').map(p => p.trim()).filter(Boolean)
  if (parts.length === 0) return { city: '', countryCode: null }
  const country = findCountry(parts[parts.length - 1]!)
  const cityPart = country ? (parts.length >= 2 ? parts[parts.length - 2]! : '') : parts[parts.length - 1]!
  const city = cityPart.replace(/^[\d\s-]+/, '').replace(PLUS_CODE, '').trim()
  return { city, countryCode: country?.code ?? null }
}

export interface ResolvedPlace {
  city: string
  /** Code ISO-2, ou vide si le pays n'a pas pu être déterminé. */
  country: string
  /** Fuseau par défaut du pays, ou vide (pays inconnu ou à plusieurs fuseaux). */
  timezone: string
}

/**
 * Ville, pays et fuseau d'une adresse choisie. Le pays et la ville du back passent avant l'analyse du libellé.
 * Rien n'est repris d'un choix précédent : pays inconnu = pays et fuseau vides, à renseigner à la main.
 */
export function resolvePlace(place: { label: string; city?: string | null; country?: string | null }): ResolvedPlace {
  const parsed = parsePlaceLabel(place.label)
  const fromBack = place.country ? findCountry(place.country.trim())?.code ?? null : null
  const country = fromBack ?? parsed.countryCode ?? ''
  const city = place.city?.trim() || parsed.city
  return { city, country, timezone: country ? (timezoneForCountry(country) ?? '') : '' }
}

/** Sépare « 12 rue X, Paris (Porte B) » en adresse et complément. Sans parenthèse finale, le complément est vide. */
export function splitComplement(addressLabel: string): { label: string; complement: string } {
  const m = /^(.*\S)\s+\(([^()]+)\)$/.exec(addressLabel.trim())
  return m ? { label: m[1]!, complement: m[2]!.trim() } : { label: addressLabel, complement: '' }
}
