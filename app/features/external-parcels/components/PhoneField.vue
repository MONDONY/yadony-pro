<script setup lang="ts">
import { Field, Input } from '@/components/ui/input'
import CountrySelector from '@/features/auth/components/CountrySelector.vue'
import type { Country } from '@/features/auth/data/countries'

/**
 * Téléphone en deux morceaux : indicatif (liste du portail) et numéro local. Le numéro envoyé
 * au back est composé ailleurs (`toE164`) : ici on ne fait que saisir.
 */
defineProps<{
  /** Identifiant des data-test : `sender-phone`, `recipient-phone`. */
  name: string
  label: string
  country: Country
  modelValue: string
  error?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:country': [country: Country]
}>()
</script>

<template>
  <Field :label="label" :error="error" required :data-test="`ext-field-${name}`">
    <template #default="{ id, invalid, describedBy }">
      <div class="flex gap-2">
        <CountrySelector :model-value="country" @update:model-value="emit('update:country', $event)" />
        <Input
          :id="id"
          :model-value="modelValue"
          type="tel"
          inputmode="tel"
          autocomplete="off"
          :placeholder="country.hint"
          :invalid="invalid"
          :aria-describedby="describedBy"
          class="h-11 min-w-0 flex-1"
          :data-test="`ext-${name}`"
          @update:model-value="emit('update:modelValue', String($event))"
        />
      </div>
    </template>
  </Field>
</template>
