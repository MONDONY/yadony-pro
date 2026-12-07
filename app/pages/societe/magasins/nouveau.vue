<script setup lang="ts">
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { useCreateStore } from '@/features/societe/composables/useCreateStore'
import StoreForm from '@/features/societe/components/StoreForm.vue'
import type { StoreInput } from '@/features/societe/types/index'

definePageMeta({
  middleware: ['pro-only', 'company-only'],
  pageTitle: 'Créer un magasin',
  pageSubtitle: 'Lieu, horaires et équipe',
})

const router = useRouter()
const { isSaving, error, fieldErrors, created, inviteFailures, create } = useCreateStore()

async function onSubmit(input: StoreInput, usernames: string[]) {
  const store = await create(input, usernames)
  // Magasin créé et toutes les invitations parties : on ouvre sa fiche. Sinon on reste là
  // pour dire quelles invitations ont échoué.
  if (store && inviteFailures.value.length === 0) {
    await router.push(`/societe/magasins/${store.id}`)
  }
}
</script>

<template>
  <div class="max-w-5xl space-y-4">
    <div v-if="created && inviteFailures.length" class="space-y-3 rounded-card border border-border bg-surface p-5" data-test="invite-failures">
      <p class="text-sm font-medium text-text">
        Le magasin « {{ created.name }} » est créé, mais certaines invitations n’ont pas pu partir.
      </p>
      <ul class="space-y-1 text-sm text-danger">
        <li v-for="f in inviteFailures" :key="f.username">@{{ f.username }} : {{ f.message }}</li>
      </ul>
      <Button as-child>
        <NuxtLink :to="`/societe/magasins/${created.id}`" data-test="open-created-store">Ouvrir le magasin</NuxtLink>
      </Button>
    </div>
    <StoreForm v-else mode="create" :is-saving="isSaving" :error="error" :field-errors="fieldErrors" @submit="onSubmit" />
  </div>
</template>
