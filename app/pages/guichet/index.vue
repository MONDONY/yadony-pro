<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ScanBarcode } from 'lucide-vue-next'
import { EmptyState } from '@/components/ui/empty-state'
import { useAuthStore } from '@/stores/auth'
import { useGuichetStore } from '@/stores/guichet'

definePageMeta({ layout: 'guichet' })

const auth = useAuthStore()
const guichet = useGuichetStore()
const ready = ref(false)

onMounted(async () => {
  await guichet.load()
  // Un seul magasin : on y va directement, sans écran intermédiaire.
  if (guichet.stores.length === 1) {
    await navigateTo(`/guichet/${guichet.stores[0]!.storeId}`, { replace: true })
    return
  }
  ready.value = true
})
</script>

<template>
  <div class="mx-auto max-w-xl space-y-4" data-test="guichet-index">
    <p v-if="!ready" class="text-sm text-text-muted" data-test="guichet-index-loading">Chargement…</p>

    <EmptyState
      v-else-if="guichet.stores.length === 0"
      :icon="ScanBarcode"
      title="Aucun guichet pour ce compte"
      description="Vous n'êtes rattaché à aucun magasin actif."
      data-test="guichet-index-empty"
    >
      <NuxtLink
        :to="auth.isProAccount ? '/cockpit' : '/'"
        class="text-sm text-primary hover:underline"
        data-test="guichet-index-home"
      >
        Retour à l'accueil
      </NuxtLink>
    </EmptyState>

    <template v-else>
      <h1 class="font-display text-xl font-bold text-text">Choisir un guichet</h1>
      <ul class="space-y-2">
        <li v-for="s in guichet.stores" :key="s.storeId">
          <NuxtLink
            :to="`/guichet/${s.storeId}`"
            :data-test="`guichet-choice-${s.storeId}`"
            class="flex items-center justify-between rounded-card border border-border bg-surface px-4 py-3 text-sm font-medium text-text hover:border-primary/50 transition-colors"
          >
            <span>{{ s.storeName }}</span>
            <span v-if="s.companyName" class="text-xs text-text-muted">{{ s.companyName }}</span>
          </NuxtLink>
        </li>
      </ul>
    </template>
  </div>
</template>
