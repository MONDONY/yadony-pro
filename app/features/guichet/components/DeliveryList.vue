<script setup lang="ts">
import { ref } from 'vue'
import KindBadge from '@/features/guichet/components/KindBadge.vue'
import ListState from '@/features/guichet/components/ListState.vue'
import NotifyButton from '@/features/guichet/components/NotifyButton.vue'
import DeliveryCodeDialog from '@/features/guichet/components/DeliveryCodeDialog.vue'
import ExternalConfirmDialog from '@/features/external-parcels/components/ExternalConfirmDialog.vue'
import type { GuichetParcel } from '@/features/guichet/types'

defineProps<{ storeId: string; rows: GuichetParcel[]; loading: boolean; error: string | null; busy?: boolean }>()
const emit = defineEmits<{ retry: []; delivered: [row: GuichetParcel]; deliver: [row: GuichetParcel] }>()

const coding = ref<GuichetParcel | null>(null)
const confirming = ref<GuichetParcel | null>(null)

function onDelivered() {
  const row = coding.value
  coding.value = null
  if (row) emit('delivered', row)
}

function confirmDeliver() {
  const row = confirming.value
  confirming.value = null
  if (row) emit('deliver', row)
}
</script>

<template>
  <ListState
    :loading="loading"
    :error="error"
    :empty="rows.length === 0"
    empty-title="Aucun colis à livrer"
    empty-text="Les colis arrivés au magasin attendent ici d’être remis à leur destinataire."
    @retry="emit('retry')"
  >
    <div class="space-y-2" data-test="delivery-list">
      <h2 class="text-2xs font-semibold uppercase tracking-[0.12em] text-text-subtle">À livrer aujourd'hui</h2>
      <ul class="divide-y divide-border rounded-card border border-border bg-surface">
        <li
          v-for="(r, i) in rows"
          :key="r.bidId ?? r.externalParcelId ?? i"
          class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          data-test="delivery-row"
        >
          <div class="min-w-0 space-y-0.5">
            <p class="flex items-center gap-2">
              <span class="font-mono text-xs">{{ r.trackingNumber }}</span>
              <KindBadge :kind="r.kind" />
            </p>
            <p class="text-sm text-text-muted">
              <span v-if="r.recipientShortName">Pour {{ r.recipientShortName }}</span>
              <span v-if="r.routeLabel"> · {{ r.routeLabel }}</span>
            </p>
          </div>
          <div class="flex items-start gap-2">
            <NotifyButton v-if="r.canNotifyRecipient" :store-id="storeId" :parcel="r" />
            <button
              v-if="r.kind === 'APP'"
              type="button"
              data-test="row-code"
              :disabled="busy"
              class="h-9 rounded-btn bg-primary px-3 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50 transition-colors whitespace-nowrap"
              @click="coding = r"
            >
              Saisir le code
            </button>
            <button
              v-else
              type="button"
              data-test="row-deliver"
              :disabled="busy"
              class="h-9 rounded-btn bg-primary px-3 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50 transition-colors whitespace-nowrap"
              @click="confirming = r"
            >
              Colis livré
            </button>
          </div>
        </li>
      </ul>
    </div>
  </ListState>

  <DeliveryCodeDialog v-if="coding" :key="coding.bidId ?? coding.trackingNumber" :parcel="coding" @close="coding = null" @delivered="onDelivered" />
  <ExternalConfirmDialog
    v-if="confirming"
    title="Colis livré"
    :message="`Confirmer que le colis ${confirming.trackingNumber} a été remis à son destinataire ? Il n’y a pas de code à saisir pour un colis hors Yadony.`"
    confirm-label="Colis livré"
    @confirm="confirmDeliver"
    @cancel="confirming = null"
  />
</template>
