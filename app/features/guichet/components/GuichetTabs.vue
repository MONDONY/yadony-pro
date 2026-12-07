<script setup lang="ts">
import { computed } from 'vue'
import TabsBar from '@/features/societe/components/TabsBar.vue'
import { TAB_LABEL } from '@/features/guichet/lib/actions'
import type { GuichetTab } from '@/features/guichet/types'

const props = defineProps<{
  modelValue: GuichetTab
  counts: Record<GuichetTab, number>
}>()
const emit = defineEmits<{ 'update:modelValue': [tab: GuichetTab] }>()

const tabs = computed(() =>
  (['RECEPTION', 'REMISE', 'LIVRAISON'] as GuichetTab[]).map(key => ({
    key, label: TAB_LABEL[key], count: props.counts[key],
  })),
)
</script>

<template>
  <TabsBar
    :model-value="modelValue"
    :tabs="tabs"
    id-prefix="guichet"
    aria-label="Gestes du guichet"
    test-prefix="guichet-tab-"
    count-test-prefix="guichet-tab-count-"
    @update:model-value="(k) => emit('update:modelValue', k as GuichetTab)"
  />
</template>
