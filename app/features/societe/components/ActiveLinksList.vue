<script setup lang="ts">
import { Link2 } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ROLE_LABEL } from '@/features/societe/lib/members'
import { formatDateTime } from '@/features/societe/lib/format'
import type { InviteLink } from '@/features/societe/types/index'

defineProps<{
  links: InviteLink[]
  busy?: boolean
  /** Montre le magasin de chaque lien (page Équipe) ; la fiche d'un magasin le sait déjà. */
  showStore?: boolean
}>()
const emit = defineEmits<{ revoke: [linkId: string] }>()
</script>

<template>
  <EmptyState
    v-if="links.length === 0"
    :icon="Link2"
    title="Aucun lien actif"
    description="Créez un lien pour inviter quelqu’un par WhatsApp."
    data-test="links-empty"
  />
  <ul v-else class="divide-y divide-border rounded-el border border-border" data-test="links-list">
    <li v-for="l in links" :key="l.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3" :data-test="`link-row-${l.id}`">
      <div class="text-sm">
        <p class="font-medium text-text">
          {{ ROLE_LABEL[l.role] }}<span v-if="showStore && l.storeName" class="font-normal text-text-muted"> · {{ l.storeName }}</span>
        </p>
        <p class="text-xs text-text-muted">
          Créé le {{ formatDateTime(l.createdAt) }} · expire le <span :data-test="`link-expiry-${l.id}`">{{ formatDateTime(l.expiresAt) }}</span>
        </p>
      </div>
      <Button size="sm" variant="outline" :disabled="busy" :data-test="`link-revoke-${l.id}`" @click="emit('revoke', l.id)">Révoquer</Button>
    </li>
  </ul>
</template>
