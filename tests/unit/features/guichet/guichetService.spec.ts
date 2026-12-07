import { describe, it, expect, vi, beforeEach } from 'vitest'

const api = Object.assign(vi.fn(), { raw: vi.fn() })
vi.mock('@/composables/useApi', () => ({ useApi: () => api, _resetApiInstance: vi.fn() }))

import { gestureRequest, guichetService, LookupRateLimitedError } from '@/features/guichet/services/guichetService'

const problem = (status: number, code: string) => ({ status, data: { code, detail: code } })

const APP = { kind: 'APP' as const, bidId: 'bid-1', trackingNumber: 'DON-77B1MN3P' }
const EXT = { kind: 'EXTERNAL' as const, externalParcelId: 'ext-1', trackingNumber: 'YD-EXT-1' }

describe('guichetService', () => {
  beforeEach(() => {
    api.mockReset()
    api.raw.mockReset()
    api.mockResolvedValue({})
    api.raw.mockResolvedValue({ status: 201, _data: {} })
  })

  describe('lookup', () => {
    it('POST /company/stores/{id}/lookup avec la saisie dans le corps', async () => {
      api.mockResolvedValue({ match: 'NOT_FOUND' })
      const r = await guichetService().lookup('s1', 'DON-1')
      expect(api).toHaveBeenCalledWith('/company/stores/s1/lookup', { method: 'POST', body: { q: 'DON-1' } })
      expect(r).toEqual({ match: 'NOT_FOUND' })
    })

    it('FOUND Yadony : champs et actions repris', async () => {
      api.mockResolvedValue({
        match: 'FOUND', kind: 'APP', bidId: 'b1', trackingNumber: 'DON-1', status: 'ACCEPTED', side: 'DEPARTURE',
        announcementId: 'a1', routeLabel: 'Lyon → Dakar', senderShortName: 'Awa D.', actions: ['RECEIVE'],
      })
      expect(await guichetService().lookup('s1', 'x')).toEqual({
        match: 'FOUND', kind: 'APP', bidId: 'b1', externalParcelId: null, trackingNumber: 'DON-1', status: 'ACCEPTED',
        side: 'DEPARTURE', announcementId: 'a1', routeLabel: 'Lyon → Dakar', senderShortName: 'Awa D.',
        recipientShortName: null, actions: ['RECEIVE'],
      })
    })

    it('FOUND sans `kind` (back ancien) = APP, sans actions = liste vide', async () => {
      api.mockResolvedValue({ match: 'FOUND', bidId: 'b1', trackingNumber: 'DON-1', side: 'ARRIVAL' })
      const r = await guichetService().lookup('s1', 'x')
      expect(r).toMatchObject({ match: 'FOUND', kind: 'APP', side: 'ARRIVAL', actions: [] })
    })

    it('FOUND hors Yadony', async () => {
      api.mockResolvedValue({ match: 'FOUND', kind: 'EXTERNAL', externalParcelId: 'e1', actions: ['DELIVER'] })
      expect(await guichetService().lookup('s1', 'x')).toMatchObject({
        kind: 'EXTERNAL', externalParcelId: 'e1', bidId: null, actions: ['DELIVER'],
      })
    })

    it('OTHER_STORE avec ou sans nom du magasin', async () => {
      api.mockResolvedValueOnce({ match: 'OTHER_STORE', kind: 'EXTERNAL', otherStoreName: 'La Guillotière' })
      expect(await guichetService().lookup('s1', 'x')).toEqual({ match: 'OTHER_STORE', kind: 'EXTERNAL', otherStoreName: 'La Guillotière' })
      api.mockResolvedValueOnce({ match: 'OTHER_STORE' })
      expect(await guichetService().lookup('s1', 'x')).toEqual({ match: 'OTHER_STORE', kind: 'APP', otherStoreName: null })
    })

    it('réponse vide ou inconnue : introuvable', async () => {
      api.mockResolvedValueOnce(null)
      expect(await guichetService().lookup('s1', 'x')).toEqual({ match: 'NOT_FOUND' })
      api.mockResolvedValueOnce({ match: 'AUTRE' })
      expect(await guichetService().lookup('s1', 'x')).toEqual({ match: 'NOT_FOUND' })
    })

    it('404 ou 405 sans code (back sans le lot 3a) : UNSUPPORTED', async () => {
      api.mockRejectedValueOnce({ status: 404 })
      expect(await guichetService().lookup('s1', 'x')).toEqual({ match: 'UNSUPPORTED' })
      api.mockRejectedValueOnce({ statusCode: 405, data: {} })
      expect(await guichetService().lookup('s1', 'x')).toEqual({ match: 'UNSUPPORTED' })
    })

    it('404 avec un code (store-not-found) : l’erreur remonte', async () => {
      api.mockRejectedValue(problem(404, 'store-not-found'))
      await expect(guichetService().lookup('s1', 'x')).rejects.toMatchObject({ status: 404 })
    })

    it('429 : erreur dédiée', async () => {
      api.mockRejectedValue({ status: 429 })
      await expect(guichetService().lookup('s1', 'x')).rejects.toBeInstanceOf(LookupRateLimitedError)
    })

    it('autre erreur : remonte telle quelle', async () => {
      api.mockRejectedValue({ status: 500 })
      await expect(guichetService().lookup('s1', 'x')).rejects.toMatchObject({ status: 500 })
    })
  })

  describe('listParcels', () => {
    it('GET avec onglet, recherche, page, taille et toujours includeExternal=true', async () => {
      api.mockResolvedValue({ content: [], page: 0, size: 50, totalElements: 0, totalPages: 0, last: true })
      await guichetService().listParcels('s1', 'TO_RECEIVE', { q: 'don', page: 2, size: 20 })
      expect(api).toHaveBeenCalledWith('/company/stores/s1/parcels', {
        query: { tab: 'TO_RECEIVE', q: 'don', page: 2, size: 20, includeExternal: true },
      })
    })

    it('valeurs par défaut : page 0, taille 50, pas de q', async () => {
      api.mockResolvedValue({ content: [], last: true })
      await guichetService().listParcels('s1', 'TO_DELIVER')
      expect(api).toHaveBeenCalledWith('/company/stores/s1/parcels', {
        query: { tab: 'TO_DELIVER', q: undefined, page: 0, size: 50, includeExternal: true },
      })
    })

    it('aiguille APP / EXTERNAL ; `kind` absent = APP', async () => {
      api.mockResolvedValue({
        content: [
          { bidId: 'b1', trackingNumber: 'DON-1', status: 'ACCEPTED', side: 'DEPARTURE', announcementId: 'a1', tripParcelCount: 3 },
          { kind: 'EXTERNAL', externalParcelId: 'e1', trackingNumber: 'YD-1', status: 'AT_DEPARTURE_STORE', side: 'DEPARTURE', canNotifyRecipient: true },
          { kind: 'APP', bidId: 'b2', side: 'ARRIVAL' },
        ],
        page: 0, size: 50, totalElements: 3, totalPages: 1, last: true,
      })
      const page = await guichetService().listParcels('s1', 'TO_RECEIVE')
      expect(page.content.map(p => [p.kind, p.bidId, p.externalParcelId])).toEqual([
        ['APP', 'b1', null], ['EXTERNAL', null, 'e1'], ['APP', 'b2', null],
      ])
      expect(page.content[0]).toMatchObject({ tripParcelCount: 3, content: null, weightKg: null, canNotifyRecipient: false })
      expect(page.content[1]!.canNotifyRecipient).toBe(true)
      expect(page.content[2]!.side).toBe('ARRIVAL')
      expect(page.totalElements).toBe(3)
    })

    it('page sans contenu : liste vide', async () => {
      api.mockResolvedValue({ last: true })
      expect((await guichetService().listParcels('s1', 'TO_RECEIVE')).content).toEqual([])
    })
  })

  describe('journal', () => {
    it('GET avec la date, lignes normalisées', async () => {
      api.mockResolvedValue([
        { at: '2026-12-07T09:15:00Z', kind: 'APP', bidId: 'b1', trackingNumber: 'DON-1', step: 'DEPART', stepLabel: 'Reçu', actorFirstName: 'Moussa' },
        { at: '2026-12-07T09:10:00Z', kind: 'EXTERNAL', externalParcelId: 'e1', trackingNumber: 'YD-1', step: 'CREATED', stepLabel: 'Créé' },
        { at: '2026-12-07T09:00:00Z' },
      ])
      const rows = await guichetService().journal('s1', '2026-12-07')
      expect(api).toHaveBeenCalledWith('/company/stores/s1/journal', { query: { date: '2026-12-07' } })
      expect(rows![0]).toMatchObject({ kind: 'APP', actorFirstName: 'Moussa' })
      expect(rows![1]).toMatchObject({ kind: 'EXTERNAL', externalParcelId: 'e1', actorFirstName: null })
      expect(rows![2]).toMatchObject({ kind: 'APP', trackingNumber: '', step: '' })
    })

    it('sans date : aujourd’hui côté back', async () => {
      api.mockResolvedValue(null)
      expect(await guichetService().journal('s1')).toEqual([])
      expect(api).toHaveBeenCalledWith('/company/stores/s1/journal', { query: { date: undefined } })
    })

    it('404 sans code : null (journal indisponible)', async () => {
      api.mockRejectedValue({ status: 404 })
      expect(await guichetService().journal('s1')).toBeNull()
    })

    it('autre erreur : remonte', async () => {
      api.mockRejectedValue(problem(403, 'wrong-store'))
      await expect(guichetService().journal('s1')).rejects.toMatchObject({ status: 403 })
    })
  })

  describe('notifyLink', () => {
    it('GET notify-link et rend l’URL', async () => {
      api.mockResolvedValue({ url: ' https://wa.me/221771234567?text=x ' })
      expect(await guichetService().notifyLink('s1', 'b1')).toBe('https://wa.me/221771234567?text=x')
      expect(api).toHaveBeenCalledWith('/company/stores/s1/parcels/b1/notify-link')
    })

    it('réponse sans URL : erreur', async () => {
      api.mockResolvedValue({})
      await expect(guichetService().notifyLink('s1', 'b1')).rejects.toThrow('notify-link')
    })
  })

  describe('gestes d’un colis Yadony (POST /tracking/events)', () => {
    it('receive : DEPART, saisi ou lu au lecteur = MANUAL avec le numéro de suivi', async () => {
      await guichetService().receive(APP, { method: 'MANUAL' })
      expect(api.raw).toHaveBeenCalledWith('/tracking/events', {
        method: 'POST',
        body: { bidId: 'bid-1', eventType: 'DEPART', scanMethod: 'MANUAL', trackingNumber: 'DON-77B1MN3P', qrToken: undefined },
      })
    })

    it('receive : QR avec son jeton, sans numéro', async () => {
      await guichetService().receive(APP, { method: 'QR', qrToken: 'tok' })
      expect(api.raw).toHaveBeenCalledWith('/tracking/events', {
        method: 'POST',
        body: { bidId: 'bid-1', eventType: 'DEPART', scanMethod: 'QR', trackingNumber: undefined, qrToken: 'tok' },
      })
    })

    it('handOver : TRANSIT sans numéro ni jeton', async () => {
      await guichetService().handOver(APP, { method: 'MANUAL' })
      expect(api.raw).toHaveBeenCalledWith('/tracking/events', {
        method: 'POST',
        body: { bidId: 'bid-1', eventType: 'TRANSIT', scanMethod: 'MANUAL', trackingNumber: undefined, qrToken: undefined },
      })
    })

    it('markArrived : STORE_ARRIVAL', async () => {
      await guichetService().markArrived(APP, { method: 'QR' })
      expect(api.raw).toHaveBeenCalledWith('/tracking/events', {
        method: 'POST',
        body: { bidId: 'bid-1', eventType: 'STORE_ARRIVAL', scanMethod: 'QR', trackingNumber: undefined, qrToken: undefined },
      })
    })

    it('201 : étape créée ; 200 : rejeu avec l’heure et l’auteur', async () => {
      expect(await guichetService().markArrived(APP, { method: 'MANUAL' })).toEqual({ replayed: false, at: null, actorName: null })
      api.raw.mockResolvedValue({ status: 200, _data: { scannedAt: '2026-12-07T09:15:00', actorName: 'Moussa D.' } })
      expect(await guichetService().markArrived(APP, { method: 'MANUAL' }))
        .toEqual({ replayed: true, at: '2026-12-07T09:15:00', actorName: 'Moussa D.' })
    })

    it('receive sur un colis hors Yadony : refusé avant tout appel', async () => {
      await expect(guichetService().receive(EXT, { method: 'MANUAL' })).rejects.toThrow()
      expect(api.raw).not.toHaveBeenCalled()
    })

    it('un colis Yadony sans bidId : refusé', async () => {
      await expect(guichetService().handOver({ kind: 'APP', trackingNumber: 'x' }, { method: 'MANUAL' })).rejects.toThrow()
    })
  })

  describe('gestes d’un colis hors Yadony', () => {
    it('handOver : POST /external-parcels/{id}/handover', async () => {
      await guichetService().handOver(EXT, { method: 'MANUAL' })
      expect(api).toHaveBeenCalledWith('/external-parcels/ext-1/handover', { method: 'POST' })
    })

    it('markArrived : POST /external-parcels/{id}/arrive', async () => {
      await guichetService().markArrived(EXT, { method: 'MANUAL' })
      expect(api).toHaveBeenCalledWith('/external-parcels/ext-1/arrive', { method: 'POST' })
    })

    it('deliver : POST /external-parcels/{id}/deliver, sans code', async () => {
      await guichetService().deliver('ext-1')
      expect(api).toHaveBeenCalledWith('/external-parcels/ext-1/deliver', { method: 'POST' })
    })

    it('un colis hors Yadony sans identifiant : refusé', async () => {
      await expect(guichetService().markArrived({ kind: 'EXTERNAL', trackingNumber: 'x' }, { method: 'MANUAL' })).rejects.toThrow()
    })
  })

  describe('livraison avec code et lot', () => {
    it('deliverWithCode : POST /tracking/{bidId}/confirm-delivery avec le code à 6 chiffres', async () => {
      await guichetService().deliverWithCode('bid-1', '123456')
      expect(api).toHaveBeenCalledWith('/tracking/bid-1/confirm-delivery', {
        method: 'POST', body: { confirmationCode: '123456', scanMethod: 'MANUAL' },
      })
    })

    it('deliverWithCode garde la provenance de la lecture', async () => {
      await guichetService().deliverWithCode('bid-1', '123456', { method: 'QR', qrToken: 't' })
      expect(api).toHaveBeenCalledWith('/tracking/bid-1/confirm-delivery', {
        method: 'POST', body: { confirmationCode: '123456', scanMethod: 'QR' },
      })
    })

    it('handOverBatch : POST handover-to-carrier, corps vide', async () => {
      api.mockResolvedValue({ handedOver: 14, alreadyDone: 0 })
      expect(await guichetService().handOverBatch('a1')).toEqual({ handedOver: 14, alreadyDone: 0 })
      expect(api).toHaveBeenCalledWith('/tracking/announcements/a1/handover-to-carrier', { method: 'POST', body: {} })
    })
  })

  describe('gestureRequest (requête rejouée en keepalive)', () => {
    it('colis Yadony : POST /tracking/events, mêmes champs que le geste normal', () => {
      expect(gestureRequest(APP, 'RECEIVE', { method: 'MANUAL' })).toEqual({
        path: '/tracking/events', method: 'POST',
        body: { bidId: 'bid-1', eventType: 'DEPART', scanMethod: 'MANUAL', trackingNumber: 'DON-77B1MN3P', qrToken: undefined },
      })
      expect(gestureRequest(APP, 'HAND_OVER', { method: 'QR', qrToken: 't' }).body).toMatchObject({ eventType: 'TRANSIT', qrToken: undefined })
      expect(gestureRequest(APP, 'MARK_ARRIVED', { method: 'MANUAL' }).body).toMatchObject({ eventType: 'STORE_ARRIVAL', trackingNumber: undefined })
    })

    it('colis hors Yadony : handover et arrive, sans corps ; réception impossible', () => {
      expect(gestureRequest(EXT, 'HAND_OVER', { method: 'MANUAL' })).toEqual({ path: '/external-parcels/ext-1/handover', method: 'POST' })
      expect(gestureRequest(EXT, 'MARK_ARRIVED', { method: 'MANUAL' })).toEqual({ path: '/external-parcels/ext-1/arrive', method: 'POST' })
      expect(() => gestureRequest(EXT, 'RECEIVE', { method: 'MANUAL' })).toThrow()
    })
  })

  describe('storeHours (horaires publics pour un magasinier)', () => {
    it('GET /users/{companyId}/profile-public, magasin retrouvé par identifiant', async () => {
      api.mockResolvedValue({ stores: [{ id: 's0', openNow: false }, { id: 's1', openNow: true, nextChangeLabel: 'Ferme à 19:00' }] })
      expect(await guichetService().storeHours('c1', 's1')).toEqual({ openNow: true, nextChangeLabel: 'Ferme à 19:00' })
      expect(api).toHaveBeenCalledWith('/users/c1/profile-public')
    })

    it('magasin absent, drapeau éteint (pas de stores) ou panne : null, sans erreur', async () => {
      api.mockResolvedValueOnce({ stores: [{ id: 'autre', openNow: true }] })
      expect(await guichetService().storeHours('c1', 's1')).toBeNull()
      api.mockResolvedValueOnce({})
      expect(await guichetService().storeHours('c1', 's1')).toBeNull()
      api.mockResolvedValueOnce(null)
      expect(await guichetService().storeHours('c1', 's1')).toBeNull()
      api.mockRejectedValueOnce({ status: 404 })
      expect(await guichetService().storeHours('c1', 's1')).toBeNull()
    })

    it('sans libellé de prochain changement', async () => {
      api.mockResolvedValue({ stores: [{ id: 's1', openNow: false }] })
      expect(await guichetService().storeHours('c1', 's1')).toEqual({ openNow: false, nextChangeLabel: null })
    })
  })
})
