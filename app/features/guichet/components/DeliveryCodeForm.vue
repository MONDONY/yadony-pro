<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { guichetService } from '@/features/guichet/services/guichetService'
import { extractProblem, TECHNICAL_ERROR_PATTERN } from '@/lib/apiError'
import { problemExtension } from '@/features/external-parcels/services/externalParcelsService'
import type { ScanContext } from '@/features/guichet/types'

const props = defineProps<{ bidId: string; ctx?: ScanContext }>()
const emit = defineEmits<{ delivered: []; locked: [] }>()

/** Essais permis par le back avant de bloquer le code. */
const MAX_ATTEMPTS = 3
/** Codes de refus après lesquels saisir un code ne sert plus à rien (le back a bloqué ou effacé le code). */
const LOCKING_CODES = new Set(['code-blocked', 'too-many-attempts', 'code-expired', 'code-not-generated'])

const svc = guichetService()
const uid = useId()
const inputId = `delivery-code-${uid}`
const messageId = `delivery-code-msg-${uid}`
const code = ref('')
const submitting = ref(false)
const failures = ref(0)
const locked = ref(false)
const message = ref<string | null>(null)

const valid = computed(() => /^\d{6}$/.test(code.value))
const disabled = computed(() => locked.value || submitting.value)

function messageOf(e: unknown): string {
  const { detail } = extractProblem(e)
  return detail && !TECHNICAL_ERROR_PATTERN.test(detail) ? detail : 'Impossible de confirmer la livraison. Réessayez.'
}

async function submit() {
  // Posé avant tout await : un double clic ne passe qu'une fois.
  if (disabled.value) return
  if (!valid.value) {
    message.value = 'Le code de retrait a 6 chiffres.'
    return
  }
  submitting.value = true
  message.value = null
  try {
    await svc.deliverWithCode(props.bidId, code.value, props.ctx)
    emit('delivered')
  } catch (e) {
    const { code: problem } = extractProblem(e)
    message.value = messageOf(e)
    code.value = ''
    // Seul un code faux consomme un essai : une panne réseau ou un 5xx n'en consomme aucun. Le back dit combien
    // il en reste (`remainingAttempts`) ; sans cette valeur, on compte les refus.
    if (problem === 'code-incorrect') {
      const remaining = Number(problemExtension(e, 'remainingAttempts'))
      failures.value = Number.isFinite(remaining) && problemExtension(e, 'remainingAttempts') != null
        ? MAX_ATTEMPTS - remaining
        : failures.value + 1
    }
    if ((problem && LOCKING_CODES.has(problem)) || failures.value >= MAX_ATTEMPTS) {
      locked.value = true
      emit('locked')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form class="space-y-2" data-test="code-form" novalidate @submit.prevent="submit">
    <label class="block text-sm font-medium text-text" :for="inputId">Code de retrait du destinataire</label>
    <div class="flex gap-2">
      <input
        :id="inputId"
        v-model="code"
        type="text"
        inputmode="numeric"
        maxlength="6"
        autocomplete="one-time-code"
        data-test="code-input"
        :disabled="disabled"
        :aria-invalid="message ? 'true' : undefined"
        :aria-describedby="messageId"
        class="h-10 w-40 rounded-input border border-border-strong bg-surface px-3 font-mono text-base tracking-widest text-text focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 disabled:opacity-50"
      >
      <button
        type="submit"
        data-test="code-submit"
        :disabled="disabled"
        class="flex h-10 items-center justify-center gap-2 rounded-btn bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50 transition-colors whitespace-nowrap"
      >
        <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
        Confirmer
      </button>
    </div>
    <p
      :id="messageId"
      :class="['text-sm', locked ? 'font-medium text-danger' : 'text-danger']"
      role="alert"
      data-test="code-message"
    >
      <template v-if="message">{{ message }}</template>
    </p>
  </form>
</template>
