<script setup lang="ts">
import { Plus, X } from 'lucide-vue-next'
import { DAYS, MAX_RANGES_PER_DAY, type DayDraft, type HoursDraft } from '@/features/societe/lib/openingHours'
import type { DayKey } from '@/features/societe/types/index'

const props = defineProps<{
  modelValue: HoursDraft
  /** Messages par jour, produits par `validateOpeningHours`. */
  errors?: Record<string, string>
}>()
const emit = defineEmits<{ 'update:modelValue': [value: HoursDraft] }>()

function patch(key: DayKey, day: DayDraft) {
  emit('update:modelValue', { ...props.modelValue, [key]: day })
}

function toggleClosed(key: DayKey, closed: boolean) {
  const day = props.modelValue[key]
  patch(key, {
    closed,
    ranges: closed ? [] : (day.ranges.length ? day.ranges : [{ open: '10:00', close: '18:00' }]),
  })
}

function setRange(key: DayKey, index: number, field: 'open' | 'close', value: string) {
  const ranges = props.modelValue[key].ranges.map((r, i) => (i === index ? { ...r, [field]: value } : r))
  patch(key, { closed: false, ranges })
}

function addRange(key: DayKey) {
  const ranges = [...props.modelValue[key].ranges, { open: '14:00', close: '18:00' }]
  patch(key, { closed: false, ranges })
}

function removeRange(key: DayKey, index: number) {
  const ranges = props.modelValue[key].ranges.filter((_, i) => i !== index)
  patch(key, { closed: false, ranges })
}

const timeClass =
  'h-9 rounded-input border border-border-strong bg-surface px-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25'
</script>

<template>
  <ul class="divide-y divide-border rounded-el border border-border" data-test="hours-editor">
    <li v-for="d in DAYS" :key="d.key" class="px-4 py-3" :data-test="`hours-day-${d.key}`">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex w-36 items-center gap-2 pt-1.5">
          <input
            :id="`hours-open-${d.key}`"
            type="checkbox"
            class="h-4 w-4 accent-primary"
            :checked="!modelValue[d.key].closed"
            :data-test="`hours-toggle-${d.key}`"
            @change="toggleClosed(d.key, !($event.target as HTMLInputElement).checked)"
          />
          <label :for="`hours-open-${d.key}`" class="text-sm font-medium text-text">{{ d.label }}</label>
        </div>

        <div v-if="modelValue[d.key].closed" class="pt-1.5 text-sm text-text-subtle">Fermé</div>
        <div v-else class="flex flex-1 flex-col gap-2">
          <div
            v-for="(range, i) in modelValue[d.key].ranges"
            :key="i"
            class="flex items-center gap-2"
          >
            <input
              type="time"
              :value="range.open"
              :class="timeClass"
              :aria-label="`${d.label}, ouverture`"
              :data-test="`hours-${d.key}-${i}-open`"
              @input="setRange(d.key, i, 'open', ($event.target as HTMLInputElement).value)"
            />
            <span class="text-text-muted" aria-hidden="true">à</span>
            <input
              type="time"
              :value="range.close"
              :class="timeClass"
              :aria-label="`${d.label}, fermeture`"
              :data-test="`hours-${d.key}-${i}-close`"
              @input="setRange(d.key, i, 'close', ($event.target as HTMLInputElement).value)"
            />
            <button
              type="button"
              class="rounded-btn p-1.5 text-text-muted hover:bg-surface-el hover:text-text"
              :aria-label="`Retirer cette plage du ${d.label.toLowerCase()}`"
              :data-test="`hours-${d.key}-${i}-remove`"
              @click="removeRange(d.key, i)"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
          <button
            v-if="modelValue[d.key].ranges.length < MAX_RANGES_PER_DAY"
            type="button"
            class="inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline"
            :data-test="`hours-${d.key}-add`"
            @click="addRange(d.key)"
          >
            <Plus class="h-3.5 w-3.5" /> Ajouter une plage
          </button>
        </div>
      </div>
      <p v-if="errors?.[d.key]" class="mt-1.5 text-xs text-danger" :data-test="`hours-error-${d.key}`">{{ errors[d.key] }}</p>
    </li>
  </ul>
</template>
