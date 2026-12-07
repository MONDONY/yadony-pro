<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Camera, ScanBarcode } from 'lucide-vue-next'
import type { GuichetTab } from '@/features/guichet/types'

const props = defineProps<{ tab: GuichetTab; cameraOpen?: boolean }>()
const emit = defineEmits<{ submit: [value: string]; camera: [] }>()

const PLACEHOLDER: Record<GuichetTab, string> = {
  RECEPTION: 'Scanner ou taper le numéro du colis à recevoir',
  REMISE: 'Scanner ou taper le numéro du colis à remettre',
  LIVRAISON: 'Scanner ou taper le numéro du colis à livrer',
}

const value = ref('')
const input = ref<HTMLInputElement | null>(null)

function focus() {
  input.value?.focus()
}

/** Entrée (fin de lecture du lecteur de codes-barres) : la saisie part, le champ se vide, le focus reste. */
function submit() {
  const text = value.value.trim()
  value.value = ''
  if (text) emit('submit', text)
  focus()
}

/** Un dialogue est ouvert : la saisie lui appartient. */
function dialogOpen(): boolean {
  return document.querySelector('[role="dialog"]') !== null
}

function isEditable(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/** Rend le focus au champ, sauf à un autre champ en cours de saisie ou à un dialogue ouvert. */
function refocus() {
  if (dialogOpen() || isEditable(document.activeElement)) return
  focus()
}

/** Le focus perdu au profit de rien (clic dans le vide) revient au champ ; celui qui va vers un bouton ou un dialogue reste. */
function onBlur() {
  setTimeout(() => {
    const active = document.activeElement
    if (!active || active === document.body) focus()
  }, 0)
}

/**
 * Un lecteur de codes-barres tape comme un clavier, où que soit le focus. Hors champ éditable et hors dialogue, la
 * frappe est renvoyée vers le champ unique ; l'Entrée du lecteur valide la saisie au lieu de cliquer le bouton
 * qui a le focus.
 */
function onDocumentKeydown(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
  if (isEditable(e.target) || dialogOpen()) return
  if (e.key === 'Enter') {
    if (value.value.trim()) {
      e.preventDefault()
      submit()
    }
    return
  }
  // L'espace d'un clavier humain sur un bouton reste un clic ; un code ne commence jamais par une espace.
  if (e.key.length === 1 && e.key !== ' ') {
    e.preventDefault()
    value.value += e.key
    focus()
  }
}

/** Un dialogue qui se ferme rend le focus au champ (il le rendait au bouton qui l'avait ouvert). */
let observer: MutationObserver | null = null
let hadDialog = false
function onBodyChange() {
  setTimeout(() => {
    const open = dialogOpen()
    if (hadDialog && !open) refocus()
    hadDialog = open
  }, 0)
}

onMounted(async () => {
  document.addEventListener('keydown', onDocumentKeydown)
  observer = new MutationObserver(onBodyChange)
  observer.observe(document.body, { childList: true })
  await nextTick()
  focus()
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onDocumentKeydown)
  observer?.disconnect()
})

// Changement d'onglet : le champ reprend le focus.
watch(() => props.tab, async () => {
  await nextTick()
  refocus()
})

defineExpose({ focus, refocus })
</script>

<template>
  <div class="space-y-2" data-test="scan-field">
    <form class="flex gap-2" @submit.prevent="submit">
      <div class="relative flex-1">
        <ScanBarcode class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" aria-hidden="true" />
        <input
          ref="input"
          v-model="value"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          data-test="scan-input"
          aria-label="Numéro du colis"
          :placeholder="PLACEHOLDER[props.tab]"
          class="h-11 w-full rounded-input border border-border-strong bg-surface pl-10 pr-3 text-sm text-text placeholder:text-text-subtle focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25"
          @blur="onBlur"
        >
      </div>
      <button
        type="button"
        data-test="scan-camera"
        :aria-pressed="props.cameraOpen ? 'true' : 'false'"
        class="flex h-11 items-center gap-2 rounded-btn border border-border-strong px-4 text-sm font-medium text-text hover:bg-surface-el transition-colors whitespace-nowrap"
        @click="emit('camera')"
      >
        <Camera class="h-4 w-4" />
        Caméra
      </button>
    </form>
    <p class="text-xs text-text-subtle" data-test="scan-hint">
      Lecteur branché : le colis s'enregistre tout seul, sans clic. Caméra : selon le navigateur (Chrome, Edge).
    </p>
  </div>
</template>
