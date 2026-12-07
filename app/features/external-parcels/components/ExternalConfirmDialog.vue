<script setup lang="ts">
import { ref, useId } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'

const props = defineProps<{
  title: string
  message: string
  confirmLabel: string
  busy?: boolean
}>()

const emit = defineEmits<{ confirm: []; cancel: [] }>()

const titleId = useId()
const dialog = ref<HTMLElement | null>(null)

/** Fond, Échap : sans effet pendant l'action en cours. */
function requestCancel() {
  if (!props.busy) emit('cancel')
}
useDialogFocus(dialog, requestCancel)
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      data-test="external-confirm"
    >
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" data-test="external-confirm-backdrop" @click="requestCancel" />
      <div
        ref="dialog"
        tabindex="-1"
        class="relative w-full max-w-sm rounded-card border border-border bg-surface p-6 shadow-pop space-y-4"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
      >
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-el bg-warning/10">
            <AlertTriangle class="w-5 h-5 text-warning" />
          </div>
          <h2 :id="titleId" class="font-display text-lg font-semibold text-text">{{ title }}</h2>
        </div>
        <p class="text-sm text-text-muted">{{ message }}</p>
        <div class="flex gap-3 pt-2">
          <button
            type="button"
            data-test="external-confirm-cancel"
            class="flex-1 h-10 rounded-btn border border-border-strong text-sm text-text hover:bg-surface-el transition-colors whitespace-nowrap"
            :disabled="busy"
            @click="requestCancel"
          >
            Retour
          </button>
          <button
            type="button"
            data-test="external-confirm-ok"
            class="flex-1 h-10 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover transition-colors disabled:opacity-50 whitespace-nowrap"
            :disabled="busy"
            @click="emit('confirm')"
          >
            {{ confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
