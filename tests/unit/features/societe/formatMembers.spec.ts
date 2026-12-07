import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { formatDate, formatDateTime, parseBackDate } from '@/features/societe/lib/format'
import {
  INVITATION_COOLDOWN_DAYS, confirmCopy, memberInitials, memberName, statusLabel, statusVariant, whatsappInviteUrl,
} from '@/features/societe/lib/members'
import TabsBar from '@/features/societe/components/TabsBar.vue'
import ConfirmDialog from '@/features/societe/components/ConfirmDialog.vue'

describe('format : dates du back', () => {
  it('un LocalDateTime sans décalage est lu en UTC', () => {
    expect(parseBackDate('2026-12-06T10:30:00').toISOString()).toBe('2026-12-06T10:30:00.000Z')
    expect(formatDateTime('2026-12-06T10:30:00', 'UTC')).toBe('06/12/2026 10:30')
    // Paris est à UTC+1 en décembre : la même heure UTC s'affiche une heure plus tard.
    expect(formatDateTime('2026-12-06T10:30:00', 'Europe/Paris')).toBe('06/12/2026 11:30')
  })

  it('une date déjà munie d’un fuseau est gardée telle quelle', () => {
    expect(parseBackDate('2026-12-06T10:30:00Z').toISOString()).toBe('2026-12-06T10:30:00.000Z')
    expect(parseBackDate('2026-12-06T10:30:00+01:00').toISOString()).toBe('2026-12-06T09:30:00.000Z')
    expect(parseBackDate('2026-12-06T10:30:00.123456Z').getTime()).not.toBeNaN()
  })

  it('manquante ou illisible : tiret', () => {
    expect(formatDateTime(null)).toBe('-')
    expect(formatDateTime('')).toBe('-')
    expect(formatDateTime('pas une date')).toBe('-')
    expect(formatDate(undefined)).toBe('-')
    expect(formatDate('pas une date')).toBe('-')
  })

  it('formatDate : un jour calendaire (LocalDate) ne bouge pas avec le fuseau du navigateur', () => {
    expect(formatDate('2026-12-10')).toBe('10/12/2026')
    expect(formatDate('2026-12-10T09:00:00Z')).toMatch(/^\d{2}\/12\/2026$/)
  })
})

describe('lib members', () => {
  it('statuts : libellé et couleur, repli pour un statut inattendu', () => {
    expect(statusLabel('ACCEPTED')).toBe('Acceptée')
    expect(statusLabel('LEFT')).toBe('LEFT')
    expect(statusVariant('PENDING_CONFIRMATION')).toBe('warning')
    expect(statusVariant('REMOVED')).toBe('neutral')
  })

  it('nom et initiales : prénom, sinon pseudo, sinon « Utilisateur »', () => {
    expect(memberName({ firstName: 'Awa', username: 'awa1' })).toBe('Awa')
    expect(memberName({ firstName: ' ', username: 'awa1' })).toBe('awa1')
    expect(memberName({ firstName: null, username: null })).toBe('Utilisateur')
    expect(memberInitials({ firstName: null, username: null })).toBe('UT')
    expect(memberInitials({ firstName: 'awa', username: null })).toBe('AW')
  })

  it('confirmations : toutes annoncent le délai de réinvitation (7 jours par défaut du back)', () => {
    expect(INVITATION_COOLDOWN_DAYS).toBe(7)
    const m = { firstName: null, username: 'awa', role: 'TRAVELER' } as never
    for (const action of ['remove', 'cancel', 'reject'] as const) {
      expect(confirmCopy(action, m).lines).toContain('Vous ne pourrez pas réinviter cette personne avant 7 jours.')
    }
    expect(confirmCopy('remove', m).lines[0]).toBe('Il sera retiré des trajets à venir où il est porteur.')
    expect(confirmCopy('remove', { ...(m as object), role: 'STOREKEEPER' } as never).lines[0]).toContain('recevoir ni remettre')
    expect(confirmCopy('cancel', m).confirmLabel).toBe('Annuler l’invitation')
    expect(confirmCopy('reject', m).title).toBe('Refuser awa ?')
  })

  it('whatsappInviteUrl : message encodé avec l’URL', () => {
    const href = whatsappInviteUrl('https://y/i/a b', 'STOREKEEPER', 'Belleville')
    expect(href.startsWith('https://wa.me/?text=')).toBe(true)
    expect(href).toContain(encodeURIComponent('https://y/i/a b'))
    expect(decodeURIComponent(href)).toContain('magasinier de Belleville')
    expect(decodeURIComponent(whatsappInviteUrl('u', 'STOREKEEPER'))).toContain('comme voyageur')
  })
})

describe('TabsBar', () => {
  const tabs = [{ key: 'a', label: 'A', count: 2 }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }]
  const mountBar = (modelValue = 'a', variant: 'underline' | 'pill' = 'underline') =>
    mount(TabsBar, { props: { tabs, modelValue, idPrefix: 'x', ariaLabel: 'Sections', variant, testPrefix: 't-', countTestPrefix: 'n-' }, attachTo: document.body })

  it('rôles, aria-selected, aria-controls, tabindex itinérant et compteur', () => {
    const w = mountBar('b')
    expect(w.get('[role="tablist"]').attributes('aria-label')).toBe('Sections')
    expect(w.get('#x-tab-b').attributes('aria-selected')).toBe('true')
    expect(w.get('#x-tab-a').attributes('aria-selected')).toBe('false')
    expect(w.get('#x-tab-b').attributes('tabindex')).toBe('0')
    expect(w.get('#x-tab-a').attributes('tabindex')).toBe('-1')
    expect(w.get('#x-tab-a').attributes('aria-controls')).toBe('x-panel')
    expect(w.get('[data-test="n-a"]').text()).toBe('2')
    expect(w.find('[data-test="n-b"]').exists()).toBe(false)
    w.unmount()
  })

  it('flèches, Début et Fin : changent d’onglet (en boucle) et déplacent le focus', async () => {
    const w = mountBar('a')
    await w.get('#x-tab-a').trigger('keydown', { key: 'ArrowRight' })
    expect(w.emitted('update:modelValue')![0]).toEqual(['b'])
    await w.setProps({ modelValue: 'b' })
    expect(document.activeElement?.id).toBe('x-tab-b')
    await w.get('#x-tab-b').trigger('keydown', { key: 'ArrowLeft' })
    expect(w.emitted('update:modelValue')![1]).toEqual(['a'])
    await w.get('#x-tab-a').trigger('keydown', { key: 'ArrowLeft' })
    expect(w.emitted('update:modelValue')![2]).toEqual(['c'])
    await w.get('#x-tab-a').trigger('keydown', { key: 'End' })
    expect(w.emitted('update:modelValue')![3]).toEqual(['c'])
    await w.get('#x-tab-c').trigger('keydown', { key: 'Home' })
    expect(w.emitted('update:modelValue')![4]).toEqual(['a'])
    await w.get('#x-tab-c').trigger('keydown', { key: 'ArrowRight' })
    expect(w.emitted('update:modelValue')![5]).toEqual(['a'])
    w.unmount()
  })

  it('une autre touche ne fait rien ; le clic sélectionne ; variante pilule', async () => {
    const w = mountBar('a', 'pill')
    await w.get('#x-tab-a').trigger('keydown', { key: 'Enter' })
    expect(w.emitted('update:modelValue')).toBeUndefined()
    await w.get('[data-test="t-c"]').trigger('click')
    expect(w.emitted('update:modelValue')![0]).toEqual(['c'])
    expect(w.get('#x-tab-a').classes()).toContain('bg-primary')
    w.unmount()
  })
})

describe('ConfirmDialog : accessibilité', () => {
  it('rôle dialog, titre relié par aria-labelledby, focus posé dedans, Échap annule', async () => {
    const w = mount(ConfirmDialog, { props: { title: 'Retirer Awa ?', confirmLabel: 'Retirer' }, attachTo: document.body })
    await vi.waitFor(() => expect(w.element.contains(document.activeElement)).toBe(true))
    const dialog = w.get('[role="dialog"]')
    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(w.get(`#${dialog.attributes('aria-labelledby')}`).text()).toBe('Retirer Awa ?')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('cancel')).toHaveLength(1)
    w.unmount()
  })

  it('occupé : ni Échap ni le fond n’annulent', async () => {
    const w = mount(ConfirmDialog, { props: { title: 'T', confirmLabel: 'Ok', busy: true }, attachTo: document.body })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await w.get('[data-test="confirm-dialog"]').trigger('click')
    expect(w.emitted('cancel')).toBeUndefined()
    w.unmount()
  })
})
