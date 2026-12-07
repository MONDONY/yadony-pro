<script setup lang="ts">
import { Users } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/empty-state'
import MemberActions from '@/features/societe/components/MemberActions.vue'
import { ROLE_LABEL, memberInitials, memberName, statusLabel, statusVariant } from '@/features/societe/lib/members'
import type { CompanyMember, MemberRole, Store } from '@/features/societe/types/index'

defineProps<{
  members: CompanyMember[]
  /** `ALL` : onglet des invitations, qui mélange les deux rôles. */
  role: MemberRole | 'ALL'
  stores: Store[]
  busy?: boolean
}>()
const emit = defineEmits<{
  remove: [linkId: string]
  confirm: [linkId: string]
  reject: [linkId: string]
  'change-store': [linkId: string, storeId: string]
  activity: [member: CompanyMember]
}>()
</script>

<template>
  <div data-test="members-table">
    <EmptyState
      v-if="members.length === 0"
      :icon="Users"
      :title="role === 'TRAVELER' ? 'Aucun voyageur' : role === 'STOREKEEPER' ? 'Aucun magasinier' : 'Aucune invitation en attente'"
      description="Invitez quelqu’un par pseudo ou par lien WhatsApp."
      data-test="members-empty"
    />
    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b border-border text-xs text-text-muted">
            <th class="py-2 pr-3 font-medium">Personne</th>
            <th v-if="role === 'ALL'" class="py-2 pr-3 font-medium">Rôle</th>
            <th v-if="role !== 'TRAVELER'" class="py-2 pr-3 font-medium">Magasin</th>
            <th class="py-2 pr-3 font-medium">Statut</th>
            <th class="py-2 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in members" :key="m.id" class="border-b border-border align-middle" :data-test="`member-row-${m.id}`">
            <td class="py-3 pr-3">
              <div class="flex items-center gap-3">
                <Avatar class="h-8 w-8">
                  <AvatarFallback class="bg-primary/10 text-primary text-2xs">{{ memberInitials(m) }}</AvatarFallback>
                </Avatar>
                <div>
                  <p class="font-medium text-text">{{ memberName(m) }}</p>
                  <p v-if="m.username" class="text-xs text-text-muted">@{{ m.username }}</p>
                </div>
              </div>
            </td>
            <td v-if="role === 'ALL'" class="py-3 pr-3 text-text-muted" :data-test="`member-role-${m.id}`">{{ ROLE_LABEL[m.role] }}</td>
            <td v-if="role !== 'TRAVELER'" class="py-3 pr-3 text-text-muted" :data-test="`member-store-${m.id}`">{{ m.storeName ?? '-' }}</td>
            <td class="py-3 pr-3">
              <Badge :variant="statusVariant(m.status)" size="sm" :data-test="`member-status-${m.id}`">{{ statusLabel(m.status) }}</Badge>
            </td>
            <td class="py-3 text-right">
              <MemberActions
                :member="m"
                :other-stores="stores.filter(s => s.id !== m.storeId)"
                :busy="busy"
                test-prefix="member"
                show-activity
                @remove="emit('remove', $event)"
                @confirm="emit('confirm', $event)"
                @reject="emit('reject', $event)"
                @change-store="(link, store) => emit('change-store', link, store)"
                @activity="emit('activity', $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
