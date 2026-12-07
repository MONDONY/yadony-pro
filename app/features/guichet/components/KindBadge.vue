<script setup lang="ts">
import { Badge } from '@/components/ui/badge'
import ExternalBadge from '@/features/external-parcels/components/ExternalBadge.vue'
import type { ParcelKind } from '@/features/guichet/types'

defineProps<{ kind: ParcelKind }>()
</script>

<template>
  <ExternalBadge v-if="kind === 'EXTERNAL'" />
  <Badge v-else variant="neutral" size="sm" :dot="false" data-test="app-badge">App</Badge>
</template>
