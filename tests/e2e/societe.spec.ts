import { test, expect, type Page, type Route } from '@playwright/test'

const FAKE_USER = {
  id: 'company-1',
  phoneNumber: '+33612345678',
  displayName: 'Awa Société',
  isProAccount: true,
  roles: ['ROLE_TRAVELER'],
  avatarUrl: null,
}

async function fakeLogin(page: Page) {
  await page.addInitScript((u) => {
    ;(window as unknown as { __yadonyAuthSeed: typeof u }).__yadonyAuthSeed = u
  }, FAKE_USER)
}

/** Les requêtes Firebase de rafraîchissement échouent en test : on les coupe. */
async function blockFirebaseAuthCalls(page: Page) {
  await page.route('**/securetoken.googleapis.com/**', (route) => route.abort())
  await page.route('**/identitytoolkit.googleapis.com/**', (route) => route.abort())
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

const problem = (route: Route, status: number, code: string) =>
  route.fulfill({
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ type: 'about:blank', title: code, status, detail: code, code }),
  })

interface CompanyState {
  stores: Record<string, unknown>[]
  members: Record<string, unknown>[]
  links: Record<string, unknown>[]
  storePosts: Record<string, unknown>[]
  invitePosts: Record<string, unknown>[]
}

/** Faux back « société » : le drapeau est allumé, le compte est une société, les listes évoluent avec les POST. */
async function mockCompanyApi(page: Page): Promise<CompanyState> {
  const state: CompanyState = { stores: [], members: [], links: [], storePosts: [], invitePosts: [] }

  await page.route('**/company/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/^.*\/company/, '')
    const method = request.method()

    if (path === '/stores' && method === 'GET') return json(route, 200, state.stores)
    if (path === '/stores' && method === 'POST') {
      const body = request.postDataJSON()
      state.storePosts.push(body)
      const store = { ...body, id: 'store-1', status: 'ACTIVE', openNow: true, nextChangeLabel: 'Ferme à 18h' }
      state.stores.push(store)
      return json(route, 201, store)
    }
    if (path === '/members' && method === 'GET') return json(route, 200, state.members)
    if (path === '/members' && method === 'POST') {
      const body = request.postDataJSON()
      state.invitePosts.push(body)
      if (body.username === 'fantome') return problem(route, 404, 'user-not-found')
      const member = {
        id: `link-${state.members.length + 1}`, memberId: 'member-1', username: body.username, firstName: null,
        status: 'INVITED', invitedAt: '2026-12-07T09:00:00Z', respondedAt: null, role: body.role,
        storeId: body.storeId, storeName: 'Boutique Part-Dieu',
      }
      state.members.push(member)
      return json(route, 201, member)
    }
    if (path === '/invite-links' && method === 'GET') return json(route, 200, state.links)
    if (path === '/invite-links' && method === 'POST') {
      const body = request.postDataJSON()
      state.links.push({
        id: 'invite-1', role: body.role, storeId: body.storeId, storeName: 'Boutique Part-Dieu',
        createdAt: '2026-12-07T09:00:00Z', expiresAt: '2026-12-10T09:00:00Z',
      })
      return json(route, 201, { url: 'https://yadony.com/i/jeton-de-test', expiresAt: '2026-12-10T09:00:00Z', linkId: 'invite-1' })
    }
    if (path.endsWith('/parcels')) {
      return json(route, 200, { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, last: true })
    }
    return problem(route, 404, 'store-not-found')
  })

  await page.route('**/api/v1/addresses/autocomplete', (route) =>
    json(route, 200, [{ placeId: 'p-lyon', mainText: 'Part-Dieu', secondaryText: 'Lyon, France' }]),
  )
  await page.route('**/api/v1/addresses/details', (route) =>
    json(route, 200, { label: '5 place Charles Béraudier, 69003 Lyon, France', lat: 45.76, lng: 4.86, city: 'Lyon', country: 'FR' }),
  )
  return state
}

test.describe('Société : magasins, équipe et invitations', () => {
  test.beforeEach(async ({ page }) => {
    await blockFirebaseAuthCalls(page)
    await fakeLogin(page)
  })

  test('compte société : menu Société, création d’un magasin, invitation par pseudo, lien d’invitation', async ({ page }) => {
    const state = await mockCompanyApi(page)

    // Menu « Société » visible, la page Magasins s'ouvre avec la seule carte « Ajouter un magasin ».
    await page.goto('/cockpit')
    await expect(page.locator('[data-test="nav-societe-label"]')).toBeVisible()
    await page.getByRole('link', { name: 'Magasins' }).first().click()
    await page.waitForURL(/\/societe\/magasins$/)
    await expect(page.locator('[data-test="add-store-card"]')).toBeVisible()
    await expect(page.locator('[data-test="store-card"]')).toHaveCount(0)

    // Création en 3 étapes : lieu, horaires, équipe.
    await page.locator('[data-test="create-store"]').click()
    await page.waitForURL(/\/societe\/magasins\/nouveau$/)
    await page.locator('[data-test="store-name"]').fill('Boutique Part-Dieu')
    await page.getByPlaceholder(/Rechercher l.adresse du magasin/).fill('Part')
    await page.getByRole('button', { name: /Part-Dieu/ }).click()
    await expect(page.locator('[data-test="store-city"]')).toHaveValue('Lyon')
    await page.locator('[data-test="store-next"]').click()
    await expect(page.locator('[data-test="step-hours"]')).toBeVisible()
    await page.locator('[data-test="store-next"]').click()
    await expect(page.locator('[data-test="step-team"]')).toBeVisible()
    await page.locator('[data-test="store-create"]').click()

    // La fiche du magasin s'ouvre ; le POST porte la ville, le pays et le fuseau déduits de l'adresse.
    await page.waitForURL(/\/societe\/magasins\/store-1$/)
    expect(state.storePosts).toHaveLength(1)
    expect(state.storePosts[0]).toMatchObject({
      name: 'Boutique Part-Dieu', city: 'Lyon', country: 'FR', timezone: 'Europe/Paris', lat: 45.76, lng: 4.86,
    })
    await expect(page.locator('[data-test="detail-name"]')).toHaveText('Boutique Part-Dieu')

    // Inviter un magasinier : pseudo inconnu = message sous le champ, modale ouverte ; puis un pseudo valide.
    await page.locator('[data-test="detail-invite"]').click()
    await expect(page.locator('[data-test="role-STOREKEEPER"]')).toBeChecked()
    await page.locator('[data-test="invite-username"]').fill('fantome')
    await page.locator('[data-test="invite-send"]').click()
    await expect(page.getByText('Aucun compte Yadony ne correspond à ce pseudo.')).toBeVisible()
    await expect(page.locator('[data-test="invite-dialog"]')).toBeVisible()
    await page.locator('[data-test="invite-username"]').fill('moussa')
    await page.locator('[data-test="invite-send"]').click()
    await expect(page.locator('[data-test="invite-sent"]')).toContainText('@moussa')
    expect(state.invitePosts.at(-1)).toMatchObject({ username: 'moussa', role: 'STOREKEEPER', storeId: 'store-1' })
    await page.locator('[data-test="invite-close"]').click()
    await expect(page.locator('[data-test="team-row-link-1"]')).toContainText('Invitée')

    // Lien d'invitation : WhatsApp (wa.me + URL encodée), Copier, et la mention d'usage unique.
    await page.locator('[data-test="detail-tab-team"]').press('ArrowRight')
    await expect(page.locator('[data-test="detail-tab-parcels"]')).toHaveAttribute('aria-selected', 'true')
    await page.locator('[data-test="detail-tab-parcels"]').press('ArrowRight')
    await expect(page.locator('[data-test="detail-tab-links"]')).toHaveAttribute('aria-selected', 'true')
    await page.locator('[data-test="links-create"]').click()
    await expect(page.locator('[data-test="invite-link-url"]')).toHaveText('https://yadony.com/i/jeton-de-test')
    const href = await page.locator('[data-test="invite-link-whatsapp"]').getAttribute('href')
    expect(href).toContain('https://wa.me/?text=')
    expect(href).toContain(encodeURIComponent('https://yadony.com/i/jeton-de-test'))
    await expect(page.locator('[data-test="invite-link-share"]')).toContainText('Un lien ne sert qu’une fois')
    await expect(page.locator('[data-test="link-row-invite-1"]')).toBeVisible()

    // La page Équipe voit l'invitation et le lien.
    await page.getByRole('link', { name: 'Équipe' }).first().click()
    await page.waitForURL(/\/societe\/equipe$/)
    await expect(page.locator('[data-test="todo-unanswered"]')).toHaveText('1 invitation sans réponse')
    await expect(page.locator('[data-test="todo-links"]')).toHaveText('1 lien non utilisé')
    await page.locator('[data-test="team-tab-storekeepers"]').click()
    await expect(page.locator('[data-test="member-store-link-1"]')).toHaveText('Boutique Part-Dieu')
  })

  test('compte non société (403) : aucune entrée de menu, /societe/magasins renvoie au cockpit', async ({ page }) => {
    await page.route('**/company/**', (route) => problem(route, 403, 'company-required'))

    // On attend la réponse de la sonde avant de constater l'absence du menu : sinon le test passerait à vide.
    const probe = page.waitForResponse(/\/company\/stores$/)
    await page.goto('/cockpit')
    expect((await probe).status()).toBe(403)
    await expect(page.getByRole('link', { name: 'Mes Trajets' }).first()).toBeVisible()
    await expect(page.locator('[data-test="nav-societe-label"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Magasins' })).toHaveCount(0)

    await page.goto('/societe/magasins')
    await expect(page).toHaveURL(/\/cockpit$/)
    await page.goto('/societe/equipe')
    await expect(page).toHaveURL(/\/cockpit$/)
  })

  test('drapeau éteint (404) : même comportement, sans message d’erreur', async ({ page }) => {
    await page.route('**/company/**', (route) => problem(route, 404, 'store-not-found'))

    const probe = page.waitForResponse(/\/company\/stores$/)
    await page.goto('/cockpit')
    expect((await probe).status()).toBe(404)
    await expect(page.getByRole('link', { name: 'Mes Trajets' }).first()).toBeVisible()
    await expect(page.locator('[data-test="nav-societe-label"]')).toHaveCount(0)
    await page.goto('/societe/magasins')
    await expect(page).toHaveURL(/\/cockpit$/)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
})
