import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ExternalConfirmDialog from '@/features/external-parcels/components/ExternalConfirmDialog.vue'

function mountDialog(busy = false) {
  return mount(ExternalConfirmDialog, {
    props: { title: 'Annuler ce colis ?', message: 'Message', confirmLabel: 'Annuler le colis', busy },
    global: { stubs: { teleport: true } },
    attachTo: document.body,
  })
}

describe('ExternalConfirmDialog', () => {
  it('titre relié au dialogue (aria-labelledby)', () => {
    const w = mountDialog()
    const dialog = w.get('[role="dialog"]')
    const id = dialog.attributes('aria-labelledby')!
    expect(w.get(`#${CSS.escape(id)}`).text()).toBe('Annuler ce colis ?')
    w.unmount()
  })

  it('fond et Échap annulent hors action en cours', async () => {
    const w = mountDialog()
    await w.get('[data-test="external-confirm-backdrop"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('cancel')).toHaveLength(2)
    w.unmount()
  })

  it('pendant l\'action (busy) : fond, Échap et Retour sans effet, boutons bloqués', async () => {
    const w = mountDialog(true)
    await w.get('[data-test="external-confirm-backdrop"]').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('cancel')).toBeUndefined()
    expect(w.get('[data-test="external-confirm-ok"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-test="external-confirm-cancel"]').attributes('disabled')).toBeDefined()
    w.unmount()
  })

  it('le focus va sur le premier bouton (Retour), la confirmation émet confirm', async () => {
    const w = mountDialog()
    await new Promise((r) => setTimeout(r, 0))
    expect(document.activeElement).toBe(w.get('[data-test="external-confirm-cancel"]').element)
    await w.get('[data-test="external-confirm-ok"]').trigger('click')
    expect(w.emitted('confirm')).toHaveLength(1)
    w.unmount()
  })
})
