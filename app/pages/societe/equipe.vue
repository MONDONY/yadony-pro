<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { UserPlus } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { SectionLabel } from '@/components/ui/section-label'
import { useTeam, type TeamTab } from '@/features/societe/composables/useTeam'
import TabsBar from '@/features/societe/components/TabsBar.vue'
import MembersTable from '@/features/societe/components/MembersTable.vue'
import ActiveLinksList from '@/features/societe/components/ActiveLinksList.vue'
import InviteMemberDialog from '@/features/societe/components/InviteMemberDialog.vue'
import MemberActivityDrawer from '@/features/societe/components/MemberActivityDrawer.vue'
import type { CompanyMember } from '@/features/societe/types/index'

definePageMeta({
  middleware: ['pro-only', 'company-only'],
  pageTitle: 'Équipe',
  pageSubtitle: 'Voyageurs, magasiniers et invitations',
})

const team = useTeam()

const tab = ref<TeamTab>('travelers')
const tabs = computed(() => [
  { key: 'travelers', label: 'Voyageurs', count: team.counts.value.travelers },
  { key: 'storekeepers', label: 'Magasiniers', count: team.counts.value.storekeepers },
  { key: 'invitations', label: 'Invitations', count: team.counts.value.invitations },
])
const showInvite = ref(false)
const activityOf = ref<CompanyMember | null>(null)

onMounted(team.load)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-display text-lg font-semibold text-text">Équipe</h2>
      <Button data-test="invite-open" @click="showInvite = true"><UserPlus class="h-4 w-4" /> Inviter une personne</Button>
    </div>

    <Card v-if="team.todo.value.unanswered || team.todo.value.toConfirm || team.todo.value.unusedLinks" variant="flat" data-test="todo-block">
      <CardBody class="space-y-2">
        <SectionLabel>À régler</SectionLabel>
        <ul class="space-y-1 text-sm text-text">
          <li v-if="team.todo.value.toConfirm" data-test="todo-confirm">
            {{ team.todo.value.toConfirm }} personne{{ team.todo.value.toConfirm > 1 ? 's' : '' }} à confirmer
          </li>
          <li v-if="team.todo.value.unanswered" data-test="todo-unanswered">
            {{ team.todo.value.unanswered }} invitation{{ team.todo.value.unanswered > 1 ? 's' : '' }} sans réponse
          </li>
          <li v-if="team.todo.value.unusedLinks" data-test="todo-links">
            {{ team.todo.value.unusedLinks }} lien{{ team.todo.value.unusedLinks > 1 ? 's' : '' }} non utilisé{{ team.todo.value.unusedLinks > 1 ? 's' : '' }}
          </li>
        </ul>
        <Button size="sm" variant="subtle" data-test="todo-open" @click="tab = 'invitations'">Voir les invitations</Button>
      </CardBody>
    </Card>

    <p v-if="team.error.value" class="text-sm text-danger" role="alert" data-test="team-error">{{ team.error.value }}</p>
    <p v-if="team.actionError.value" class="text-sm text-danger" role="alert" data-test="team-action-error">{{ team.actionError.value }}</p>

    <TabsBar
      :model-value="tab"
      :tabs="tabs"
      id-prefix="team"
      aria-label="Équipe"
      test-prefix="team-tab-"
      count-test-prefix="team-count-"
      @update:model-value="(k) => (tab = k as TeamTab)"
    />

    <p v-if="team.isLoading.value && !team.members.value.length" class="text-sm text-text-muted" data-test="team-loading">Chargement…</p>

    <div v-else id="team-panel" role="tabpanel" :aria-labelledby="`team-tab-${tab}`">
      <MembersTable
        v-if="tab === 'travelers'"
        :members="team.travelers.value"
        role="TRAVELER"
        :stores="team.stores.value"
        :busy="team.busy.value"
        @remove="team.removeMember"
        @confirm="team.confirmMember"
        @reject="team.rejectMember"
        @activity="(m) => (activityOf = m)"
      />
      <MembersTable
        v-else-if="tab === 'storekeepers'"
        :members="team.storekeepers.value"
        role="STOREKEEPER"
        :stores="team.stores.value"
        :busy="team.busy.value"
        @remove="team.removeMember"
        @confirm="team.confirmMember"
        @reject="team.rejectMember"
        @change-store="team.changeMemberStore"
        @activity="(m) => (activityOf = m)"
      />
      <div v-else class="space-y-6" data-test="invitations-panel">
        <div class="space-y-2">
          <SectionLabel>Invitations par pseudo</SectionLabel>
          <MembersTable
            :members="team.pendingMembers.value"
            role="ALL"
            :stores="team.stores.value"
            :busy="team.busy.value"
            @remove="team.removeMember"
            @confirm="team.confirmMember"
            @reject="team.rejectMember"
            @change-store="team.changeMemberStore"
            @activity="(m) => (activityOf = m)"
          />
        </div>
        <div class="space-y-2">
          <SectionLabel>Liens d’invitation</SectionLabel>
          <ActiveLinksList :links="team.links.value" :busy="team.busy.value" show-store @revoke="team.revokeLink" />
        </div>
      </div>
    </div>

    <InviteMemberDialog
      v-if="showInvite"
      :stores="team.stores.value"
      @close="showInvite = false"
      @changed="team.load"
    />
    <MemberActivityDrawer v-if="activityOf" :member="activityOf" @close="activityOf = null" />
  </div>
</template>
