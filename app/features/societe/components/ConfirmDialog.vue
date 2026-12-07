<script setup lang="ts">
import { Button } from '@/components/ui/button'

defineProps<{
  title: string
  confirmLabel: string
  cancelLabel?: string
  busy?: boolean
  danger?: boolean
  error?: string | null
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4"
    role="dialog"
    aria-modal="true"
    data-test="confirm-dialog"
    @click.self="emit('cancel')"
  >
    <div class="my-auto w-full max-w-md space-y-4 rounded-card border border-border bg-surface p-6 shadow-pop">
      <h2 class="font-display text-lg font-semibold text-text" data-test="confirm-title">{{ title }}</h2>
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
