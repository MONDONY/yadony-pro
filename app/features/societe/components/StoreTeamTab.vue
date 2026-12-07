<script setup lang="ts">
import { ref } from 'vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { EmptyState } from '@/components/ui/empty-state'
import { Users } from 'lucide-vue-next'
import ConfirmDialog from '@/features/societe/components/ConfirmDialog.vue'
import { STATUS_LABEL, STATUS_VARIANT, memberInitials, memberName } from '@/features/societe/lib/members'
import { formatDateTime } from '@/features/societe/lib/format'
import type { CompanyMember, Store } from '@/features/societe/types/index'

defineProps<{
  members: CompanyMember[]
  otherStores: Store[]
  lastPass: Record<string, string | null>
  busy?: boolean
}>()
const emit = defineEmits<{
  remove: [linkId: string]
  confirm: [linkId: string]
  reject: [linkId: string]
  'change-store': [linkId: string, storeId: string]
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
          <th class="py-2 pr-3 font-medium">Dernier passage</th>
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
                <p class="text-xs text-text-muted">@{{ m.username }}</p>
              </div>
            </div>
          </td>
          <td class="py-3 pr-3">
            <Badge :variant="STATUS_VARIANT[m.status]" size="sm">{{ STATUS_LABEL[m.status] }}</Badge>
          </td>
          <td class="py-3 pr-3 text-text-muted" :data-test="`team-last-${m.id}`">
            {{ m.status === 'ACCEPTED' ? formatDateTime(lastPass[m.id]) : '-' }}
          </td>
          <td class="py-3 text-right">
            <div class="flex flex-wrap items-center justify-end gap-2">
              <template v-if="m.status === 'PENDING_CONFIRMATION'">
                <Button size="sm" :disabled="busy" :data-test="`team-confirm-${m.id}`" @click="emit('confirm', m.id)">Confirmer</Button>
                <Button size="sm" variant="outline" :disabled="busy" :data-test="`team-reject-${m.id}`" @click="emit('reject', m.id)">Refuser</Button>
              </template>
              <template v-else-if="m.status === 'INVITED'">
                <Button size="sm" variant="outline" :disabled="busy" :data-test="`team-cancel-${m.id}`" @click="emit('remove', m.id)">Annuler</Button>
              </template>
              <template v-else-if="m.status === 'ACCEPTED'">
                <select
                  v-if="otherStores.length"
                  class="h-8 rounded-input border border-border-strong bg-surface px-2 text-xs text-text"
                  aria-label="Changer de magasin"
                  :disabled="busy"
                  :data-test="`team-change-${m.id}`"
                  @change="onChangeStore(m.id, $event)"
                >
                  <option value="">Changer de magasin</option>
                  <option v-for="s in otherStores" :key="s.id" :value="s.id">{{ s.name }}</option>
                </select>
                <Button size="sm" variant="outline" :disabled="busy" :data-test="`team-remove-${m.id}`" @click="toRemove = m">Retirer</Button>
              </template>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <ConfirmDialog
      v-if="toRemove"
      :title="`Retirer ${memberName(toRemove)} ?`"
      confirm-label="Retirer"
      danger
      @confirm="onRemove"
      @cancel="toRemove = null"
    >
      <p>Cette personne ne pourra plus recevoir ni remettre de colis pour ce magasin. Vous pourrez l’inviter de nouveau plus tard.</p>
    </ConfirmDialog>
  </div>
</template>
