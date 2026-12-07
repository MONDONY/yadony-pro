<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button } from '@/components/ui/button'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'

const props = defineProps<{
  title: string
  confirmLabel: string
  cancelLabel?: string
  busy?: boolean
  danger?: boolean
  error?: string | null
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const dialog = ref<HTMLElement | null>(null)
const titleId = useId()

function requestCancel() {
  if (!props.busy) emit('cancel')
}
// Focus posé à l'ouverture et piégé dans la boîte, Échap annule, focus rendu au bouton d'origine.
useDialogFocus(dialog, requestCancel)
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4"
    data-test="confirm-dialog"
    @click.self="requestCancel"
  >
    <div
      ref="dialog"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="titleId"
      class="my-auto w-full max-w-md space-y-4 rounded-card border border-border bg-surface p-6 shadow-pop focus:outline-none"
    >
      <h2 :id="titleId" class="font-display text-lg font-semibold text-text" data-test="confirm-title">{{ title }}</h2>
      <div class="space-y-2 text-sm text-text-muted" data-test="confirm-body">
        <slot />
      </div>
      <p v-if="error" class="text-sm text-danger" role="alert" data-test="confirm-error">{{ error }}</p>
      <div class="flex flex-col gap-2 sm:flex-row-reverse">
        <Button :variant="danger ? 'danger' : 'default'" :disabled="busy" class="sm:flex-1" data-test="confirm-ok" @click="emit('confirm')">
          {{ confirmLabel }}
        </Button>
        <Button variant="outline" :disabled="busy" class="sm:flex-1" data-test="confirm-cancel" @click="emit('cancel')">
          {{ cancelLabel ?? 'Annuler' }}
        </Button>
      </div>
    </div>
  </div>
</template>
