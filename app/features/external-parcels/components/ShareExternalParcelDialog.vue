<!-- app/features/external-parcels/components/ShareExternalParcelDialog.vue -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'
import { Check, Copy, Loader2, MessageCircle, Smartphone, X } from 'lucide-vue-next'
import { externalParcelsService } from '@/features/external-parcels/services/externalParcelsService'
import { canOpenSms, smsUrl, whatsAppUrl } from '@/features/external-parcels/lib/shareLinks'
import type { ExternalParcel, ExternalParcelShare } from '@/features/external-parcels/types'

const props = defineProps<{
  parcel: ExternalParcel
  /** Qui l'on prévient : l'expéditeur (lien de suivi) ou le destinataire (colis arrivé). */
  audience: 'sender' | 'recipient'
}>()
const emit = defineEmits<{ close: [] }>()

const svc = externalParcelsService()
const dialog = ref<HTMLElement | null>(null)
useDialogFocus(dialog, () => emit('close'))
const share = ref<ExternalParcelShare | null>(null)
const loading = ref(false)
const state = ref<'ok' | 'gone' | 'error'>('ok')
const copied = ref(false)
const copyFailed = ref(false)

const title = computed(() => (props.audience === 'sender' ? "Prévenir l'expéditeur" : 'Prévenir le destinataire'))
const message = computed(() => {
  if (!share.value) return ''
  return props.audience === 'sender' ? share.value.senderMessage : share.value.recipientArrivalMessage
})
// Téléphone effacé : pas de WhatsApp ni de SMS, il reste la copie du lien.
const phone = computed(() => {
  if (!share.value) return null
  return (props.audience === 'sender' ? share.value.senderPhone : share.value.recipientPhone) || null
})
const whatsApp = computed(() => (phone.value ? whatsAppUrl(phone.value, message.value) : null))
const sms = computed(() => (phone.value && canOpenSms() ? smsUrl(phone.value, message.value) : null))

async function load() {
  loading.value = true
  state.value = 'ok'
  try {
    share.value = await svc.share(props.parcel.id)
  } catch (e) {
    const status = (e as { status?: number; statusCode?: number } | null)?.status
      ?? (e as { statusCode?: number } | null)?.statusCode
    state.value = status === 410 ? 'gone' : 'error'
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function copyLink() {
  if (!share.value) return
  copied.value = false
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(share.value.trackingUrl)
    copied.value = true
  } catch {
    // Presse-papiers absent ou refusé : le lien reste affiché, à copier à la main.
    copyFailed.value = true
  }
}

const action = 'flex h-10 items-center justify-center gap-2 rounded-btn border border-border-strong px-3 text-sm font-medium text-text transition-colors hover:bg-surface-el whitespace-nowrap'
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      data-test="share-dialog"
    >
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" @click="emit('close')" />
      <div
        ref="dialog"
        tabindex="-1"
        class="relative w-full max-w-md space-y-4 rounded-card border border-border bg-surface p-6 shadow-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 id="share-title" class="font-display text-lg font-semibold text-text">{{ title }}</h2>
            <p class="text-xs text-text-muted truncate">
              Colis {{ parcel.contentCategory }} · {{ parcel.trackingNumber }}
            </p>
          </div>
          <button
            type="button"
            data-test="share-close"
            class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text transition-colors"
            aria-label="Fermer"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div v-if="loading" class="flex items-center gap-2 py-6 text-sm text-text-muted">
          <Loader2 class="h-4 w-4 animate-spin" /> Préparation du message…
        </div>

        <p v-else-if="state === 'gone'" class="py-4 text-sm text-text-muted" data-test="share-gone">
          Ce colis n'est plus partageable.
        </p>

        <div v-else-if="state === 'error'" class="flex items-center justify-between gap-3 py-2" data-test="share-error">
          <p class="text-sm text-danger">Impossible de préparer le message.</p>
          <button
            type="button"
            data-test="share-retry"
            class="h-9 rounded-btn border border-border-strong px-3 text-sm text-text-muted hover:text-text transition-colors"
            @click="load"
          >
            Réessayer
          </button>
        </div>

        <template v-else-if="share">
          <p class="whitespace-pre-line rounded-el bg-surface-el p-3 text-sm text-text" data-test="share-message">{{ message }}</p>

          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <a
              v-if="whatsApp"
              :href="whatsApp"
              target="_blank"
              rel="noopener noreferrer"
              data-test="share-whatsapp"
              :class="action"
            >
              <MessageCircle class="w-4 h-4" />
              WhatsApp
            </a>
            <a v-if="sms" :href="sms" data-test="share-sms" :class="action">
              <Smartphone class="w-4 h-4" />
              SMS
            </a>
            <button type="button" data-test="share-copy" :class="action" @click="copyLink">
              <Check v-if="copied" class="w-4 h-4 text-success" />
              <Copy v-else class="w-4 h-4" />
              Copier le lien
            </button>
          </div>

          <p v-if="copied" class="text-xs text-success" data-test="share-copied">Lien copié</p>
          <p v-if="copyFailed" class="text-xs text-warning" data-test="share-copy-error">
            Copie impossible : sélectionnez le lien ci-dessous.
          </p>
          <input
            :value="share.trackingUrl"
            readonly
            data-test="share-link"
            aria-label="Lien de suivi"
            class="h-9 w-full rounded-input border border-border-strong bg-surface px-3 text-xs text-text-muted"
            @focus="($event.target as HTMLInputElement).select()"
          >
        </template>
      </div>
    </div>
  </Teleport>
</template>
