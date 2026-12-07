import type { DayKey, OpeningHours, TimeRange } from '@/features/societe/types/index'

export const DAYS: { key: DayKey; label: string }[] = [
  { key: 'monday', label: 'Lundi' },
  { key: 'tuesday', label: 'Mardi' },
  { key: 'wednesday', label: 'Mercredi' },
  { key: 'thursday', label: 'Jeudi' },
  { key: 'friday', label: 'Vendredi' },
  { key: 'saturday', label: 'Samedi' },
  { key: 'sunday', label: 'Dimanche' },
]

/** Au plus 3 plages par jour, comme le back (StoreHours). */
export const MAX_RANGES_PER_DAY = 3

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Un jour tel qu'on l'édite : fermé, ou ouvert avec ses plages (au moins une pour être valide). */
export interface DayDraft {
  closed: boolean
  ranges: TimeRange[]
}

export type HoursDraft = Record<DayKey, DayDraft>

/** Brouillon d'un nouveau magasin : du lundi au samedi 10h-18h, dimanche fermé. */
export function defaultHoursDraft(): HoursDraft {
  const draft = {} as HoursDraft
  for (const { key } of DAYS) {
    draft[key] = key === 'sunday'
      ? { closed: true, ranges: [] }
      : { closed: false, ranges: [{ open: '10:00', close: '18:00' }] }
  }
  return draft
}

/** Brouillon d'un magasin existant : un jour sans plage est fermé (règle du back). */
export function toDraft(hours: OpeningHours | null | undefined): HoursDraft {
  const draft = {} as HoursDraft
  for (const { key } of DAYS) {
    const ranges = hours?.[key] ?? []
    draft[key] = ranges.length === 0
      ? { closed: true, ranges: [] }
      : { closed: false, ranges: ranges.map(r => ({ open: r.open, close: r.close })) }
  }
  return draft
}

/** Horaires envoyés au back : les 7 jours, un jour fermé étant une liste vide. */
export function toOpeningHours(draft: HoursDraft): OpeningHours {
  const hours: OpeningHours = {}
  for (const { key } of DAYS) {
    const day = draft[key]
    hours[key] = day.closed ? [] : day.ranges.map(r => ({ open: r.open, close: r.close }))
  }
  return hours
}

/** Minutes depuis minuit ; une fermeture à « 00:00 » ou « 24:00 » vaut minuit de fin de journée. */
function minutes(time: string, isClose: boolean): number | null {
  if (time === '24:00') return isClose ? 24 * 60 : null
  const m = TIME.exec(time)
  if (!m) return null
  const value = Number(m[1]) * 60 + Number(m[2])
  return isClose && value === 0 ? 24 * 60 : value
}

/**
 * Valide les horaires avant l'appel : renvoie un message par jour fautif (clé = jour), vide si tout est bon.
 * Mêmes règles que le back : jour ouvert avec au moins une plage, 3 plages au plus, ouverture strictement avant
 * fermeture, plages sans chevauchement.
 */
export function validateOpeningHours(draft: HoursDraft): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const { key } of DAYS) {
    const day = draft[key]
    if (day.closed) continue
    if (day.ranges.length === 0) {
      errors[key] = 'Ajoutez une plage horaire ou marquez ce jour fermé.'
      continue
    }
    if (day.ranges.length > MAX_RANGES_PER_DAY) {
      errors[key] = `${MAX_RANGES_PER_DAY} plages au plus par jour.`
      continue
    }
    const parsed: { open: number; close: number }[] = []
    let message: string | null = null
    for (const range of day.ranges) {
      const open = minutes(range.open, false)
      const close = minutes(range.close, true)
      if (open === null || close === null) {
        message = 'Renseignez une heure d’ouverture et de fermeture.'
        break
      }
      if (open >= close) {
        message = 'La fermeture doit être après l’ouverture.'
        break
      }
      parsed.push({ open, close })
    }
    if (!message) {
      const sorted = [...parsed].sort((a, b) => a.open - b.open)
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i]!.open < sorted[i - 1]!.close) {
          message = 'Les plages ne doivent pas se chevaucher.'
          break
        }
      }
    }
    if (message) errors[key] = message
  }
  return errors
}

/** « 10:00 » → « 10h », « 12:30 » → « 12h30 » ; fermeture à minuit → « minuit ». */
export function formatTime(time: string, isClose = false): string {
  if (isClose && (time === '00:00' || time === '24:00')) return 'minuit'
  const [h, m] = time.split(':')
  const hour = String(Number(h))
  return m && m !== '00' ? `${hour}h${m}` : `${hour}h`
}

export function formatRanges(ranges: TimeRange[]): string {
  return [...ranges]
    .sort((a, b) => a.open.localeCompare(b.open))
    .map(r => `${formatTime(r.open)}-${formatTime(r.close, true)}`)
    .join(', ')
}

const WEEKDAY_TO_KEY: Record<string, DayKey> = {
  Mon: 'monday', Tue: 'tuesday', Wed: 'wednesday', Thu: 'thursday',
  Fri: 'friday', Sat: 'saturday', Sun: 'sunday',
}

/** Jour de la semaine à cet instant dans le fuseau du magasin (jamais celui du navigateur). */
export function dayKeyIn(timezone: string, now: Date): DayKey {
  let weekday: string
  try {
    weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: timezone }).format(now)
  } catch {
    weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(now)
  }
  return WEEKDAY_TO_KEY[weekday] ?? 'monday'
}

/** Horaires du jour pour une carte : « 10h-12h30, 14h-18h » ou « Fermé aujourd’hui ». */
export function todayLabel(hours: OpeningHours | null | undefined, timezone: string, now: Date = new Date()): string {
  const ranges = hours?.[dayKeyIn(timezone, now)] ?? []
  return ranges.length === 0 ? 'Fermé aujourd’hui' : formatRanges(ranges)
}
