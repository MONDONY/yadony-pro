<script setup lang="ts">
import { ref } from 'vue'
import { X } from 'lucide-vue-next'
import NewExternalParcelPanel from '@/features/external-parcels/components/NewExternalParcelPanel.vue'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'
import { formatDate } from '@/features/societe/lib/format'
import type { TripGroup } from '@/features/guichet/lib/trips'
import type { ExternalParcel } from '@/features/external-parcels/types'

defineProps<{ trips: Array<Pick<TripGroup, 'announcementId' | 'routeLabel' | 'departureDate'>> }>()
const emit = defineEmits<{ close: []; created: [parcel: ExternalParcel] }>()

const chosen = ref<string | null>(null)
const dialog = ref<HTMLElement | null>(null)
useDialogFocus(dialog, () => emit('close'))
</script>

<template>
  <NewExternalParcelPanel
    v-if="chosen"
    :trip-id="chosen"
    @close="emit('close')"
    @created="(p: ExternalParcel) => emit('created', p)"
  />
  <Teleport v-else to="body">
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4" data-test="new-parcel-trips">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" @click="emit('close')" />
      <div
        ref="dialog"
        tabindex="-1"
        class="relative w-full max-w-md space-y-4 rounded-card border border-border bg-surface p-6 shadow-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-parcel-title"
      >
        <div class="flex items-start justify-between gap-3">
          <h2 id="new-parcel-title" class="font-display text-lg font-semibold text-text">Nouveau colis hors Yadony</h2>
          <button
            type="button"
            data-test="new-parcel-close"
            class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text transition-colors"
            aria-label="Fermer"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <p v-if="trips.length === 0" class="text-sm text-text-muted" data-test="new-parcel-none">
          Aucun trajet ne part de ce magasin pour l'instant.
        </p>
        <template v-else>
          <p class="text-sm text-text-muted">Choisissez le trajet du colis.</p>
          <ul class="space-y-2">
            <li v-for="t in trips" :key="t.announcementId">
              <button
                type="button"
                :data-test="`new-parcel-trip-${t.announcementId}`"
                class="flex w-full items-center justify-between gap-3 rounded-el border border-border-strong px-4 py-3 text-left text-sm hover:border-primary/50 hover:bg-surface-el transition-colors"
                @click="chosen = t.announcementId"
              >
                <span class="font-medium text-text">{{ t.routeLabel ?? 'Trajet' }}</span>
                <span class="text-xs text-text-muted">{{ formatDate(t.departureDate) }}</span>
              </button>
            </li>
          </ul>
        </template>
      </div>
    </div>
  </Teleport>
</template>
