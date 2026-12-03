<!-- app/features/trajets/components/TripBidDetailPanel.vue -->
<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { X, CheckCircle, XCircle, UserCheck, UserX, Ban, PackageCheck, Undo2 } from 'lucide-vue-next'
import { Badge, type BadgeVariants } from '@/components/ui/badge'
import type { TripBid } from '@/features/trajets/types/index'
import { formatMoney } from '@/lib/money'
import { parcelPayoutLabel } from '@/features/trajets/lib/payout'

const props = defineProps<{
  bid: TripBid | null
  loadingBidId?: string | null
  /** Mode du trajet : fixe le moment du versement (dépôt en bateau, livraison sinon). */
  transportMode?: string | null
}>()

const emit = defineEmits<{
  close: []
  accept: [bidId: string]
  reject: [bidId: string]
  'accept-negotiation': [bidId: string]
  'reject-negotiation': [bidId: string]
  'counter-negotiation': [bidId: string, proposedTotalEur: number, body: string | null]
  'confirm-presence': [bidId: string]
  'refuse-parcel': [bidId: string, reason: string, photo: File | null]
  cancel: [bidId: string]
  'request-delivery': [bid: TripBid]
  'report-noshow': [bidId: string]
  'cancel-after-handover': [bidId: string]
  'confirm-return': [bidId: string, returnCode: string]
  'open-recipient-chat': [bidId: string]
}>()

const STATUS_LABELS: Record<string, string> = {
  AWAITING_PAYMENT: 'Paiement attendu',
  PENDING: 'En attente',
  PAYMENT_ESCROWED: 'À traiter',
  NEGOTIATING: 'Négociation',
  ACCEPTED: 'Accepté',
  HANDED_OVER: 'Remis',
  IN_TRANSIT: 'En transit',
  ARRIVED: 'Arrivé',
  REJECTED: 'Refusé',
  CANCELLED: 'Annulé',
  COMPLETED: 'Livré',
  NO_SHOW: 'Absent',
  PARCEL_REFUSED: 'Colis refusé',
  EXPIRED: 'Expiré',
}
const STATUS_VARIANT: Record<string, BadgeVariants['variant']> = {
  PAYMENT_ESCROWED: 'info',
  NEGOTIATING: 'warning',
  ACCEPTED: 'success',
  HANDED_OVER: 'info',
  IN_TRANSIT: 'info',
  ARRIVED: 'info',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  COMPLETED: 'success',
  NO_SHOW: 'warning',
  PARCEL_REFUSED: 'danger',
  EXPIRED: 'neutral',
}

// Sous-formulaires (raison de refus, confirmation d'annulation, incidents)
const refuseMode = ref(false)
const refuseReason = ref('')
const refusePhoto = ref<File | null>(null)
const cancelMode = ref(false)
const noShowMode = ref(false)
const cancelAfterHandoverMode = ref(false)
const returnMode = ref(false)
const returnCode = ref('')
const counterMode = ref(false)
const counterAmount = ref<number | null>(null)
const counterBody = ref('')

// Réinitialise les sous-formulaires quand on change de colis / ferme.
watch(() => props.bid?.id, () => {
  refuseMode.value = false
  refuseReason.value = ''
  refusePhoto.value = null
  cancelMode.value = false
  noShowMode.value = false
  cancelAfterHandoverMode.value = false
  returnMode.value = false
  returnCode.value = ''
  counterMode.value = false
  counterAmount.value = props.bid?.negotiationProposedGrossEuros ?? props.bid?.paymentAmountEuros ?? null
  counterBody.value = ''
})

const isBusy = computed(() => !!props.bid && props.loadingBidId === props.bid.id)
const negotiationAmount = computed(() => props.bid?.negotiationProposedGrossEuros ?? props.bid?.paymentAmountEuros ?? 0)
const canAnswerNegotiation = computed(() => props.bid?.negotiationMyTurn !== false)
const canSubmitCounter = computed(() => !!props.bid && Number(counterAmount.value) > 0)

function onRefusePhotoChange(event: Event) {
  const input = event.target as HTMLInputElement
  refusePhoto.value = input.files?.[0] ?? null
}

function submitRefuse() {
  if (!props.bid || refuseReason.value.trim().length < 3) return
  emit('refuse-parcel', props.bid.id, refuseReason.value.trim(), refusePhoto.value)
}

function submitCounter() {
  if (!props.bid || !canSubmitCounter.value) return
  emit('counter-negotiation', props.bid.id, Number(counterAmount.value), counterBody.value.trim() || null)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="bid"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      data-test="trip-bid-detail"
      @click.self="emit('close')"
    >
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div class="relative w-full max-w-md rounded-card border border-border bg-surface shadow-pop">

        <!-- Header -->
        <div class="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary flex-shrink-0">
              {{ bid.senderInitials }}
            </div>
            <div class="min-w-0">
              <p class="font-display font-semibold text-text truncate">{{ bid.senderName }}</p>
              <p class="text-xs text-text-muted"><span class="font-mono tabular-nums">{{ bid.senderTotalShipments }}</span> envois</p>
            </div>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            <Badge :variant="STATUS_VARIANT[bid.status] ?? 'neutral'" size="sm">{{ STATUS_LABELS[bid.status] ?? bid.status }}</Badge>
            <button
              class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text transition-colors"
              aria-label="Fermer"
              data-test="detail-close"
              @click="emit('close')"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Body -->
        <div class="px-5 py-4 space-y-4">
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="bg-surface-el rounded-el px-2 py-2.5">
              <p class="font-mono text-sm font-semibold tabular-nums text-text">{{ bid.weightKg }} kg</p>
              <p class="text-2xs text-text-subtle">Poids</p>
            </div>
            <div class="bg-surface-el rounded-el px-2 py-2.5">
              <p class="font-mono text-sm font-semibold tabular-nums text-primary">{{ formatMoney(bid.earningsEuros, bid.currency) }}</p>
              <p class="text-2xs text-text-subtle">Revenus nets</p>
            </div>
          </div>

          <div v-if="bid.contentDescription" class="text-sm text-text-muted">
            <span class="text-text-subtle">Contenu :</span> {{ bid.contentDescription }}
          </div>
          <div v-if="bid.paymentMethod" class="text-xs text-text-muted">
            <span class="text-text-subtle">Paiement :</span> {{ bid.paymentMethod }}
          </div>
          <div v-if="transportMode" class="text-xs text-text-muted" data-test="detail-payout-moment">
            {{ parcelPayoutLabel(transportMode) }}
          </div>
          <div v-if="bid.rescheduleDecisionPending" class="rounded-el border border-warning/40 bg-warning/10 p-3 text-xs text-text" data-test="detail-reschedule-pending">
            Trajet reporté : l'expéditeur doit encore choisir de garder ce colis ou de se retirer sans frais.
          </div>
          <div v-if="bid.recipientAppStatus === 'CONFIRMED'" class="flex items-center justify-between gap-3 rounded-el border border-border bg-surface-el p-3 text-sm" data-test="detail-recipient">
            <span class="text-text-muted min-w-0 truncate">
              <span class="text-text-subtle">Destinataire :</span> {{ bid.recipientName || 'inscrit sur Yadony' }}
            </span>
            <button
              type="button"
              :disabled="isBusy"
              class="shrink-0 h-8 px-3 rounded-btn border border-border-strong text-xs text-text hover:bg-surface transition-colors disabled:opacity-50"
              data-test="detail-recipient-chat"
              @click="emit('open-recipient-chat', bid.id)"
            >
              Écrire
            </button>
          </div>
          <div v-if="bid.status === 'NEGOTIATING'" class="rounded-el border border-warning/40 bg-warning/10 p-3 text-sm">
            <div class="flex items-center justify-between gap-3">
              <span class="text-text-muted">Proposition expéditeur</span>
              <span class="font-mono tabular-nums font-semibold text-text">
                {{ formatMoney(negotiationAmount, bid.currency) }}
              </span>
            </div>
            <p class="mt-1 text-xs text-text-muted">
              Tour <span class="font-mono tabular-nums">{{ bid.negotiationRound ?? 1 }}</span>
            </p>
          </div>
        </div>

        <!-- Actions -->
        <div class="border-t border-border px-5 py-4 space-y-3">

          <!-- NEGOTIATING : répondre à une proposition de prix -->
          <template v-if="bid.status === 'NEGOTIATING'">
            <div v-if="canAnswerNegotiation" class="flex items-center gap-2">
              <button
                :disabled="isBusy"
                class="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-btn bg-success text-on-primary text-sm font-medium hover:bg-success/90 transition-colors disabled:opacity-50"
                data-test="detail-accept-negotiation"
                @click="emit('accept-negotiation', bid.id)"
              >
                <CheckCircle class="w-4 h-4" /> Accepter
              </button>
              <button
                :disabled="isBusy"
                class="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-btn border border-danger text-danger text-sm font-medium hover:bg-danger/10 transition-colors disabled:opacity-50"
                data-test="detail-reject-negotiation"
                @click="emit('reject-negotiation', bid.id)"
              >
                <XCircle class="w-4 h-4" /> Refuser
              </button>
            </div>
            <button
              v-if="canAnswerNegotiation && bid.negotiationCanCounter !== false"
              :disabled="isBusy"
              class="w-full flex items-center justify-center gap-1.5 h-9 rounded-btn border border-primary/50 text-primary text-xs font-medium hover:bg-primary/10 transition-colors disabled:opacity-50"
              data-test="detail-open-counter-negotiation"
              @click="counterMode = !counterMode"
            >
              <Undo2 class="w-3.5 h-3.5" /> Faire une contre-proposition
            </button>
            <p v-if="!canAnswerNegotiation" class="text-xs text-text-muted text-center">
              En attente de la réponse de l'expéditeur.
            </p>

            <div v-if="counterMode" class="space-y-2 pt-1">
              <label class="text-xs font-medium text-text-muted">Montant proposé</label>
              <input
                v-model.number="counterAmount"
                type="number"
                min="1"
                step="0.5"
                data-test="counter-negotiation-amount"
                class="w-full px-3 py-2 rounded-input bg-surface-el border border-border-strong text-sm text-text focus:outline-none focus:border-primary transition-colors"
              />
              <label class="text-xs font-medium text-text-muted">Message optionnel</label>
              <textarea
                v-model="counterBody"
                rows="2"
                data-test="counter-negotiation-body"
                class="w-full px-3 py-2 rounded-input bg-surface-el border border-border-strong text-sm text-text placeholder:text-text-subtle focus:outline-none focus:border-primary transition-colors resize-none"
              />
              <button
                :disabled="!canSubmitCounter || isBusy"
                class="w-full h-9 rounded-btn bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                data-test="counter-negotiation-submit"
                @click="submitCounter"
              >
                Envoyer la contre-proposition
              </button>
            </div>
          </template>

          <!-- PAYMENT_ESCROWED : accepter / refuser le bid -->
          <div v-else-if="bid.status === 'PAYMENT_ESCROWED'" class="flex items-center gap-2">
            <button
              :disabled="isBusy"
              class="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-btn bg-success text-on-primary text-sm font-medium hover:bg-success/90 transition-colors disabled:opacity-50"
              data-test="detail-accept"
              @click="emit('accept', bid.id)"
            >
              <CheckCircle class="w-4 h-4" /> Accepter
            </button>
            <button
              :disabled="isBusy"
              class="flex-1 flex items-center justify-center gap-1.5 h-10 rounded-btn border border-danger text-danger text-sm font-medium hover:bg-danger/10 transition-colors disabled:opacity-50"
              data-test="detail-reject"
              @click="emit('reject', bid.id)"
            >
              <XCircle class="w-4 h-4" /> Refuser
            </button>
          </div>

          <!-- ACCEPTED : confirmer présence, refuser le colis, annuler -->
          <template v-else-if="bid.status === 'ACCEPTED'">
            <button
              :disabled="isBusy"
              class="w-full flex items-center justify-center gap-1.5 h-10 rounded-btn bg-primary text-on-primary text-sm font-medium shadow-btn hover:bg-primary-hover transition-colors disabled:opacity-50"
              data-test="detail-confirm-presence"
              @click="emit('confirm-presence', bid.id)"
            >
              <UserCheck class="w-4 h-4" /> Confirmer ma présence
            </button>
            <div class="flex items-center gap-2">
              <button
                :disabled="isBusy"
                class="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-btn border border-danger/60 text-danger text-xs font-medium hover:bg-danger/10 transition-colors disabled:opacity-50"
                data-test="detail-refuse-parcel"
                @click="refuseMode = !refuseMode; cancelMode = false"
              >
                <Ban class="w-3.5 h-3.5" /> Refuser le colis
              </button>
              <button
                :disabled="isBusy"
                class="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-btn border border-border-strong text-text-muted text-xs font-medium hover:bg-surface-el hover:text-text transition-colors disabled:opacity-50"
                data-test="detail-cancel"
                @click="cancelMode = !cancelMode; refuseMode = false; noShowMode = false"
              >
                Annuler le colis
              </button>
            </div>
            <button
              :disabled="isBusy"
              class="w-full flex items-center justify-center gap-1.5 h-9 rounded-btn border border-warning/60 text-warning text-xs font-medium hover:bg-warning/10 transition-colors disabled:opacity-50"
              data-test="detail-report-noshow"
              @click="noShowMode = !noShowMode; refuseMode = false; cancelMode = false"
            >
              <UserX class="w-3.5 h-3.5" /> Expéditeur absent
            </button>
          </template>

          <!-- HANDED_OVER : refuser le colis (inspection) -->
          <button
            v-else-if="bid.status === 'HANDED_OVER'"
            :disabled="isBusy"
            class="w-full flex items-center justify-center gap-1.5 h-10 rounded-btn border border-danger text-danger text-sm font-medium hover:bg-danger/10 transition-colors disabled:opacity-50"
            data-test="detail-refuse-parcel"
            @click="refuseMode = !refuseMode"
          >
            <Ban class="w-4 h-4" /> Refuser le colis
          </button>

          <!-- IN_TRANSIT : confirmer la livraison + annulation après remise -->
          <template v-else-if="bid.status === 'IN_TRANSIT' || bid.status === 'ARRIVED'">
            <button
              :disabled="isBusy"
              class="w-full flex items-center justify-center gap-1.5 h-10 rounded-btn border border-primary/50 text-primary text-sm font-medium hover:bg-primary/10 transition-colors disabled:opacity-50"
              data-test="detail-request-delivery"
              @click="emit('request-delivery', bid)"
            >
              <PackageCheck class="w-4 h-4" /> Confirmer la livraison
            </button>
            <button
              :disabled="isBusy"
              class="w-full flex items-center justify-center gap-1.5 h-9 rounded-btn border border-danger/60 text-danger text-xs font-medium hover:bg-danger/10 transition-colors disabled:opacity-50"
              data-test="detail-cancel-after-handover"
              @click="cancelAfterHandoverMode = !cancelAfterHandoverMode"
            >
              <Undo2 class="w-3.5 h-3.5" /> Annuler après remise
            </button>
          </template>

          <!-- CANCELLED : confirmer le retour du colis (code expéditeur) -->
          <button
            v-else-if="bid.status === 'CANCELLED'"
            :disabled="isBusy"
            class="w-full flex items-center justify-center gap-1.5 h-10 rounded-btn border border-border-strong text-text-muted text-sm font-medium hover:bg-surface-el hover:text-text transition-colors disabled:opacity-50"
            data-test="detail-confirm-return"
            @click="returnMode = !returnMode"
          >
            <Undo2 class="w-4 h-4" /> Confirmer le retour du colis
          </button>

          <p v-else class="text-xs text-text-muted text-center">Aucune action disponible pour ce statut.</p>

          <!-- Sous-formulaire : raison de refus -->
          <div v-if="refuseMode" class="space-y-2 pt-1">
            <label class="text-xs font-medium text-text-muted">Motif du refus</label>
            <textarea
              v-model="refuseReason"
              rows="2"
              placeholder="Ex. contenu non conforme à la description…"
              data-test="refuse-reason-input"
              class="w-full px-3 py-2 rounded-input bg-surface-el border border-border-strong text-sm text-text placeholder:text-text-subtle focus:outline-none focus:border-danger transition-colors resize-none"
            />
            <label class="text-xs font-medium text-text-muted">Photo de preuve (optionnel)</label>
            <input
              type="file"
              accept="image/*"
              data-test="refuse-photo-input"
              class="w-full text-xs text-text-muted file:mr-3 file:rounded-btn file:border file:border-border file:bg-surface-el file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-text-muted hover:file:text-text file:cursor-pointer"
              @change="onRefusePhotoChange"
            />
            <p v-if="refusePhoto" class="text-2xs text-text-subtle truncate" data-test="refuse-photo-name">
              {{ refusePhoto.name }}
            </p>
            <button
              :disabled="refuseReason.trim().length < 3 || isBusy"
              class="w-full h-9 rounded-btn bg-danger text-on-danger text-xs font-semibold hover:bg-danger-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              data-test="refuse-submit"
              @click="submitRefuse"
            >
              Confirmer le refus
            </button>
          </div>

          <!-- Sous-formulaire : confirmation d'annulation -->
          <div v-if="cancelMode" class="space-y-2 pt-1">
            <p class="text-xs text-text-muted">Annuler ce colis rembourse l'expéditeur. Confirmer ?</p>
            <button
              :disabled="isBusy"
              class="w-full h-9 rounded-btn bg-danger text-on-danger text-xs font-semibold hover:bg-danger-hover transition-colors disabled:opacity-50"
              data-test="cancel-submit"
              @click="emit('cancel', bid.id)"
            >
              Oui, annuler le colis
            </button>
          </div>

          <!-- Sous-formulaire : confirmation no-show expéditeur -->
          <div v-if="noShowMode" class="space-y-2 pt-1">
            <p class="text-xs text-text-muted">
              Signaler que l'expéditeur ne s'est pas présenté à la remise. Cette action ouvre un incident. Confirmer ?
            </p>
            <button
              :disabled="isBusy"
              class="w-full h-9 rounded-btn bg-warning text-black text-xs font-semibold hover:bg-warning/90 transition-colors disabled:opacity-50"
              data-test="noshow-submit"
              @click="emit('report-noshow', bid.id)"
            >
              Oui, signaler l'absence
            </button>
          </div>

          <!-- Sous-formulaire : confirmation annulation après remise -->
          <div v-if="cancelAfterHandoverMode" class="space-y-2 pt-1">
            <p class="text-xs text-text-muted">
              Le colis vous a déjà été remis : l'annuler déclenche un retour à l'expéditeur (remboursement). Confirmer ?
            </p>
            <button
              :disabled="isBusy"
              class="w-full h-9 rounded-btn bg-danger text-on-danger text-xs font-semibold hover:bg-danger-hover transition-colors disabled:opacity-50"
              data-test="cancel-after-handover-submit"
              @click="emit('cancel-after-handover', bid.id)"
            >
              Oui, annuler et retourner le colis
            </button>
          </div>

          <!-- Sous-formulaire : code de retour -->
          <div v-if="returnMode" class="space-y-2 pt-1">
            <label class="text-xs font-medium text-text-muted">Code de retour (6 chiffres, fourni par l'expéditeur)</label>
            <input
              v-model="returnCode"
              type="text"
              inputmode="numeric"
              maxlength="6"
              placeholder="123456"
              data-test="return-code-input"
              class="w-full px-3 py-2 rounded-input bg-surface-el border border-border-strong text-sm text-text tracking-[0.3em] font-mono placeholder:text-text-subtle placeholder:tracking-normal focus:outline-none focus:border-primary transition-colors"
            />
            <button
              :disabled="!/^\d{6}$/.test(returnCode) || isBusy"
              class="w-full h-9 rounded-btn bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              data-test="return-submit"
              @click="emit('confirm-return', bid.id, returnCode)"
            >
              Confirmer le retour
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
