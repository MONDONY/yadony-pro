<!-- app/pages/trajets/[id].vue -->
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useTripDetail } from '@/features/trajets/composables/useTripDetail'
import TripDetailHeader from '@/features/trajets/components/TripDetailHeader.vue'
import TripDetailOverview from '@/features/trajets/components/TripDetailOverview.vue'
import TripDetailBids from '@/features/trajets/components/TripDetailBids.vue'
import TripDetailRevenue from '@/features/trajets/components/TripDetailRevenue.vue'
import ExternalParcelsSection from '@/features/external-parcels/components/ExternalParcelsSection.vue'
import { isExternalParcelsOn } from '@/features/external-parcels/lib/rules'
import DeleteTripModal from '@/features/trajets/components/DeleteTripModal.vue'
import RescheduleTripModal from '@/features/trajets/components/RescheduleTripModal.vue'
import AnnounceDelayModal from '@/features/trajets/components/AnnounceDelayModal.vue'
import type { AnnounceDelayPayload, RescheduleTripPayload, RescheduleTripResult } from '@/features/trajets/types/index'

definePageMeta({
  middleware: ['pro-only'],
  pageTitle: 'Gestion du trajet',
  pageSubtitle: 'Détail, colis et revenus',
})

type Tab = 'overview' | 'bids' | 'revenue'
const tabs: Array<{ key: Tab; label: string }> = [
  { key: 'overview', label: 'Vue générale' },
  { key: 'bids', label: 'Colis' },
  { key: 'revenue', label: 'Revenus' },
]

const route = useRoute()
const tripId = route.params.id as string
const activeTab = ref<Tab>((route.query.tab as Tab) || 'overview')
const showDeleteModal = ref(false)
const showRescheduleModal = ref(false)
const showDelayModal = ref(false)
const delayAnnounced = ref(false)
const rescheduleResult = ref<RescheduleTripResult | null>(null)
const loadingBidId = ref<string | null>(null)

const {
  trip, bids, insights, isLoading, bidsLoading, error,
  deleteLoading, rescheduleLoading, rescheduleError, delayLoading, delayError, recipientChatError, publishLoading, publishError, publishErrorCode, kpis,
  fetchTrip, fetchBids, fetchInsights, deleteTrip, publishTrip, rescheduleTrip, announceDelay, openRecipientChat, acceptBid, rejectBid, confirmDelivery,
  acceptBidNegotiation, rejectBidNegotiation, counterBidNegotiation,
  confirmPresence, refuseParcel, cancelBid, markTrackingEvent,
  reportNoShow, cancelAfterHandover, confirmReturn, exportBidsCsv,
} = useTripDetail(tripId)

async function withBidLoading(bidId: string, fn: () => Promise<void>) {
  loadingBidId.value = bidId
  try {
    await fn()
  } finally {
    loadingBidId.value = null
  }
}

onMounted(async () => {
  await fetchTrip()
  await Promise.all([fetchBids(), fetchInsights()])
})

async function onDeleteConfirm() {
  await deleteTrip()
}

async function onDelaySubmit(payload: AnnounceDelayPayload) {
  const delay = await announceDelay(payload)
  if (delay) {
    delayAnnounced.value = true
    showDelayModal.value = false
  }
}

async function onRescheduleSubmit(payload: RescheduleTripPayload) {
  const result = await rescheduleTrip(payload)
  if (result) {
    rescheduleResult.value = result
    showRescheduleModal.value = false
  }
}

async function onAcceptBid(bidId: string) {
  loadingBidId.value = bidId
  try {
    await acceptBid(bidId)
  } finally {
    loadingBidId.value = null
  }
}

async function onRejectBid(bidId: string) {
  loadingBidId.value = bidId
  try {
    await rejectBid(bidId)
  } finally {
    loadingBidId.value = null
  }
}

function onAcceptBidNegotiation(bidId: string) {
  return withBidLoading(bidId, () => acceptBidNegotiation(bidId))
}

function onRejectBidNegotiation(bidId: string) {
  return withBidLoading(bidId, () => rejectBidNegotiation(bidId))
}

function onCounterBidNegotiation(bidId: string, amount: number, body: string | null) {
  return withBidLoading(bidId, () => counterBidNegotiation(bidId, amount, body))
}

async function onConfirmDelivery(bidId: string, code: string) {
  loadingBidId.value = bidId
  try {
    await confirmDelivery(bidId, code)
  } finally {
    loadingBidId.value = null
  }
}

function onConfirmPresence(bidId: string) {
  return withBidLoading(bidId, () => confirmPresence(bidId))
}

function onRefuseParcel(bidId: string, reason: string, photo: File | null = null) {
  return withBidLoading(bidId, () => refuseParcel(bidId, reason, photo))
}

function onCancelBid(bidId: string) {
  return withBidLoading(bidId, () => cancelBid(bidId))
}

function onReportNoShow(bidId: string) {
  return withBidLoading(bidId, () => reportNoShow(bidId))
}

function onCancelAfterHandover(bidId: string) {
  return withBidLoading(bidId, () => cancelAfterHandover(bidId))
}

function onConfirmReturn(bidId: string, returnCode: string) {
  return withBidLoading(bidId, () => confirmReturn(bidId, returnCode))
}

async function onTrackingEvent(bidId: string, eventType: 'DEPART' | 'TRANSIT' | 'ARRIVEE') {
  loadingBidId.value = bidId
  try {
    await markTrackingEvent(bidId, eventType)
  } finally {
    loadingBidId.value = null
  }
}

function onExportCsv() {
  const csv = exportBidsCsv()
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `colis-trajet-${tripId}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="space-y-6">
    <!-- Loading skeleton -->
    <div v-if="isLoading" class="space-y-4">
      <div class="h-8 bg-border rounded w-2/3 animate-pulse" />
      <div class="h-4 bg-border rounded w-1/4 animate-pulse" />
    </div>

    <!-- Error state -->
    <div v-else-if="error" class="flex flex-col items-center justify-center py-20 text-center">
      <p class="text-red-500 font-medium">{{ error }}</p>
      <button
        class="mt-4 px-4 py-2 rounded-btn border border-border text-sm text-text-muted hover:text-text"
        @click="fetchTrip()"
      >
        Réessayer
      </button>
    </div>

    <template v-else-if="trip">
      <!-- Header -->
      <TripDetailHeader
        :trip="trip"
        @delete="showDeleteModal = true"
        @reschedule="rescheduleError = null; showRescheduleModal = true"
        @announce-delay="delayError = null; showDelayModal = true"
      />

      <p v-if="recipientChatError" class="rounded-card border border-danger/40 bg-danger/10 p-3 text-sm text-danger" data-test="recipient-chat-error">
        {{ recipientChatError }}
      </p>

      <!-- Bilan de l'annonce de retard : une seule bannière, un rejeu renvoie le même retard -->
      <div
        v-if="delayAnnounced"
        data-test="delay-result"
        class="rounded-card border border-success/40 bg-success/10 p-4 flex items-start justify-between gap-4"
      >
        <p class="text-sm text-text">
          <span class="font-medium">Retard annoncé.</span>
          <span class="text-text-muted">Les expéditeurs concernés ont été prévenus.</span>
        </p>
        <button class="text-xs text-text-muted hover:text-text" @click="delayAnnounced = false">Fermer</button>
      </div>

      <!-- Bilan du report -->
      <div
        v-if="rescheduleResult"
        data-test="reschedule-result"
        class="rounded-card border border-success/40 bg-success/10 p-4 flex items-start justify-between gap-4"
      >
        <p class="text-sm text-text">
          <span class="font-medium">Trajet reporté.</span>
          <span class="text-text-muted">
            {{ rescheduleResult.parcelsAwaitingDecision }} expéditeur(s) doivent choisir de garder ou
            quitter le trajet, {{ rescheduleResult.requestsInformed }} demande(s) prévenue(s).
            Reports restants : {{ rescheduleResult.remainingReschedules }}.
          </span>
        </p>
        <button class="text-xs text-text-muted hover:text-text" @click="rescheduleResult = null">Fermer</button>
      </div>

      <!-- Bannière brouillon -->
      <div
        v-if="trip.status === 'DRAFT'"
        data-test="draft-banner"
        class="rounded-card border border-warning/40 bg-warning/10 p-4 flex flex-col gap-3"
      >
        <div class="flex items-start justify-between gap-4 flex-wrap">
          <p class="text-sm text-text">
            <span class="font-medium">Ce trajet est un brouillon</span>
            <span class="text-text-muted"> : invisible pour les expéditeurs tant qu'il n'est pas publié.</span>
          </p>
          <button
            data-test="btn-publish-trip"
            class="h-9 px-4 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover transition-colors disabled:opacity-50"
            :disabled="publishLoading"
            @click="publishTrip"
          >
            {{ publishLoading ? 'Publication…' : 'Publier le trajet' }}
          </button>
        </div>
        <div v-if="publishError" class="text-sm text-danger flex items-center gap-3 flex-wrap" data-test="publish-error">
          <span>{{ publishError }}</span>
          <NuxtLink v-if="publishErrorCode === 'kyc-not-verified'" to="/parametres" class="underline font-medium">
            Vérifier mon identité
          </NuxtLink>
          <NuxtLink v-else-if="publishErrorCode === 'departure-date-passed'" :to="`/trajets/${trip.id}/modifier`" class="underline font-medium">
            Modifier le trajet
          </NuxtLink>
        </div>
      </div>

      <!-- Tabs -->
      <div class="overflow-x-auto">
        <div class="flex items-center gap-1 bg-surface rounded-btn p-1 border border-border w-fit">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            :data-test="`tab-${tab.key}`"
            :class="[
              'px-4 py-1.5 rounded text-sm font-medium transition-colors whitespace-nowrap',
              activeTab === tab.key ? 'bg-primary text-on-primary shadow-sm' : 'text-text-muted hover:text-text',
            ]"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
            <span v-if="tab.key === 'bids' && bids.length > 0" class="ml-1.5 text-xs opacity-70">
              ({{ bids.length }})
            </span>
          </button>
        </div>
      </div>

      <!-- Tab content -->
      <TripDetailOverview v-if="activeTab === 'overview'" :trip="trip" :insights="insights" />

      <div v-else-if="activeTab === 'bids'" class="space-y-6">
        <TripDetailBids
          :bids="bids"
          :is-loading="bidsLoading"
          :loading-bid-id="loadingBidId"
          :transport-mode="trip.transportMode"
          @accept="onAcceptBid"
          @reject="onRejectBid"
          @accept-negotiation="onAcceptBidNegotiation"
          @reject-negotiation="onRejectBidNegotiation"
          @counter-negotiation="onCounterBidNegotiation"
          @confirm-delivery="onConfirmDelivery"
          @confirm-presence="onConfirmPresence"
          @refuse-parcel="onRefuseParcel"
          @cancel="onCancelBid"
          @report-noshow="onReportNoShow"
          @cancel-after-handover="onCancelAfterHandover"
          @confirm-return="onConfirmReturn"
          @tracking-event="onTrackingEvent"
          @open-recipient-chat="openRecipientChat"
          @export-csv="onExportCsv"
        />

        <!-- Colis hors Yadony : seulement si le back sert externalParcelCount (fonction allumée, équipe) -->
        <ExternalParcelsSection
          v-if="isExternalParcelsOn(trip)"
          :trip="trip"
          @changed="fetchTrip(true)"
        />
      </div>

      <TripDetailRevenue
        v-else-if="activeTab === 'revenue'"
        :trip="trip"
        :kpis="kpis"
      />
    </template>

    <RescheduleTripModal
      v-if="showRescheduleModal && trip"
      :trip="trip"
      :is-loading="rescheduleLoading"
      :error="rescheduleError"
      @submit="onRescheduleSubmit"
      @cancel="showRescheduleModal = false"
    />

    <AnnounceDelayModal
      v-if="showDelayModal && trip"
      :trip="trip"
      :is-loading="delayLoading"
      :error="delayError"
      @submit="onDelaySubmit"
      @cancel="showDelayModal = false"
    />

    <!-- Delete modal -->
    <DeleteTripModal
      v-if="showDeleteModal"
      :is-loading="deleteLoading"
      @confirm="onDeleteConfirm"
      @cancel="showDeleteModal = false"
    />
  </div>
</template>
