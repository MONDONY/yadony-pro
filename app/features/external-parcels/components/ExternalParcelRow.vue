<script setup lang="ts">
import { computed } from 'vue'
import { Badge } from '@/components/ui/badge'
import ExternalBadge from '@/features/external-parcels/components/ExternalBadge.vue'
import { canCancel, canDeliver, canReturn, isOpen } from '@/features/external-parcels/lib/rules'
import { STATUS_LABELS, STATUS_VARIANTS, formatKg } from '@/features/external-parcels/lib/labels'
import type { ExternalParcel } from '@/features/external-parcels/types'
import type { Trip } from '@/features/trajets/types/index'

const props = defineProps<{
  parcel: ExternalParcel
  trip: Pick<Trip, 'status' | 'departureDate'>
  busy?: boolean
}>()

const emit = defineEmits<{
  deliver: []
  return: []
  cancel: []
  notify: []
  share: []
}>()

const p = computed(() => props.parcel)
// Données personnelles effacées : un libellé de repli, jamais « Pour  · ».
const recipient = computed(() => p.value.recipientName?.trim() || 'Destinataire effacé')
const forLine = computed(() => (p.value.recipientName?.trim() ? `Pour ${recipient.value}` : recipient.value))
const btn = 'h-8 px-2.5 rounded-btn border text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-50'
</script>

<template>
  <tr :data-test="`external-row-${p.id}`" class="hover:bg-surface-el transition-colors">
    <td class="px-4 py-3">
      <p class="font-medium text-text">{{ p.contentCategory }}</p>
      <p class="text-xs text-text-muted">
        {{ forLine }} · <span class="font-mono tabular-nums">{{ p.trackingNumber }}</span>
      </p>
    </td>
    <td class="px-4 py-3"><ExternalBadge /></td>
    <td class="px-4 py-3 font-mono tabular-nums text-text font-medium whitespace-nowrap">{{ formatKg(p.weightKg) }}</td>
    <td class="px-4 py-3">
      <Badge :variant="STATUS_VARIANTS[p.status]" size="sm">{{ STATUS_LABELS[p.status] }}</Badge>
    </td>
    <td class="px-4 py-3">
      <div class="flex flex-wrap items-center justify-end gap-1.5">
        <button
          v-if="canDeliver(p)"
          type="button"
          :data-test="`ext-deliver-${p.id}`"
          :disabled="busy"
          :class="[btn, 'border-primary/40 text-primary hover:bg-primary/10']"
          @click="emit('deliver')"
        >
          J'ai livré
        </button>
        <button
          v-if="p.status === 'ARRIVED'"
          type="button"
          :data-test="`ext-notify-${p.id}`"
          :class="[btn, 'border-border-strong text-text-muted hover:text-text hover:bg-surface-el']"
          @click="emit('notify')"
        >
          Prévenir
        </button>
        <button
          v-else-if="isOpen(p)"
          type="button"
          :data-test="`ext-share-${p.id}`"
          :class="[btn, 'border-border-strong text-text-muted hover:text-text hover:bg-surface-el']"
          @click="emit('share')"
        >
          Partager
        </button>
        <button
          v-if="canReturn(p)"
          type="button"
          :data-test="`ext-return-${p.id}`"
          :disabled="busy"
          :class="[btn, 'border-border-strong text-text-muted hover:text-text hover:bg-surface-el']"
          @click="emit('return')"
        >
          Rendu à l'expéditeur
        </button>
        <button
          v-if="canCancel(p, trip)"
          type="button"
          :data-test="`ext-cancel-${p.id}`"
          :disabled="busy"
          :class="[btn, 'border-danger/40 text-danger hover:bg-danger/10']"
          @click="emit('cancel')"
        >
          Annuler
        </button>
      </div>
    </td>
  </tr>
</template>
