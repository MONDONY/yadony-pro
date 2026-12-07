<script setup lang="ts">
import { AlertTriangle } from 'lucide-vue-next'

defineProps<{
  title: string
  message: string
  confirmLabel: string
  busy?: boolean
}>()

const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      data-test="external-confirm"
      @click.self="emit('cancel')"
    >
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" @click="emit('cancel')" />
      <div class="relative w-full max-w-sm rounded-card border border-border bg-surface p-6 shadow-pop space-y-4" role="dialog" aria-modal="true">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-el bg-warning/10">
            <AlertTriangle class="w-5 h-5 text-warning" />
          </div>
          <h2 class="font-display text-lg font-semibold text-text">{{ title }}</h2>
        </div>
        <p class="text-sm text-text-muted">{{ message }}</p>
        <div class="flex gap-3 pt-2">
          <button
            type="button"
            data-test="external-confirm-cancel"
            class="flex-1 h-10 rounded-btn border border-border-strong text-sm text-text hover:bg-surface-el transition-colors whitespace-nowrap"
            :disabled="busy"
            @click="emit('cancel')"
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
