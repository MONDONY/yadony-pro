<script setup lang="ts">
import {
  Home,
  Route,
  Package,
  Bot,
  MessageSquareDot,
  Search,
  BarChart3,
  Tags,
  Bell,
  Inbox,
  Calculator,
  Gift,
  UserCircle,
  Settings,
  CreditCard,
  ShieldAlert,
  BellRing,
  Plus,
  Repeat,
  X,
  LifeBuoy,
  Store,
  Users,
  ScanBarcode,
} from 'lucide-vue-next'
import { computed, onMounted } from 'vue'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { useAuthStore } from '@/stores/auth'
import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'
import { useSidebar } from '@/composables/useSidebar'
import NavItem from './NavItem.vue'

const auth = useAuthStore()
const company = useCompanyStore()
const guichet = useGuichetStore()
const { isOpen, close } = useSidebar()
const initials = computed(() =>
  auth.user?.displayName?.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() ?? '?',
)

// Un lien « Guichet » par magasin ouvrable : ceux de la société, et celui d'un magasinier même abonné PRO.
const guichetStores = computed(() => guichet.stores)

// Le groupe « Société » n'apparaît que si le back répond à la sonde des magasins.
onMounted(() => {
  if (auth.isAuthenticated && auth.isProAccount) {
    company.probe()
    guichet.load()
  }
})
</script>

<template>
  <!-- Backdrop mobile -->
  <div
    v-if="isOpen"
    class="fixed inset-0 z-30 bg-black/40 lg:hidden"
    data-test="sidebar-backdrop"
    @click="close"
  />

  <aside
    :class="[
      'w-sidebar shrink-0 bg-surface border-r border-border flex flex-col',
      'fixed inset-y-0 left-0 z-40 transition-transform duration-200 ease-out',
      'lg:static lg:translate-x-0 lg:transition-none',
      isOpen ? 'translate-x-0' : '-translate-x-full',
    ]"
  >
    <!-- Logo -->
    <div class="px-6 py-5 border-b border-border flex items-center justify-between">
      <NuxtLink to="/cockpit" class="font-display font-bold text-xl text-primary" @click="close">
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

    <!-- User — ClientOnly évite le mismatch d'hydratation (auth non dispo côté SSR) -->
    <ClientOnly>
      <div class="px-4 py-4 border-b border-border flex items-center gap-3">
        <Avatar>
          <AvatarFallback class="bg-primary text-on-primary text-sm">{{ initials }}</AvatarFallback>
        </Avatar>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium truncate">{{ auth.user?.displayName }}</p>
          <Badge variant="info" size="sm" :dot="false">PRO</Badge>
        </div>
      </div>
      <template #fallback>
        <div class="px-4 py-4 border-b border-border flex items-center gap-3">
          <div class="w-10 h-10 rounded-full bg-primary/20 animate-pulse" />
          <div class="flex-1 space-y-1">
            <div class="h-3 bg-border rounded w-24 animate-pulse" />
            <div class="h-3 bg-border rounded w-8 animate-pulse" />
          </div>
        </div>
      </template>
    </ClientOnly>

    <!-- Nav -->
    <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto" @click="close">
      <NavItem to="/cockpit" label="Centre de commandes">
        <template #icon><Home class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/trajets" label="Mes Trajets">
        <template #icon><Route class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/colis" label="Mes Colis">
        <template #icon><Package class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/automatisations" label="Automatisations">
        <template #icon><Bot class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/recurrences" label="Trajets récurrents">
        <template #icon><Repeat class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/negociations" label="Négociations">
        <template #icon><MessageSquareDot class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/demandes" label="Demandes compatibles">
        <template #icon><Search class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/alertes" label="Alertes corridor">
        <template #icon><BellRing class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/activite" label="Mon Activité">
        <template #icon><BarChart3 class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/tarifs" label="Grille tarifaire">
        <template #icon><Tags class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/assistant-prix" label="Assistant de prix">
        <template #icon><Calculator class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/messages" label="Messagerie">
        <template #icon><Inbox class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/notifications" label="Notifications">
        <template #icon><Bell class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/litiges" label="Litiges">
        <template #icon><ShieldAlert class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/support" label="Support">
        <template #icon><LifeBuoy class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/parrainage" label="Parrainage">
        <template #icon><Gift class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/mon-profil" label="Mon profil public">
        <template #icon><UserCircle class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/parametres" label="Paramètres">
        <template #icon><Settings class="w-4 h-4" /></template>
      </NavItem>
      <NavItem to="/parametres/abonnement" label="Abonnement">
        <template #icon><CreditCard class="w-4 h-4" /></template>
      </NavItem>
      <template v-if="company.isCompany">
        <p class="px-4 pt-4 pb-1 text-2xs font-semibold uppercase tracking-[0.12em] text-text-subtle" data-test="nav-societe-label">
          Société
        </p>
        <NavItem to="/societe/magasins" label="Magasins">
          <template #icon><Store class="w-4 h-4" /></template>
        </NavItem>
        <NavItem to="/societe/equipe" label="Équipe">
          <template #icon><Users class="w-4 h-4" /></template>
        </NavItem>
      </template>
      <template v-if="guichetStores.length > 0">
        <p v-if="!company.isCompany" class="px-4 pt-4 pb-1 text-2xs font-semibold uppercase tracking-[0.12em] text-text-subtle" data-test="nav-guichet-label">
          Guichet
        </p>
        <NavItem
          v-for="s in guichetStores"
          :key="s.storeId"
          :to="`/guichet/${s.storeId}`"
          :label="guichetStores.length > 1 ? `Guichet ${s.storeName}` : 'Guichet'"
          :data-test="`nav-guichet-${s.storeId}`"
        >
          <template #icon><ScanBarcode class="w-4 h-4" /></template>
        </NavItem>
      </template>
    </nav>

    <!-- CTA -->
    <div class="p-3 border-t border-border">
      <NuxtLink
        to="/trajets/nouvelle-annonce"
        data-test="btn-nouvelle-annonce"
        class="flex w-full items-center justify-center gap-2 rounded-btn bg-primary px-4 py-2 text-sm font-medium text-on-primary shadow-btn transition-[background,transform] duration-150 hover:bg-primary-hover active:translate-y-px"
        @click="close"
      >
        <Plus class="w-4 h-4" />
        Nouvelle annonce
      </NuxtLink>
    </div>
  </aside>
</template>
