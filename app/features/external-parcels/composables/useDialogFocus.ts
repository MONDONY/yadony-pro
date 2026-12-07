import { nextTick, onBeforeUnmount, onMounted, type Ref } from 'vue'

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Accessibilité d'une boîte de dialogue : focus posé à l'ouverture, piégé dans `container`
 * (Tab, Maj+Tab), Échap qui appelle `onEscape`, focus rendu à l'élément d'origine à la fermeture.
 * Le conteneur doit porter `tabindex="-1"` pour recevoir le focus s'il n'a rien de focalisable.
 */
export function useDialogFocus(container: Ref<HTMLElement | null>, onEscape: () => void) {
  let previous: HTMLElement | null = null

  function focusables(): HTMLElement[] {
    const root = container.value
    if (!root) return []
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true')
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      onEscape()
      return
    }
    if (e.key !== 'Tab') return
    const root = container.value
    if (!root) return
    const items = focusables()
    if (items.length === 0) {
      e.preventDefault()
      root.focus()
      return
    }
    const first = items[0]!
    const last = items[items.length - 1]!
    const active = document.activeElement
    const outside = !root.contains(active)
    if (e.shiftKey && (active === first || active === root || outside)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (active === last || outside)) {
      e.preventDefault()
      first.focus()
    }
  }

  onMounted(async () => {
    previous = document.activeElement as HTMLElement | null
    document.addEventListener('keydown', onKeydown)
    await nextTick()
    ;(focusables()[0] ?? container.value)?.focus()
  })

  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown)
    previous?.focus?.()
  })
}
