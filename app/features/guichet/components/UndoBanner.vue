<script setup lang="ts">
import { X } from 'lucide-vue-next'
import type { FailedGesture, PendingGesture } from '@/features/guichet/composables/usePendingGestures'

defineProps<{
  pending: readonly PendingGesture[]
  failed: readonly FailedGesture[]
  remaining: (g: PendingGesture) => number
}>()
const emit = defineEmits<{ undo: [id: number]; dismiss: [id: number] }>()
</script>

<template>
  <div v-if="pending.length > 0 || failed.length > 0" class="space-y-2" data-test="undo-banner" aria-live="polite">
    <div
      v-for="g in pending"
      :key="g.id"
      class="flex items-center justify-between gap-3 rounded-card border border-success/30 bg-success/10 px-4 py-3"
      :data-test="`pending-${g.id}`"
    >
      <div class="min-w-0">
        <p class="text-sm font-semibold text-text" data-test="pending-label">{{ g.label }}</p>
        <p class="truncate font-mono text-xs text-text-muted">{{ g.detail }}</p>
      </div>
      <button
        type="button"
        data-test="pending-undo"
        class="shrink-0 rounded-btn border border-border-strong px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-el transition-colors whitespace-nowrap"
        @click="emit('undo', g.id)"
      >
        Annuler {{ remaining(g) }} s
      </button>
    </div>
    <div
      v-for="f in failed"
      :key="f.id"
      class="flex items-start justify-between gap-3 rounded-card border border-danger/30 bg-danger/10 px-4 py-3"
      role="alert"
      :data-test="`failed-${f.id}`"
    >
      <div class="min-w-0">
        <p class="text-sm font-semibold text-text">{{ f.label }} : échec</p>
        <p class="font-mono text-xs text-text-muted">{{ f.detail }}</p>
        <p class="text-sm text-danger" data-test="failed-message">{{ f.message }}</p>
      </div>
      <button
        type="button"
        data-test="failed-dismiss"
        class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text transition-colors"
        aria-label="Fermer"
        @click="emit('dismiss', f.id)"
      >
        <X class="h-4 w-4" />
      </button>
    </div>
  </div>
</template>
