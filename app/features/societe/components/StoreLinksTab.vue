<script setup lang="ts">
import { Link2 } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import InviteLinkShare from '@/features/societe/components/InviteLinkShare.vue'
import { useInviteLink } from '@/features/societe/composables/useInviteLink'
import { ROLE_LABEL } from '@/features/societe/lib/members'
import { formatDateTime } from '@/features/societe/lib/format'
import type { InviteLink } from '@/features/societe/types/index'

const props = defineProps<{
  storeId: string
  storeName: string
  links: InviteLink[]
  busy?: boolean
}>()
const emit = defineEmits<{ revoke: [linkId: string]; created: [] }>()

const { created, isCreating, error, copied, create, copy } = useInviteLink()

async function onCreate() {
  if (await create('STOREKEEPER', props.storeId)) emit('created')
}
</script>

<template>
  <div class="space-y-4" data-test="store-links-tab">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-text-muted">Liens d’invitation actifs pour ce magasin. Un lien ne sert qu’une fois et expire.</p>
      <Button :disabled="isCreating" data-test="links-create" @click="onCreate">
        {{ isCreating ? 'Création…' : 'Créer un lien' }}
      </Button>
    </div>

    <p v-if="error" class="text-sm text-danger" role="alert" data-test="links-error">{{ error }}</p>

    <div v-if="created" class="space-y-2">
      <p class="text-sm font-medium text-text">Nouveau lien : copiez-le ou envoyez-le maintenant, il ne sera plus affiché ensuite.</p>
      <InviteLinkShare :link="created" role="STOREKEEPER" :store-name="storeName" :copied="copied" @copy="copy" />
    </div>

    <EmptyState
      v-if="links.length === 0"
      :icon="Link2"
      title="Aucun lien actif"
      description="Créez un lien pour inviter un magasinier par WhatsApp."
      data-test="links-empty"
    />
    <ul v-else class="divide-y divide-border rounded-el border border-border" data-test="links-list">
      <li v-for="l in links" :key="l.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3" :data-test="`link-row-${l.id}`">
        <div class="text-sm">
          <p class="font-medium text-text">{{ ROLE_LABEL[l.role] }}</p>
          <p class="text-xs text-text-muted">
            Créé le {{ formatDateTime(l.createdAt) }} · expire le <span :data-test="`link-expiry-${l.id}`">{{ formatDateTime(l.expiresAt) }}</span>
          </p>
        </div>
        <Button size="sm" variant="outline" :disabled="busy" :data-test="`link-revoke-${l.id}`" @click="emit('revoke', l.id)">Révoquer</Button>
      </li>
    </ul>
  </div>
</template>
