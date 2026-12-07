<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'
import PaginationControls from '@/components/ui/PaginationControls.vue'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'
import { useMemberActivity } from '@/features/societe/composables/useMemberActivity'
import { memberName } from '@/features/societe/lib/members'
import { formatDateTime } from '@/features/societe/lib/format'
import type { CompanyMember } from '@/features/societe/types/index'

const props = defineProps<{ member: CompanyMember }>()
const emit = defineEmits<{ close: [] }>()

const { items, page, totalPages, totalElements, pageSize, isLoading, error, load } = useMemberActivity(props.member.id)

const panel = ref<HTMLElement | null>(null)
useDialogFocus(panel, () => emit('close'))

onMounted(() => load(1))
</script>

<template>
  <div class="fixed inset-0 z-50 flex justify-end bg-black/50" data-test="activity-drawer" @click.self="emit('close')">
    <aside ref="panel" tabindex="-1" class="flex h-full focus:outline-none w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-border bg-surface p-6 shadow-pop" role="dialog" aria-modal="true" aria-labelledby="activity-title">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 id="activity-title" class="font-display text-lg font-semibold text-text">Activité</h2>
          <p class="text-sm text-text-muted">{{ memberName(member) }}<template v-if="member.username"> · @{{ member.username }}</template></p>
        </div>
        <button type="button" class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text" aria-label="Fermer" data-test="activity-close" @click="emit('close')">
          <X class="h-5 w-5" />
        </button>
      </div>

      <p v-if="error" class="text-sm text-danger" role="alert" data-test="activity-error">{{ error }}</p>
      <p v-else-if="isLoading" class="text-sm text-text-muted" data-test="activity-loading">Chargement…</p>
      <p v-else-if="items.length === 0" class="text-sm text-text-muted" data-test="activity-empty">Aucune étape enregistrée pour le moment.</p>
      <ul v-else class="divide-y divide-border" data-test="activity-list">
        <li v-for="(a, i) in items" :key="`${a.bidId}-${a.step}-${i}`" class="py-3 text-sm">
          <p class="font-medium text-text">{{ a.stepLabel }}</p>
          <p class="font-mono text-xs text-text-muted">{{ a.trackingNumber }}</p>
          <p class="text-xs text-text-muted">
            {{ formatDateTime(a.scannedAt) }}<span v-if="a.storeName"> · {{ a.storeName }}</span>
          </p>
        </li>
      </ul>

      <PaginationControls
        v-if="totalPages > 1"
        :current-page="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :page-size="pageSize"
        @go-to-page="load"
      />
    </aside>
  </div>
</template>
