<script setup lang="ts">
import { Button } from '@/components/ui/button'
import ActiveLinksList from '@/features/societe/components/ActiveLinksList.vue'
import InviteLinkShare from '@/features/societe/components/InviteLinkShare.vue'
import { useInviteLink } from '@/features/societe/composables/useInviteLink'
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

    <ActiveLinksList :links="links" :busy="busy" @revoke="(id) => emit('revoke', id)" />
  </div>
</template>
