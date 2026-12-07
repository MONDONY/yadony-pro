<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input, Field } from '@/components/ui/input'
import TabsBar from '@/features/societe/components/TabsBar.vue'
import InviteLinkShare from '@/features/societe/components/InviteLinkShare.vue'
import { ROLE_LABEL } from '@/features/societe/lib/members'
import { useInviteMember } from '@/features/societe/composables/useInviteMember'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'
import { useInviteLink } from '@/features/societe/composables/useInviteLink'
import type { MemberRole, Store } from '@/features/societe/types/index'

const props = withDefaults(defineProps<{
  stores: Store[]
  initialRole?: MemberRole
  initialStoreId?: string | null
}>(), { initialRole: 'TRAVELER', initialStoreId: null })

const emit = defineEmits<{ close: []; changed: [] }>()

const ROLES: { key: MemberRole; label: string; note: string }[] = [
  { key: 'TRAVELER', label: 'Voyageur', note: 'Porte des colis sur vos trajets.' },
  { key: 'STOREKEEPER', label: 'Magasinier', note: 'Reçoit et remet les colis dans un magasin.' },
]

const role = ref<MemberRole>(props.initialRole)
const storeId = ref<string>(props.initialStoreId ?? '')
const mode = ref<'username' | 'link'>('username')
const username = ref('')
const storeError = ref<string | null>(null)
const sentTo = ref<string | null>(null)

const { isSending, error: inviteError, invite } = useInviteMember()
const { created, isCreating, error: linkError, copied, create, copy } = useInviteLink()

/** Pour qui le lien affiché a été créé : le rôle et le magasin choisis ensuite ne le changent pas. */
const linkFor = ref<{ role: MemberRole; storeName: string | null } | null>(null)

const dialog = ref<HTMLElement | null>(null)
const titleId = useId()
const modeTabs = [
  { key: 'username', label: 'Par pseudo' },
  { key: 'link', label: 'Par lien WhatsApp' },
]

/** Un lien créé ne se relit plus : ni le fond ni Échap ne ferment la modale, seule la croix. */
function requestClose() {
  if (!created.value) emit('close')
}
useDialogFocus(dialog, requestClose)

const needsStore = computed(() => role.value === 'STOREKEEPER')
const storeName = computed(() => props.stores.find(s => s.id === storeId.value)?.name ?? null)

// Changer de rôle ou de magasin efface les messages, pas le lien déjà créé (voir « Créer un autre lien »).
watch([role, storeId], () => {
  storeError.value = null
  inviteError.value = null
  sentTo.value = null
})
watch(role, (r) => { if (r === 'TRAVELER') storeId.value = '' })

/** Un magasinier ne va pas sans magasin : refusé avant l'appel. */
function checkStore(): boolean {
  if (needsStore.value && !storeId.value) {
    storeError.value = 'Choisissez le magasin de ce magasinier.'
    return false
  }
  storeError.value = null
  return true
}

async function onInvite() {
  sentTo.value = null
  const pseudo = username.value.trim().replace(/^@/, '')
  if (!pseudo) {
    inviteError.value = 'Saisissez le pseudo Yadony de la personne.'
    return
  }
  if (!checkStore()) return
  const ok = await invite({ username: pseudo, role: role.value, storeId: needsStore.value ? storeId.value : null })
  if (ok) {
    sentTo.value = pseudo
    username.value = ''
    emit('changed')
  }
}

async function onCreateLink() {
  if (!checkStore()) return
  const forRole = role.value
  const forStore = needsStore.value ? storeName.value : null
  if (await create(role.value, needsStore.value ? storeId.value : null)) {
    linkFor.value = { role: forRole, storeName: forStore }
    emit('changed')
  }
}

const selectClass =
  'flex h-10 w-full rounded-input border border-border-strong bg-surface px-3 text-sm text-text focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25'
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4"
    role="dialog"
    aria-modal="true"
    :aria-labelledby="titleId"
    data-test="invite-dialog"
    @click.self="requestClose"
  >
    <div ref="dialog" tabindex="-1" class="my-auto w-full max-w-lg space-y-5 rounded-card border border-border bg-surface p-6 shadow-pop focus:outline-none">
      <div class="flex items-start justify-between gap-3">
        <h2 :id="titleId" class="font-display text-lg font-semibold text-text">Inviter une personne</h2>
        <button type="button" class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text" aria-label="Fermer" data-test="invite-close" @click="emit('close')">
          <X class="h-5 w-5" />
        </button>
      </div>

      <fieldset class="grid gap-2 sm:grid-cols-2">
        <legend class="sr-only">Rôle</legend>
        <label
          v-for="r in ROLES"
          :key="r.key"
          :class="['cursor-pointer rounded-el border p-3 text-sm focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 focus-within:ring-offset-surface', role === r.key ? 'border-primary bg-primary/5' : 'border-border']"
        >
          <input v-model="role" type="radio" name="invite-role" class="sr-only" :value="r.key" :data-test="`role-${r.key}`" />
          <span class="block font-medium text-text">{{ r.label }}</span>
          <span class="block text-xs text-text-muted">{{ r.note }}</span>
        </label>
      </fieldset>

      <div v-if="needsStore" class="space-y-1.5" data-test="invite-store">
        <Field v-slot="{ id, describedBy }" label="Magasin" required :error="storeError ?? undefined">
          <select :id="id" v-model="storeId" :class="selectClass" :aria-describedby="describedBy" data-test="invite-store-select">
            <option value="">Choisir un magasin…</option>
            <option v-for="s in stores" :key="s.id" :value="s.id">{{ s.name }} ({{ s.city }})</option>
          </select>
        </Field>
        <p v-if="stores.length === 0" class="text-xs text-text-muted" data-test="invite-no-store">
          Vous n’avez pas encore de magasin.
          <NuxtLink to="/societe/magasins/nouveau" class="text-primary underline">Créer un magasin</NuxtLink>
        </p>
      </div>

      <TabsBar v-model="mode" :tabs="modeTabs" id-prefix="invite-mode" aria-label="Mode d’invitation" test-prefix="mode-" />

      <form v-if="mode === 'username'" id="invite-mode-panel" role="tabpanel" aria-labelledby="invite-mode-tab-username" class="space-y-3" data-test="invite-username-form" novalidate @submit.prevent="onInvite">
        <Field v-slot="{ id, invalid, describedBy }" label="Pseudo Yadony" :error="inviteError ?? undefined">
          <Input :id="id" v-model="username" placeholder="pseudo" :invalid="invalid" :aria-describedby="describedBy" autocomplete="off" data-test="invite-username" />
        </Field>
        <p v-if="sentTo" class="text-sm text-success" role="status" data-test="invite-sent">Invitation envoyée à @{{ sentTo }}.</p>
        <Button type="submit" class="w-full" :disabled="isSending" data-test="invite-send">
          {{ isSending ? 'Envoi…' : 'Envoyer l’invitation' }}
        </Button>
      </form>

      <div v-else id="invite-mode-panel" role="tabpanel" aria-labelledby="invite-mode-tab-link" class="space-y-3" data-test="invite-link-panel">
        <p class="text-sm text-text-muted">Créez un lien et envoyez-le vous-même par WhatsApp : Yadony n’envoie aucun SMS.</p>
        <p v-if="linkError" class="text-sm text-danger" role="alert" data-test="invite-link-error">{{ linkError }}</p>
        <div v-if="created && linkFor" class="space-y-2">
          <p class="text-sm font-medium text-text" data-test="invite-link-once">
            Copiez-le ou envoyez-le maintenant : il ne sera plus affiché ensuite.
          </p>
          <InviteLinkShare :link="created" :role="linkFor.role" :store-name="linkFor.storeName" :copied="copied" @copy="copy" />
          <p class="text-xs text-text-muted" data-test="invite-link-for">
            Lien pour : {{ ROLE_LABEL[linkFor.role] }}<template v-if="linkFor.storeName">, {{ linkFor.storeName }}</template>.
          </p>
        </div>
        <Button :variant="created ? 'outline' : 'default'" class="w-full" :disabled="isCreating" data-test="invite-create-link" @click="onCreateLink">
          {{ isCreating ? 'Création…' : created ? 'Créer un autre lien' : 'Créer le lien' }}
        </Button>
        <p v-if="!created" class="text-xs text-text-muted">Un lien ne sert qu’une fois et expire.</p>
      </div>
    </div>
  </div>
</template>
