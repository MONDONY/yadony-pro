<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { CalendarDays, AlertTriangle } from 'lucide-vue-next'
import { Badge, type BadgeVariants } from '@/components/ui/badge'
import type { NegotiationThread } from '@/features/negociations/types'
import { formatMoney } from '@/lib/money'

const props = defineProps<{ thread: NegotiationThread }>()
const router = useRouter()

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'EN COURS',
  AWAITING_TRIP: 'ATT. TRAJET',
  AWAITING_PAYMENT: 'PAIEMENT',
  AWAITING_COMMISSION: 'COMMISSION',
  AWAITING_DEPOSIT: 'DÉPÔT',
  ACCEPTED: 'ACCEPTÉE',
  REJECTED: 'REFUSÉE',
  CANCELLED: 'ANNULÉE',
  AUTO_REJECTED: 'TERMINÉ',
  EXPIRED: 'TERMINÉ',
}

const STATUS_VARIANT: Record<string, BadgeVariants['variant']> = {
  OPEN: 'info',
  AWAITING_TRIP: 'warning',
  AWAITING_PAYMENT: 'warning',
  AWAITING_COMMISSION: 'warning',
  AWAITING_DEPOSIT: 'info',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  AUTO_REJECTED: 'neutral',
  EXPIRED: 'neutral',
}

const STRIP_CLASS: Record<string, string> = {
  OPEN: 'bg-primary',
  AWAITING_TRIP: 'bg-warning',
  AWAITING_PAYMENT: 'bg-warning',
  AWAITING_COMMISSION: 'bg-warning',
  AWAITING_DEPOSIT: 'bg-primary',
  ACCEPTED: 'bg-success',
  REJECTED: 'bg-danger',
  CANCELLED: 'bg-border',
  AUTO_REJECTED: 'bg-border',
  EXPIRED: 'bg-border',
}

const PRICE_LABEL: Record<string, string> = {
  OPEN: 'proposition',
  AWAITING_TRIP: 'accord',
  AWAITING_PAYMENT: 'à payer',
  AWAITING_COMMISSION: 'accord espèces',
  AWAITING_DEPOSIT: 'dépôt en cours',
  ACCEPTED: 'payé',
  REJECTED: 'terminé',
  CANCELLED: 'terminé',
  AUTO_REJECTED: 'terminé',
  EXPIRED: 'terminé',
}

const isTerminal = computed(() =>
  ['REJECTED', 'AUTO_REJECTED', 'EXPIRED'].includes(props.thread.status),
)

const isMyTurn = computed(() => props.thread.isMyTurn)

const senderInitials = computed(() => {
  const parts = props.thread.senderName.split(' ')
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : props.thread.senderName.slice(0, 2).toUpperCase()
})

const runDate = computed(() =>
  props.thread.travelerTravelDate
    ? new Date(props.thread.travelerTravelDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
    : null,
)

function timeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime()
  const secs = Math.floor(diff / 1000)
  if (secs < 60) return "à l'instant"
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `il y a ${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `il y a ${hours}h`
  return `il y a ${Math.floor(hours / 24)}j`
}
</script>

<template>
  <div
    :data-test="`neg-card-${thread.id}`"
    class="relative overflow-hidden cursor-pointer rounded-el border border-border bg-surface shadow-card transition-[transform,box-shadow] duration-150 ease-out hover:-translate-y-px hover:shadow-pop motion-reduce:hover:translate-y-0"
    :class="isTerminal ? 'opacity-70' : ''"
    @click="router.push(`/negociations/${thread.id}`)"
  >
    <!-- Bande colorée gauche par statut -->
    <div
      class="absolute left-0 top-0 bottom-0 w-1 rounded-l-el"
      :class="STRIP_CLASS[thread.status] ?? 'bg-border'"
    />

    <div class="pl-4 pr-3 py-3 space-y-2.5">
      <!-- Ligne 1 : route + prix -->
      <div class="flex items-start justify-between gap-2">
        <p class="text-sm font-semibold text-text tracking-tight">
          {{ thread.departureCity }} → {{ thread.arrivalCity }}
        </p>
        <div class="text-right flex-shrink-0">
          <p class="font-mono text-lg font-semibold text-text leading-none tracking-tight tabular-nums">
            {{ formatMoney(thread.currentPriceEur, thread.currency) }}
          </p>
          <p class="text-[10px] text-text-muted font-semibold">
            {{ PRICE_LABEL[thread.status] ?? '' }}
          </p>
        </div>
      </div>

      <!-- Ligne 2 : avatar expéditeur + nom + statut pill -->
      <div class="flex items-center gap-1.5">
        <div class="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
          <span class="text-[9px] font-bold text-primary">{{ senderInitials }}</span>
        </div>
        <span class="text-xs font-semibold text-text-muted truncate flex-1">{{ thread.senderName }}</span>
        <Badge :variant="STATUS_VARIANT[thread.status] ?? 'neutral'" size="sm" class="flex-shrink-0">
          {{ STATUS_LABEL[thread.status] ?? thread.status }}
        </Badge>
      </div>

      <!-- Ligne 3 : rounds dots + méta + badge NOUVEAU -->
      <div class="flex items-center gap-1">
        <div
          v-for="i in 5"
          :key="i"
          class="h-0.5 w-4 rounded-full"
          :class="i <= thread.roundsCount
            ? (isTerminal ? 'bg-text-muted/40' : 'bg-text')
            : 'bg-border'"
        />
        <span class="text-[11px] text-text-muted font-medium ml-1 flex-1 truncate">
          R.{{ thread.roundsCount }}/5
          <template v-if="runDate"> · <CalendarDays class="inline-block h-3 w-3 -mt-0.5" aria-hidden="true" /> {{ runDate }}</template>
          · {{ timeAgo(thread.lastActivityAt) }}
        </span>
        <span
          v-if="isMyTurn"
          class="flex-shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-primary text-on-primary tracking-wide"
        >
          NOUVEAU
        </span>
      </div>

      <!-- Ligne 4 : action requise (AWAITING_TRIP) -->
      <p v-if="thread.status === 'AWAITING_TRIP'" class="flex items-center gap-1.5 text-xs text-warning font-medium">
        <AlertTriangle class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Action requise : liez un de vos trajets
      </p>
    </div>
  </div>
</template>
