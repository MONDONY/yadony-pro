<script setup lang="ts">
import { onMounted } from 'vue'
import { Package, Search } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/empty-state'
import PaginationControls from '@/components/ui/PaginationControls.vue'
import { useStoreParcels } from '@/features/societe/composables/useStoreParcels'
import { parcelStatusLabel } from '@/features/societe/lib/parcels'
import { formatDate } from '@/features/societe/lib/format'
import type { ParcelTab } from '@/features/societe/types/index'

const props = defineProps<{ storeId: string }>()

const { tab, q, parcels, page, totalPages, totalElements, pageSize, isLoading, error, load, setTab, search, goToPage }
  = useStoreParcels(props.storeId)

const TABS: { key: ParcelTab; label: string }[] = [
  { key: 'TO_RECEIVE', label: 'À recevoir' },
  { key: 'TO_DELIVER', label: 'À livrer' },
]

onMounted(load)
</script>

<template>
  <div class="space-y-4" data-test="store-parcels-tab">
    <div class="flex flex-wrap items-center gap-3">
      <div class="flex gap-1" role="tablist">
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="tab === t.key"
          :data-test="`parcels-tab-${t.key}`"
          :class="['rounded-btn px-3 py-1.5 text-sm font-medium', tab === t.key ? 'bg-primary text-on-primary' : 'text-text-muted hover:bg-surface-el']"
          @click="setTab(t.key)"
        >
          {{ t.label }}
        </button>
      </div>
      <form class="ml-auto flex items-center gap-2" role="search" @submit.prevent="search">
        <Input v-model="q" placeholder="Numéro de suivi, contenu…" class="w-56" aria-label="Rechercher un colis" data-test="parcels-search" />
        <Button type="submit" variant="outline" size="icon" aria-label="Rechercher" data-test="parcels-search-submit">
          <Search class="h-4 w-4" />
        </Button>
      </form>
    </div>

    <p v-if="error" class="text-sm text-danger" role="alert" data-test="parcels-error">{{ error }}</p>
    <p v-else-if="isLoading" class="text-sm text-text-muted" data-test="parcels-loading">Chargement…</p>
    <EmptyState
      v-else-if="parcels.length === 0"
      :icon="Package"
      title="Aucun colis"
      :description="tab === 'TO_RECEIVE' ? 'Aucun colis n’est attendu dans ce magasin.' : 'Aucun colis n’attend d’être remis ici.'"
      data-test="parcels-empty"
    />
    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-sm" data-test="parcels-table">
        <thead>
          <tr class="border-b border-border text-xs text-text-muted">
            <th class="py-2 pr-3 font-medium">Numéro</th>
            <th class="py-2 pr-3 font-medium">Contenu</th>
            <th class="py-2 pr-3 font-medium">Poids</th>
            <th class="py-2 pr-3 font-medium">Expéditeur</th>
            <th class="py-2 pr-3 font-medium">Destinataire</th>
            <th class="py-2 pr-3 font-medium">Statut</th>
            <th class="py-2 font-medium">Trajet</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in parcels" :key="p.bidId" class="border-b border-border" :data-test="`parcel-row-${p.bidId}`">
            <td class="py-3 pr-3 font-mono text-xs">{{ p.trackingNumber }}</td>
            <td class="py-3 pr-3">{{ p.content ?? '-' }}</td>
            <td class="py-3 pr-3 font-mono tabular-nums">{{ p.weightKg != null ? `${p.weightKg} kg` : '-' }}</td>
            <td class="py-3 pr-3">{{ p.senderShortName ?? '-' }}</td>
            <td class="py-3 pr-3">{{ p.recipientShortName ?? '-' }}</td>
            <td class="py-3 pr-3"><Badge variant="neutral" size="sm">{{ parcelStatusLabel(p.status) }}</Badge></td>
            <td class="py-3 text-text-muted">
              {{ p.routeLabel ?? '-' }}
              <span v-if="p.departureDate" class="block text-xs">{{ formatDate(p.departureDate) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <PaginationControls
        v-if="totalPages > 1"
        :current-page="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :page-size="pageSize"
        @go-to-page="goToPage"
      />
    </div>
  </div>
</template>
