<script setup lang="ts">
import { ref } from 'vue'
import { Loader2, MessageCircle } from 'lucide-vue-next'
import ShareExternalParcelDialog from '@/features/external-parcels/components/ShareExternalParcelDialog.vue'
import { guichetService } from '@/features/guichet/services/guichetService'
import type { GuichetParcel } from '@/features/guichet/types'
import type { ExternalParcel } from '@/features/external-parcels/types'

const props = defineProps<{ storeId: string; parcel: GuichetParcel }>()

const svc = guichetService()
const loading = ref(false)
const error = ref<string | null>(null)
const sharing = ref<ExternalParcel | null>(null)

/** Le dialogue de partage n'a besoin que de l'identifiant, du numéro et de la nature du colis. */
function asExternal(p: GuichetParcel): ExternalParcel {
  return {
    id: p.externalParcelId ?? '',
    announcementId: p.announcementId ?? '',
    trackingNumber: p.trackingNumber,
    status: 'ARRIVED',
    weightKg: p.weightKg ?? 0,
    contentCategory: p.content ?? '',
    photoUrl: null,
    senderName: null,
    senderPhone: null,
    recipientName: null,
    recipientPhone: null,
    createdAt: '',
    arrivedAt: null,
    deliveredAt: null,
  }
}

/**
 * Yadony n'envoie aucun message : colis Yadony, le back donne un lien WhatsApp (audité, jamais gardé) ;
 * colis hors Yadony, le dialogue de partage propose WhatsApp, SMS du téléphone ou copie du lien.
 */
async function notify() {
  if (loading.value) return
  error.value = null
  if (props.parcel.kind === 'EXTERNAL') {
    sharing.value = asExternal(props.parcel)
    return
  }
  // L'onglet s'ouvre au clic, avant l'appel : après un `await`, Safari et Firefox bloquent la fenêtre.
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  loading.value = true
  try {
    const url = await svc.notifyLink(props.storeId, props.parcel.bidId ?? '')
    if (tab) tab.location.href = url
    else window.open(url, '_blank', 'noopener,noreferrer')
  } catch {
    tab?.close()
    error.value = 'Impossible de préparer le message. Réessayez.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <span class="inline-flex flex-col items-end gap-1">
    <button
      type="button"
      data-test="notify-btn"
      :disabled="loading"
      class="flex h-9 items-center justify-center gap-2 rounded-btn border border-border-strong px-3 text-sm font-medium text-text hover:bg-surface-el disabled:opacity-50 transition-colors whitespace-nowrap"
      @click="notify"
    >
      <Loader2 v-if="loading" class="h-4 w-4 animate-spin" />
      <MessageCircle v-else class="h-4 w-4" />
      Prévenir
    </button>
    <span v-if="error" class="text-xs text-danger" role="alert" data-test="notify-error">{{ error }}</span>
    <ShareExternalParcelDialog v-if="sharing" :parcel="sharing" audience="recipient" @close="sharing = null" />
  </span>
</template>
