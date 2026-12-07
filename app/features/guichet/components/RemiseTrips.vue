<script setup lang="ts">
import { computed, ref } from 'vue'
import { Route } from 'lucide-vue-next'
import KindBadge from '@/features/guichet/components/KindBadge.vue'
import ListState from '@/features/guichet/components/ListState.vue'
import ExternalConfirmDialog from '@/features/external-parcels/components/ExternalConfirmDialog.vue'
import { groupByTrip, type TripGroup } from '@/features/guichet/lib/trips'
import { formatDate } from '@/features/societe/lib/format'
import type { GuichetParcel } from '@/features/guichet/types'

const props = defineProps<{ rows: GuichetParcel[]; loading: boolean; error: string | null; busy?: boolean }>()
const emit = defineEmits<{ retry: []; batch: [group: TripGroup]; 'hand-over': [row: GuichetParcel] }>()

const groups = computed(() => groupByTrip(props.rows))
const confirming = ref<TripGroup | null>(null)

function confirm() {
  const group = confirming.value
  confirming.value = null
  if (group) emit('batch', group)
}
</script>

<template>
  <ListState
    :loading="loading"
    :error="error"
    :empty="groups.length === 0"
    empty-title="Aucun colis à remettre"
    empty-text="Les colis reçus au magasin apparaissent ici, par trajet, quand le voyageur vient les chercher."
    @retry="emit('retry')"
  >
    <div class="space-y-4" data-test="remise-trips">
      <section
        v-for="g in groups"
        :key="g.announcementId"
        class="rounded-card border border-border bg-surface p-4 space-y-3"
        :data-test="`trip-${g.announcementId}`"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <Route class="h-4 w-4 shrink-0 text-text-subtle" />
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-text" data-test="trip-route">{{ g.routeLabel ?? 'Trajet' }}</p>
              <p class="text-xs text-text-muted" data-test="trip-date">{{ formatDate(g.departureDate) }}</p>
            </div>
          </div>
          <button
            type="button"
            data-test="trip-batch"
            :disabled="busy"
            class="h-10 rounded-btn bg-primary px-4 text-sm font-medium text-on-primary shadow-btn hover:bg-primary-hover disabled:opacity-50 transition-colors whitespace-nowrap"
            @click="confirming = g"
          >
            Remettre les {{ g.count }} colis
          </button>
        </div>
        <ul class="divide-y divide-border">
          <li v-for="(r, i) in g.rows" :key="r.bidId ?? r.externalParcelId ?? i" class="flex items-center justify-between gap-3 py-2" data-test="remise-row">
            <span class="flex items-center gap-2">
              <span class="font-mono text-xs">{{ r.trackingNumber }}</span>
              <KindBadge :kind="r.kind" />
              <span v-if="r.senderShortName" class="text-xs text-text-muted">{{ r.senderShortName }}</span>
            </span>
            <button
              type="button"
              data-test="row-hand-over"
              :disabled="busy"
              class="h-8 rounded-btn border border-border-strong px-3 text-xs font-medium text-text hover:bg-surface-el disabled:opacity-50 transition-colors whitespace-nowrap"
              @click="emit('hand-over', r)"
            >
              Remettre
            </button>
          </li>
        </ul>
      </section>
    </div>
  </ListState>

  <ExternalConfirmDialog
    v-if="confirming"
    title="Remettre au voyageur"
    :message="`Remettre les ${confirming.count} colis de ${confirming.routeLabel ?? 'ce trajet'} au voyageur ? Chaque colis passe en route.`"
    :confirm-label="`Remettre les ${confirming.count} colis`"
    @confirm="confirm"
    @cancel="confirming = null"
  />
</template>
