<script setup lang="ts">
import { computed } from 'vue'
import { Copy, MessageCircle } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { whatsappInviteUrl } from '@/features/societe/lib/members'
import { formatDateTime } from '@/features/societe/lib/format'
import type { CreatedInviteLink, MemberRole } from '@/features/societe/types/index'

const props = defineProps<{
  link: CreatedInviteLink
  role: MemberRole
  storeName?: string | null
  copied?: boolean
}>()
const emit = defineEmits<{ copy: [] }>()

const whatsapp = computed(() => whatsappInviteUrl(props.link.url, props.role, props.storeName))
</script>

<template>
  <div class="space-y-3 rounded-el border border-border bg-surface-el p-4" data-test="invite-link-share">
    <p class="break-all font-mono text-xs text-text" data-test="invite-link-url">{{ link.url }}</p>
    <p class="text-xs text-text-muted">
      Un lien ne sert qu’une fois. Il expire le <span data-test="invite-link-expiry">{{ formatDateTime(link.expiresAt) }}</span>.
    </p>
    <div class="flex flex-col gap-2 sm:flex-row">
      <Button as-child class="sm:flex-1">
        <a :href="whatsapp" target="_blank" rel="noopener noreferrer" data-test="invite-link-whatsapp">
          <MessageCircle class="h-4 w-4" /> Envoyer sur WhatsApp
        </a>
      </Button>
      <Button variant="outline" class="sm:flex-1" data-test="invite-link-copy" @click="emit('copy')">
        <Copy class="h-4 w-4" /> {{ copied ? 'Lien copié' : 'Copier le lien' }}
      </Button>
    </div>
  </div>
</template>
