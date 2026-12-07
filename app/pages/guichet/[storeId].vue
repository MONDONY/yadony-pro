<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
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
import { guichetService } from '@/features/guichet/services/guichetService'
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
const field = ref<InstanceType<typeof ScanField> | null>(null)
const CAMERA_FORMATS = ['qr_code', 'code_128']

// Horaires d'un magasinier : lus sur le profil public de la société (le patron les a déjà par ses magasins).
const hours = ref<{ openNow: boolean; nextChangeLabel: string | null } | null>(null)

function toggleCamera() {
  camera.value = !camera.value
}

// Un geste fait, un geste qui part ou une carte de résultat : le champ reprend la main (sauf si une saisie est en cours).
watch(
  () => [g.feedback.value, g.gestures.pending.value.length, g.notices.value.length],
  async () => {
    await nextTick()
    field.value?.refocus()
  },
)

// Quitter la page (navigation interne) : les gestes en attente partent avant de partir ; s'il en échoue, on demande.
onBeforeRouteLeave(async () => {
  const failed = await g.gestures.flush()
  if (failed > 0 && !window.confirm('Des gestes n’ont pas pu être envoyés. Quitter quand même ?')) return false
})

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

onMounted(async () => {
  void g.refresh()
  const a = access.value
  if (a?.role === 'STOREKEEPER' && a.companyId) hours.value = await guichetService().storeHours(a.companyId, storeId)
})
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-5" data-test="guichet-page">
    <GuichetHeader
      :store-name="access?.storeName ?? details?.name ?? ''"
      :user-name="auth.user?.displayName ?? ''"
      :company-name="access?.companyName"
      :role="access?.role ?? 'STOREKEEPER'"
      :open-now="details?.openNow ?? hours?.openNow ?? null"
      :next-change-label="details?.nextChangeLabel ?? hours?.nextChangeLabel ?? null"
      @new-parcel="newParcel = true"
    />

    <ScanField ref="field" :tab="g.tab.value" :camera-open="camera" @submit="g.handleScan" @camera="toggleCamera" />

    <div v-if="camera" data-test="camera-panel">
      <QrScanner :formats="CAMERA_FORMATS" formal @detected="onDetected" />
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
