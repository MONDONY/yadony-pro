<script setup lang="ts">
import { computed } from 'vue'
import { Menu } from 'lucide-vue-next'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import GuichetSidebar from '@/components/layout/GuichetSidebar.vue'
import { useAuthStore } from '@/stores/auth'
import { useSidebar } from '@/composables/useSidebar'

// Le patron (PRO) garde sa navigation complète ; le magasinier n'a que le guichet et son profil.
const auth = useAuthStore()
const { toggle } = useSidebar()
const fullNav = computed(() => auth.isProAccount)
</script>

<template>
  <div class="flex h-screen overflow-hidden">
    <AppSidebar v-if="fullNav" />
    <GuichetSidebar v-else />
    <div class="flex-1 flex flex-col min-w-0">
      <div class="lg:hidden flex h-12 shrink-0 items-center border-b border-border bg-surface px-3">
        <button
          type="button"
          data-test="guichet-menu"
          class="p-2 text-text-muted hover:text-text"
          aria-label="Ouvrir le menu"
          @click="toggle()"
        >
          <Menu class="w-5 h-5" />
        </button>
      </div>
      <main class="flex-1 overflow-y-auto p-4 sm:p-6">
        <slot />
      </main>
    </div>
  </div>
</template>
