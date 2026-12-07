import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'

// Chaque composant se démonte après son test : le champ unique écoute le document entier.
enableAutoUnmount(afterEach)

const svc = { deliverWithCode: vi.fn() }
vi.mock('@/features/guichet/services/guichetService', () => ({ guichetService: () => svc }))

import ScanField from '@/features/guichet/components/ScanField.vue'
import ScanResultCard from '@/features/guichet/components/ScanResultCard.vue'
import UndoBanner from '@/features/guichet/components/UndoBanner.vue'
import JournalList from '@/features/guichet/components/JournalList.vue'
import GuichetHeader from '@/features/guichet/components/GuichetHeader.vue'
import GuichetTabs from '@/features/guichet/components/GuichetTabs.vue'
import KindBadge from '@/features/guichet/components/KindBadge.vue'
import DeliveryCodeForm from '@/features/guichet/components/DeliveryCodeForm.vue'
import type { Feedback } from '@/features/guichet/composables/useGuichet'
import type { FoundLookup } from '@/features/guichet/types'

function found(over: Partial<FoundLookup> = {}): FoundLookup {
  return {
    match: 'FOUND', kind: 'APP', bidId: 'bid-1', externalParcelId: null, trackingNumber: 'DON-1', status: 'ARRIVED',
    side: 'ARRIVAL', announcementId: 'a1', routeLabel: 'Lyon → Dakar', senderShortName: 'Awa D.', recipientShortName: 'Moussa K.',
    actions: ['DELIVER_WITH_CODE'], ...over,
  }
}

describe('ScanField', () => {
  it('placeholder selon l’onglet, indice du lecteur et bouton Caméra', () => {
    const w = mount(ScanField, { props: { tab: 'REMISE' } })
    expect(w.get('[data-test="scan-input"]').attributes('placeholder')).toBe('Scanner ou taper le numéro du colis à remettre')
    expect(w.get('[data-test="scan-hint"]').text()).toContain('Lecteur branché : le colis s\'enregistre tout seul, sans clic.')
    expect(w.get('[data-test="scan-hint"]').text()).toContain('Caméra : selon le navigateur (Chrome, Edge).')
    expect(w.get('[data-test="scan-camera"]').text()).toBe('Caméra')
    expect(mount(ScanField, { props: { tab: 'RECEPTION' } }).get('input').attributes('placeholder')).toContain('à recevoir')
    expect(mount(ScanField, { props: { tab: 'LIVRAISON' } }).get('input').attributes('placeholder')).toContain('à livrer')
  })

  it('lecteur de codes-barres : deux colis lus coup sur coup = deux saisies, champ vidé, focus gardé', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    const input = w.get('input')
    expect(document.activeElement).toBe(input.element)
    await input.setValue('DON-AAA')
    await w.get('form').trigger('submit')
    await input.setValue('DON-BBB')
    await w.get('form').trigger('submit')
    expect(w.emitted('submit')).toEqual([['DON-AAA'], ['DON-BBB']])
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(input.element)
    w.unmount()
  })

  it('Entrée dans le champ envoie la saisie', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' } })
    await w.get('input').setValue('DON-1')
    await w.get('input').trigger('keydown.enter')
    await w.get('form').trigger('submit')
    expect(w.emitted('submit')).toEqual([['DON-1']])
  })

  it('saisie vide : rien n’est émis', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' } })
    await w.get('input').setValue('   ')
    await w.get('form').trigger('submit')
    expect(w.emitted('submit')).toBeUndefined()
  })

  it('le bouton Caméra émet camera ; l’état est exposé', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION', cameraOpen: true } })
    await w.get('[data-test="scan-camera"]').trigger('click')
    expect(w.emitted('camera')).toHaveLength(1)
    expect(w.get('[data-test="scan-camera"]').attributes('aria-pressed')).toBe('true')
  })

  describe('focus', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it('un clic dans le vide rend le focus au champ', async () => {
      const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
      await vi.advanceTimersByTimeAsync(0)
      const input = w.get('input').element as HTMLInputElement
      input.blur()
      await vi.advanceTimersByTimeAsync(5)
      expect(document.activeElement).toBe(input)
      w.unmount()
    })

    it('le focus qui va vers un autre champ n’est pas volé', async () => {
      const other = document.createElement('input')
      document.body.appendChild(other)
      const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
      await vi.advanceTimersByTimeAsync(0)
      other.focus()
      await vi.advanceTimersByTimeAsync(5)
      expect(document.activeElement).toBe(other)
      w.unmount()
      other.remove()
    })
  })
})

describe('ScanField : focus et lecteur de codes-barres', () => {
  function key(target: Element | Document, k: string, init: KeyboardEventInit = {}) {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })
    target.dispatchEvent(e)
    return e
  }

  it('une frappe hors champ (focus sur un bouton) est renvoyée vers le champ', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    outside.focus()
    const e = key(outside, 'D')
    expect(e.defaultPrevented).toBe(true)
    key(outside, 'O')
    await w.vm.$nextTick()
    expect((w.get('input').element as HTMLInputElement).value).toBe('DO')
    expect(document.activeElement).toBe(w.get('input').element)
    w.unmount()
    outside.remove()
  })

  it('l’Entrée du lecteur valide la saisie et ne déclenche jamais le bouton qui a le focus', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    const button = document.createElement('button')
    const onClick = vi.fn()
    button.addEventListener('click', onClick)
    document.body.appendChild(button)
    button.focus()
    for (const c of 'DON-1') key(button, c)
    // Les caractères sont partis vers le champ ; l'Entrée arrive pourtant sur le bouton (focus perdu entre-temps).
    button.focus()
    const enter = key(button, 'Enter')
    expect(enter.defaultPrevented).toBe(true)
    expect(w.emitted('submit')).toEqual([['DON-1']])
    expect((w.get('input').element as HTMLInputElement).value).toBe('')
    expect(onClick).not.toHaveBeenCalled()
    w.unmount()
    button.remove()
  })

  it('Entrée sans saisie en cours : le clavier d’un humain garde son effet sur le bouton', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    const button = document.createElement('button')
    document.body.appendChild(button)
    button.focus()
    expect(key(button, 'Enter').defaultPrevented).toBe(false)
    expect(key(button, ' ').defaultPrevented).toBe(false)
    expect(key(button, 'Tab').defaultPrevented).toBe(false)
    expect(w.emitted('submit')).toBeUndefined()
    w.unmount()
    button.remove()
  })

  it('une frappe dans un autre champ, avec un raccourci ou sous un dialogue ouvert n’est pas détournée', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    const other = document.createElement('input')
    document.body.appendChild(other)
    other.focus()
    expect(key(other, 'a').defaultPrevented).toBe(false)
    const button = document.createElement('button')
    document.body.appendChild(button)
    button.focus()
    expect(key(button, 'c', { ctrlKey: true }).defaultPrevented).toBe(false)
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.appendChild(dialog)
    expect(key(button, 'x').defaultPrevented).toBe(false)
    expect((w.get('input').element as HTMLInputElement).value).toBe('')
    w.unmount()
    other.remove(); button.remove(); dialog.remove()
  })

  it('le champ reprend le focus quand un dialogue se ferme', async () => {
    vi.useFakeTimers()
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await vi.advanceTimersByTimeAsync(0)
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.appendChild(dialog)
    await vi.advanceTimersByTimeAsync(5)
    opener.focus()
    dialog.remove()
    await vi.advanceTimersByTimeAsync(5)
    expect(document.activeElement).toBe(w.get('input').element)
    w.unmount()
    opener.remove()
    vi.useRealTimers()
  })

  it('le champ reprend le focus au changement d’onglet, sauf si un autre champ est en saisie', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    const button = document.createElement('button')
    document.body.appendChild(button)
    button.focus()
    await w.setProps({ tab: 'REMISE' })
    await flushPromises()
    expect(document.activeElement).toBe(w.get('input').element)
    const other = document.createElement('input')
    document.body.appendChild(other)
    other.focus()
    await w.setProps({ tab: 'LIVRAISON' })
    await flushPromises()
    expect(document.activeElement).toBe(other)
    w.unmount()
    button.remove(); other.remove()
  })

  it('refocus exposé : rend le focus au champ', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    const button = document.createElement('button')
    document.body.appendChild(button)
    button.focus()
    ;(w.vm as unknown as { refocus: () => void }).refocus()
    expect(document.activeElement).toBe(w.get('input').element)
    w.unmount()
    button.remove()
  })

  it('désabonné au démontage : plus de détournement', async () => {
    const w = mount(ScanField, { props: { tab: 'RECEPTION' }, attachTo: document.body })
    await flushPromises()
    w.unmount()
    const button = document.createElement('button')
    document.body.appendChild(button)
    button.focus()
    expect(key(button, 'D').defaultPrevented).toBe(false)
    button.remove()
  })
})

describe('ScanResultCard', () => {
  const card = (feedback: Feedback | null, busy = false) => mount(ScanResultCard, { props: { feedback, busy } })

  it('rien sans résultat', () => {
    expect(card(null).find('[data-test="scan-result"]').exists()).toBe(false)
  })

  it('introuvable, trop de lectures, erreur, terminé', () => {
    expect(card({ type: 'not-found' }).text()).toBe('Colis introuvable')
    expect(card({ type: 'rate-limited' }).text()).toBe('Trop de lectures, patientez une minute')
    expect(card({ type: 'error', message: 'Panne' }).text()).toBe('Panne')
    expect(card({ type: 'done', message: 'Colis livré : DON-1' }).text()).toBe('Colis livré : DON-1')
  })

  it('autre magasin : texte neutre, avec ou sans nom, quel que soit l’onglet', () => {
    const base = { type: 'other-store' as const, kind: 'APP' as const }
    expect(card({ ...base, otherStoreName: 'La Guillotière, Lyon' }).text()).toBe('Ce colis est à traiter au magasin La Guillotière, Lyon.')
    expect(card({ ...base, otherStoreName: null }).text()).toBe('Ce colis est à traiter dans un autre magasin.')
  })

  it('autre magasin : aucun bouton de geste', () => {
    const w = card({ type: 'other-store', kind: 'APP', otherStoreName: 'X' })
    expect(w.findAll('button')).toHaveLength(0)
  })

  it('recherche de repli : lignes avec badge, ou introuvable', () => {
    const row = { bidId: 'b', externalParcelId: null, kind: 'EXTERNAL' as const, trackingNumber: 'YD-1', status: 'ARRIVED' }
    const w = card({ type: 'search', q: 'YD', rows: [row as never] })
    expect(w.get('[data-test="result-search-row"]').text()).toContain('YD-1')
    expect(w.find('[data-test="external-badge"]').exists()).toBe(true)
    expect(card({ type: 'search', q: 'x', rows: [] }).get('[data-test="result-search-empty"]').text()).toBe('Colis introuvable')
  })

  it('colis Yadony livrable : numéro, badge App, champ du code, aucun bouton de geste', () => {
    const w = card({ type: 'found', result: found(), ctx: { method: 'MANUAL' }, tab: 'LIVRAISON' })
    expect(w.get('[data-test="result-number"]').text()).toBe('DON-1')
    expect(w.find('[data-test="app-badge"]').exists()).toBe(true)
    expect(w.find('[data-test="code-input"]').exists()).toBe(true)
    expect(w.find('[data-test="result-elsewhere"]').exists()).toBe(false)
    expect(w.text()).toContain('De Awa D. pour Moussa K.')
  })

  it('colis hors Yadony livrable : « Colis livré » sans code', async () => {
    const w = card({
      type: 'found', tab: 'LIVRAISON', ctx: { method: 'MANUAL' },
      result: found({ kind: 'EXTERNAL', bidId: null, externalParcelId: 'e1', actions: ['DELIVER'] }),
    })
    expect(w.find('[data-test="code-input"]').exists()).toBe(false)
    expect(w.find('[data-test="external-badge"]').exists()).toBe(true)
    const btn = w.get('[data-test="result-action-DELIVER"]')
    expect(btn.text()).toBe('Colis livré')
    await btn.trigger('click')
    expect(w.emitted('run')).toEqual([['DELIVER']])
  })

  it('geste d’un autre onglet : « Ce colis est à Remise » et le bouton du geste', async () => {
    const w = card({ type: 'found', tab: 'RECEPTION', ctx: { method: 'MANUAL' }, result: found({ actions: ['HAND_OVER'], status: 'HANDED_OVER', side: 'DEPARTURE', senderShortName: null, recipientShortName: null }) })
    expect(w.get('[data-test="result-elsewhere"]').text()).toBe('Ce colis est à Remise')
    await w.get('[data-test="result-action-HAND_OVER"]').trigger('click')
    expect(w.emitted('run')).toEqual([['HAND_OVER']])
  })

  it('aucun geste possible : message', () => {
    const w = card({ type: 'found', tab: 'RECEPTION', ctx: { method: 'MANUAL' }, result: found({ actions: [], routeLabel: null }) })
    expect(w.get('[data-test="result-no-action"]').text()).toBe('Aucun geste à faire pour ce colis.')
  })

  it('la livraison confirmée par le code remonte', async () => {
    svc.deliverWithCode.mockResolvedValue(undefined)
    const w = card({ type: 'found', tab: 'LIVRAISON', ctx: { method: 'MANUAL' }, result: found() })
    await w.get('[data-test="code-input"]').setValue('123456')
    await w.get('[data-test="code-form"]').trigger('submit')
    await flushPromises()
    expect(w.emitted('delivered')).toHaveLength(1)
  })
})

describe('DeliveryCodeForm', () => {
  beforeEach(() => { svc.deliverWithCode.mockReset() })

  async function submit(w: ReturnType<typeof mount>, code: string) {
    await w.get('[data-test="code-input"]').setValue(code)
    await w.get('[data-test="code-form"]').trigger('submit')
    await flushPromises()
  }

  it('envoie le code à 6 chiffres avec la provenance', async () => {
    svc.deliverWithCode.mockResolvedValue(undefined)
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1', ctx: { method: 'QR' } } })
    await submit(w, '123456')
    expect(svc.deliverWithCode).toHaveBeenCalledWith('bid-1', '123456', { method: 'QR' })
    expect(w.emitted('delivered')).toHaveLength(1)
  })

  it('un code qui n’a pas 6 chiffres n’est pas envoyé', async () => {
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1' } })
    await submit(w, '12')
    expect(svc.deliverWithCode).not.toHaveBeenCalled()
    expect(w.get('[data-test="code-message"]').text()).toBe('Le code de retrait a 6 chiffres.')
  })

  it('code faux : message du back, champ vidé, nouvel essai possible', async () => {
    svc.deliverWithCode.mockRejectedValue({ status: 422, data: { code: 'code-incorrect', detail: 'Code incorrect, 2 tentatives restantes' } })
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1' } })
    await submit(w, '000000')
    expect(w.get('[data-test="code-message"]').text()).toBe('Code incorrect, 2 tentatives restantes')
    expect((w.get('[data-test="code-input"]').element as HTMLInputElement).value).toBe('')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeUndefined()
  })

  it('code faux trois fois : le back bloque le colis, plus de saisie possible', async () => {
    svc.deliverWithCode
      .mockRejectedValueOnce({ status: 422, data: { code: 'code-incorrect', detail: 'Code incorrect, 2 tentatives restantes' } })
      .mockRejectedValueOnce({ status: 422, data: { code: 'code-incorrect', detail: 'Code incorrect, 1 tentative restante' } })
      .mockRejectedValueOnce({ status: 422, data: { code: 'code-blocked', detail: 'Trop d’essais : le code est bloqué, demandez-en un nouveau à l’expéditeur' } })
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1' } })
    await submit(w, '111111')
    await submit(w, '222222')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeUndefined()
    await submit(w, '333333')
    expect(w.get('[data-test="code-message"]').text()).toBe('Trop d’essais : le code est bloqué, demandez-en un nouveau à l’expéditeur')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-test="code-submit"]').attributes('disabled')).toBeDefined()
    expect(w.emitted('locked')).toHaveLength(1)
    // Plus aucun envoi possible.
    await w.get('[data-test="code-form"]').trigger('submit')
    expect(svc.deliverWithCode).toHaveBeenCalledTimes(3)
  })

  it('trois refus sans code de blocage (ancien back) : saisie fermée aussi', async () => {
    svc.deliverWithCode.mockRejectedValue({ status: 422, data: { code: 'code-incorrect', detail: 'Code incorrect' } })
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1' } })
    await submit(w, '111111')
    await submit(w, '222222')
    await submit(w, '333333')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeDefined()
  })

  it('code expiré : saisie fermée dès le premier refus', async () => {
    svc.deliverWithCode.mockRejectedValue({ status: 422, data: { code: 'code-expired', detail: 'Le code a expiré' } })
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1' } })
    await submit(w, '111111')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeDefined()
  })

  it('erreur sans message utilisable : texte par défaut', async () => {
    svc.deliverWithCode.mockRejectedValue({ status: 500, data: { detail: '[POST] "https://x/api": 500' } })
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1' } })
    await submit(w, '111111')
    expect(w.get('[data-test="code-message"]').text()).toBe('Impossible de confirmer la livraison. Réessayez.')
  })

  it('double envoi simultané : un seul appel', async () => {
    let resolve!: () => void
    svc.deliverWithCode.mockReturnValue(new Promise<void>((r) => { resolve = r }))
    const w = mount(DeliveryCodeForm, { props: { bidId: 'bid-1' } })
    await w.get('[data-test="code-input"]').setValue('123456')
    await w.get('[data-test="code-form"]').trigger('submit')
    await w.get('[data-test="code-form"]').trigger('submit')
    expect(svc.deliverWithCode).toHaveBeenCalledTimes(1)
    resolve()
    await flushPromises()
  })
})

describe('DeliveryCodeForm : essais du code de retrait', () => {
  beforeEach(() => { svc.deliverWithCode.mockReset() })

  async function submit(w: ReturnType<typeof mount>, code: string) {
    await w.get('[data-test="code-input"]').setValue(code)
    await w.get('[data-test="code-form"]').trigger('submit')
    await flushPromises()
  }
  const wrong = (remaining?: number) => ({
    status: 422, data: { code: 'code-incorrect', detail: 'Code incorrect', ...(remaining === undefined ? {} : { remainingAttempts: remaining }) },
  })

  it('le compteur du back (remainingAttempts) prime sur le décompte local', async () => {
    svc.deliverWithCode.mockRejectedValueOnce(wrong(1)).mockRejectedValueOnce(wrong(0))
    const w = mount(DeliveryCodeForm, { props: { bidId: 'a' } })
    // Un essai déjà consommé ailleurs : le back annonce 1 essai restant dès le premier refus ici.
    await submit(w, '111111')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeUndefined()
    await submit(w, '222222')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeDefined()
    expect(svc.deliverWithCode).toHaveBeenCalledTimes(2)
  })

  it('une panne réseau ou un 5xx ne consomme aucun essai', async () => {
    svc.deliverWithCode
      .mockRejectedValueOnce({ status: 500 })
      .mockRejectedValueOnce(new Error('network'))
      .mockRejectedValueOnce({ status: 503, data: { code: 'maintenance' } })
      .mockRejectedValueOnce(wrong())
      .mockRejectedValueOnce(wrong())
    const w = mount(DeliveryCodeForm, { props: { bidId: 'a' } })
    for (const c of ['111111', '222222', '333333', '444444', '555555']) await submit(w, c)
    // 3 pannes + 2 codes faux : il reste un essai, la saisie est ouverte.
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeUndefined()
    expect(w.emitted('locked')).toBeUndefined()
  })

  it('un refus d’un autre ordre (colis pas livrable) ne consomme pas d’essai non plus', async () => {
    svc.deliverWithCode.mockRejectedValue({ status: 422, data: { code: 'bid-not-accepted', detail: 'Ce colis ne peut pas être confirmé' } })
    const w = mount(DeliveryCodeForm, { props: { bidId: 'a' } })
    for (const c of ['111111', '222222', '333333', '444444']) await submit(w, c)
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeUndefined()
  })

  it('colis A bloqué, puis colis B : le formulaire de B est neuf (carte re-clé par colis)', async () => {
    svc.deliverWithCode.mockRejectedValueOnce({ status: 422, data: { code: 'code-blocked', detail: 'Code bloqué' } })
    const feedbackOf = (bidId: string): Feedback => ({
      type: 'found', tab: 'LIVRAISON', ctx: { method: 'MANUAL' }, result: found({ bidId, trackingNumber: `DON-${bidId}` }),
    })
    const w = mount(ScanResultCard, { props: { feedback: feedbackOf('a') } })
    await submit(w, '111111')
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeDefined()
    await w.setProps({ feedback: feedbackOf('b') })
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeUndefined()
    expect(w.get('[data-test="code-message"]').text()).toBe('')
    svc.deliverWithCode.mockResolvedValueOnce(undefined)
    await submit(w, '654321')
    expect(svc.deliverWithCode).toHaveBeenLastCalledWith('b', '654321', { method: 'MANUAL' })
  })

  it('deux erreurs sur A, puis B : B repart à zéro essai consommé', async () => {
    svc.deliverWithCode.mockRejectedValueOnce(wrong()).mockRejectedValueOnce(wrong())
    const feedbackOf = (bidId: string): Feedback => ({
      type: 'found', tab: 'LIVRAISON', ctx: { method: 'MANUAL' }, result: found({ bidId }),
    })
    const w = mount(ScanResultCard, { props: { feedback: feedbackOf('a') } })
    await submit(w, '111111')
    await submit(w, '222222')
    await w.setProps({ feedback: feedbackOf('b') })
    svc.deliverWithCode.mockRejectedValueOnce(wrong()).mockRejectedValueOnce(wrong())
    await submit(w, '333333')
    await submit(w, '444444')
    // B n'a que 2 refus à son actif : encore ouvert (avec l'état de A, il serait fermé au premier refus de B).
    expect(w.get('[data-test="code-input"]').attributes('disabled')).toBeUndefined()
  })

  it('identifiants uniques : deux formulaires de la même page ne partagent ni id de champ ni id de message', () => {
    const Two = {
      components: { DeliveryCodeForm },
      template: '<div><DeliveryCodeForm bid-id="a" /><DeliveryCodeForm bid-id="b" /></div>',
    }
    const w = mount(Two)
    const inputs = w.findAll('[data-test="code-input"]')
    const messages = w.findAll('[data-test="code-message"]')
    expect(inputs[0]!.attributes('id')).not.toBe(inputs[1]!.attributes('id'))
    expect(messages[0]!.attributes('id')).not.toBe(messages[1]!.attributes('id'))
    expect(w.findAll('label')[0]!.attributes('for')).toBe(inputs[0]!.attributes('id'))
    expect(inputs[0]!.attributes('aria-describedby')).toBe(messages[0]!.attributes('id'))
  })
})

describe('UndoBanner', () => {
  const g = { id: 1, key: 'APP:1', label: 'Colis reçu', detail: 'DON-1', deadline: 0 }

  it('« Annuler 8 s » et annulation', async () => {
    const w = mount(UndoBanner, { props: { pending: [g], failed: [], remaining: () => 8 } })
    expect(w.get('[data-test="pending-label"]').text()).toBe('Colis reçu')
    expect(w.get('[data-test="pending-undo"]').text()).toBe('Annuler 8 s')
    await w.get('[data-test="pending-undo"]').trigger('click')
    expect(w.emitted('undo')).toEqual([[1]])
  })

  it('échec : message et fermeture', async () => {
    const w = mount(UndoBanner, { props: { pending: [], failed: [{ id: 2, label: 'Colis reçu', detail: 'DON-1', message: 'Refusé' }], remaining: () => 0 } })
    expect(w.get('[data-test="failed-message"]').text()).toBe('Refusé')
    await w.get('[data-test="failed-dismiss"]').trigger('click')
    expect(w.emitted('dismiss')).toEqual([[2]])
  })

  it('rien à afficher : pas de bandeau', () => {
    expect(mount(UndoBanner, { props: { pending: [], failed: [], remaining: () => 0 } }).find('[data-test="undo-banner"]').exists()).toBe(false)
  })
})

describe('JournalList', () => {
  const entry = { at: '2026-12-07T09:15:00Z', kind: 'APP' as const, bidId: 'b', externalParcelId: null, trackingNumber: 'DON-1', step: 'DEPART', stepLabel: 'Colis reçu', actorFirstName: 'Moussa' }

  it('lignes Heure / Numéro / Client / Résultat / Par', () => {
    const w = mount(JournalList, { props: { entries: [entry, { ...entry, kind: 'EXTERNAL', actorFirstName: null, stepLabel: 'Créé' }] } })
    const rows = w.findAll('[data-test="journal-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('DON-1')
    expect(rows[0]!.text()).toContain('App')
    expect(rows[0]!.text()).toContain('Colis reçu')
    expect(rows[0]!.text()).toContain('Moussa')
    expect(rows[1]!.text()).toContain('Hors Yadony')
    expect(rows[1]!.text()).toMatch(/-$/)
  })

  it('vide : message ; indisponible (null) : section absente', () => {
    expect(mount(JournalList, { props: { entries: [] } }).get('[data-test="journal-empty"]').exists()).toBe(true)
    expect(mount(JournalList, { props: { entries: null } }).find('[data-test="journal"]').exists()).toBe(false)
  })
})

describe('GuichetHeader', () => {
  it('magasin, puce Magasinier, ouvert, magasinier et société', async () => {
    const w = mount(GuichetHeader, {
      props: { storeName: 'Part-Dieu', userName: 'Moussa D.', companyName: 'Dakar Express', role: 'STOREKEEPER', openNow: true, nextChangeLabel: 'Ferme à 19:00' },
    })
    expect(w.get('[data-test="header-store"]').text()).toBe('Part-Dieu')
    expect(w.get('[data-test="header-role"]').text()).toBe('Magasinier')
    expect(w.get('[data-test="header-open"]').text()).toBe('Ouvert · Ferme à 19:00')
    expect(w.get('[data-test="header-user"]').text()).toBe('Moussa D. · Dakar Express')
    await w.get('[data-test="new-parcel"]').trigger('click')
    expect(w.emitted('new-parcel')).toHaveLength(1)
    expect(w.get('[data-test="new-parcel"]').text()).toBe('Nouveau colis')
  })

  it('patron : puce Société ; horaires inconnus : pas de pastille ; fermé', () => {
    const w = mount(GuichetHeader, { props: { storeName: 'X', userName: 'Awa', role: 'OWNER' } })
    expect(w.get('[data-test="header-role"]').text()).toBe('Société')
    expect(w.find('[data-test="header-open"]').exists()).toBe(false)
    expect(w.get('[data-test="header-user"]').text()).toBe('Awa')
    const closed = mount(GuichetHeader, { props: { storeName: 'X', userName: 'Awa', role: 'OWNER', openNow: false } })
    expect(closed.get('[data-test="header-open"]').text()).toBe('Fermé')
  })
})

describe('GuichetTabs et KindBadge', () => {
  it('trois onglets avec leurs compteurs, changement d’onglet', async () => {
    const w = mount(GuichetTabs, { props: { modelValue: 'RECEPTION', counts: { RECEPTION: 3, REMISE: 14, LIVRAISON: 0 } } })
    expect(w.get('[data-test="guichet-tab-RECEPTION"]').text()).toContain('Réception')
    expect(w.get('[data-test="guichet-tab-count-REMISE"]').text()).toBe('14')
    await w.get('[data-test="guichet-tab-LIVRAISON"]').trigger('click')
    expect(w.emitted('update:modelValue')).toEqual([['LIVRAISON']])
  })

  it('badge App ou Hors Yadony', () => {
    expect(mount(KindBadge, { props: { kind: 'APP' } }).text()).toBe('App')
    expect(mount(KindBadge, { props: { kind: 'EXTERNAL' } }).text()).toBe('Hors Yadony')
  })
})
