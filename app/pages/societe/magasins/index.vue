<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { Plus, Store as StoreIcon } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { StatTile } from '@/components/ui/stat'
import { useStores } from '@/features/societe/composables/useStores'
import StoreCard from '@/features/societe/components/StoreCard.vue'

definePageMeta({
  middleware: ['pro-only', 'company-only'],
  pageTitle: 'Magasins',
  pageSubtitle: 'Vos lieux de dépôt et de retrait',
})

const route = useRoute()
const notice = computed(() => {
  if (route.query.notice === 'store-not-found') return 'Ce magasin n’existe plus ou a été archivé.'
  if (route.query.notice === 'archived') return 'Le magasin a été archivé.'
  return null
})

const { stores, isLoading, error, load, keepersOf, activeCount, acceptedKeepers, unansweredKeepers } = useStores()

onMounted(load)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-display text-lg font-semibold text-text">Magasins</h2>
      <Button as-child data-test="create-store">
        <NuxtLink to="/societe/magasins/nouveau"><Plus class="h-4 w-4" /> Créer un magasin</NuxtLink>
      </Button>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <StatTile label="Magasins actifs" :value="activeCount" data-test="tile-stores" />
      <StatTile
        label="Magasiniers"
        :value="acceptedKeepers"
        :sub="unansweredKeepers ? `${unansweredKeepers} invitation${unansweredKeepers > 1 ? 's' : ''} sans réponse` : undefined"
        data-test="tile-keepers"
      />
    </div>

    <p v-if="notice" class="rounded-el bg-surface-el px-4 py-3 text-sm text-text" role="status" data-test="stores-notice">{{ notice }}</p>

    <p v-if="error" class="text-sm text-danger" role="alert" data-test="stores-error">{{ error }}</p>
    <p v-else-if="isLoading" class="text-sm text-text-muted" data-test="stores-loading">Chargement…</p>

    <div v-if="!isLoading && !error" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-test="stores-grid">
      <StoreCard v-for="s in stores" :key="s.id" :store="s" :keepers="keepersOf(s.id)" />
      <NuxtLink to="/societe/magasins/nouveau" data-test="add-store-card">
        <Card variant="flat" interactive class="flex h-full min-h-[180px] items-center justify-center border-dashed">
          <CardBody class="flex flex-col items-center gap-2 text-center text-text-muted">
            <StoreIcon class="h-6 w-6" aria-hidden="true" />
            <span class="text-sm font-medium">Ajouter un magasin</span>
          </CardBody>
        </Card>
      </NuxtLink>
    </div>
  </div>
</template>
