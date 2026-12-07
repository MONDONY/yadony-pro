<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Plus, X } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input, Field } from '@/components/ui/input'
import GooglePlacesInput from '@/features/trajets/components/GooglePlacesInput.vue'
import OpeningHoursEditor from '@/features/societe/components/OpeningHoursEditor.vue'
import StorePreview from '@/features/societe/components/StorePreview.vue'
import {
  defaultHoursDraft,
  toDraft,
  toOpeningHours,
  validateOpeningHours,
  type HoursDraft,
} from '@/features/societe/lib/openingHours'
import { allCountries, allTimezones, countryName, resolvePlace, splitComplement, timezoneForCountry } from '@/features/societe/lib/places'
import type { SelectedPlace } from '@/features/trajets/types/index'
import type { Store, StoreInput } from '@/features/societe/types/index'

const props = withDefaults(defineProps<{
  /** `create` : trois étapes (lieu, horaires, équipe) ; `edit` : une page, champs préremplis depuis `store`. */
  mode?: 'create' | 'edit'
  store?: Store | null
  isSaving?: boolean
  /** Erreur générale du back (affichée au-dessus des boutons). */
  error?: string | null
  /** Refus du back rattachés à un champ : name, place, city, country, phone, timezone, hours. */
  fieldErrors?: Record<string, string>
}>(), { mode: 'create', store: null, isSaving: false, error: null, fieldErrors: () => ({}) })

const emit = defineEmits<{ submit: [input: StoreInput, usernames: string[]] }>()

const E164 = /^\+[1-9]\d{6,14}$/
const STEPS = ['Le lieu', 'Horaires', 'Équipe'] as const
const FIELD_STEP: Record<string, number> = {
  name: 1, place: 1, city: 1, country: 1, phone: 2, timezone: 2, hours: 2,
}

// Le complément d'adresse est enregistré entre parenthèses à la fin du libellé : on le sépare à la relecture
// pour ne pas l'ajouter une seconde fois à l'enregistrement.
const stored = props.store ? splitComplement(props.store.addressLabel) : null
const initialPlace = (): SelectedPlace | null =>
  props.store && stored
    ? { placeId: '', label: stored.label, lat: props.store.lat, lng: props.store.lng }
    : null

const form = reactive({
  name: props.store?.name ?? '',
  place: initialPlace(),
  complement: stored?.complement ?? '',
  city: props.store?.city ?? '',
  country: props.store?.country ?? '',
  phone: props.store?.phoneE164 ?? '',
  timezone: props.store?.timezone ?? '',
  hours: (props.store ? toDraft(props.store.openingHours) : defaultHoursDraft()) as HoursDraft,
})
const usernames = ref<string[]>([])
const usernameDraft = ref('')
const step = ref(1)
const showErrors = ref(false)

const isEdit = computed(() => props.mode === 'edit')
const showStep = (n: number) => isEdit.value || step.value === n

function onPlace(place: SelectedPlace | null) {
  form.place = place
  if (!place) return
  // Rien n'est gardé du choix précédent : pays inconnu = pays et fuseau vides, à renseigner à la main.
  const resolved = resolvePlace(place)
  form.city = resolved.city
  form.country = resolved.country
  form.timezone = resolved.timezone
}

function onCountry(code: string) {
  form.country = code
  form.timezone = timezoneForCountry(code) ?? ''
}

const countries = allCountries()
const timezones = allTimezones()
// Un magasin existant dont le pays ou le fuseau n'est pas dans les listes reste affiché tel quel.
const knownCountry = computed(() => !form.country || countries.some(c => c.code === form.country))

const hoursErrors = computed(() => validateOpeningHours(form.hours))

const clientErrors = computed<Record<string, string>>(() => {
  const e: Record<string, string> = {}
  if (!form.name.trim()) e.name = 'Donnez un nom au magasin.'
  if (!form.place) e.place = 'Choisissez l’adresse dans la liste.'
  if (!form.city.trim()) e.city = 'Indiquez la ville.'
  if (!form.country) e.country = 'Choisissez le pays.'
  if (form.phone.trim() && !E164.test(form.phone.trim())) {
    e.phone = 'Utilisez le format international, par exemple +221771234567.'
  }
  if (!form.timezone) e.timezone = 'Choisissez le fuseau horaire.'
  if (Object.keys(hoursErrors.value).length) e.hours = 'Corrigez les horaires signalés ci-dessous.'
  return e
})

function errorFor(field: string): string | undefined {
  return (showErrors.value ? clientErrors.value[field] : undefined) ?? props.fieldErrors[field]
}

function stepHasErrors(n: number): boolean {
  return Object.keys(clientErrors.value).some(f => FIELD_STEP[f] === n)
}

// Un refus du back sur un champ d'une étape précédente ramène l'écran sur cette étape.
watch(() => props.fieldErrors, (errors) => {
  if (isEdit.value) return
  const steps = Object.keys(errors).map(f => FIELD_STEP[f]).filter((s): s is number => !!s)
  if (steps.length) step.value = Math.min(...steps)
})

function next() {
  showErrors.value = true
  if (stepHasErrors(step.value)) return
  showErrors.value = false
  step.value += 1
}

function back() {
  showErrors.value = false
  step.value = Math.max(1, step.value - 1)
}

function addUsername() {
  const name = usernameDraft.value.trim().replace(/^@/, '')
  if (name && !usernames.value.includes(name)) usernames.value = [...usernames.value, name]
  usernameDraft.value = ''
}

function removeUsername(name: string) {
  usernames.value = usernames.value.filter(u => u !== name)
}

function submit() {
  showErrors.value = true
  if (Object.keys(clientErrors.value).length) {
    // Revient sur la première étape qui contient une faute.
    if (!isEdit.value) step.value = stepHasErrors(1) ? 1 : 2
    return
  }
  const place = form.place!
  const complement = form.complement.trim()
  const addressLabel = (complement ? `${place.label} (${complement})` : place.label).slice(0, 500)
  emit('submit', {
    name: form.name.trim(),
    addressLabel,
    city: form.city.trim(),
    country: form.country,
    lat: place.lat,
    lng: place.lng,
    phoneE164: form.phone.trim() || null,
    timezone: form.timezone,
    openingHours: toOpeningHours(form.hours),
  }, isEdit.value ? [] : [...usernames.value])
}

function onFormSubmit() {
  if (isEdit.value || step.value === 3) submit()
  else next()
}

const selectClass =
  'flex h-10 w-full rounded-input border border-border-strong bg-surface px-3 text-sm text-text focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25'
</script>

<template>
  <form class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]" data-test="store-form" novalidate @submit.prevent="onFormSubmit">
    <div class="space-y-6">
      <ol v-if="!isEdit" class="flex flex-wrap items-center gap-2" data-test="store-steps">
        <li
          v-for="(label, i) in STEPS"
          :key="label"
          :class="[
            'rounded-full px-3 py-1 text-xs font-medium',
            step === i + 1 ? 'bg-primary text-on-primary' : 'bg-surface-el text-text-muted',
          ]"
          :aria-current="step === i + 1 ? 'step' : undefined"
        >
          {{ i + 1 }}. {{ label }}
        </li>
      </ol>

      <section v-if="showStep(1)" class="space-y-4" data-test="step-place">
        <h2 v-if="isEdit" class="font-display text-base font-semibold text-text">Le lieu</h2>
        <Field v-slot="{ id, invalid, describedBy }" label="Nom du magasin" required :error="errorFor('name')">
          <Input :id="id" v-model="form.name" :invalid="invalid" :aria-describedby="describedBy" maxlength="80" data-test="store-name" />
        </Field>
        <GooglePlacesInput
          :model-value="form.place"
          label="Adresse"
          placeholder="Rechercher l’adresse du magasin…"
          :error="errorFor('place')"
          @update:model-value="onPlace"
        />
        <Field v-slot="{ id, invalid, describedBy }" label="Complément d’adresse" hint="Étage, porte, repère (facultatif).">
          <Input :id="id" v-model="form.complement" :invalid="invalid" :aria-describedby="describedBy" data-test="store-complement" />
        </Field>
        <div class="grid gap-4 sm:grid-cols-2">
          <Field v-slot="{ id, invalid, describedBy }" label="Ville" required :error="errorFor('city')">
            <Input :id="id" v-model="form.city" :invalid="invalid" :aria-describedby="describedBy" maxlength="120" data-test="store-city" />
          </Field>
          <Field v-slot="{ id, describedBy }" label="Pays" required :error="errorFor('country')">
            <select :id="id" :value="form.country" :class="selectClass" :aria-describedby="describedBy" data-test="store-country" @change="onCountry(($event.target as HTMLSelectElement).value)">
              <option value="">Choisir…</option>
              <option v-if="!knownCountry" :value="form.country">{{ countryName(form.country) }}</option>
              <option v-for="c in countries" :key="c.code" :value="c.code">{{ c.name }}</option>
            </select>
          </Field>
        </div>
      </section>

      <section v-if="showStep(2)" class="space-y-4" data-test="step-hours">
        <h2 v-if="isEdit" class="font-display text-base font-semibold text-text">Horaires</h2>
        <div class="space-y-2">
          <p class="text-sm font-medium text-text">Horaires d’ouverture</p>
          <OpeningHoursEditor v-model="form.hours" :errors="showErrors || fieldErrors.hours ? hoursErrors : {}" />
          <p v-if="fieldErrors.hours" class="text-xs text-danger" data-test="hours-server-error">{{ fieldErrors.hours }}</p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <Field v-slot="{ id, invalid, describedBy }" label="Téléphone du magasin" hint="Format international (facultatif)." :error="errorFor('phone')">
            <Input :id="id" v-model="form.phone" type="tel" placeholder="+221771234567" :invalid="invalid" :aria-describedby="describedBy" data-test="store-phone" />
          </Field>
          <Field v-slot="{ id, describedBy }" label="Fuseau horaire" required :error="errorFor('timezone')">
            <select :id="id" v-model="form.timezone" :class="selectClass" :aria-describedby="describedBy" data-test="store-timezone">
              <option value="">Choisir…</option>
              <option v-if="form.timezone && !timezones.includes(form.timezone)" :value="form.timezone">{{ form.timezone }}</option>
              <option v-for="tz in timezones" :key="tz" :value="tz">{{ tz }}</option>
            </select>
          </Field>
        </div>
      </section>

      <section v-if="!isEdit && step === 3" class="space-y-4" data-test="step-team">
        <div>
          <h2 class="font-display text-base font-semibold text-text">Magasiniers du magasin</h2>
          <p class="text-sm text-text-muted">
            Facultatif. Invitez par pseudo Yadony les personnes qui recevront et remettront les colis ici.
            Vous pourrez aussi les inviter plus tard, par pseudo ou par lien WhatsApp.
          </p>
        </div>
        <div class="flex items-end gap-2">
          <Field v-slot="{ id }" label="Pseudo Yadony" class="flex-1">
            <Input :id="id" v-model="usernameDraft" placeholder="pseudo" data-test="team-username" @keydown.enter.prevent="addUsername" />
          </Field>
          <Button type="button" variant="outline" data-test="team-add" @click="addUsername">
            <Plus class="h-4 w-4" /> Ajouter
          </Button>
        </div>
        <ul v-if="usernames.length" class="flex flex-wrap gap-2" data-test="team-list">
          <li v-for="u in usernames" :key="u" class="inline-flex items-center gap-1 rounded-full bg-surface-el px-3 py-1 text-sm text-text">
            @{{ u }}
            <button type="button" class="text-text-muted hover:text-text" :aria-label="`Retirer ${u}`" @click="removeUsername(u)">
              <X class="h-3.5 w-3.5" />
            </button>
          </li>
        </ul>
      </section>

      <p v-if="error" class="text-sm text-danger" role="alert" data-test="store-error">{{ error }}</p>

      <div class="flex flex-wrap gap-3">
        <template v-if="isEdit">
          <Button type="submit" :disabled="isSaving" data-test="store-save">
            {{ isSaving ? 'Enregistrement…' : 'Enregistrer' }}
          </Button>
        </template>
        <template v-else>
          <Button v-if="step > 1" type="button" variant="outline" :disabled="isSaving" data-test="store-back" @click="back">Retour</Button>
          <Button v-if="step < 3" type="submit" data-test="store-next">Continuer</Button>
          <Button v-else type="submit" :disabled="isSaving" data-test="store-create">
            {{ isSaving ? 'Création…' : 'Créer le magasin' }}
          </Button>
        </template>
      </div>
    </div>

    <StorePreview
      :name="form.name"
      :address-label="form.place?.label ?? ''"
      :city="form.city"
      :phone="form.phone.trim() || null"
      :timezone="form.timezone"
      :hours="toOpeningHours(form.hours)"
    />
  </form>
</template>
