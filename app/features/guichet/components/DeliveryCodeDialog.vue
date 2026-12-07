<script setup lang="ts">
import { ref } from 'vue'
import { X } from 'lucide-vue-next'
import DeliveryCodeForm from '@/features/guichet/components/DeliveryCodeForm.vue'
import KindBadge from '@/features/guichet/components/KindBadge.vue'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'
import type { GuichetParcel } from '@/features/guichet/types'

const props = defineProps<{ parcel: GuichetParcel }>()
const emit = defineEmits<{ close: []; delivered: [] }>()

const dialog = ref<HTMLElement | null>(null)
useDialogFocus(dialog, () => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4" data-test="code-dialog">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" @click="emit('close')" />
      <div
        ref="dialog"
        tabindex="-1"
        class="relative w-full max-w-sm space-y-4 rounded-card border border-border bg-surface p-6 shadow-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="code-dialog-title"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 id="code-dialog-title" class="font-display text-lg font-semibold text-text">Saisir le code</h2>
            <p class="flex items-center gap-2 text-xs text-text-muted">
              <span class="font-mono">{{ props.parcel.trackingNumber }}</span>
              <KindBadge :kind="props.parcel.kind" />
            </p>
          </div>
          <button
            type="button"
            data-test="code-dialog-close"
            class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text transition-colors"
            aria-label="Fermer"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <DeliveryCodeForm :bid-id="props.parcel.bidId ?? ''" @delivered="emit('delivered')" />
      </div>
    </div>
  </Teleport>
</template>
