import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const svc = {
  lookup: vi.fn(), listParcels: vi.fn(), journal: vi.fn(), notifyLink: vi.fn(),
  receive: vi.fn(), handOver: vi.fn(), markArrived: vi.fn(), deliverWithCode: vi.fn(), deliver: vi.fn(), handOverBatch: vi.fn(),
}
vi.mock('@/features/guichet/services/guichetService', async (orig) => ({
  ...(await orig<typeof import('@/features/guichet/services/guichetService')>()),
  guichetService: () => svc,
}))

import { useGuichet, alreadyDoneMessage } from '@/features/guichet/composables/useGuichet'
import { LookupRateLimitedError } from '@/features/guichet/services/guichetService'
import type { FoundLookup, GuichetParcel } from '@/features/guichet/types'

const emptyPage = { content: [], page: 0, size: 100, totalElements: 0, totalPages: 1, last: true }
const outcome = { replayed: false, at: null, actorName: null }

function found(over: Partial<FoundLookup> = {}): FoundLookup {
  return {
    match: 'FOUND', kind: 'APP', bidId: 'bid-1', externalParcelId: null, trackingNumber: 'DON-1', status: 'ACCEPTED',
    side: 'DEPARTURE', announcementId: 'a1', routeLabel: 'Lyon → Dakar', senderShortName: 'Awa D.', recipientShortName: null,
    actions: ['RECEIVE'], ...over,
  }
}

function row(over: Partial<GuichetParcel> = {}): GuichetParcel {
  return {
    bidId: 'b', externalParcelId: null, kind: 'APP', trackingNumber: 'DON-X', content: null, weightKg: null,
    senderShortName: null, recipientShortName: null, status: 'ACCEPTED', departureDate: null, routeLabel: null,
    canNotifyRecipient: false, side: 'DEPARTURE', announcementId: 'a1', tripParcelCount: null, ...over,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  Object.values(svc).forEach(f => f.mockReset())
  svc.listParcels.mockResolvedValue(emptyPage)
  svc.journal.mockResolvedValue([])
  svc.receive.mockResolvedValue(outcome)
  svc.handOver.mockResolvedValue(outcome)
  svc.markArrived.mockResolvedValue(outcome)
  svc.deliver.mockResolvedValue(outcome)
})
afterEach(() => { vi.useRealTimers() })

describe('useGuichet : lecture d’une saisie', () => {
  it('deux colis lus en moins d’une seconde : deux recherches distinctes, deux gestes en attente', async () => {
    svc.lookup.mockImplementation(async (_s: string, q: string) =>
      found({ bidId: `bid-${q}`, trackingNumber: q }))
    const g = useGuichet('s1')
    await Promise.all([g.handleScan('DON-A'), g.handleScan('DON-B')])
    expect(svc.lookup).toHaveBeenCalledTimes(2)
    expect(svc.lookup).toHaveBeenNthCalledWith(1, 's1', 'DON-A')
    expect(svc.lookup).toHaveBeenNthCalledWith(2, 's1', 'DON-B')
    expect(g.gestures.pending.value.map(p => p.detail)).toEqual(['DON-A', 'DON-B'])
  })

  it('saisie vide ou de retours chariot : aucune recherche', async () => {
    const g = useGuichet('s1')
    await g.handleScan('  \r\n ')
    expect(svc.lookup).not.toHaveBeenCalled()
  })

  it('RECEIVE dans Réception : « Colis reçu » programmé, envoyé après 8 s avec la provenance de la lecture', async () => {
    svc.lookup.mockResolvedValue(found())
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    expect(g.gestures.pending.value[0]).toMatchObject({ label: 'Colis reçu', detail: 'DON-1' })
    expect(g.feedback.value).toBeNull()
    expect(svc.receive).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(8000)
    expect(svc.receive).toHaveBeenCalledWith(
      { kind: 'APP', bidId: 'bid-1', externalParcelId: null, trackingNumber: 'DON-1' },
      { method: 'MANUAL' },
    )
    expect(g.notices.value[0]!.message).toBe('Colis reçu : DON-1')
    // Après le geste, listes et journal sont relus.
    expect(svc.journal).toHaveBeenCalled()
  })

  it('geste annulé pendant les 8 s : rien n’est envoyé', async () => {
    svc.lookup.mockResolvedValue(found())
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    g.gestures.undo(g.gestures.pending.value[0]!.id)
    await vi.advanceTimersByTimeAsync(20000)
    expect(svc.receive).not.toHaveBeenCalled()
    expect(g.notices.value).toHaveLength(0)
  })

  it('HAND_OVER dans Remise et MARK_ARRIVED dans Réception', async () => {
    const g = useGuichet('s1')
    g.tab.value = 'REMISE'
    svc.lookup.mockResolvedValueOnce(found({ actions: ['HAND_OVER'], status: 'HANDED_OVER' }))
    await g.handleScan('DON-1')
    g.tab.value = 'RECEPTION'
    svc.lookup.mockResolvedValueOnce(found({ bidId: 'bid-2', trackingNumber: 'DON-2', side: 'ARRIVAL', actions: ['MARK_ARRIVED'] }))
    await g.handleScan('DON-2')
    expect(g.gestures.pending.value.map(p => p.label)).toEqual(['Remis au voyageur', 'Arrivé au magasin'])
    await vi.advanceTimersByTimeAsync(8000)
    expect(svc.handOver).toHaveBeenCalledTimes(1)
    expect(svc.markArrived).toHaveBeenCalledTimes(1)
  })

  it('un colis hors Yadony est aiguillé avec son identifiant', async () => {
    svc.lookup.mockResolvedValue(found({ kind: 'EXTERNAL', bidId: null, externalParcelId: 'ext-1', trackingNumber: 'YD-1', actions: ['MARK_ARRIVED'], side: 'ARRIVAL' }))
    const g = useGuichet('s1')
    await g.handleScan('YD-1')
    await vi.advanceTimersByTimeAsync(8000)
    expect(svc.markArrived).toHaveBeenCalledWith(
      { kind: 'EXTERNAL', bidId: null, externalParcelId: 'ext-1', trackingNumber: 'YD-1' }, { method: 'MANUAL' },
    )
  })

  it('l’URL d’un QR est lue comme QR avec son jeton', async () => {
    svc.lookup.mockResolvedValue(found())
    const g = useGuichet('s1')
    await g.handleScan('https://yadony.com/tracking/123e4567-e89b-12d3-a456-426614174000/scan?k=tok')
    await vi.advanceTimersByTimeAsync(8000)
    expect(svc.receive.mock.calls[0]![1]).toEqual({ method: 'QR', qrToken: 'tok' })
  })

  it('le même colis lu deux fois : un seul geste, message « déjà en attente »', async () => {
    svc.lookup.mockResolvedValue(found())
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    await g.handleScan('DON-1')
    expect(g.gestures.pending.value).toHaveLength(1)
    expect(g.feedback.value).toEqual({ type: 'done', message: 'Ce colis est déjà en attente d’envoi.' })
  })

  it('geste d’un autre onglet : la carte propose les gestes, rien ne part seul', async () => {
    svc.lookup.mockResolvedValue(found({ actions: ['HAND_OVER'] }))
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    expect(g.gestures.pending.value).toHaveLength(0)
    expect(g.feedback.value).toMatchObject({ type: 'found', tab: 'RECEPTION' })
    expect(g.tabLabelOfFound(found({ actions: ['HAND_OVER'] }))).toBe('Remise')
    expect(g.tabLabelOfFound(found({ actions: [] }))).toBeNull()
  })

  it('Livraison : DELIVER et DELIVER_WITH_CODE ne partent jamais seuls', async () => {
    const g = useGuichet('s1')
    g.tab.value = 'LIVRAISON'
    svc.lookup.mockResolvedValueOnce(found({ kind: 'EXTERNAL', bidId: null, externalParcelId: 'e1', actions: ['DELIVER'], side: 'ARRIVAL' }))
    await g.handleScan('YD-1')
    svc.lookup.mockResolvedValueOnce(found({ actions: ['DELIVER_WITH_CODE'], side: 'ARRIVAL' }))
    await g.handleScan('DON-1')
    await vi.advanceTimersByTimeAsync(20000)
    expect(g.gestures.pending.value).toHaveLength(0)
    expect(svc.deliver).not.toHaveBeenCalled()
    expect(g.feedback.value).toMatchObject({ type: 'found', tab: 'LIVRAISON' })
  })

  it('colis d’un autre magasin : aucun geste, nom du magasin gardé', async () => {
    svc.lookup.mockResolvedValue({ match: 'OTHER_STORE', kind: 'APP', otherStoreName: 'La Guillotière, Lyon' })
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    expect(g.feedback.value).toEqual({ type: 'other-store', kind: 'APP', otherStoreName: 'La Guillotière, Lyon' })
    expect(g.gestures.pending.value).toHaveLength(0)
  })

  it('introuvable, trop de lectures, erreur du serveur', async () => {
    const g = useGuichet('s1')
    svc.lookup.mockResolvedValueOnce({ match: 'NOT_FOUND' })
    await g.handleScan('x')
    expect(g.feedback.value).toEqual({ type: 'not-found' })
    svc.lookup.mockRejectedValueOnce(new LookupRateLimitedError())
    await g.handleScan('x')
    expect(g.feedback.value).toEqual({ type: 'rate-limited' })
    svc.lookup.mockRejectedValueOnce({ status: 403, data: { code: 'wrong-store' } })
    await g.handleScan('x')
    expect(g.feedback.value).toEqual({ type: 'error', message: 'Ce magasin n’est pas le vôtre.' })
    svc.lookup.mockRejectedValueOnce(new Error('boom'))
    await g.handleScan('x')
    expect(g.feedback.value).toEqual({ type: 'error', message: 'Recherche impossible. Réessayez.' })
  })

  it('back sans le lot 3a : recherche dans la liste de l’onglet (q), TO_RECEIVE puis TO_DELIVER', async () => {
    svc.lookup.mockResolvedValue({ match: 'UNSUPPORTED' })
    svc.listParcels.mockResolvedValue({ ...emptyPage, content: [row({ trackingNumber: 'DON-1' })] })
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    expect(svc.listParcels).toHaveBeenCalledWith('s1', 'TO_RECEIVE', { q: 'DON-1' })
    expect(g.feedback.value).toMatchObject({ type: 'search', q: 'DON-1' })
    g.tab.value = 'LIVRAISON'
    await g.handleScan('DON-1')
    expect(svc.listParcels).toHaveBeenLastCalledWith('s1', 'TO_DELIVER', { q: 'DON-1' })
  })
})

describe('useGuichet : gestes par bouton', () => {
  it('part tout de suite et relit les listes', async () => {
    const g = useGuichet('s1')
    await g.runNow(found({ actions: ['HAND_OVER'] }), 'HAND_OVER', { method: 'MANUAL' })
    expect(svc.handOver).toHaveBeenCalledTimes(1)
    expect(g.feedback.value).toEqual({ type: 'done', message: 'Remis au voyageur : DON-1' })
    expect(g.busy.value).toBe(false)
    expect(svc.listParcels).toHaveBeenCalled()
  })

  it('colis déjà reçu : « Déjà reçu à … par Moussa »', async () => {
    svc.markArrived.mockResolvedValue({ replayed: true, at: '2026-12-07T09:15:00', actorName: 'Moussa' })
    const g = useGuichet('s1')
    await g.runNow(found({ actions: ['MARK_ARRIVED'] }), 'MARK_ARRIVED', { method: 'MANUAL' })
    expect((g.feedback.value as { message: string }).message).toMatch(/^Déjà reçu à \d{2}:\d{2} par Moussa$/)
  })

  it('DELIVER (hors Yadony) : colis livré, sans code', async () => {
    const g = useGuichet('s1')
    await g.runNow(found({ kind: 'EXTERNAL', bidId: null, externalParcelId: 'e1', trackingNumber: 'YD-1', actions: ['DELIVER'] }), 'DELIVER', { method: 'MANUAL' })
    expect(svc.deliver).toHaveBeenCalledWith('e1')
    expect(g.feedback.value).toEqual({ type: 'done', message: 'Colis livré : YD-1' })
  })

  it('refus du serveur : message d’erreur', async () => {
    svc.handOver.mockRejectedValue({ status: 403, data: { code: 'wrong-store' } })
    const g = useGuichet('s1')
    await g.runNow(found(), 'HAND_OVER', { method: 'MANUAL' })
    expect(g.feedback.value).toEqual({ type: 'error', message: 'Ce magasin n’est pas le vôtre.' })
    expect(g.busy.value).toBe(false)
  })

  it('DELIVER_WITH_CODE ne passe pas par un bouton : erreur claire', async () => {
    const g = useGuichet('s1')
    await g.runNow(found(), 'DELIVER_WITH_CODE', { method: 'MANUAL' })
    expect(g.feedback.value).toMatchObject({ type: 'error' })
  })

  it('geste automatique refusé : bandeau d’échec et listes relues', async () => {
    svc.receive.mockRejectedValue({ status: 403, data: { code: 'wrong-store' } })
    svc.lookup.mockResolvedValue(found())
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    await vi.advanceTimersByTimeAsync(8000)
    expect(g.gestures.failed.value[0]!.message).toBe('Ce magasin n’est pas le vôtre.')
    expect(svc.listParcels).toHaveBeenCalled()
  })

  it('rejeu d’un geste programmé : message « Déjà … »', async () => {
    svc.receive.mockResolvedValue({ replayed: true, at: null, actorName: null })
    svc.lookup.mockResolvedValue(found())
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    await vi.advanceTimersByTimeAsync(8000)
    expect(g.notices.value[0]!.message).toBe('Déjà reçu')
  })

  it('afterDelivery : message puis relecture', async () => {
    const g = useGuichet('s1')
    await g.afterDelivery('DON-1')
    expect(g.feedback.value).toEqual({ type: 'done', message: 'Colis livré : DON-1' })
    expect(svc.journal).toHaveBeenCalled()
  })

  it('alreadyDoneMessage selon le geste', () => {
    expect(alreadyDoneMessage('HAND_OVER', { replayed: true, at: null, actorName: 'Awa' })).toBe('Déjà remis par Awa')
    expect(alreadyDoneMessage('DELIVER', { replayed: true, at: null, actorName: null })).toBe('Déjà livré')
  })

  it('les notifications gardent les cinq dernières', async () => {
    svc.lookup.mockImplementation(async (_s: string, q: string) => found({ bidId: q, trackingNumber: q }))
    const g = useGuichet('s1')
    for (let i = 0; i < 7; i++) await g.handleScan(`DON-${i}`)
    await vi.advanceTimersByTimeAsync(8000)
    expect(g.notices.value).toHaveLength(5)
  })
})

describe('useGuichet : listes et journal', () => {
  it('répartit TO_RECEIVE entre Réception et Remise, TO_DELIVER en Livraison', async () => {
    svc.listParcels.mockImplementation(async (_s: string, tab: string) => ({
      ...emptyPage,
      content: tab === 'TO_RECEIVE'
        ? [
            row({ bidId: '1', status: 'ACCEPTED' }),
            row({ bidId: '2', status: 'HANDED_OVER' }),
            row({ kind: 'EXTERNAL', bidId: null, externalParcelId: 'e', status: 'AT_DEPARTURE_STORE' }),
            row({ bidId: '4', side: 'ARRIVAL', status: 'IN_TRANSIT' }),
            row({ bidId: '5', status: 'BIZARRE' }),
          ]
        : [row({ bidId: '6', side: 'ARRIVAL', status: 'ARRIVED' })],
    }))
    const g = useGuichet('s1')
    await g.refresh()
    // Le colis au statut inattendu n'a aucun geste : il n'est compté nulle part.
    expect(g.counts.value).toEqual({ RECEPTION: 2, REMISE: 2, LIVRAISON: 1 })
    expect(g.receptionRows.value.map(r => r.bidId)).toEqual(['1', '4'])
    expect(g.remiseRows.value.map(r => r.bidId)).toEqual(['2', null])
  })

  it('lit toutes les pages', async () => {
    svc.listParcels.mockImplementation(async (_s: string, tab: string, o: { page: number }) => ({
      ...emptyPage,
      content: tab === 'TO_RECEIVE' ? [row({ bidId: `p${o.page}` })] : [],
      last: o.page >= 2,
    }))
    const g = useGuichet('s1')
    await g.loadLists()
    expect(g.toReceive.value).toHaveLength(3)
  })

  it('s’arrête sur une page vide même si `last` est faux', async () => {
    svc.listParcels.mockResolvedValue({ ...emptyPage, last: false })
    const g = useGuichet('s1')
    await g.loadLists()
    expect(svc.listParcels).toHaveBeenCalledTimes(2)
  })

  it('erreur de liste : message', async () => {
    svc.listParcels.mockRejectedValue({ status: 403, data: { code: 'wrong-store' } })
    const g = useGuichet('s1')
    await g.loadLists()
    expect(g.listsError.value).toBe('Ce magasin n’est pas le vôtre.')
    expect(g.listsLoading.value).toBe(false)
  })

  it('journal indisponible (null) gardé ; panne : liste vide', async () => {
    svc.journal.mockResolvedValueOnce(null)
    const g = useGuichet('s1')
    await g.loadJournal()
    expect(g.journal.value).toBeNull()
    svc.journal.mockRejectedValueOnce(new Error('x'))
    await g.loadJournal()
    expect(g.journal.value).toEqual([])
  })
})

describe('useGuichet : gestes de liste', () => {
  const app = (id: string, over: Partial<GuichetParcel> = {}) => row({ bidId: id, trackingNumber: `DON-${id}`, status: 'HANDED_OVER', ...over })
  const ext = (id: string, over: Partial<GuichetParcel> = {}) =>
    row({ kind: 'EXTERNAL', bidId: null, externalParcelId: id, trackingNumber: `YD-${id}`, status: 'AT_DEPARTURE_STORE', ...over })

  it('handOverRow : TRANSIT d’un colis Yadony, message, listes relues', async () => {
    const g = useGuichet('s1')
    await g.handOverRow(app('1'))
    expect(svc.handOver).toHaveBeenCalledWith(
      { kind: 'APP', bidId: '1', externalParcelId: null, trackingNumber: 'DON-1' }, { method: 'MANUAL' },
    )
    expect(g.feedback.value).toEqual({ type: 'done', message: 'Remis au voyageur : DON-1' })
    expect(svc.listParcels).toHaveBeenCalled()
  })

  it('handOverRow : colis déjà remis (rejeu) et refus', async () => {
    svc.handOver.mockResolvedValueOnce({ replayed: true, at: null, actorName: null })
    const g = useGuichet('s1')
    await g.handOverRow(app('1'))
    expect(g.feedback.value).toEqual({ type: 'done', message: 'Déjà remis' })
    svc.handOver.mockRejectedValueOnce({ status: 403, data: { code: 'wrong-store' } })
    await g.handOverRow(app('1'))
    expect(g.feedback.value).toEqual({ type: 'error', message: 'Ce magasin n’est pas le vôtre.' })
  })

  it('deliverRow : « Colis livré » d’un colis hors Yadony', async () => {
    const g = useGuichet('s1')
    await g.deliverRow(ext('e1', { status: 'ARRIVED', side: 'ARRIVAL' }))
    expect(svc.deliver).toHaveBeenCalledWith('e1')
    expect(g.feedback.value).toEqual({ type: 'done', message: 'Colis livré : YD-e1' })
  })

  const trip = (rows: GuichetParcel[], count = rows.length) =>
    ({ announcementId: 'a1', routeLabel: 'L', departureDate: null, count, rows })

  it('lot : un seul appel `handover-to-carrier`, jamais de remise colis par colis', async () => {
    svc.handOverBatch.mockResolvedValue({ handedOver: 2, alreadyDone: 0 })
    const g = useGuichet('s1')
    await g.handOverTrip(trip([app('1'), app('2')]))
    expect(svc.handOverBatch).toHaveBeenCalledTimes(1)
    expect(svc.handOverBatch).toHaveBeenCalledWith('a1')
    expect(svc.handOver).not.toHaveBeenCalled()
    expect(g.feedback.value).toEqual({ type: 'done', message: '2 colis remis au voyageur' })
  })

  it('lot mixte ou hors Yadony seulement : le même seul appel (le back remet aussi les colis hors Yadony)', async () => {
    svc.handOverBatch.mockResolvedValue({ handedOver: 0, alreadyDone: 0 })
    const g = useGuichet('s1')
    await g.handOverTrip(trip([app('1'), ext('e1'), ext('e2')]))
    await g.handOverTrip(trip([ext('e1'), ext('e2')]))
    expect(svc.handOverBatch).toHaveBeenCalledTimes(2)
    expect(svc.handOver).not.toHaveBeenCalled()
  })

  it('les listes sont relues environ 1 s après le lot, le temps de l’écouteur du back', async () => {
    svc.handOverBatch.mockResolvedValue({ handedOver: 1, alreadyDone: 0 })
    const g = useGuichet('s1')
    await g.handOverTrip(trip([app('1')]))
    svc.listParcels.mockClear()
    svc.journal.mockClear()
    await vi.advanceTimersByTimeAsync(900)
    expect(svc.listParcels).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(svc.listParcels).toHaveBeenCalledTimes(1)
    expect(svc.journal).toHaveBeenCalledTimes(1)
  })

  it('lot absent (404) : repli colis par colis, jusqu’au bout, un 409 de transition vaut « déjà fait »', async () => {
    svc.handOverBatch.mockRejectedValue({ status: 404 })
    svc.handOver
      .mockResolvedValueOnce(outcome)
      .mockRejectedValueOnce({ status: 409, data: { code: 'external-parcel-invalid-transition' } })
      .mockResolvedValueOnce(outcome)
    const g = useGuichet('s1')
    await g.handOverTrip(trip([app('1'), ext('e1'), ext('e2')]))
    expect(svc.handOver).toHaveBeenCalledTimes(3)
    expect(g.feedback.value).toEqual({ type: 'done', message: '3 colis remis au voyageur' })
  })

  it('repli : les vrais refus sont comptés, « x remis, y refusés », sans s’arrêter au premier', async () => {
    svc.handOverBatch.mockRejectedValue({ status: 404, data: { code: 'store-not-found' } })
    svc.handOver
      .mockResolvedValueOnce(outcome)
      .mockRejectedValueOnce({ status: 403, data: { code: 'wrong-store' } })
      .mockRejectedValueOnce({ status: 500 })
    const g = useGuichet('s1')
    await g.handOverTrip(trip([app('1'), app('2'), ext('e1')]))
    expect(svc.handOver).toHaveBeenCalledTimes(3)
    expect(g.feedback.value).toEqual({ type: 'error', message: '1 remis, 2 refusés' })
  })

  it('lot refusé autrement (403) : message d’erreur, aucun repli', async () => {
    svc.handOverBatch.mockRejectedValue({ status: 403, data: { code: 'wrong-store' } })
    const g = useGuichet('s1')
    await g.handOverTrip(trip([app('1')]))
    expect(svc.handOver).not.toHaveBeenCalled()
    expect(g.feedback.value).toEqual({ type: 'error', message: 'Ce magasin n’est pas le vôtre.' })
    expect(g.busy.value).toBe(false)
  })

  it('trajets du magasin pour « Nouveau colis » : côté départ des listes', async () => {
    svc.listParcels.mockImplementation(async (_s: string, tab: string) => ({
      ...emptyPage,
      content: tab === 'TO_RECEIVE'
        ? [app('1', { announcementId: 'a1' }), app('2', { announcementId: 'a2', side: 'ARRIVAL' }), row({ announcementId: 'a3', status: 'ACCEPTED' })]
        : [],
    }))
    const g = useGuichet('s1')
    await g.refresh()
    expect(g.departureTrips.value.map(t => t.announcementId).sort()).toEqual(['a1', 'a3'])
    expect(g.tripGroups.value.map(t => t.announcementId)).toEqual(['a1'])
  })
})


describe('useGuichet : relectures groupées', () => {
  it('une rafale de gestes ne relit qu’au plus une fois toutes les 2,5 s, onglet visible et journal seulement', async () => {
    svc.lookup.mockImplementation(async (_s: string, q: string) => found({ bidId: q, trackingNumber: q }))
    const g = useGuichet('s1')
    for (let i = 0; i < 6; i++) await g.handleScan(`DON-${i}`)
    await vi.advanceTimersByTimeAsync(8000)
    // Premier envoi : relecture tout de suite ; les cinq autres sont regroupés en une seule plus tard.
    expect(svc.listParcels.mock.calls.filter(c => c[1] === 'TO_RECEIVE')).toHaveLength(1)
    expect(svc.listParcels.mock.calls.filter(c => c[1] === 'TO_DELIVER')).toHaveLength(0)
    expect(svc.journal).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2600)
    expect(svc.listParcels.mock.calls.filter(c => c[1] === 'TO_RECEIVE')).toHaveLength(2)
    expect(svc.journal).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(10000)
    expect(svc.journal).toHaveBeenCalledTimes(2)
  })

  it('sur l’onglet Livraison, seule TO_DELIVER est relue ; changer d’onglet relit la liste visible', async () => {
    const g = useGuichet('s1')
    g.tab.value = 'LIVRAISON'
    await vi.advanceTimersByTimeAsync(0)
    expect(svc.listParcels).toHaveBeenCalledWith('s1', 'TO_DELIVER', expect.anything())
    svc.listParcels.mockClear()
    await g.afterDelivery('DON-1')
    expect(svc.listParcels.mock.calls.map(c => c[1])).toEqual(['TO_DELIVER'])
    g.tab.value = 'REMISE'
    await vi.advanceTimersByTimeAsync(0)
    expect(svc.listParcels).toHaveBeenLastCalledWith('s1', 'TO_RECEIVE', expect.anything())
  })
})

describe('useGuichet : lectures simultanées', () => {
  it('la réponse d’une lecture plus ancienne, arrivée en retard, ne remplace pas la carte de la dernière', async () => {
    let answerOld!: (v: unknown) => void
    svc.lookup.mockImplementationOnce(() => new Promise((r) => { answerOld = r }))
    svc.lookup.mockResolvedValueOnce({ match: 'OTHER_STORE', kind: 'APP', otherStoreName: 'Lyon' })
    const g = useGuichet('s1')
    const first = g.handleScan('DON-OLD')
    await g.handleScan('DON-NEW')
    expect(g.feedback.value).toMatchObject({ type: 'other-store' })
    answerOld({ match: 'NOT_FOUND' })
    await first
    expect(g.feedback.value).toMatchObject({ type: 'other-store' })
  })

  it('mais le geste du colis de la lecture ancienne est quand même programmé', async () => {
    let answerOld!: (v: unknown) => void
    svc.lookup.mockImplementationOnce(() => new Promise((r) => { answerOld = r }))
    svc.lookup.mockResolvedValueOnce(found({ bidId: 'new', trackingNumber: 'DON-NEW' }))
    const g = useGuichet('s1')
    const first = g.handleScan('DON-OLD')
    await g.handleScan('DON-NEW')
    answerOld(found({ bidId: 'old', trackingNumber: 'DON-OLD' }))
    await first
    expect(g.gestures.pending.value.map(p => p.detail).sort()).toEqual(['DON-NEW', 'DON-OLD'])
  })

  it('geste automatique : sa requête est gardée pour l’envoi `keepalive`', async () => {
    svc.lookup.mockResolvedValue(found())
    const g = useGuichet('s1')
    await g.handleScan('DON-1')
    expect(g.gestures.pending.value).toHaveLength(1)
  })
})
