<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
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

/** Le focus perdu au profit de rien (clic dans le vide) revient au champ ; celui qui va vers un bouton ou un dialogue reste. */
function onBlur() {
  setTimeout(() => {
    const active = document.activeElement
    if (!active || active === document.body) focus()
  }, 0)
}

onMounted(async () => {
  await nextTick()
  focus()
})

defineExpose({ focus })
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
