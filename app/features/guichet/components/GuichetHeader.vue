<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'

withDefaults(defineProps<{
  storeName: string
  userName: string
  companyName?: string | null
  role: 'STOREKEEPER' | 'OWNER'
  /** Connu du patron seulement (le magasinier n'a pas de lecture du magasin). */
  openNow?: boolean | null
  nextChangeLabel?: string | null
}>(), { companyName: null, openNow: null, nextChangeLabel: null })
const emit = defineEmits<{ 'new-parcel': [] }>()
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-3" data-test="guichet-header">
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="font-display text-xl font-bold text-text truncate" data-test="header-store">{{ storeName }}</h1>
        <Badge variant="info" size="sm" :dot="false" data-test="header-role">
          {{ role === 'STOREKEEPER' ? 'Magasinier' : 'Société' }}
        </Badge>
        <Badge v-if="openNow !== null && openNow !== undefined" :variant="openNow ? 'success' : 'neutral'" size="sm" data-test="header-open">
          {{ openNow ? 'Ouvert' : 'Fermé' }}<template v-if="nextChangeLabel"> · {{ nextChangeLabel }}</template>
        </Badge>
      </div>
      <p class="text-sm text-text-muted" data-test="header-user">
        {{ userName }}<template v-if="companyName"> · {{ companyName }}</template>
      </p>
    </div>
    <button
      type="button"
      data-test="new-parcel"
      class="flex h-10 items-center justify-center gap-2 rounded-btn bg-primary px-4 text-sm font-medium text-on-primary shadow-btn hover:bg-primary-hover transition-colors whitespace-nowrap"
      @click="emit('new-parcel')"
    >
      <Plus class="h-4 w-4" />
      Nouveau colis
    </button>
  </header>
</template>
