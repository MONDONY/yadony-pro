// Pays et fuseaux proposés pour un magasin. L'autocomplétion d'adresse ne renvoie que
// libellé, latitude et longitude : la ville et le pays sont déduits du libellé puis
// restent modifiables dans le formulaire.

export interface CountryOption {
  code: string
  name: string
  timezone: string
  aliases?: string[]
}

export const COUNTRIES: CountryOption[] = [
  { code: 'FR', name: 'France', timezone: 'Europe/Paris' },
  { code: 'BE', name: 'Belgique', timezone: 'Europe/Brussels', aliases: ['Belgium'] },
  { code: 'SN', name: 'Sénégal', timezone: 'Africa/Dakar', aliases: ['Senegal'] },
  { code: 'CI', name: 'Côte d’Ivoire', timezone: 'Africa/Abidjan', aliases: ['Ivory Coast', 'Cote d Ivoire'] },
  { code: 'ML', name: 'Mali', timezone: 'Africa/Bamako' },
  { code: 'CM', name: 'Cameroun', timezone: 'Africa/Douala', aliases: ['Cameroon'] },
  { code: 'GN', name: 'Guinée', timezone: 'Africa/Conakry', aliases: ['Guinea'] },
  { code: 'BF', name: 'Burkina Faso', timezone: 'Africa/Ouagadougou' },
  { code: 'TG', name: 'Togo', timezone: 'Africa/Lome' },
  { code: 'BJ', name: 'Bénin', timezone: 'Africa/Porto-Novo', aliases: ['Benin'] },
  { code: 'NE', name: 'Niger', timezone: 'Africa/Niamey' },
  { code: 'MR', name: 'Mauritanie', timezone: 'Africa/Nouakchott', aliases: ['Mauritania'] },
  { code: 'GA', name: 'Gabon', timezone: 'Africa/Libreville' },
  { code: 'CG', name: 'Congo', timezone: 'Africa/Brazzaville' },
  { code: 'CD', name: 'RD Congo', timezone: 'Africa/Kinshasa', aliases: ['Democratic Republic of the Congo'] },
  { code: 'MA', name: 'Maroc', timezone: 'Africa/Casablanca', aliases: ['Morocco'] },
  { code: 'DZ', name: 'Algérie', timezone: 'Africa/Algiers', aliases: ['Algeria'] },
  { code: 'TN', name: 'Tunisie', timezone: 'Africa/Tunis', aliases: ['Tunisia'] },
  { code: 'ES', name: 'Espagne', timezone: 'Europe/Madrid', aliases: ['Spain'] },
  { code: 'IT', name: 'Italie', timezone: 'Europe/Rome', aliases: ['Italy'] },
  { code: 'DE', name: 'Allemagne', timezone: 'Europe/Berlin', aliases: ['Germany'] },
  { code: 'GB', name: 'Royaume-Uni', timezone: 'Europe/London', aliases: ['United Kingdom'] },
]

export const TIMEZONES: string[] = [...new Set(COUNTRIES.map(c => c.timezone))]

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .toLowerCase()
    .trim()
}

export function findCountry(name: string): CountryOption | null {
  const wanted = normalize(name)
  if (!wanted) return null
  return COUNTRIES.find(c =>
    c.code.toLowerCase() === wanted
    || normalize(c.name) === wanted
    || (c.aliases ?? []).some(a => normalize(a) === wanted),
  ) ?? null
}

export function timezoneForCountry(code: string): string | null {
  return COUNTRIES.find(c => c.code === code)?.timezone ?? null
}

export interface ParsedPlace {
  city: string
  countryCode: string | null
}

/**
 * « 12 rue X, 69001 Lyon, France » → ville « Lyon », pays « FR ». Le dernier segment est le pays s'il est connu ;
 * la ville est le segment qui le précède, débarrassé de son code postal.
 */
export function parsePlaceLabel(label: string): ParsedPlace {
  const parts = label.split(',').map(p => p.trim()).filter(Boolean)
  if (parts.length === 0) return { city: '', countryCode: null }
  const country = findCountry(parts[parts.length - 1]!)
  const cityPart = country ? (parts.length >= 2 ? parts[parts.length - 2]! : '') : parts[parts.length - 1]!
  const city = cityPart.replace(/^[\d\s-]+/, '').trim()
  return { city, countryCode: country?.code ?? null }
}
