<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from 'vue'
import OtpInput from './OtpInput.vue'
import { useFirebaseAuth } from '@/features/auth/composables/useFirebaseAuth'
import { friendlyAuthError } from '@/features/auth/lib/friendlyAuthError'
import { useGuichetStore } from '@/stores/guichet'

const props = withDefaults(defineProps<{
  phone?: string
  email?: string
  mode?: 'phone' | 'email'
}>(), {
  mode: 'phone',
  phone: '',
  email: '',
})
const emit = defineEmits<{ resend: [] }>()

const { confirmOtp, confirmEmailOtp } = useFirebaseAuth()

const otpInput = ref<InstanceType<typeof OtpInput> | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const countdown = ref(60)
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  timer = setInterval(() => {
    if (countdown.value > 0) countdown.value--
    else if (timer) { clearInterval(timer); timer = null }
  }, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const contact = computed(() => props.mode === 'email' ? props.email : props.phone)
const channelLabel = computed(() => props.mode === 'email' ? 'email' : 'SMS')

/** Compte non PRO connecté mais dont l'accès au guichet n'a pas pu être lu (réseau, 5xx) : on propose de réessayer. */
const retryAccess = ref(false)
const checking = ref(false)

/** Suite de la connexion : PRO vers le cockpit ; magasinier vers le guichet ; sinon la page de vente. */
async function finishLogin(isProAccount: boolean) {
  if (isProAccount) {
    await navigateTo('/cockpit')
    return
  }
  // Un magasinier d'une société n'a pas d'abonnement : son espace est le guichet, jamais la page de vente.
  const guichet = useGuichetStore()
  await guichet.load()
  if (!guichet.loaded) {
    // Réponse inconnue (réseau, 5xx) : ne pas conclure « pas magasinier » et envoyer un magasinier sur /upgrade.
    retryAccess.value = true
    return
  }
  retryAccess.value = false
  await navigateTo(guichet.hasStorekeeperAccess ? '/guichet' : '/upgrade')
}

async function retry() {
  if (checking.value) return
  checking.value = true
  try {
    await finishLogin(false)
  } finally {
    checking.value = false
  }
}

async function submit(code: string) {
  if (loading.value) return
  error.value = null
  loading.value = true
  try {
    const user = props.mode === 'email'
      ? await confirmEmailOtp(props.email, code)
      : await confirmOtp(code)
    await finishLogin(user.isProAccount)
  }
  catch (e) {
    error.value = friendlyAuthError(e, props.mode === 'email' ? 'confirm-email-otp' : 'confirm-phone-otp')
  }
  finally {
    loading.value = false
    if (error.value) otpInput.value?.reset()
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-muted">
      Code {{ channelLabel }} envoyé à
      <span class="font-semibold text-text">{{ contact }}</span>
    </p>

    <OtpInput ref="otpInput" :disabled="loading" @complete="submit" />

    <p v-if="error" class="text-xs text-danger" aria-live="polite">{{ error }}</p>

    <div v-if="retryAccess" class="space-y-2" role="alert" data-test="access-retry">
      <p class="text-xs text-danger">Impossible de vérifier votre accès pour le moment.</p>
      <button
        type="button"
        data-test="access-retry-btn"
        :disabled="checking"
        class="h-9 rounded-btn border border-border-strong px-3 text-sm text-text hover:bg-surface-el transition-colors disabled:opacity-50"
        @click="retry"
      >
        Réessayer
      </button>
    </div>

    <p class="text-xs text-subtle text-center">
      <span v-if="countdown > 0">Renvoyer le code dans {{ countdown }}s</span>
      <button
        v-else
        type="button"
        data-test="resend-btn"
        class="text-primary hover:underline"
        @click="emit('resend')"
      >
        Renvoyer le code
      </button>
    </p>
  </div>
</template>
