<script setup lang="ts">
import { nextTick, ref } from 'vue'

interface TabItem {
  key: string
  label: string
  count?: number
}

/**
 * Onglets accessibles : `tablist` / `tab`, un seul onglet dans l'ordre de tabulation, flèches gauche et droite
 * (Début et Fin aussi) pour passer de l'un à l'autre. Le panneau associé porte l'id `${idPrefix}-panel` et
 * `aria-labelledby="${idPrefix}-tab-${clé}"`.
 */
const props = withDefaults(defineProps<{
  tabs: TabItem[]
  modelValue: string
  idPrefix: string
  ariaLabel: string
  variant?: 'underline' | 'pill'
  /** Préfixe des `data-test` des onglets (`${testPrefix}${clé}`) et de leurs compteurs. */
  testPrefix?: string
  countTestPrefix?: string
}>(), { variant: 'underline', testPrefix: 'tab-', countTestPrefix: 'tab-count-' })

const emit = defineEmits<{ 'update:modelValue': [key: string] }>()
const buttons = ref<HTMLButtonElement[]>([])

async function move(index: number) {
  const target = props.tabs[(index + props.tabs.length) % props.tabs.length]
  if (!target) return
  emit('update:modelValue', target.key)
  await nextTick()
  buttons.value[props.tabs.indexOf(target)]?.focus()
}

function onKeydown(e: KeyboardEvent, index: number) {
  if (e.key === 'ArrowRight') move(index + 1)
  else if (e.key === 'ArrowLeft') move(index - 1)
  else if (e.key === 'Home') move(0)
  else if (e.key === 'End') move(props.tabs.length - 1)
  else return
  e.preventDefault()
}
</script>

<template>
  <div :class="['flex gap-1', variant === 'underline' ? 'border-b border-border' : '']" role="tablist" :aria-label="ariaLabel">
    <button
      v-for="(t, i) in tabs"
      :id="`${idPrefix}-tab-${t.key}`"
      :key="t.key"
      :ref="(el) => { if (el) buttons[i] = el as HTMLButtonElement }"
      type="button"
      role="tab"
      :aria-selected="modelValue === t.key"
      :aria-controls="`${idPrefix}-panel`"
      :tabindex="modelValue === t.key ? 0 : -1"
      :data-test="`${testPrefix}${t.key}`"
      :class="[
        'flex items-center gap-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        variant === 'underline'
          ? ['-mb-px border-b-2 px-4 py-2', modelValue === t.key ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text']
          : ['rounded-btn px-3 py-1.5', modelValue === t.key ? 'bg-primary text-on-primary' : 'text-text-muted hover:bg-surface-el'],
      ]"
      @click="emit('update:modelValue', t.key)"
      @keydown="onKeydown($event, i)"
    >
      {{ t.label }}
      <span
        v-if="t.count !== undefined"
        class="rounded-full bg-surface-el px-2 py-0.5 font-mono text-xs tabular-nums text-text-muted"
        :data-test="`${countTestPrefix}${t.key}`"
      >{{ t.count }}</span>
    </button>
  </div>
</template>
