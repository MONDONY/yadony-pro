<script setup lang="ts">
import { computed } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import KindBadge from '@/features/guichet/components/KindBadge.vue'
import DeliveryCodeForm from '@/features/guichet/components/DeliveryCodeForm.vue'
import { ACTION_LABEL, TAB_LABEL, tabOfAction } from '@/features/guichet/lib/actions'
import { parcelStatusLabel } from '@/features/societe/lib/parcels'
import type { Feedback } from '@/features/guichet/composables/useGuichet'
import type { GuichetAction } from '@/features/guichet/types'

const props = defineProps<{ feedback: Feedback | null; busy?: boolean }>()
const emit = defineEmits<{ run: [action: GuichetAction]; delivered: [] }>()

const found = computed(() => (props.feedback?.type === 'found' ? props.feedback : null))

/** Texte neutre : le back ne dit pas de quel côté du trajet se trouve l'autre magasin. */
const otherStoreText = computed(() => {
  const f = props.feedback
  if (f?.type !== 'other-store') return ''
  return f.otherStoreName
    ? `Ce colis est à traiter au magasin ${f.otherStoreName}.`
    : 'Ce colis est à traiter dans un autre magasin.'
})
const foundKey = computed(() => (found.value ? `${found.value.result.kind}:${found.value.result.bidId ?? found.value.result.externalParcelId}` : ''))

/** Boutons des gestes disponibles, hors livraison avec code (la carte porte alors le champ du code). */
const buttons = computed<GuichetAction[]>(() => found.value?.result.actions.filter(a => a !== 'DELIVER_WITH_CODE') ?? [])
const needsCode = computed(() => found.value?.result.actions.includes('DELIVER_WITH_CODE') ?? false)
/** Onglet où se fait le geste, quand ce n'est pas celui qui est ouvert. */
const elsewhere = computed(() => {
  const f = found.value
  const first = f?.result.actions[0]
  if (!f || !first) return null
  const target = tabOfAction(first)
  return target === f.tab ? null : TAB_LABEL[target]
})
</script>

<template>
  <div v-if="feedback" data-test="scan-result" aria-live="polite">
    <p v-if="feedback.type === 'not-found'" class="rounded-card border border-border bg-surface px-4 py-3 text-sm font-medium text-text" data-test="result-not-found">
      Colis introuvable
    </p>

    <p v-else-if="feedback.type === 'rate-limited'" class="rounded-card border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-text" data-test="result-rate-limited">
      Trop de lectures, patientez une minute
    </p>

    <p v-else-if="feedback.type === 'error'" class="rounded-card border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert" data-test="result-error">
      {{ feedback.message }}
    </p>

    <p v-else-if="feedback.type === 'other-store'" class="rounded-card border border-warning/30 bg-warning/10 px-4 py-3 text-sm font-medium text-text" data-test="result-other-store">
      {{ otherStoreText }}
    </p>

    <p v-else-if="feedback.type === 'done'" class="rounded-card border border-success/30 bg-success/10 px-4 py-3 text-sm font-medium text-text" data-test="result-done">
      {{ feedback.message }}
    </p>

    <div v-else-if="feedback.type === 'search'" class="rounded-card border border-border bg-surface px-4 py-3 space-y-2" data-test="result-search">
      <p v-if="feedback.rows.length === 0" class="text-sm font-medium text-text" data-test="result-search-empty">Colis introuvable</p>
      <ul v-else class="space-y-1">
        <li v-for="(r, i) in feedback.rows" :key="r.bidId ?? r.externalParcelId ?? i" class="flex items-center gap-2 text-sm" data-test="result-search-row">
          <span class="font-mono text-xs">{{ r.trackingNumber }}</span>
          <KindBadge :kind="r.kind" />
          <span class="text-text-muted">{{ parcelStatusLabel(r.status) }}</span>
        </li>
      </ul>
    </div>

    <div v-else-if="found" :key="foundKey" class="rounded-card border border-border bg-surface px-4 py-4 space-y-3" data-test="result-found">
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono text-sm font-semibold text-text" data-test="result-number">{{ found.result.trackingNumber }}</span>
        <KindBadge :kind="found.result.kind" />
        <span class="text-xs text-text-muted">{{ parcelStatusLabel(found.result.status) }}</span>
      </div>
      <p v-if="found.result.routeLabel" class="text-sm text-text-muted">{{ found.result.routeLabel }}</p>
      <p v-if="found.result.senderShortName || found.result.recipientShortName" class="text-xs text-text-muted">
        <span v-if="found.result.senderShortName">De {{ found.result.senderShortName }}</span>
        <span v-if="found.result.recipientShortName"> pour {{ found.result.recipientShortName }}</span>
      </p>

      <p v-if="found.result.actions.length === 0" class="text-sm text-text-muted" data-test="result-no-action">
        Aucun geste à faire pour ce colis.
      </p>
      <p v-else-if="elsewhere" class="text-sm font-medium text-text" data-test="result-elsewhere">
        Ce colis est à {{ elsewhere }}
      </p>

      <div v-if="buttons.length > 0" class="flex flex-wrap gap-2">
        <button
          v-for="a in buttons"
          :key="a"
          type="button"
          :data-test="`result-action-${a}`"
          :disabled="busy"
          class="flex h-10 items-center justify-center gap-2 rounded-btn bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50 transition-colors whitespace-nowrap"
          @click="emit('run', a)"
        >
          <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
          {{ ACTION_LABEL[a] }}
        </button>
      </div>

      <DeliveryCodeForm
        v-if="needsCode && found.result.bidId"
        :key="found.result.bidId"
        :bid-id="found.result.bidId"
        :ctx="found.ctx"
        @delivered="emit('delivered')"
      />
    </div>
  </div>
</template>
