<!-- app/features/external-parcels/components/NewExternalParcelPanel.vue -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { extractProblem } from '@/lib/apiError'
import { ImagePlus, Loader2, X } from 'lucide-vue-next'
import { Field, Input } from '@/components/ui/input'
import PhoneField from '@/features/external-parcels/components/PhoneField.vue'
import { useDialogFocus } from '@/features/external-parcels/composables/useDialogFocus'
import { externalParcelsService, problemCode, problemExtension } from '@/features/external-parcels/services/externalParcelsService'
import { configService, type ContentCategory } from '@/features/trajets/services/configService'
import { toE164 } from '@/features/external-parcels/lib/phone'
import { formatNumber } from '@/features/external-parcels/lib/labels'
import {
  MAX_CATEGORY_LENGTH,
  MAX_NAME_LENGTH,
  parseWeightKg,
} from '@/features/external-parcels/lib/validation'
import { PhotoError, checkPhotoChoice, preparePhoto, uploadErrorMessage } from '@/features/external-parcels/lib/photo'
import { DEFAULT_COUNTRY, countryForCode, type Country } from '@/features/auth/data/countries'
import type { ExternalParcel } from '@/features/external-parcels/types'

const props = defineProps<{
  tripId: string
  /** Pays de départ et d'arrivée du trajet : indicatifs par défaut de l'expéditeur et du destinataire. */
  senderCountryCode?: string | null
  recipientCountryCode?: string | null
}>()
const emit = defineEmits<{
  close: []
  created: [parcel: ExternalParcel]
}>()

const svc = externalParcelsService()

const form = reactive({
  weight: '',
  category: '',
  senderName: '',
  senderPhone: '',
  senderCountry: (countryForCode(props.senderCountryCode ?? '') ?? DEFAULT_COUNTRY) as Country,
  recipientName: '',
  recipientPhone: '',
  recipientCountry: (countryForCode(props.recipientCountryCode ?? '') ?? DEFAULT_COUNTRY) as Country,
})

type FieldKey = 'weight' | 'category' | 'sender-name' | 'sender-phone' | 'recipient-name' | 'recipient-phone'
const errors = reactive<Partial<Record<FieldKey, string>>>({})
const formError = ref<string | null>(null)
const submitting = ref(false)

// Photo : envoyée dès qu'elle est choisie ; seule la clé repart avec le formulaire.
const photoKey = ref<string | null>(null)
const photoName = ref<string | null>(null)
const photoPreview = ref<string | null>(null)
const photoError = ref<string | null>(null)
const pendingUploads = ref(0)
/** Vrai tant qu'un envoi est en cours : le dernier fini lève l'indicateur. */
const uploading = computed(() => pendingUploads.value > 0)
/** Numéro du dernier fichier choisi : la réponse d'un envoi périmé est ignorée. */
let uploadToken = 0
const dragging = ref(false)

// Natures : liste du portail ; saisie libre si elle ne charge pas.
const categories = ref<ContentCategory[]>([])
const categoriesFailed = ref(false)

onMounted(async () => {
  try {
    categories.value = await configService().fetchContentCategories()
  } catch {
    categoriesFailed.value = true
  }
})

function revokePreview() {
  if (photoPreview.value && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(photoPreview.value)
  photoPreview.value = null
}
onBeforeUnmount(revokePreview)

async function handleFile(file: File | undefined) {
  if (!file) return
  const token = ++uploadToken
  photoError.value = checkPhotoChoice(file)
  // Nouveau choix : l'ancienne photo et son aperçu ne valent plus.
  revokePreview()
  photoKey.value = null
  photoName.value = null
  if (photoError.value) return
  pendingUploads.value++
  try {
    const ready = await preparePhoto(file)
    if (token !== uploadToken) return
    const key = await svc.uploadPhoto(props.tripId, ready)
    if (token !== uploadToken) return
    photoKey.value = key
    photoName.value = file.name
    if (typeof URL.createObjectURL === 'function') photoPreview.value = URL.createObjectURL(ready)
  } catch (e) {
    if (token !== uploadToken) return
    photoError.value = e instanceof PhotoError ? e.userMessage : uploadErrorMessage(e)
  } finally {
    pendingUploads.value--
  }
}

function onPhotoChange(event: Event) {
  const input = event.target as HTMLInputElement
  void handleFile(input.files?.[0])
  // Permet de rechoisir le même fichier après une erreur.
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragging.value = false
  void handleFile(event.dataTransfer?.files?.[0])
}

function clearErrors() {
  for (const k of Object.keys(errors)) delete errors[k as FieldKey]
  formError.value = null
}

/** Remplit `errors` ; rend le corps à envoyer, ou null si un champ est à corriger. */
function validate() {
  clearErrors()
  if (!photoKey.value && !photoError.value) photoError.value = 'Ajoutez une photo du colis.'
  const weight = parseWeightKg(form.weight)
  if (weight === null) errors.weight = 'Indiquez un poids entre 0,1 et 9 999,99 kg.'
  const category = String(form.category ?? '').trim()
  if (!category) errors.category = 'Indiquez la nature du colis.'
  else if (category.length > MAX_CATEGORY_LENGTH) errors.category = `Maximum ${MAX_CATEGORY_LENGTH} caractères.`
  const senderName = form.senderName.trim()
  if (!senderName) errors['sender-name'] = "Indiquez le nom de l'expéditeur."
  else if (senderName.length > MAX_NAME_LENGTH) errors['sender-name'] = `Maximum ${MAX_NAME_LENGTH} caractères.`
  const recipientName = form.recipientName.trim()
  if (!recipientName) errors['recipient-name'] = 'Indiquez le nom du destinataire.'
  else if (recipientName.length > MAX_NAME_LENGTH) errors['recipient-name'] = `Maximum ${MAX_NAME_LENGTH} caractères.`
  const senderPhone = toE164(form.senderCountry.dial, form.senderPhone)
  if (!form.senderPhone.trim()) errors['sender-phone'] = "Indiquez le téléphone de l'expéditeur."
  else if (!senderPhone) errors['sender-phone'] = 'Numéro invalide.'
  const recipientPhone = toE164(form.recipientCountry.dial, form.recipientPhone)
  if (!form.recipientPhone.trim()) errors['recipient-phone'] = 'Indiquez le téléphone du destinataire.'
  else if (!recipientPhone) errors['recipient-phone'] = 'Numéro invalide.'

  if (Object.keys(errors).length > 0 || !photoKey.value || weight === null || !senderPhone || !recipientPhone) return null
  return {
    photoKey: photoKey.value,
    weightKg: weight,
    contentCategory: category,
    senderName,
    senderPhone,
    recipientName,
    recipientPhone,
  }
}

async function submit() {
  // Posé avant tout await : un double clic ne passe qu'une fois.
  if (submitting.value || uploading.value) return
  const draft = validate()
  if (!draft) return
  submitting.value = true
  try {
    const parcel = await svc.create(props.tripId, draft)
    emit('created', parcel)
  } catch (e) {
    applyServerError(e)
  } finally {
    submitting.value = false
  }
}

function applyServerError(e: unknown) {
  switch (problemCode(e)) {
    case 'weight-exceeds-capacity': {
      const left = Number(problemExtension(e, 'remainingKg'))
      errors.weight = Number.isFinite(left) && problemExtension(e, 'remainingKg') != null
        ? `Il reste ${formatNumber(left)} kg sur ce trajet`
        : 'Ce poids dépasse la place restante sur ce trajet'
      break
    }
    case 'invalid-phone':
      errors['sender-phone'] = 'Numéro invalide.'
      errors['recipient-phone'] = 'Numéro invalide.'
      break
    case 'invalid-content-category':
      errors.category = 'Cette nature de colis n’est pas acceptée.'
      break
    case 'invalid-photo-key':
      photoKey.value = null
      photoError.value = 'La photo doit être envoyée à nouveau.'
      break
    case 'external-parcel-trip-not-eligible':
      formError.value = 'Ce trajet ne peut pas recevoir de colis hors Yadony.'
      break
    case 'external-parcel-trip-limit':
      // Le plafond est celui du back : son message le chiffre.
      formError.value = extractProblem(e).detail || 'Ce trajet a atteint la limite de colis hors Yadony.'
      break
    default:
      formError.value = "Impossible d'enregistrer le colis. Réessayez."
  }
}

const canSubmit = computed(() => !submitting.value && !uploading.value)

const panel = ref<HTMLElement | null>(null)

/** Fond, X, Échap : sans effet pendant l'enregistrement, pour ne pas perdre la réponse du back. */
function requestClose() {
  if (!submitting.value) emit('close')
}
useDialogFocus(panel, requestClose)
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex justify-end" data-test="ext-panel">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" data-test="ext-panel-backdrop" @click="requestClose" />
      <aside
        ref="panel"
        tabindex="-1"
        class="relative flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ext-panel-title"
      >
        <div class="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="ext-panel-title" class="font-display text-lg font-semibold text-text">Nouveau colis hors Yadony</h2>
          <button
            type="button"
            data-test="ext-panel-close"
            class="rounded-btn p-1 text-text-muted hover:bg-surface-el hover:text-text transition-colors"
            aria-label="Fermer"
            :disabled="submitting"
            @click="requestClose"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <form class="flex min-h-0 flex-1 flex-col" data-test="ext-form" novalidate @submit.prevent="submit">
          <div class="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <!-- Photo -->
            <div class="space-y-1.5">
              <p class="text-sm font-medium text-text">Photo du colis<span class="text-danger"> *</span></p>
              <label
                data-test="ext-photo-zone"
                :class="[
                  'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-el border border-dashed px-4 py-6 text-center transition-colors',
                  dragging ? 'border-primary bg-primary/5' : 'border-border-strong hover:border-primary/50',
                ]"
                @dragover.prevent="dragging = true"
                @dragleave="dragging = false"
                @drop.prevent="onDrop"
              >
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  class="sr-only"
                  data-test="ext-photo-input"
                  @change="onPhotoChange"
                >
                <img v-if="photoPreview" :src="photoPreview" alt="Aperçu du colis" class="h-24 w-24 rounded-el object-cover">
                <Loader2 v-else-if="uploading" class="h-6 w-6 animate-spin text-primary" />
                <ImagePlus v-else class="h-6 w-6 text-text-subtle" />
                <span v-if="uploading" class="text-sm text-text-muted" data-test="ext-photo-uploading">Envoi de la photo…</span>
                <span v-else-if="photoKey" class="text-sm text-text" data-test="ext-photo-ready">{{ photoName }}</span>
                <span v-else class="text-sm text-text-muted">Déposer une photo</span>
                <span class="text-xs text-text-subtle">JPEG, PNG ou WebP, réduite automatiquement avant l'envoi</span>
              </label>
              <p v-if="photoError" class="text-xs text-danger" data-test="ext-photo-error">{{ photoError }}</p>
            </div>

            <Field label="Poids (kg)" :error="errors.weight" required data-test="ext-field-weight">
              <template #default="{ id, invalid, describedBy }">
                <Input
                  :id="id"
                  v-model="form.weight"
                  inputmode="decimal"
                  placeholder="12,5"
                  :invalid="invalid"
                  :aria-describedby="describedBy"
                  data-test="ext-weight"
                />
              </template>
            </Field>

            <Field label="Nature du colis" :error="errors.category" required data-test="ext-field-category">
              <template #default="{ id, invalid, describedBy }">
                <Input
                  v-if="categoriesFailed"
                  :id="id"
                  v-model="form.category"
                  placeholder="Vêtements"
                  :invalid="invalid"
                  :aria-describedby="describedBy"
                  data-test="ext-category"
                />
                <select
                  v-else
                  :id="id"
                  v-model="form.category"
                  :aria-invalid="invalid || undefined"
                  :aria-describedby="describedBy"
                  data-test="ext-category"
                  :class="[
                    'flex h-10 w-full rounded-input border bg-surface px-3 text-sm text-text focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25',
                    invalid ? 'border-danger' : 'border-border-strong',
                  ]"
                >
                  <option value="">Choisir</option>
                  <option v-for="c in categories" :key="c.code" :value="c.label">{{ c.label }}</option>
                </select>
              </template>
            </Field>

            <fieldset class="space-y-3">
              <legend class="text-2xs font-semibold uppercase tracking-[0.12em] text-text-subtle">Expéditeur</legend>
              <Field label="Nom" :error="errors['sender-name']" required data-test="ext-field-sender-name">
                <template #default="{ id, invalid, describedBy }">
                  <Input
                    :id="id"
                    v-model="form.senderName"
                    autocomplete="off"
                    :invalid="invalid"
                    :aria-describedby="describedBy"
                    data-test="ext-sender-name"
                  />
                </template>
              </Field>
              <PhoneField
                v-model="form.senderPhone"
                v-model:country="form.senderCountry"
                name="sender-phone"
                label="Téléphone"
                :error="errors['sender-phone']"
              />
            </fieldset>

            <fieldset class="space-y-3">
              <legend class="text-2xs font-semibold uppercase tracking-[0.12em] text-text-subtle">Destinataire</legend>
              <Field label="Nom" :error="errors['recipient-name']" required data-test="ext-field-recipient-name">
                <template #default="{ id, invalid, describedBy }">
                  <Input
                    :id="id"
                    v-model="form.recipientName"
                    autocomplete="off"
                    :invalid="invalid"
                    :aria-describedby="describedBy"
                    data-test="ext-recipient-name"
                  />
                </template>
              </Field>
              <PhoneField
                v-model="form.recipientPhone"
                v-model:country="form.recipientCountry"
                name="recipient-phone"
                label="Téléphone"
                :error="errors['recipient-phone']"
              />
            </fieldset>
          </div>

          <div class="space-y-2 border-t border-border px-5 py-4">
            <p v-if="formError" class="text-sm text-danger" data-test="ext-form-error">{{ formError }}</p>
            <button
              type="submit"
              data-test="ext-submit"
              class="flex h-11 w-full items-center justify-center gap-2 rounded-btn bg-primary text-sm font-medium text-on-primary shadow-btn transition-colors hover:bg-primary-hover disabled:opacity-50 whitespace-nowrap"
              :disabled="!canSubmit"
            >
              <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
              Enregistrer le colis
            </button>
            <p class="text-center text-xs text-text-subtle">
              Ensuite : WhatsApp, SMS depuis votre téléphone, ou copier le lien.
            </p>
          </div>
        </form>
      </aside>
    </div>
  </Teleport>
</template>
