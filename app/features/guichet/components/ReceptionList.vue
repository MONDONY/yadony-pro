<script setup lang="ts">
import KindBadge from '@/features/guichet/components/KindBadge.vue'
import ListState from '@/features/guichet/components/ListState.vue'
import { parcelStatusLabel } from '@/features/societe/lib/parcels'
import { formatDate } from '@/features/societe/lib/format'
import type { GuichetParcel } from '@/features/guichet/types'

defineProps<{ rows: GuichetParcel[]; loading: boolean; error: string | null }>()
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <ListState
    :loading="loading"
    :error="error"
    :empty="rows.length === 0"
    empty-title="Aucun colis à recevoir"
    empty-text="Aucun colis n’est attendu à ce guichet pour l’instant."
    @retry="emit('retry')"
  >
    <div class="overflow-x-auto" data-test="reception-list">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b border-border text-xs text-text-muted">
            <th class="py-2 pr-3 font-medium">Numéro</th>
            <th class="py-2 pr-3 font-medium">Client</th>
            <th class="py-2 pr-3 font-medium">Expéditeur</th>
            <th class="py-2 pr-3 font-medium">Statut</th>
            <th class="py-2 font-medium">Trajet</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in rows" :key="r.bidId ?? r.externalParcelId ?? i" class="border-b border-border" data-test="reception-row">
            <td class="py-3 pr-3 font-mono text-xs">{{ r.trackingNumber }}</td>
            <td class="py-3 pr-3"><KindBadge :kind="r.kind" /></td>
            <td class="py-3 pr-3">{{ r.senderShortName ?? '-' }}</td>
            <td class="py-3 pr-3 text-text-muted">{{ parcelStatusLabel(r.status) }}</td>
            <td class="py-3 text-text-muted">
              {{ r.routeLabel ?? '-' }}
              <span v-if="r.departureDate" class="block text-xs">{{ formatDate(r.departureDate) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </ListState>
</template>
