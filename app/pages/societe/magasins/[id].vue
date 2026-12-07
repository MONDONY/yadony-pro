<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { useStoreDetail } from '@/features/societe/composables/useStoreDetail'
import TabsBar from '@/features/societe/components/TabsBar.vue'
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
const tab = ref<string>('team')
const showInvite = ref(false)
const TABS = [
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
          <NuxtLink
            :to="`/guichet/${storeId}`"
            :class="buttonVariants({ variant: 'outline' })"
            data-test="detail-guichet"
          >
            Ouvrir le guichet
          </NuxtLink>
          <Button variant="outline" data-test="detail-edit" @click="tab = 'settings'">Modifier</Button>
          <Button data-test="detail-invite" @click="showInvite = true">Inviter</Button>
        </div>
      </div>

      <p v-if="d.actionError.value" class="text-sm text-danger" role="alert" data-test="detail-action-error">{{ d.actionError.value }}</p>

      <TabsBar v-model="tab" :tabs="TABS" id-prefix="detail" aria-label="Sections du magasin" test-prefix="detail-tab-" />

      <div id="detail-panel" role="tabpanel" :aria-labelledby="`detail-tab-${tab}`">
      <StoreTeamTab
        v-if="tab === 'team'"
        :members="d.keepers.value"
        :other-stores="d.otherStores.value"
        :last-activity="d.lastActivity.value"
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
      </div>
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
