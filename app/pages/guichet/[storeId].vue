<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import GuichetHeader from '@/features/guichet/components/GuichetHeader.vue'
import ScanField from '@/features/guichet/components/ScanField.vue'
import ScanResultCard from '@/features/guichet/components/ScanResultCard.vue'
import GuichetTabs from '@/features/guichet/components/GuichetTabs.vue'
import JournalList from '@/features/guichet/components/JournalList.vue'
import UndoBanner from '@/features/guichet/components/UndoBanner.vue'
import ReceptionList from '@/features/guichet/components/ReceptionList.vue'
import RemiseTrips from '@/features/guichet/components/RemiseTrips.vue'
import DeliveryList from '@/features/guichet/components/DeliveryList.vue'
import NewParcelFlow from '@/features/guichet/components/NewParcelFlow.vue'
import QrScanner from '@/features/trajets/components/QrScanner.vue'
import { useGuichet } from '@/features/guichet/composables/useGuichet'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'
import type { GuichetAction } from '@/features/guichet/types'

// Le guichet ne demande jamais d'abonnement : `guichet-access` seul, jamais `pro-only`.
definePageMeta({ layout: 'guichet', middleware: ['guichet-access'] })

const route = useRoute()
const storeId = String(route.params.storeId)

const auth = useAuthStore()
const guichet = useGuichetStore()
const company = useCompanyStore()
const g = useGuichet(storeId)

const access = computed(() => guichet.stores.find(s => s.storeId === storeId))
// L'ouverture n'est lisible que par la société : le magasinier n'a pas de lecture de la fiche du magasin.
const details = computed(() => company.stores.find(s => s.id === storeId))

const newParcel = ref(false)
const camera = ref(false)
const cameraError = ref<string | null>(null)

function toggleCamera() {
  cameraError.value = null
  camera.value = !camera.value
}

function onDetected(value: string) {
  camera.value = false
  void g.handleScan(value)
}

function onRun(action: GuichetAction) {
  const fb = g.feedback.value
  if (fb?.type === 'found') void g.runNow(fb.result, action, fb.ctx)
}

function onDelivered() {
  const fb = g.feedback.value
  void g.afterDelivery(fb?.type === 'found' ? fb.result.trackingNumber : '')
}

/** Colis hors Yadony enregistré au comptoir : il apparaît dans la Remise après la relecture. */
async function onCreated(parcel: { trackingNumber: string }) {
  newParcel.value = false
  g.feedback.value = { type: 'done', message: `Colis enregistré : ${parcel.trackingNumber}` }
  await g.refresh()
}

onMounted(() => g.refresh())
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-5" data-test="guichet-page">
    <GuichetHeader
      :store-name="access?.storeName ?? details?.name ?? ''"
      :user-name="auth.user?.displayName ?? ''"
      :company-name="access?.companyName"
      :role="access?.role ?? 'STOREKEEPER'"
      :open-now="details?.openNow ?? null"
      :next-change-label="details?.nextChangeLabel ?? null"
      @new-parcel="newParcel = true"
    />

    <ScanField :tab="g.tab.value" :camera-open="camera" @submit="g.handleScan" @camera="toggleCamera" />

    <div v-if="camera" class="space-y-2" data-test="camera-panel">
      <QrScanner @detected="onDetected" @error="(m: string) => { cameraError = m }" />
      <p v-if="cameraError" class="text-center text-sm text-danger" data-test="camera-error">{{ cameraError }}</p>
    </div>

    <UndoBanner
      :pending="g.gestures.pending.value"
      :failed="g.gestures.failed.value"
      :remaining="g.gestures.remaining"
      @undo="g.gestures.undo"
      @dismiss="g.gestures.dismissFailure"
    />

    <ul v-if="g.notices.value.length > 0" class="space-y-1" data-test="notices">
      <li v-for="n in g.notices.value" :key="n.id" class="text-sm text-text-muted" data-test="notice">{{ n.message }}</li>
    </ul>

    <ScanResultCard :feedback="g.feedback.value" :busy="g.busy.value" @run="onRun" @delivered="onDelivered" />

    <GuichetTabs v-model="g.tab.value" :counts="g.counts.value" />

    <div id="guichet-panel" role="tabpanel" :aria-labelledby="`guichet-tab-${g.tab.value}`">
      <ReceptionList
        v-if="g.tab.value === 'RECEPTION'"
        :rows="g.receptionRows.value"
        :loading="g.listsLoading.value"
        :error="g.listsError.value"
        @retry="g.loadLists"
      />
      <RemiseTrips
        v-else-if="g.tab.value === 'REMISE'"
        :rows="g.remiseRows.value"
        :loading="g.listsLoading.value"
        :error="g.listsError.value"
        :busy="g.busy.value"
        @retry="g.loadLists"
        @batch="g.handOverTrip"
        @hand-over="g.handOverRow"
      />
      <DeliveryList
        v-else
        :store-id="storeId"
        :rows="g.livraisonRows.value"
        :loading="g.listsLoading.value"
        :error="g.listsError.value"
        :busy="g.busy.value"
        @retry="g.loadLists"
        @delivered="(row) => g.afterDelivery(row.trackingNumber)"
        @deliver="g.deliverRow"
      />
    </div>

    <JournalList :entries="g.journal.value" />

    <NewParcelFlow v-if="newParcel" :trips="g.departureTrips.value" @close="newParcel = false" @created="onCreated" />
  </div>
</template>
