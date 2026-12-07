<script setup lang="ts">
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/empty-state'
import { Users } from 'lucide-vue-next'
import MemberActions from '@/features/societe/components/MemberActions.vue'
import { memberInitials, memberName, statusLabel, statusVariant } from '@/features/societe/lib/members'
import { formatDateTime } from '@/features/societe/lib/format'
import type { CompanyMember, Store } from '@/features/societe/types/index'

defineProps<{
  members: CompanyMember[]
  otherStores: Store[]
  /** Date de la dernière étape faite par chaque magasinier accepté, par lien d'équipe. */
  lastActivity: Record<string, string | null>
  busy?: boolean
}>()
const emit = defineEmits<{
  remove: [linkId: string]
  confirm: [linkId: string]
  reject: [linkId: string]
  'change-store': [linkId: string, storeId: string]
}>()
</script>

<template>
  <div data-test="store-team-tab">
    <EmptyState
      v-if="members.length === 0"
      :icon="Users"
      title="Aucun magasinier"
      description="Invitez un magasinier par pseudo ou par lien WhatsApp pour qu’il reçoive et remette les colis ici."
      data-test="team-empty"
    />
    <table v-else class="w-full text-left text-sm">
      <thead>
        <tr class="border-b border-border text-xs text-text-muted">
          <th class="py-2 pr-3 font-medium">Magasinier</th>
          <th class="py-2 pr-3 font-medium">Statut</th>
          <th class="py-2 pr-3 font-medium">Dernière activité</th>
          <th class="py-2 text-right font-medium">Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="m in members" :key="m.id" class="border-b border-border align-middle" :data-test="`team-row-${m.id}`">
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
          <td class="py-3 pr-3">
            <Badge :variant="statusVariant(m.status)" size="sm">{{ statusLabel(m.status) }}</Badge>
          </td>
          <td class="py-3 pr-3 text-text-muted" :data-test="`team-last-${m.id}`">
            {{ m.status === 'ACCEPTED' ? formatDateTime(lastActivity[m.id]) : '-' }}
          </td>
          <td class="py-3 text-right">
            <MemberActions
              :member="m"
              :other-stores="otherStores"
              :busy="busy"
              test-prefix="team"
              @remove="emit('remove', $event)"
              @confirm="emit('confirm', $event)"
              @reject="emit('reject', $event)"
              @change-store="(link, store) => emit('change-store', link, store)"
            />
          </td>
        </tr>
      </tbody>
    </table>

  </div>
</template>
