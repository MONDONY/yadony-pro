import type { GuichetParcel } from '@/features/guichet/types'

/** Un trajet qui part de ce magasin, avec les colis prêts à remettre au voyageur. */
export interface TripGroup {
  announcementId: string
  routeLabel: string | null
  departureDate: string | null
  /** Colis à remettre : `tripParcelCount` du back (Yadony et hors Yadony au magasin), sinon ceux de la liste. */
  count: number
  rows: GuichetParcel[]
}

function byDate(a: { departureDate: string | null; routeLabel: string | null }, b: { departureDate: string | null; routeLabel: string | null }): number {
  return (a.departureDate ?? '').localeCompare(b.departureDate ?? '') || (a.routeLabel ?? '').localeCompare(b.routeLabel ?? '')
}

/** Colis regroupés par trajet (`announcementId`) ; les lignes sans trajet sont ignorées. */
export function groupByTrip(rows: readonly GuichetParcel[]): TripGroup[] {
  const groups = new Map<string, TripGroup>()
  for (const r of rows) {
    if (!r.announcementId) continue
    let g = groups.get(r.announcementId)
    if (!g) {
      g = { announcementId: r.announcementId, routeLabel: r.routeLabel, departureDate: r.departureDate, count: 0, rows: [] }
      groups.set(r.announcementId, g)
    }
    g.rows.push(r)
    if (r.tripParcelCount != null) g.count = Math.max(g.count, r.tripParcelCount)
  }
  for (const g of groups.values()) g.count = Math.max(g.count, g.rows.length)
  return [...groups.values()].sort(byDate)
}

/** Trajets qui partent de ce magasin (toutes lignes du côté départ), pour « Nouveau colis ». */
export function departureTrips(rows: readonly GuichetParcel[]): Array<Pick<TripGroup, 'announcementId' | 'routeLabel' | 'departureDate'>> {
  const trips = new Map<string, Pick<TripGroup, 'announcementId' | 'routeLabel' | 'departureDate'>>()
  for (const r of rows) {
    if (r.side !== 'DEPARTURE' || !r.announcementId || trips.has(r.announcementId)) continue
    trips.set(r.announcementId, { announcementId: r.announcementId, routeLabel: r.routeLabel, departureDate: r.departureDate })
  }
  return [...trips.values()].sort(byDate)
}
