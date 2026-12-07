import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockApiFn = vi.fn()

vi.mock('@/composables/useApi', () => ({
  useApi: () => mockApiFn,
  _resetApiInstance: vi.fn(),
}))

import {
  externalParcelsService,
  problemCode,
  problemExtension,
} from '@/features/external-parcels/services/externalParcelsService'

function rawParcel(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    announcementId: 'trip-1',
    trackingNumber: 'YD-EXT-0001',
    status: 'WITH_TRAVELER',
    weightKg: 12.5,
    contentCategory: 'Vêtements',
    photoUrl: 'https://cdn.test/p1.jpg',
    senderName: 'Awa Diop',
    senderPhone: '+221771234567',
    recipientName: 'Moussa Diop',
    recipientPhone: '+33612345678',
    createdAt: '2026-12-01T10:00:00',
    arrivedAt: null,
    deliveredAt: null,
    ...overrides,
  }
}

describe('externalParcelsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('listForTrip lit le bon chemin et mappe les colis', async () => {
    mockApiFn.mockResolvedValue([rawParcel(), rawParcel({ id: 'p2', weightKg: '3.25', status: 'DELIVERED', photoUrl: undefined })])
    const list = await externalParcelsService().listForTrip('trip-1')
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-1/external-parcels')
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ id: 'p1', status: 'WITH_TRAVELER', weightKg: 12.5, photoUrl: 'https://cdn.test/p1.jpg', arrivedAt: null })
    expect(list[1]).toMatchObject({ id: 'p2', weightKg: 3.25, status: 'DELIVERED', photoUrl: null })
  })

  it('un statut inconnu devient UNKNOWN et un poids illisible 0', async () => {
    mockApiFn.mockResolvedValue([rawParcel({ status: 'LOST_IN_SPACE', weightKg: 'abc', arrivedAt: undefined, deliveredAt: undefined })])
    const [p] = await externalParcelsService().listForTrip('trip-1')
    expect(p!.status).toBe('UNKNOWN')
    expect(p!.weightKg).toBe(0)
    expect(p!.arrivedAt).toBeNull()
    expect(p!.deliveredAt).toBeNull()
  })

  it('uploadPhoto envoie un FormData (champ file) avec la query announcementId et rend la clé', async () => {
    mockApiFn.mockResolvedValue({ key: 'external/trip-1/1.jpg', url: 'https://cdn.test/1.jpg' })
    const file = new File(['x'], 'colis.jpg', { type: 'image/jpeg' })
    const key = await externalParcelsService().uploadPhoto('trip-1', file)
    expect(key).toBe('external/trip-1/1.jpg')
    const [path, opts] = mockApiFn.mock.calls[0]!
    expect(path).toBe('/external-parcels/photos')
    expect(opts.method).toBe('POST')
    expect(opts.query).toEqual({ announcementId: 'trip-1' })
    expect(opts.body).toBeInstanceOf(FormData)
    expect((opts.body as FormData).get('file')).toBeInstanceOf(File)
  })

  it('create poste le brouillon et mappe la réponse', async () => {
    mockApiFn.mockResolvedValue(rawParcel())
    const draft = {
      photoKey: 'k', weightKg: 12.5, contentCategory: 'Vêtements',
      senderName: 'Awa Diop', senderPhone: '+221771234567',
      recipientName: 'Moussa Diop', recipientPhone: '+33612345678',
    }
    const created = await externalParcelsService().create('trip-1', draft)
    expect(mockApiFn).toHaveBeenCalledWith('/announcements/trip-1/external-parcels', { method: 'POST', body: draft })
    expect(created.id).toBe('p1')
  })

  it('share lit le lien de partage', async () => {
    const share = {
      trackingUrl: 'https://yadony.com/c/abc', appUrl: 'https://yadony.com/app',
      senderMessage: 'm1', recipientArrivalMessage: 'm2',
      senderPhone: '+221771234567', recipientPhone: '+33612345678',
    }
    mockApiFn.mockResolvedValue(share)
    expect(await externalParcelsService().share('p1')).toEqual(share)
    expect(mockApiFn).toHaveBeenCalledWith('/external-parcels/p1/share')
  })

  it.each(['deliver', 'return', 'cancel'] as const)('transition %s poste sur le bon chemin', async (action) => {
    mockApiFn.mockResolvedValue(rawParcel({ status: 'DELIVERED' }))
    const result = await externalParcelsService().transition('p1', action)
    expect(mockApiFn).toHaveBeenCalledWith(`/external-parcels/p1/${action}`, { method: 'POST' })
    expect(result.status).toBe('DELIVERED')
  })

  it("l'erreur du réseau remonte telle quelle", async () => {
    const err = Object.assign(new Error('boom'), { status: 500 })
    mockApiFn.mockRejectedValue(err)
    await expect(externalParcelsService().listForTrip('t')).rejects.toBe(err)
  })
})

describe('problemCode / problemExtension', () => {
  const err = { data: { code: 'weight-exceeds-capacity', remainingKg: 4.5 } }

  it('lit le code du problème', () => {
    expect(problemCode(err)).toBe('weight-exceeds-capacity')
  })

  it('rend null sans code ou sans corps', () => {
    expect(problemCode({})).toBeNull()
    expect(problemCode(null)).toBeNull()
    expect(problemCode({ data: 'texte' })).toBeNull()
    expect(problemCode({ data: { code: 12 } })).toBeNull()
  })

  it("lit une extension par sa clé, undefined si absente", () => {
    expect(problemExtension(err, 'remainingKg')).toBe(4.5)
    expect(problemExtension(err, 'autre')).toBeUndefined()
    expect(problemExtension(null, 'remainingKg')).toBeUndefined()
    expect(problemExtension({ data: 'x' }, 'remainingKg')).toBeUndefined()
  })
})
