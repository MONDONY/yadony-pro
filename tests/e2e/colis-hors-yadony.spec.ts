// tests/e2e/colis-hors-yadony.spec.ts
import { test, expect, type Page } from '@playwright/test'

const FAKE_USER = {
  id: 'user-1',
  phoneNumber: '+33612345678',
  displayName: 'Jean Test',
  isProAccount: true,
  roles: ['ROLE_TRAVELER'],
  avatarUrl: null,
}

async function fakeLogin(page: Page) {
  await page.addInitScript((u) => {
    ;(window as unknown as { __yadonyAuthSeed: typeof u }).__yadonyAuthSeed = u
  }, FAKE_USER)
}

async function blockFirebaseAuthCalls(page: Page) {
  await page.route('**/securetoken.googleapis.com/**', (route) => route.abort())
  await page.route('**/identitytoolkit.googleapis.com/**', (route) => route.abort())
}

function fakeTrip(extra: Record<string, unknown> = {}) {
  return {
    id: 'trip-1', travelerId: 'user-1', status: 'ACTIVE',
    departureCity: 'Paris', arrivalCity: 'Dakar',
    departureDate: '2026-12-28', departureTime: '10:00', arrivalTime: null,
    transportMode: 'PLANE',
    pickupAddress: { label: '12 rue de la Paix', lat: 48.86, lng: 2.33 },
    deliveryAddress: { label: 'Aéroport DSS', lat: 14.73, lng: -17.49 },
    availableKg: 14, totalKg: 40, pricePerKg: 7, capacityUnit: 'KG_EXACT',
    departureCountryCode: 'FR', arrivalCountryCode: 'SN',
    acceptedContentTypes: ['Vêtements'], refusedTypes: [],
    senderNote: null, cashAccepted: false, acceptedPaymentMethods: ['STRIPE'],
    handoverDeadline: '2026-12-28T09:30:00Z',
    confirmedParcelCount: 0, pendingBidCount: 0,
    bidsCount: 0, traveler: null,
    createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
    ...extra,
  }
}

// PNG 1 x 1 valide : le portail décode et réduit la photo dans le navigateur avant l'envoi.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const EXISTING_PARCEL = {
  id: 'ext-1', announcementId: 'trip-1', trackingNumber: 'YD-EXT-0001', status: 'WITH_TRAVELER',
  weightKg: 18, contentCategory: 'Vêtements', photoUrl: null,
  senderName: 'Awa Diop', senderPhone: '+33612345678',
  recipientName: 'Moussa Diop', recipientPhone: '+221771234567',
  createdAt: '2026-12-02T10:00:00', arrivedAt: null, deliveredAt: null,
}

/**
 * Simule le back. `withExternal` : le trajet porte externalParcelCount (fonction allumée) ;
 * sinon il ne le porte pas (ancien contrat, fonction éteinte). Rend la liste des appels
 * `/external-parcels` pour vérifier qu'une fonction éteinte n'en fait aucun.
 */
// Les routes visent l'API (`/api/v1/...`) : un motif plus large avalerait aussi les modules du
// serveur de dev (`/_nuxt/features/external-parcels/...`).
async function mockApi(page: Page, opts: { withExternal: boolean }) {
  const externalCalls: string[] = []
  const parcels = opts.withExternal ? [{ ...EXISTING_PARCEL }] : []
  const created: Array<Record<string, unknown>> = []
  const photoUploads: string[] = []

  const detail = () => fakeTrip(opts.withExternal
    ? {
        externalParcelCount: parcels.length,
        externalParcelKg: parcels.reduce((s, p) => s + Number(p.weightKg), 0),
        availableKg: 14 - created.reduce((s, p) => s + Number(p.weightKg), 0),
      }
    : {})

  await page.route('**/api/v1/config/content-categories', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{ code: 'CLOTHES', label: 'Vêtements', emoji: '' }, { code: 'FOOD', label: 'Nourriture', emoji: '' }]),
  }))

  await page.route('**/api/v1/external-parcels/**', async (route) => {
    const url = route.request().url()
    externalCalls.push(`${route.request().method()} ${new URL(url).pathname}`)
    if (url.includes('/external-parcels/photos')) {
      photoUploads.push(route.request().postData() ?? '')
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ key: 'external-parcels/trip-1/1.jpg', url: 'https://cdn.test/1.jpg' }),
      })
      return
    }
    if (url.endsWith('/share')) {
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({
          trackingUrl: 'https://yadony.com/c/abc', appUrl: 'https://yadony.com/app',
          senderMessage: 'Bonjour Awa, suivez votre colis : https://yadony.com/c/abc',
          recipientArrivalMessage: 'Bonjour Moussa, votre colis est arrivé.',
          senderPhone: '+33612345678', recipientPhone: '+221771234567',
        }),
      })
      return
    }
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
  })

  await page.route('**/api/v1/announcements**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    if (path.endsWith('/trip-1/external-parcels')) {
      externalCalls.push(`${method} ${path}`)
      if (method === 'POST') {
        const body = route.request().postDataJSON()
        const parcel = {
          ...EXISTING_PARCEL, id: 'ext-2', trackingNumber: 'YD-EXT-0002', status: 'WITH_TRAVELER',
          weightKg: body.weightKg, contentCategory: body.contentCategory,
          senderName: body.senderName, senderPhone: body.senderPhone,
          recipientName: body.recipientName, recipientPhone: body.recipientPhone,
        }
        created.push(body)
        parcels.unshift(parcel)
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(parcel) })
        return
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(parcels) })
      return
    }
    if (path.endsWith('/trip-1/bids')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      return
    }
    if (path.endsWith('/trip-1/insights')) {
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ uniqueViewerCount: 0, shareViewCount: 0 }),
      })
      return
    }
    if (path.endsWith('/trip-1')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail()) })
      return
    }
    await route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ content: [detail()], totalElements: 1, totalPages: 1, number: 0, size: 50 }),
    })
  })

  return { externalCalls, created, photoUploads }
}

/** /cockpit puis navigation interne (sans rechargement) vers l'onglet Colis du trajet. */
async function gotoTripBids(page: Page) {
  await page.goto('/cockpit')
  await page.getByRole('link', { name: 'Mes Trajets' }).first().click()
  await page.waitForURL(/\/trajets$/)
  await page.locator('[data-test="btn-voir-bids"]').first().click()
  await page.waitForURL(/\/trajets\/trip-1\?tab=bids$/)
  await page.locator('[data-test="tab-bids"]').waitFor({ state: 'visible' })
}

test.describe('Colis hors Yadony sur un trajet', () => {
  test.beforeEach(async ({ page }) => {
    await blockFirebaseAuthCalls(page)
    await fakeLogin(page)
  })

  test('la section liste les colis, un nouveau colis s\'enregistre puis se partage', async ({ page }) => {
    const { externalCalls, created, photoUploads } = await mockApi(page, { withExternal: true })
    await gotoTripBids(page)

    const section = page.locator('[data-test="external-parcels-section"]')
    await expect(section).toBeVisible()
    await expect(section.locator('[data-test="external-summary"]')).toHaveText('26 kg pris sur 40, dont 18 kg de colis hors Yadony')
    const row = section.locator('[data-test="external-row-ext-1"]')
    await expect(row).toContainText('Hors Yadony')
    await expect(row).toContainText('18 kg')
    await expect(row).toContainText('Remis au voyageur')

    await page.locator('[data-test="btn-new-external-parcel"]').click()
    const panel = page.locator('[data-test="ext-panel"]')
    await expect(panel).toContainText('Nouveau colis hors Yadony')

    await panel.locator('[data-test="ext-photo-input"]').setInputFiles({
      name: 'colis.png', mimeType: 'image/png', buffer: PNG_1X1,
    })
    await expect(panel.locator('[data-test="ext-photo-ready"]')).toContainText('colis.png')
    // Le back n'accepte que JPEG, PNG ou WebP de 5 Mo au plus : le navigateur envoie un JPEG réduit.
    expect(photoUploads).toHaveLength(1)
    expect(photoUploads[0]).toContain('filename="colis.jpg"')
    expect(photoUploads[0]).toContain('image/jpeg')
    // Indicatifs par défaut : France au départ, Sénégal à l'arrivée.
    await expect(panel.locator('[data-test="ext-field-sender-phone"] button[aria-haspopup="listbox"]')).toContainText('+33')
    await expect(panel.locator('[data-test="ext-field-recipient-phone"] button[aria-haspopup="listbox"]')).toContainText('+221')
    await panel.locator('[data-test="ext-weight"]').fill('5,5')
    await panel.locator('[data-test="ext-category"]').selectOption('Vêtements')
    await panel.locator('[data-test="ext-sender-name"]').fill('Awa Diop')
    await panel.locator('[data-test="ext-sender-phone"]').fill('06 12 34 56 78')
    await panel.locator('[data-test="ext-recipient-name"]').fill('Moussa Diop')
    await panel.locator('[data-test="ext-recipient-phone"]').fill('77 123 45 67')
    await panel.locator('[data-test="ext-submit"]').click()

    // Le colis est enregistré, avec des téléphones en E.164, puis le partage à l'expéditeur s'ouvre.
    const share = page.locator('[data-test="share-dialog"]')
    await expect(share).toContainText("Prévenir l'expéditeur")
    await expect(share.locator('[data-test="share-message"]')).toContainText('suivez votre colis')
    await expect(share.locator('[data-test="share-whatsapp"]')).toHaveAttribute('href', /^https:\/\/wa\.me\/33612345678\?text=/)
    // Chromium de bureau : pas de SMS.
    await expect(share.locator('[data-test="share-sms"]')).toHaveCount(0)
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({
      photoKey: 'external-parcels/trip-1/1.jpg', weightKg: 5.5, contentCategory: 'Vêtements',
      senderPhone: '+33612345678', recipientPhone: '+221771234567',
    })

    await share.locator('[data-test="share-close"]').click()
    await expect(share).toHaveCount(0)
    await expect(section.locator('[data-test="external-row-ext-2"]')).toContainText('Hors Yadony')
    // Les kilos ont bougé : le résumé suit le trajet relu.
    await expect(section.locator('[data-test="external-summary"]')).toContainText('dont 23,5 kg de colis hors Yadony')
    expect(externalCalls.some((c) => c.startsWith('POST') && c.endsWith('/trip-1/external-parcels'))).toBe(true)
  })

  test('fonction éteinte : aucune section, aucun appel aux colis hors Yadony', async ({ page }) => {
    const { externalCalls } = await mockApi(page, { withExternal: false })
    await gotoTripBids(page)
    await expect(page.locator('[data-test="tab-bids"]')).toBeVisible()
    await expect(page.locator('[data-test="external-parcels-section"]')).toHaveCount(0)
    await expect(page.locator('[data-test="btn-new-external-parcel"]')).toHaveCount(0)
    await page.waitForLoadState('networkidle')
    expect(externalCalls).toEqual([])
  })
})
