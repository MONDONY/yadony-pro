<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/features/societe/components/ConfirmDialog.vue'
import { confirmCopy, type MemberAction } from '@/features/societe/lib/members'
import type { CompanyMember, Store } from '@/features/societe/types/index'

/**
 * Actions d'une ligne d'équipe. Retirer, Annuler une invitation et Refuser passent par une confirmation : le back
 * bloque ensuite la réinvitation de la même personne pendant quelques jours.
 */
const props = defineProps<{
  member: CompanyMember
  /** Magasins autres que celui du membre, proposés par « Changer de magasin » (magasiniers seulement). */
  otherStores: Store[]
  busy?: boolean
  /** Préfixe des `data-test` (`${testPrefix}-confirm-${id}`...). */
  testPrefix: string
  showActivity?: boolean
}>()
const emit = defineEmits<{
  remove: [linkId: string]
  confirm: [linkId: string]
  reject: [linkId: string]
  'change-store': [linkId: string, storeId: string]
  activity: [member: CompanyMember]
}>()

const asking = ref<MemberAction | null>(null)
const copy = computed(() => (asking.value ? confirmCopy(asking.value, props.member) : null))
const canChangeStore = computed(() => props.member.role === 'STOREKEEPER' && props.otherStores.length > 0)
const id = computed(() => props.member.id)

function onConfirm() {
  const action = asking.value
  asking.value = null
  // Annuler une invitation et Retirer passent tous deux par DELETE ; Refuser par POST /reject.
  if (action === 'reject') emit('reject', props.member.id)
  else if (action) emit('remove', props.member.id)
}

function onChangeStore(event: Event) {
  const select = event.target as HTMLSelectElement
  if (select.value) emit('change-store', props.member.id, select.value)
  select.value = ''
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-end gap-2">
    <template v-if="member.status === 'PENDING_CONFIRMATION'">
      <Button size="sm" :disabled="busy" :data-test="`${testPrefix}-confirm-${id}`" @click="emit('confirm', id)">Confirmer</Button>
      <Button size="sm" variant="outline" :disabled="busy" :data-test="`${testPrefix}-reject-${id}`" @click="asking = 'reject'">Refuser</Button>
    </template>
    <Button v-else-if="member.status === 'INVITED'" size="sm" variant="outline" :disabled="busy" :data-test="`${testPrefix}-cancel-${id}`" @click="asking = 'cancel'">Annuler</Button>
    <template v-else-if="member.status === 'ACCEPTED'">
      <Button v-if="showActivity" size="sm" variant="ghost" :data-test="`${testPrefix}-activity-${id}`" @click="emit('activity', member)">Activité</Button>
      <Button size="sm" variant="outline" :disabled="busy" :data-test="`${testPrefix}-remove-${id}`" @click="asking = 'remove'">Retirer</Button>
    </template>
    <select
      v-if="canChangeStore"
      class="h-8 rounded-input border border-border-strong bg-surface px-2 text-xs text-text"
      aria-label="Changer de magasin"
      :disabled="busy"
      :data-test="`${testPrefix}-change-${id}`"
      @change="onChangeStore"
    >
      <option value="">Changer de magasin</option>
      <option v-for="s in otherStores" :key="s.id" :value="s.id">{{ s.name }}</option>
    </select>

    <ConfirmDialog
      v-if="copy"
      :title="copy.title"
      :confirm-label="copy.confirmLabel"
      :cancel-label="copy.cancelLabel"
      danger
      @confirm="onConfirm"
      @cancel="asking = null"
    >
      <p v-for="line in copy.lines" :key="line">{{ line }}</p>
    </ConfirmDialog>
  </div>
</template>
