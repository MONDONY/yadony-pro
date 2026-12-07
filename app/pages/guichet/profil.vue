<script setup lang="ts">
import { onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useGuichetStore } from '@/stores/guichet'

definePageMeta({ layout: 'guichet' })

const auth = useAuthStore()
const guichet = useGuichetStore()
onMounted(() => guichet.load())
</script>

<template>
  <div class="mx-auto max-w-xl space-y-4" data-test="guichet-profil">
    <h1 class="font-display text-xl font-bold text-text">Mon profil</h1>
    <div class="rounded-card border border-border bg-surface p-5 space-y-1">
      <p class="font-display text-lg font-semibold text-text" data-test="profil-name">{{ auth.user?.displayName }}</p>
      <p v-if="auth.user?.phoneNumber" class="text-sm text-text-muted" data-test="profil-phone">{{ auth.user.phoneNumber }}</p>
      <p v-if="auth.user?.email" class="text-sm text-text-muted" data-test="profil-email">{{ auth.user.email }}</p>
    </div>
    <div v-if="guichet.stores.length > 0" class="rounded-card border border-border bg-surface p-5 space-y-2">
      <p class="text-2xs font-semibold uppercase tracking-[0.12em] text-text-subtle">Mes guichets</p>
      <ul class="space-y-1 text-sm text-text">
        <li v-for="s in guichet.stores" :key="s.storeId" :data-test="`profil-store-${s.storeId}`">
          {{ s.storeName }}<span v-if="s.companyName" class="text-text-muted"> · {{ s.companyName }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
