<script setup lang="ts">
import { Package } from 'lucide-vue-next'
import { EmptyState } from '@/components/ui/empty-state'

defineProps<{ loading: boolean; error: string | null; empty: boolean; emptyTitle: string; emptyText: string }>()
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div data-test="list-state">
    <div v-if="error" class="flex items-center justify-between gap-3 py-2" role="alert" data-test="list-error">
      <p class="text-sm text-danger">{{ error }}</p>
      <button
        type="button"
        data-test="list-retry"
        class="h-9 rounded-btn border border-border-strong px-3 text-sm text-text-muted hover:text-text transition-colors whitespace-nowrap"
        @click="emit('retry')"
      >
        Réessayer
      </button>
    </div>
    <p v-else-if="loading && empty" class="text-sm text-text-muted" data-test="list-loading">Chargement…</p>
    <EmptyState v-else-if="empty" :icon="Package" :title="emptyTitle" :description="emptyText" data-test="list-empty" />
    <slot v-else />
  </div>
</template>
