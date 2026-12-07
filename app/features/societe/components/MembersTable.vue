<script setup lang="ts">
import { ref } from 'vue'
import { Users } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/empty-state'
import ConfirmDialog from '@/features/societe/components/ConfirmDialog.vue'
import { ROLE_LABEL, STATUS_LABEL, STATUS_VARIANT, memberInitials, memberName } from '@/features/societe/lib/members'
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

const toRemove = ref<CompanyMember | null>(null)

function onRemove() {
  if (!toRemove.value) return
  emit('remove', toRemove.value.id)
  toRemove.value = null
}

function onChangeStore(linkId: string, event: Event) {
  const select = event.target as HTMLSelectElement
  if (select.value) emit('change-store', linkId, select.value)
  select.value = ''
}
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
                  <p class="text-xs text-text-muted">@{{ m.username }}</p>
                </div>
              </div>
            </td>
            <td v-if="role === 'ALL'" class="py-3 pr-3 text-text-muted" :data-test="`member-role-${m.id}`">{{ ROLE_LABEL[m.role] }}</td>
            <td v-if="role !== 'TRAVELER'" class="py-3 pr-3 text-text-muted" :data-test="`member-store-${m.id}`">{{ m.storeName ?? '-' }}</td>
            <td class="py-3 pr-3">
              <Badge :variant="STATUS_VARIANT[m.status]" size="sm" :data-test="`member-status-${m.id}`">{{ STATUS_LABEL[m.status] }}</Badge>
            </td>
            <td class="py-3 text-right">
              <div class="flex flex-wrap items-center justify-end gap-2">
                <template v-if="m.status === 'PENDING_CONFIRMATION'">
                  <Button size="sm" :disabled="busy" :data-test="`member-confirm-${m.id}`" @click="emit('confirm', m.id)">Confirmer</Button>
                  <Button size="sm" variant="outline" :disabled="busy" :data-test="`member-reject-${m.id}`" @click="emit('reject', m.id)">Refuser</Button>
                </template>
                <template v-else-if="m.status === 'INVITED'">
                  <Button size="sm" variant="outline" :disabled="busy" :data-test="`member-cancel-${m.id}`" @click="emit('remove', m.id)">Annuler</Button>
                </template>
                <template v-else-if="m.status === 'ACCEPTED'">
                  <Button size="sm" variant="ghost" :data-test="`member-activity-${m.id}`" @click="emit('activity', m)">Activité</Button>
                  <select
                    v-if="role === 'STOREKEEPER' && stores.length > 1"
                    class="h-8 rounded-input border border-border-strong bg-surface px-2 text-xs text-text"
                    aria-label="Changer de magasin"
                    :disabled="busy"
                    :data-test="`member-change-${m.id}`"
                    @change="onChangeStore(m.id, $event)"
                  >
                    <option value="">Changer de magasin</option>
                    <option v-for="s in stores.filter(x => x.id !== m.storeId)" :key="s.id" :value="s.id">{{ s.name }}</option>
                  </select>
                  <Button size="sm" variant="outline" :disabled="busy" :data-test="`member-remove-${m.id}`" @click="toRemove = m">Retirer</Button>
                </template>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ConfirmDialog
      v-if="toRemove"
      :title="`Retirer ${memberName(toRemove)} ?`"
      confirm-label="Retirer"
      danger
      @confirm="onRemove"
      @cancel="toRemove = null"
    >
      <p v-if="toRemove.role === 'TRAVELER'">Cette personne ne pourra plus porter de colis sur vos trajets.</p>
      <p v-else>Cette personne ne pourra plus recevoir ni remettre de colis pour votre magasin.</p>
      <p>Vous pourrez l’inviter de nouveau, après un délai.</p>
    </ConfirmDialog>
  </div>
</template>
