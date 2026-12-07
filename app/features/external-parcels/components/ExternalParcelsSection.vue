<!-- app/features/external-parcels/components/ExternalParcelsSection.vue -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Plus } from 'lucide-vue-next'
import { SectionLabel } from '@/components/ui/section-label'
import ExternalParcelRow from '@/features/external-parcels/components/ExternalParcelRow.vue'
import ExternalConfirmDialog from '@/features/external-parcels/components/ExternalConfirmDialog.vue'
import ShareExternalParcelDialog from '@/features/external-parcels/components/ShareExternalParcelDialog.vue'
import NewExternalParcelPanel from '@/features/external-parcels/components/NewExternalParcelPanel.vue'
import { useTripExternalParcels } from '@/features/external-parcels/composables/useTripExternalParcels'
import { canAddExternalParcel, isExternalParcelsOn } from '@/features/external-parcels/lib/rules'
import { formatKg, formatNumber } from '@/features/external-parcels/lib/labels'
import type { ExternalParcel } from '@/features/external-parcels/types'
import type { Trip } from '@/features/trajets/types/index'

const props = defineProps<{ trip: Trip }>()

/** Les kilos ont bougé : le parent relit le trajet. */
const emit = defineEmits<{ changed: [] }>()

const on = computed(() => isExternalParcelsOn(props.trip))
const { parcels, status, actionError, busyId, load, add, act } = useTripExternalParcels(props.trip.id)

onMounted(() => {
  if (on.value) void load()
})

const visible = computed(() => on.value && status.value !== 'unavailable')
const canAdd = computed(() => canAddExternalParcel(props.trip))
const panelOpen = ref(false)

const summary = computed(() => {
  const external = props.trip.externalParcelKg ?? 0
  const used = props.trip.usedWeightKg
  const left = props.trip.availableWeightKg
  if (external <= 0 || used == null || left == null) return null
  return `${formatKg(used)} pris sur ${formatNumber(used + left)}, dont ${formatKg(external)} de colis hors Yadony`
})

type Pending = { parcel: ExternalParcel; action: 'return' | 'cancel' }
const pending = ref<Pending | null>(null)

const CONFIRM_COPY = {
  return: {
    title: "Rendre ce colis à l'expéditeur ?",
    message: "Le colis sera marqué comme rendu à son expéditeur. Cette action est définitive.",
    label: 'Confirmer le retour',
  },
  cancel: {
    title: 'Annuler ce colis ?',
    message: 'Le colis sera annulé et ses kilos redeviendront disponibles sur le trajet.',
    label: 'Annuler le colis',
  },
} as const

async function run(parcelId: string, action: 'deliver' | 'return' | 'cancel') {
  const result = await act(parcelId, action)
  // Un conflit relit déjà la liste : les kilos du trajet ont pu bouger eux aussi.
  if (result !== 'failed') emit('changed')
}

/** Partage en cours : on prévient l'expéditeur après la création, le destinataire à l'arrivée. */
const sharing = ref<{ parcel: ExternalParcel; audience: 'sender' | 'recipient' } | null>(null)

/** Colis enregistré : en tête de liste, panneau refermé, kilos relus, puis partage à l'expéditeur. */
function onCreated(parcel: ExternalParcel) {
  add(parcel)
  panelOpen.value = false
  sharing.value = { parcel, audience: 'sender' }
  emit('changed')
}

async function onConfirm() {
  const current = pending.value
  if (!current) return
  await run(current.parcel.id, current.action)
  pending.value = null
}
</script>

<template>
  <section
    v-if="visible"
    class="rounded-card border border-border bg-surface shadow-card"
    data-test="external-parcels-section"
  >
    <div class="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
      <div class="space-y-1">
        <SectionLabel as="h2">Colis hors Yadony</SectionLabel>
        <p v-if="summary" class="text-sm text-text-muted" data-test="external-summary">{{ summary }}</p>
      </div>
      <button
        v-if="canAdd"
        type="button"
        data-test="btn-new-external-parcel"
        class="flex items-center gap-1.5 h-9 px-3 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-hover transition-colors whitespace-nowrap"
        @click="panelOpen = true"
      >
        <Plus class="w-3.5 h-3.5" />
        Nouveau colis
      </button>
    </div>

    <p v-if="actionError" class="mx-5 mt-4 rounded-el border border-danger/40 bg-danger/10 p-3 text-sm text-danger" data-test="external-error">
      {{ actionError }}
    </p>

    <div v-if="status === 'idle' || status === 'loading'" class="space-y-3 p-5">
      <div v-for="i in 2" :key="i" class="h-12 rounded-el border border-border bg-surface-el animate-pulse" />
    </div>

    <div v-else-if="status === 'error'" class="flex items-center justify-between gap-3 p-5" data-test="external-load-error">
      <p class="text-sm text-danger">Impossible de charger les colis hors Yadony.</p>
      <button
        type="button"
        data-test="external-retry"
        class="h-9 px-3 rounded-btn border border-border-strong text-sm text-text-muted hover:text-text transition-colors"
        @click="load()"
      >
        Réessayer
      </button>
    </div>

    <p v-else-if="parcels.length === 0" class="p-5 text-sm text-text-muted">
      Aucun colis hors Yadony pour le moment.
    </p>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-sm" data-test="external-parcels-table">
        <thead>
          <tr class="border-b border-border bg-surface-el">
            <th class="text-left px-4 py-3 text-2xs font-semibold text-text-subtle uppercase tracking-[0.07em]">Colis</th>
            <th class="text-left px-4 py-3 text-2xs font-semibold text-text-subtle uppercase tracking-[0.07em]">Type</th>
            <th class="text-left px-4 py-3 text-2xs font-semibold text-text-subtle uppercase tracking-[0.07em]">Poids</th>
            <th class="text-left px-4 py-3 text-2xs font-semibold text-text-subtle uppercase tracking-[0.07em]">Statut</th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <ExternalParcelRow
            v-for="p in parcels"
            :key="p.id"
            :parcel="p"
            :trip="trip"
            :busy="busyId === p.id"
            @deliver="run(p.id, 'deliver')"
            @notify="sharing = { parcel: p, audience: 'recipient' }"
            @share="sharing = { parcel: p, audience: 'sender' }"
            @return="pending = { parcel: p, action: 'return' }"
            @cancel="pending = { parcel: p, action: 'cancel' }"
          />
        </tbody>
      </table>
    </div>

    <NewExternalParcelPanel
      v-if="panelOpen"
      :trip-id="trip.id"
      :sender-country-code="trip.departureCountryCode"
      :recipient-country-code="trip.arrivalCountryCode"
      @close="panelOpen = false"
      @created="onCreated"
    />

    <ShareExternalParcelDialog
      v-if="sharing"
      :parcel="sharing.parcel"
      :audience="sharing.audience"
      @close="sharing = null"
    />

    <ExternalConfirmDialog
      v-if="pending"
      :title="CONFIRM_COPY[pending.action].title"
      :message="CONFIRM_COPY[pending.action].message"
      :confirm-label="CONFIRM_COPY[pending.action].label"
      :busy="busyId === pending.parcel.id"
      @confirm="onConfirm"
      @cancel="pending = null"
    />
  </section>
</template>
