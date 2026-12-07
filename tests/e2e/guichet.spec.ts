import { test, expect, type Page, type Route } from '@playwright/test'

const KEEPER = {
  id: 'keeper-1',
  phoneNumber: '+221771234567',
  displayName: 'Moussa Diop',
  isProAccount: false,
  roles: ['ROLE_SENDER'],
  avatarUrl: null,
}

const OWNER = {
  id: 'company-1',
  phoneNumber: '+33612345678',
  displayName: 'Awa Société',
  isProAccount: true,
  roles: ['ROLE_TRAVELER'],
  avatarUrl: null,
}

async function fakeLogin(page: Page, user: typeof KEEPER | typeof OWNER) {
  await page.addInitScript((u) => {
    ;(window as unknown as { __yadonyAuthSeed: typeof u }).__yadonyAuthSeed = u
  }, user)
}

/** Les requêtes Firebase de rafraîchissement échouent en test : on les coupe. */
async function blockFirebaseAuthCalls(page: Page) {
  await page.route('**/securetoken.googleapis.com/**', (route) => route.abort())
  await page.route('**/identitytoolkit.googleapis.com/**', (route) => route.abort())
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const emptyPage = { content: [], page: 0, size: 100, totalElements: 0, totalPages: 1, last: true }

const EXTERNAL_TO_DELIVER = {
  kind: 'EXTERNAL', externalParcelId: 'ext-1', trackingNumber: 'YD-EXT-0001', content: 'Vêtements', weightKg: 12,
  senderShortName: 'Awa D.', recipientShortName: 'Moussa K.', status: 'ARRIVED', departureDate: '2026-12-10',
  routeLabel: 'Lyon → Dakar', canNotifyRecipient: true, side: 'ARRIVAL', announcementId: 'trip-1', tripParcelCount: null,
}

interface GuichetCalls {
  events: Array<Record<string, unknown>>
  eventAuth: string[]
  lookups: string[]
  deliveries: string[]
}

/** Faux back du guichet : le drapeau est allumé, store-1 est le magasin du magasinier (et de la société). */
async function mockGuichetApi(page: Page, opts: { memberships: unknown[] }): Promise<GuichetCalls> {
  const calls: GuichetCalls = { events: [], eventAuth: [], lookups: [], deliveries: [] }
  let delivered = false

  await page.route('**/me/memberships', (route) => json(route, 200, opts.memberships))

  await page.route('**/company/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace(/^.*\/company/, '')
    if (path === '/stores' && request.method() === 'GET') {
      return json(route, 200, [{
        id: 'store-1', name: 'Part-Dieu', addressLabel: '5 place Charles Béraudier', city: 'Lyon', country: 'FR',
        lat: 45.76, lng: 4.86, phoneE164: null, timezone: 'Europe/Paris', openingHours: null, status: 'ACTIVE',
        openNow: true, nextChangeLabel: 'Ferme à 19:00',
      }])
    }
    if (path === '/stores/store-1/lookup') {
      const q = String(request.postDataJSON().q)
      calls.lookups.push(q)
      if (q === 'DON-AAA') {
        return json(route, 200, {
          match: 'FOUND', kind: 'APP', bidId: 'bid-1', trackingNumber: 'DON-AAA', status: 'ACCEPTED', side: 'DEPARTURE',
          announcementId: 'trip-1', routeLabel: 'Lyon → Dakar', senderShortName: 'Awa D.', actions: ['RECEIVE'],
        })
      }
      if (q === 'DON-OTHER') return json(route, 200, { match: 'OTHER_STORE', kind: 'APP', otherStoreName: 'La Guillotière, Lyon' })
      return json(route, 200, { match: 'NOT_FOUND' })
    }
    if (path === '/stores/store-1/parcels') {
      const tab = url.searchParams.get('tab')
      expect(url.searchParams.get('includeExternal')).toBe('true')
      return json(route, 200, tab === 'TO_DELIVER' && !delivered
        ? { ...emptyPage, content: [EXTERNAL_TO_DELIVER], totalElements: 1 }
        : emptyPage)
    }
    if (path === '/stores/store-1/journal') {
      return json(route, 200, calls.events.length > 0
        ? [{ at: '2026-12-07T09:15:00Z', kind: 'APP', bidId: 'bid-1', trackingNumber: 'DON-AAA', step: 'DEPART', stepLabel: 'Reçu au magasin', actorFirstName: 'Moussa' }]
        : [])
    }
    if (path === '/members' || path === '/invite-links' || path.endsWith('/members') || path.endsWith('/invite-links')) {
      return json(route, 200, [])
    }
    return json(route, 404, { type: 'about:blank', title: 'store-not-found', status: 404, detail: 'store-not-found', code: 'store-not-found' })
  })

  await page.route('**/tracking/events', async (route) => {
    calls.events.push(route.request().postDataJSON())
    calls.eventAuth.push(route.request().headers()['authorization'] ?? '')
    return json(route, 201, { id: 'ev-1', bidId: 'bid-1', eventType: 'DEPART', scannedAt: '2026-12-07T09:15:00' })
  })

  await page.route('**/external-parcels/ext-1/deliver', async (route) => {
    calls.deliveries.push('ext-1')
    delivered = true
    return json(route, 200, { ...EXTERNAL_TO_DELIVER, id: 'ext-1', status: 'DELIVERED', createdAt: '2026-12-02T10:00:00' })
  })
  return calls
}

/** Le champ prend le focus au montage : preuve que la page est hydratée avant tout clic ou saisie. */
async function openGuichet(page: Page) {
  await page.goto('/guichet/store-1')
  await expect(page.locator('[data-test="scan-input"]')).toBeFocused()
}

const KEEPER_MEMBERSHIP = [{
  linkId: 'l1', companyId: 'c1', companyName: 'Dakar Express', role: 'STOREKEEPER', storeId: 'store-1', storeName: 'Part-Dieu',
}]

test.describe('Guichet du magasin', () => {
  test.beforeEach(async ({ page }) => {
    await blockFirebaseAuthCalls(page)
  })

  test('magasinier non PRO : arrive au guichet, jamais à /upgrade ; lecture au clavier puis envoi après le délai', async ({ page }) => {
    await fakeLogin(page, KEEPER)
    const calls = await mockGuichetApi(page, { memberships: KEEPER_MEMBERSHIP })

    await page.goto('/guichet')
    await page.waitForURL(/\/guichet\/store-1$/)
    await expect(page.locator('[data-test="header-store"]')).toHaveText('Part-Dieu')
    await expect(page.locator('[data-test="header-role"]')).toHaveText('Magasinier')
    await expect(page.locator('[data-test="guichet-sidebar-note"]')).toHaveText(
      'Accès magasinier, sans abonnement. Vous ne voyez que le guichet de votre magasin.',
    )
    await expect(page.getByRole('link', { name: 'Mes Trajets' })).toHaveCount(0)

    const input = page.locator('[data-test="scan-input"]')
    await expect(input).toBeFocused()

    // Lecteur de codes-barres : le numéro est tapé puis Entrée, sans clic.
    await input.pressSequentially('DON-AAA')
    await input.press('Enter')
    await expect(input).toHaveValue('')
    await expect(input).toBeFocused()
    await expect(page.locator('[data-test="pending-label"]')).toHaveText('Colis reçu')
    await expect(page.locator('[data-test="pending-undo"]')).toContainText('Annuler')
    expect(calls.events).toHaveLength(0)

    // Le geste part à l'échéance des 8 s, avec la provenance de la lecture et le numéro de suivi.
    await page.waitForResponse((r) => r.url().endsWith('/tracking/events'), { timeout: 20_000 })
    expect(calls.events[0]).toMatchObject({ bidId: 'bid-1', eventType: 'DEPART', scanMethod: 'MANUAL', trackingNumber: 'DON-AAA' })
    await expect(page.locator('[data-test="notice"]').first()).toHaveText('Colis reçu : DON-AAA')
    await expect(page.locator('[data-test="journal-row"]').first()).toContainText('Reçu au magasin')
    expect(calls.lookups).toEqual(['DON-AAA'])
  })

  test('« Annuler » pendant le délai : rien n’est envoyé', async ({ page }) => {
    await fakeLogin(page, KEEPER)
    const calls = await mockGuichetApi(page, { memberships: KEEPER_MEMBERSHIP })
    await openGuichet(page)
    await page.locator('[data-test="scan-input"]').fill('DON-AAA')
    await page.locator('[data-test="scan-input"]').press('Enter')
    await page.locator('[data-test="pending-undo"]').click()
    await expect(page.locator('[data-test="undo-banner"]')).toHaveCount(0)
    await page.waitForTimeout(9000)
    expect(calls.events).toHaveLength(0)
  })

  test('fermeture de l’onglet pendant le délai : le geste part en keepalive avec le jeton, sans attendre les 8 s', async ({ page }) => {
    await fakeLogin(page, KEEPER)
    const calls = await mockGuichetApi(page, { memberships: KEEPER_MEMBERSHIP })
    await openGuichet(page)
    await page.locator('[data-test="scan-input"]').fill('DON-AAA')
    await page.locator('[data-test="scan-input"]').press('Enter')
    await expect(page.locator('[data-test="pending-label"]')).toHaveText('Colis reçu')
    expect(calls.events).toHaveLength(0)
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await expect.poll(() => calls.events.length, { timeout: 4000 }).toBe(1)
    expect(calls.events[0]).toMatchObject({ bidId: 'bid-1', eventType: 'DEPART', scanMethod: 'MANUAL', trackingNumber: 'DON-AAA' })
    expect(calls.eventAuth[0]).toBe('Bearer fake-token')
    await expect(page.locator('[data-test="undo-banner"]')).toHaveCount(0)
  })

  test('colis d’un autre magasin de la société : texte neutre « Ce colis est à traiter au magasin … », aucun geste', async ({ page }) => {
    await fakeLogin(page, KEEPER)
    const calls = await mockGuichetApi(page, { memberships: KEEPER_MEMBERSHIP })
    await openGuichet(page)
    await page.locator('[data-test="scan-input"]').fill('DON-OTHER')
    await page.locator('[data-test="scan-input"]').press('Enter')
    await expect(page.locator('[data-test="result-other-store"]')).toHaveText('Ce colis est à traiter au magasin La Guillotière, Lyon.')
    await expect(page.locator('[data-test="undo-banner"]')).toHaveCount(0)
    expect(calls.events).toHaveLength(0)

    await page.locator('[data-test="scan-input"]').fill('INCONNU')
    await page.locator('[data-test="scan-input"]').press('Enter')
    await expect(page.locator('[data-test="result-not-found"]')).toHaveText('Colis introuvable')
  })

  test('livraison d’un colis hors Yadony : « Colis livré » sans code', async ({ page }) => {
    await fakeLogin(page, KEEPER)
    const calls = await mockGuichetApi(page, { memberships: KEEPER_MEMBERSHIP })
    await openGuichet(page)
    await expect(page.locator('[data-test="guichet-tab-count-LIVRAISON"]')).toHaveText('1')
    await page.locator('[data-test="guichet-tab-LIVRAISON"]').click()
    await expect(page.locator('[data-test="delivery-row"]')).toContainText('YD-EXT-0001')
    await expect(page.locator('[data-test="delivery-row"]')).toContainText('Hors Yadony')
    await expect(page.locator('[data-test="row-code"]')).toHaveCount(0)

    await page.locator('[data-test="row-deliver"]').click()
    await page.locator('[data-test="external-confirm-ok"]').click()
    await expect(page.locator('[data-test="result-done"]')).toHaveText('Colis livré : YD-EXT-0001')
    expect(calls.deliveries).toEqual(['ext-1'])
    await expect(page.locator('[data-test="delivery-row"]')).toHaveCount(0)
  })

  test('société : « Ouvrir le guichet » depuis la fiche du magasin', async ({ page }) => {
    await fakeLogin(page, OWNER)
    await mockGuichetApi(page, { memberships: [] })

    await page.goto('/societe/magasins/store-1')
    await expect(page.locator('[data-test="detail-name"]')).toHaveText('Part-Dieu')
    await page.locator('[data-test="detail-guichet"]').click()
    await page.waitForURL(/\/guichet\/store-1$/)
    await expect(page.locator('[data-test="header-store"]')).toHaveText('Part-Dieu')
    await expect(page.locator('[data-test="header-role"]')).toHaveText('Société')
    await expect(page.locator('[data-test="header-open"]')).toContainText('Ouvert')
    // Le patron garde sa navigation complète.
    await expect(page.getByRole('link', { name: 'Mes Trajets' }).first()).toBeVisible()
  })
})
