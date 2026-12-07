<script setup lang="ts">
import { computed } from 'vue'
import { MapPin, Clock, Phone } from 'lucide-vue-next'
import { Card, CardBody } from '@/components/ui/card'
import { SectionLabel } from '@/components/ui/section-label'
import { todayLabel } from '@/features/societe/lib/openingHours'
import type { OpeningHours } from '@/features/societe/types/index'

const props = defineProps<{
  name: string
  addressLabel: string
  city: string
  phone?: string | null
  timezone: string
  hours: OpeningHours
}>()

const today = computed(() => todayLabel(props.hours, props.timezone || 'UTC'))
</script>

<template>
  <div class="space-y-2" data-test="store-preview">
    <SectionLabel>Aperçu</SectionLabel>
    <Card variant="flat">
      <CardBody class="space-y-3">
        <div>
          <h3 class="font-display text-base font-semibold text-text" data-test="preview-name">
            {{ name || 'Nom du magasin' }}
          </h3>
          <p class="text-xs text-text-muted" data-test="preview-city">{{ city || 'Ville' }}</p>
        </div>
        <p class="flex items-start gap-2 text-sm text-text-muted">
          <MapPin class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span data-test="preview-address">{{ addressLabel || 'Adresse du magasin' }}</span>
        </p>
        <p class="flex items-start gap-2 text-sm text-text-muted">
          <Clock class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span data-test="preview-hours">{{ today }}</span>
        </p>
        <p v-if="phone" class="flex items-start gap-2 text-sm text-text-muted">
          <Phone class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span data-test="preview-phone">{{ phone }}</span>
        </p>
      </CardBody>
    </Card>
  </div>
</template>
