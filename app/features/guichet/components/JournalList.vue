<script setup lang="ts">
import KindBadge from '@/features/guichet/components/KindBadge.vue'
import { formatTime } from '@/features/guichet/lib/format'
import type { JournalEntry } from '@/features/guichet/types'

defineProps<{ entries: JournalEntry[] | null }>()
</script>

<template>
  <section v-if="entries !== null" class="space-y-2" data-test="journal">
    <h2 class="text-2xs font-semibold uppercase tracking-[0.12em] text-text-subtle">Journal du jour</h2>
    <p v-if="entries.length === 0" class="text-sm text-text-muted" data-test="journal-empty">Aucun geste enregistré aujourd'hui.</p>
    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b border-border text-xs text-text-muted">
            <th class="py-2 pr-3 font-medium">Heure</th>
            <th class="py-2 pr-3 font-medium">Numéro</th>
            <th class="py-2 pr-3 font-medium">Client</th>
            <th class="py-2 pr-3 font-medium">Résultat</th>
            <th class="py-2 font-medium">Par</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(e, i) in entries" :key="`${e.at}-${e.trackingNumber}-${e.step}-${i}`" class="border-b border-border" data-test="journal-row">
            <td class="py-2 pr-3 font-mono tabular-nums">{{ formatTime(e.at) }}</td>
            <td class="py-2 pr-3 font-mono text-xs">{{ e.trackingNumber }}</td>
            <td class="py-2 pr-3"><KindBadge :kind="e.kind" /></td>
            <td class="py-2 pr-3">{{ e.stepLabel }}</td>
            <td class="py-2 text-text-muted">{{ e.actorFirstName ?? '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
