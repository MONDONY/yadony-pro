<!-- app/features/abonnement/components/PricingCard.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { Sparkles } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { SUBSCRIPTION_PRICING, type BillingCycle, type TrialKind } from '@/features/abonnement/types/index'
import { trialDurationLabel } from '@/features/abonnement/lib/trialLabel'

const props = withDefaults(
  defineProps<{
    cycle: BillingCycle
    isLoading?: boolean
    featured?: boolean
    /** Durée de l'essai auquel CET utilisateur a droit, ou `null` s'il n'y a pas droit. */
    trialDays?: number | null
    /** Nature de l'essai : une société le voit en mois (« 3 mois »), les autres en jours. */
    trialKind?: TrialKind | null
  }>(),
  {
    isLoading: false,
    featured: false,
    trialDays: null,
    trialKind: null,
  },
)

const emit = defineEmits<{
  subscribe: [cycle: BillingCycle]
}>()

const trialDuration = computed(() => (props.trialDays ? trialDurationLabel(props.trialDays, props.trialKind) : ''))

const plan = computed(() => SUBSCRIPTION_PRICING[props.cycle])

const planTitle = computed(() => (props.cycle === 'YEARLY' ? 'Formule annuelle' : 'Formule mensuelle'))

const savingsLabel = computed(() => {
  if (props.cycle !== 'YEARLY') return null
  const { MONTHLY, YEARLY } = SUBSCRIPTION_PRICING
  const savings = MONTHLY.amount * 12 - YEARLY.amount
  const formattedSavings = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: YEARLY.currency,
  }).format(savings)
  // Le nombre de mois "offerts" est DÉRIVÉ du tarif mensuel, jamais écrit en
  // dur : 11,98 € d'économie représente 2,4 mois de tarif mensuel, pas 2 —
  // les deux chiffres de la phrase doivent rester cohérents entre eux.
  const monthsSaved = savings / MONTHLY.amount
  const formattedMonths = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(monthsSaved)
  return `Économisez ${formattedSavings} par an, soit l'équivalent de ${formattedMonths} mois offerts`
})

/**
 * Le libellé du bouton dit ce qui se passe au clic, et rien d'autre. Avec un essai, le
 * premier geste n'est pas un paiement : promettre « S'abonner » là où rien n'est prélevé
 * pendant sept jours est une imprécision que l'utilisateur découvre trop tard.
 */
const ctaLabel = computed(() => {
  if (props.isLoading) return 'Chargement…'
  return props.trialDays ? `Commencer l'essai de ${trialDuration.value}` : "S'abonner"
})

function handleSubscribe(): void {
  emit('subscribe', props.cycle)
}
</script>

<template>
  <div
    class="relative bg-surface border rounded-card p-5"
    :class="featured ? 'border-primary/40 shadow-pop' : 'border-border'"
    data-test="pricing-card"
  >
    <span
      v-if="featured"
      class="inline-flex items-center gap-1 text-2xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full mb-2"
      data-test="pricing-card-featured-badge"
    >
      <Sparkles class="h-3 w-3" aria-hidden="true" />
      Recommandée
    </span>

    <p class="font-display font-semibold text-lg text-text" data-test="pricing-card-title">
      {{ planTitle }}
    </p>

    <p class="font-mono tabular-nums text-2xl font-semibold text-text mt-1" data-test="pricing-card-price">
      {{ plan.label }}
    </p>

    <p v-if="trialDays" class="text-sm text-success mt-2" data-test="pricing-card-trial">
      {{ trialDuration }} offerts, puis {{ plan.label }}
    </p>

    <p v-if="savingsLabel" class="text-sm text-success mt-2" data-test="pricing-card-savings">
      {{ savingsLabel }}
    </p>

    <Button
      class="w-full mt-4"
      :variant="featured ? 'default' : 'outline'"
      :disabled="isLoading"
      data-test="pricing-card-subscribe-button"
      @click="handleSubscribe"
    >
      {{ ctaLabel }}
    </Button>
  </div>
</template>
