<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useStoreDetail } from '@/features/societe/composables/useStoreDetail'
import StoreTeamTab from '@/features/societe/components/StoreTeamTab.vue'
import StoreParcelsTab from '@/features/societe/components/StoreParcelsTab.vue'
import StoreLinksTab from '@/features/societe/components/StoreLinksTab.vue'
import StoreSettingsTab from '@/features/societe/components/StoreSettingsTab.vue'
import InviteMemberDialog from '@/features/societe/components/InviteMemberDialog.vue'
import type { StoreInput } from '@/features/societe/types/index'

definePageMeta({
  middleware: ['pro-only', 'company-only'],
  pageTitle: 'Magasin',
  pageSubtitle: 'Équipe, colis, liens et réglages',
})

const route = useRoute()
const router = useRouter()
const storeId = String(route.params.id)

const d = useStoreDetail(storeId)
type TabKey = 'team' | 'parcels' | 'links' | 'settings'
const tab = ref<TabKey>('team')
const showInvite = ref(false)
const TABS: { key: TabKey; label: string }[] = [
  { key: 'team', label: 'Équipe' },
  { key: 'parcels', label: 'Colis' },
  { key: 'links', label: 'Liens' },
  { key: 'settings', label: 'Réglages' },
]

// Magasin introuvable, archivé ou d'une autre société : retour à la liste avec un message.
watch(() => d.notFound.value, (gone) => {
  if (gone) router.push({ path: '/societe/magasins', query: { notice: 'store-not-found' } })
})

onMounted(d.load)

async function onSave(input: StoreInput) {
  await d.save(input)
}

async function onArchive() {
  if (await d.archive()) router.push({ path: '/societe/magasins', query: { notice: 'archived' } })
}
</script>

<template>
  <div class="space-y-6">
    <p v-if="d.error.value" class="text-sm text-danger" role="alert" data-test="detail-error">{{ d.error.value }}</p>
    <p v-else-if="d.isLoading.value && !d.store.value" class="text-sm text-text-muted" data-test="detail-loading">Chargement…</p>

    <template v-if="d.store.value">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-3">
            <h2 class="font-display text-lg font-semibold text-text" data-test="detail-name">{{ d.store.value.name }}</h2>
            <Badge :variant="d.store.value.openNow ? 'success' : 'neutral'" data-test="detail-open">
              {{ d.store.value.openNow ? 'Ouvert' : 'Fermé' }}
            </Badge>
          </div>
          <p class="text-sm text-text-muted" data-test="detail-city">{{ d.store.value.city }}</p>
        </div>
        <div class="flex gap-2">
          <Button variant="outline" data-test="detail-edit" @click="tab = 'settings'">Modifier</Button>
          <Button data-test="detail-invite" @click="showInvite = true">Inviter</Button>
        </div>
      </div>

      <p v-if="d.actionError.value" class="text-sm text-danger" role="alert" data-test="detail-action-error">{{ d.actionError.value }}</p>

      <div class="flex gap-1 border-b border-border" role="tablist">
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="tab === t.key"
          :data-test="`detail-tab-${t.key}`"
          :class="['-mb-px border-b-2 px-4 py-2 text-sm font-medium', tab === t.key ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text']"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>

      <StoreTeamTab
        v-if="tab === 'team'"
        :members="d.keepers.value"
        :other-stores="d.otherStores.value"
        :last-pass="d.lastPass.value"
        :busy="d.busy.value"
        @remove="d.removeMember"
        @confirm="d.confirmMember"
        @reject="d.rejectMember"
        @change-store="d.changeMemberStore"
      />
      <StoreParcelsTab v-else-if="tab === 'parcels'" :store-id="storeId" />
      <StoreLinksTab
        v-else-if="tab === 'links'"
        :store-id="storeId"
        :store-name="d.store.value.name"
        :links="d.links.value"
        :busy="d.busy.value"
        @revoke="d.revokeLink"
        @created="d.refreshTeam"
      />
      <StoreSettingsTab
        v-else
        :store="d.store.value"
        :busy="d.busy.value"
        :saved="d.saved.value"
        :save-error="d.saveError.value"
        :field-errors="d.saveFieldErrors.value"
        :archive-summary="d.archiveSummary.value"
        :archive-error="d.archiveError.value"
        @save="onSave"
        @ask-archive="d.askArchive"
        @confirm-archive="onArchive"
        @cancel-archive="d.cancelArchive"
      />
    </template>

    <InviteMemberDialog
      v-if="showInvite"
      :stores="d.stores.value"
      initial-role="STOREKEEPER"
      :initial-store-id="storeId"
      @close="showInvite = false"
      @changed="d.refreshTeam"
    />
  </div>
</template>
