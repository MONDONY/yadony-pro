<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { UserPlus } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { SectionLabel } from '@/components/ui/section-label'
import { useTeam, type TeamTab } from '@/features/societe/composables/useTeam'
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

const route = useRoute()
const team = useTeam()

const tab = ref<TeamTab>('travelers')
const TABS: { key: TeamTab; label: string }[] = [
  { key: 'travelers', label: 'Voyageurs' },
  { key: 'storekeepers', label: 'Magasiniers' },
  { key: 'invitations', label: 'Invitations' },
]

// Arrivée depuis la fiche d'un magasin (?inviter=1&magasin=<id>) : la modale s'ouvre déjà réglée.
const fromStore = route.query.inviter === '1' ? String(route.query.magasin ?? '') : ''
const showInvite = ref(route.query.inviter === '1')
const initialRole = fromStore ? 'STOREKEEPER' : 'TRAVELER'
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

    <div class="flex gap-1 border-b border-border" role="tablist">
      <button
        v-for="t in TABS"
        :key="t.key"
        type="button"
        role="tab"
        :aria-selected="tab === t.key"
        :data-test="`team-tab-${t.key}`"
        :class="['-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium', tab === t.key ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text']"
        @click="tab = t.key"
      >
        {{ t.label }}
        <span class="rounded-full bg-surface-el px-2 py-0.5 font-mono text-xs tabular-nums text-text-muted" :data-test="`team-count-${t.key}`">{{ team.counts.value[t.key] }}</span>
      </button>
    </div>

    <p v-if="team.isLoading.value && !team.members.value.length" class="text-sm text-text-muted" data-test="team-loading">Chargement…</p>

    <template v-else>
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
            @activity="(m) => (activityOf = m)"
          />
        </div>
        <div class="space-y-2">
          <SectionLabel>Liens d’invitation</SectionLabel>
          <ActiveLinksList :links="team.links.value" :busy="team.busy.value" show-store @revoke="team.revokeLink" />
        </div>
      </div>
    </template>

    <InviteMemberDialog
      v-if="showInvite"
      :stores="team.stores.value"
      :initial-role="initialRole"
      :initial-store-id="fromStore || null"
      @close="showInvite = false"
      @changed="team.load"
    />
    <MemberActivityDrawer v-if="activityOf" :member="activityOf" @close="activityOf = null" />
  </div>
</template>
