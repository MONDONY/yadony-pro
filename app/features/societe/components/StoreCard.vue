<script setup lang="ts">
import { computed } from 'vue'
import { MapPin, Clock } from 'lucide-vue-next'
import { Card, CardBody } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { todayLabel } from '@/features/societe/lib/openingHours'
import { memberInitials, memberName } from '@/features/societe/lib/members'
import type { CompanyMember, Store } from '@/features/societe/types/index'

const props = defineProps<{
  store: Store
  /** Magasiniers rattachés (liens vivants). */
  keepers?: CompanyMember[]
}>()

const hours = computed(() => todayLabel(props.store.openingHours, props.store.timezone))
const visibleKeepers = computed(() => (props.keepers ?? []).slice(0, 4))
const extra = computed(() => Math.max(0, (props.keepers ?? []).length - 4))
</script>

<template>
  <NuxtLink :to="`/societe/magasins/${store.id}`" class="block" data-test="store-card">
    <Card interactive class="h-full">
      <CardBody class="space-y-3">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h3 class="font-display text-base font-semibold text-text truncate" data-test="store-card-name">{{ store.name }}</h3>
            <p class="text-xs text-text-muted" data-test="store-card-city">{{ store.city }}</p>
          </div>
          <Badge :variant="store.openNow ? 'success' : 'neutral'" data-test="store-card-open">
            {{ store.openNow ? 'Ouvert' : 'Fermé' }}
          </Badge>
        </div>

        <p class="flex items-start gap-2 text-sm text-text-muted">
          <MapPin class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span class="line-clamp-2">{{ store.addressLabel }}</span>
        </p>

        <p class="flex items-start gap-2 text-sm text-text-muted">
          <Clock class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span data-test="store-card-hours">{{ hours }}</span>
            <span v-if="store.nextChangeLabel" class="block text-xs text-text-subtle" data-test="store-card-next">
              {{ store.nextChangeLabel }}
            </span>
          </span>
        </p>

        <div class="flex items-center gap-1 pt-1" data-test="store-card-keepers">
          <template v-if="visibleKeepers.length">
            <Avatar v-for="k in visibleKeepers" :key="k.id" :title="memberName(k)" class="h-7 w-7">
              <AvatarFallback class="bg-primary/10 text-primary text-2xs">{{ memberInitials(k) }}</AvatarFallback>
            </Avatar>
            <span v-if="extra" class="ml-1 text-xs text-text-muted">+{{ extra }}</span>
          </template>
          <span v-else class="text-xs text-text-subtle">Aucun magasinier</span>
        </div>
      </CardBody>
    </Card>
  </NuxtLink>
</template>
