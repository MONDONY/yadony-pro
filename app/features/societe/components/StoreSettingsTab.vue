<script setup lang="ts">
import { Button } from '@/components/ui/button'
import StoreForm from '@/features/societe/components/StoreForm.vue'
import ConfirmDialog from '@/features/societe/components/ConfirmDialog.vue'
import type { ArchiveSummary } from '@/features/societe/composables/useStoreDetail'
import type { Store, StoreInput } from '@/features/societe/types/index'

defineProps<{
  store: Store
  busy?: boolean
  saved?: boolean
  saveError?: string | null
  fieldErrors?: Record<string, string>
  archiveSummary: ArchiveSummary | null
  archiveError?: string | null
}>()
const emit = defineEmits<{
  save: [input: StoreInput]
  'ask-archive': []
  'confirm-archive': []
  'cancel-archive': []
}>()

function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`
}
</script>

<template>
  <div class="space-y-8" data-test="store-settings-tab">
    <div class="space-y-3">
      <StoreForm
        mode="edit"
        :store="store"
        :is-saving="busy"
        :error="saveError"
        :field-errors="fieldErrors"
        @submit="(input) => emit('save', input)"
      />
      <p v-if="saved" class="text-sm text-success" role="status" data-test="settings-saved">Modifications enregistrées.</p>
    </div>

    <div class="space-y-2 border-t border-border pt-6">
      <h3 class="font-display text-base font-semibold text-text">Archiver le magasin</h3>
      <p class="text-sm text-text-muted">Un magasin archivé disparaît de vos listes et de vos trajets. Ses magasiniers en sont détachés.</p>
      <Button variant="danger" :disabled="busy" data-test="archive-start" @click="emit('ask-archive')">Archiver le magasin</Button>
    </div>

    <ConfirmDialog
      v-if="archiveSummary"
      :title="`Archiver « ${store.name} » ?`"
      confirm-label="Archiver"
      danger
      :busy="busy"
      :error="archiveError"
      @confirm="emit('confirm-archive')"
      @cancel="emit('cancel-archive')"
    >
      <p data-test="archive-summary">
        <template v-if="archiveSummary.keepers > 0">
          {{ plural(archiveSummary.keepers, 'magasinier sera retiré', 'magasiniers seront retirés') }} de ce magasin.
        </template>
        <template v-else>Aucun magasinier n’est rattaché à ce magasin.</template>
        <template v-if="archiveSummary.parcels === null"> Les colis en cours dans ce magasin n’ont pas pu être comptés.</template>
        <template v-else-if="archiveSummary.parcels > 0">
          {{ archiveSummary.atLeast ? 'Au moins ' : '' }}{{ plural(archiveSummary.parcels, 'colis est', 'colis sont') }} à recevoir ou à livrer ici.
        </template>
        <template v-else> Aucun colis n’est à recevoir ou à livrer ici.</template>
      </p>
      <p>L’archivage peut être refusé si un trajet non terminé part de ce magasin ou y arrive.</p>
    </ConfirmDialog>
  </div>
</template>
