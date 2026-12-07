<script setup lang="ts">
import { computed } from 'vue'
import { LogOut, ScanBarcode, UserCircle, X } from 'lucide-vue-next'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { useAuthStore } from '@/stores/auth'
import { useSidebar } from '@/composables/useSidebar'
import { useFirebaseAuth } from '@/features/auth/composables/useFirebaseAuth'
import { flushPendingGestures } from '@/features/guichet/composables/usePendingGestures'
import NavItem from './NavItem.vue'

// Barre latérale du magasinier : le guichet et son profil, rien d'autre (pas d'abonnement).
const auth = useAuthStore()
const { isOpen, close } = useSidebar()
const initials = computed(() =>
  auth.user?.displayName?.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() ?? '?',
)

// Les gestes en attente partent avant la déconnexion (le jeton serait perdu) ; s'ils échouent, on demande confirmation.
async function logout() {
  const failed = await flushPendingGestures()
  if (failed > 0 && !window.confirm('Des gestes n’ont pas pu être envoyés et seront perdus. Se déconnecter quand même ?')) return
  await useFirebaseAuth().signOut()
}
</script>

<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 z-30 bg-black/40 lg:hidden"
    data-test="sidebar-backdrop"
    @click="close"
  />

  <aside
    data-test="guichet-sidebar"
    :class="[
      'w-sidebar shrink-0 bg-surface border-r border-border flex flex-col',
      'fixed inset-y-0 left-0 z-40 transition-transform duration-200 ease-out',
      'lg:static lg:translate-x-0 lg:transition-none',
      isOpen ? 'translate-x-0' : '-translate-x-full',
    ]"
  >
    <div class="px-6 py-5 border-b border-border flex items-center justify-between">
      <NuxtLink to="/guichet" class="font-display font-bold text-xl text-primary" @click="close">
        yadony <span class="text-text">PRO</span>
      </NuxtLink>
      <button
        type="button"
        class="lg:hidden p-1 text-text-muted hover:text-text transition-colors"
        aria-label="Fermer le menu"
        @click="close"
      >
        <X class="w-5 h-5" />
      </button>
    </div>

    <ClientOnly>
      <div class="px-4 py-4 border-b border-border flex items-center gap-3">
        <Avatar>
          <AvatarFallback class="bg-primary text-on-primary text-sm">{{ initials }}</AvatarFallback>
        </Avatar>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium truncate">{{ auth.user?.displayName }}</p>
          <Badge variant="neutral" size="sm" :dot="false">Magasinier</Badge>
        </div>
      </div>
    </ClientOnly>

    <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto" @click="close">
      <NavItem to="/guichet" label="Guichet">
        <template #icon><ScanBarcode class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/guichet/profil" label="Mon profil">
        <template #icon><UserCircle class="w-4 h-4" /></template>
      </NavItem>
    </nav>

    <div class="p-4 border-t border-border space-y-3">
      <p class="text-xs text-text-subtle" data-test="guichet-sidebar-note">
        Accès magasinier, sans abonnement. Vous ne voyez que le guichet de votre magasin.
      </p>
      <button
        type="button"
        data-test="guichet-logout"
        class="flex w-full items-center gap-2 rounded-btn px-3 py-2 text-sm text-text-muted hover:bg-surface-el hover:text-text transition-colors"
        @click="logout"
      >
        <LogOut class="w-4 h-4" />
        Se déconnecter
      </button>
    </div>
  </aside>
</template>
