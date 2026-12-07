import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ExternalParcel } from '@/features/external-parcels/types'

const svc = {
  listForTrip: vi.fn(),
  uploadPhoto: vi.fn(),
  create: vi.fn(),
  share: vi.fn(),
  transition: vi.fn(),
}

vi.mock('@/features/external-parcels/services/externalParcelsService', async (orig) => ({
  ...(await orig<typeof import('@/features/external-parcels/services/externalParcelsService')>()),
  externalParcelsService: () => svc,
}))

import { useTripExternalParcels } from '@/features/external-parcels/composables/useTripExternalParcels'

function parcel(over: Partial<ExternalParcel> = {}): ExternalParcel {
  return {
    id: 'p1', announcementId: 't1', trackingNumber: 'N1', status: 'WITH_TRAVELER', weightKg: 5,
    contentCategory: 'Vêtements', photoUrl: null, senderName: 'A', senderPhone: '+221771234567',
    recipientName: 'B', recipientPhone: '+33612345678', createdAt: '2026-12-01T00:00:00',
    arrivedAt: null, deliveredAt: null, ...over,
  }
}

describe('useTripExternalParcels', () => {
  beforeEach(() => vi.resetAllMocks())

  it('load : idle puis loaded avec la liste', async () => {
    svc.listForTrip.mockResolvedValue([parcel()])
    const { parcels, status, load } = useTripExternalParcels('t1')
    expect(status.value).toBe('idle')
    const p = load()
    expect(status.value).toBe('loading')
    await p
    expect(status.value).toBe('loaded')
    expect(parcels.value).toHaveLength(1)
    expect(svc.listForTrip).toHaveBeenCalledWith('t1')
  })

  it('load : 404 rend l\'état unavailable, sans erreur', async () => {
    svc.listForTrip.mockRejectedValue({ status: 404, data: { code: 'feature-disabled' } })
    const { status, parcels, load } = useTripExternalParcels('t1')
    await load()
    expect(status.value).toBe('unavailable')
    expect(parcels.value).toEqual([])
  })

  it('load : 404 lu aussi sous statusCode ou response.status', async () => {
    svc.listForTrip.mockRejectedValueOnce({ statusCode: 404 })
    const a = useTripExternalParcels('t1')
    await a.load()
    expect(a.status.value).toBe('unavailable')
    svc.listForTrip.mockRejectedValueOnce({ response: { status: 404 } })
    const b = useTripExternalParcels('t1')
    await b.load()
    expect(b.status.value).toBe('unavailable')
  })

  it('load : une autre erreur rend l\'état error', async () => {
    svc.listForTrip.mockRejectedValue({ status: 500 })
    const { status, load } = useTripExternalParcels('t1')
    await load()
    expect(status.value).toBe('error')
  })

  it('act : remplace le colis par sa version à jour et rend done', async () => {
    svc.listForTrip.mockResolvedValue([parcel(), parcel({ id: 'p2' })])
    svc.transition.mockResolvedValue(parcel({ status: 'DELIVERED' }))
    const { parcels, load, act, actionError } = useTripExternalParcels('t1')
    await load()
    expect(await act('p1', 'deliver')).toBe('done')
    expect(svc.transition).toHaveBeenCalledWith('p1', 'deliver')
    expect(parcels.value[0]!.status).toBe('DELIVERED')
    expect(parcels.value[1]!.status).toBe('WITH_TRAVELER')
    expect(actionError.value).toBeNull()
  })

  it('act : 409 relit la liste, rend conflict avec « Ce colis a déjà changé. »', async () => {
    svc.listForTrip.mockResolvedValueOnce([parcel()]).mockResolvedValueOnce([parcel({ status: 'DELIVERED' })])
    svc.transition.mockRejectedValue({ status: 409, data: { code: 'external-parcel-invalid-transition' } })
    const { parcels, load, act, actionError } = useTripExternalParcels('t1')
    await load()
    expect(await act('p1', 'cancel')).toBe('conflict')
    expect(actionError.value).toBe('Ce colis a déjà changé.')
    expect(parcels.value[0]!.status).toBe('DELIVERED')
  })

  it('act : sur un 409, le détail du back remplace le texte générique', async () => {
    svc.listForTrip.mockResolvedValue([parcel()])
    svc.transition.mockRejectedValue({ status: 409, data: { code: 'external-parcel-invalid-transition', detail: 'Le trajet est déjà parti.' } })
    const { load, act, actionError } = useTripExternalParcels('t1')
    await load()
    expect(await act('p1', 'cancel')).toBe('conflict')
    expect(actionError.value).toBe('Le trajet est déjà parti.')
  })

  it('act : une autre erreur rend false avec un message générique', async () => {
    svc.listForTrip.mockResolvedValue([parcel()])
    svc.transition.mockRejectedValue({ status: 500 })
    const { load, act, actionError } = useTripExternalParcels('t1')
    await load()
    expect(await act('p1', 'return')).toBe('failed')
    expect(actionError.value).toBe('Action impossible pour le moment. Réessayez.')
  })

  it('act : une action déjà en cours sur le même colis est ignorée', async () => {
    svc.listForTrip.mockResolvedValue([parcel()])
    let release!: (p: ExternalParcel) => void
    svc.transition.mockReturnValue(new Promise<ExternalParcel>((r) => { release = r }))
    const { load, act, busyId } = useTripExternalParcels('t1')
    await load()
    const first = act('p1', 'deliver')
    expect(busyId.value).toBe('p1')
    expect(await act('p1', 'deliver')).toBe('failed')
    release(parcel({ status: 'DELIVERED' }))
    expect(await first).toBe('done')
    expect(busyId.value).toBeNull()
    expect(svc.transition).toHaveBeenCalledTimes(1)
  })

  it('add : place le colis créé en tête de liste', async () => {
    svc.listForTrip.mockResolvedValue([parcel()])
    const { parcels, load, add } = useTripExternalParcels('t1')
    await load()
    add(parcel({ id: 'p9' }))
    expect(parcels.value.map((p) => p.id)).toEqual(['p9', 'p1'])
    expect(useTripExternalParcels('t1').status.value).toBe('idle')
  })
})
