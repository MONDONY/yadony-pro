import { ref, computed } from 'vue'
import { roundToCurrency } from '@/lib/money'
import { useRouter } from 'vue-router'
import { tripsService } from '@/features/trajets/services/tripsService'
import { conversationsService } from '@/features/messagerie/services/conversationsService'
import { cancellationService } from '@/features/cancellation/services/cancellationService'
import { extractProblem, TECHNICAL_ERROR_PATTERN } from '@/lib/apiError'
import { arrivalRangeError, maxArrivalDaysAfterDeparture } from '@/lib/dates'
import { capacityView } from '@/features/trajets/lib/tripCapacity'
import type { AnnounceDelayPayload, RescheduleTripPayload, RescheduleTripResult, Trip, TripBid, TripDelay, TripInsights, TripKpis } from '@/features/trajets/types/index'

const publishErrorMessages: Record<string, string> = {
  'kyc-not-verified': 'Vérifiez votre identité avant de publier ce trajet.',
  'departure-date-passed': 'La date de départ est passée. Modifiez le trajet avant de publier.',
  'pro-limit-reached': 'Limite mensuelle d’annonces atteinte. Passez en PRO pour publier davantage.',
  'publishing-suspended': 'La publication est suspendue sur votre compte. Contactez le support.',
  'not-a-draft': 'Ce trajet n’est pas un brouillon.',
}

const rescheduleErrorMessages: Record<string, string> = {
  'reschedule-invalid-status': 'Seul un trajet publié et pas encore terminé peut être reporté.',
  'reschedule-in-transit': 'Un colis est déjà en route : le trajet ne peut plus être reporté.',
  'reschedule-limit-reached': 'Ce trajet a déjà été reporté deux fois. Annulez-le et publiez un nouveau trajet.',
  'reschedule-same-date': 'Choisissez une date ou une heure de départ différente de l’actuelle.',
  'invalid-departure-date': 'La nouvelle date de départ doit être dans le futur.',
  'handover-deadline-past': 'La date limite de remise doit être dans le futur.',
  'arrival-before-departure': 'La date d’arrivée ne peut pas précéder le départ.',
  'arrival-time-before-departure': 'Le même jour, l’heure d’arrivée doit suivre l’heure de départ.',
}

const delayErrorMessages: Record<string, string> = {
  'trip-delay-not-allowed': 'Seul un trajet en cours peut porter une annonce de retard.',
  'trip-delay-too-frequent': '5 retards au plus par 24 heures. Réessayez plus tard.',
  'trip-delay-reason-invalid': 'Ce motif ne vaut que pour un trajet en bateau.',
  'arrival-range-invalid': 'Vérifiez la nouvelle arrivée estimée : au plus tôt, puis au plus tard.',
  forbidden: 'Ce trajet ne vous appartient pas.',
}

export function useTripDetail(tripId: string) {
  const trip = ref<Trip | null>(null)
  const bids = ref<TripBid[]>([])
  const isLoading = ref(false)
  const bidsLoading = ref(false)
  const error = ref<string | null>(null)
  const deleteLoading = ref(false)
  const publishLoading = ref(false)
  const publishError = ref<string | null>(null)
  const publishErrorCode = ref<string | null>(null)
  const insights = ref<TripInsights | null>(null)
  const recipientChatError = ref<string | null>(null)
  const rescheduleLoading = ref(false)
  const rescheduleError = ref<string | null>(null)
  const delayLoading = ref(false)
  const delayError = ref<string | null>(null)

  const svc = tripsService()
  const cancellationSvc = cancellationService()
  const conversationsSvc = conversationsService()
  const router = useRouter()

  /**
   * Charge le trajet. `silent` le relit sans remplacer la page par le squelette ni afficher
   * d'erreur : les panneaux ouverts (colis hors Yadony, partage) restent en place.
   */
  async function fetchTrip(silent = false): Promise<void> {
    if (silent) {
      try {
        trip.value = await svc.getAnnouncement(tripId)
      } catch {
        // Le trajet affiché reste celui d'avant ; le prochain chargement complet dira l'erreur.
      }
      return
    }
    isLoading.value = true
    error.value = null
    try {
      trip.value = await svc.getAnnouncement(tripId)
    } catch {
      error.value = 'Impossible de charger ce trajet.'
    } finally {
      isLoading.value = false
    }
  }

  /** Audience du trajet : accessoire, un échec n'affiche simplement pas le bloc. */
  async function fetchInsights(): Promise<void> {
    if (trip.value?.status === 'DRAFT') {
      insights.value = null
      return
    }
    try {
      insights.value = await svc.getAnnouncementInsights(tripId)
    } catch {
      insights.value = null
    }
  }

  async function fetchBids(): Promise<void> {
    bidsLoading.value = true
    try {
      bids.value = await svc.getAnnouncementBids(tripId)
    } catch {
      // non-fatal
    } finally {
      bidsLoading.value = false
    }
  }

  async function deleteTrip(): Promise<void> {
    deleteLoading.value = true
    try {
      await svc.deleteAnnouncement(tripId)
      router.push('/trajets')
    } catch (e) {
      // 409 trip-has-parcels / deletion-impossible : le serveur dit pourquoi, dans la langue du compte.
      error.value = extractProblem(e).detail || 'Impossible de supprimer ce trajet.'
    } finally {
      deleteLoading.value = false
    }
  }

  async function publishTrip(): Promise<void> {
    publishLoading.value = true
    publishError.value = null
    publishErrorCode.value = null
    try {
      await svc.publishAnnouncement(tripId)
      await fetchTrip()
    } catch (e) {
      const { code, detail } = extractProblem(e)
      publishErrorCode.value = code
      publishError.value =
        (code && publishErrorMessages[code]) || detail || 'Impossible de publier ce trajet.'
    } finally {
      publishLoading.value = false
    }
  }

  /** Reporte le trajet ; retourne le bilan (colis en attente de décision) ou null en cas d'échec. */
  async function rescheduleTrip(payload: RescheduleTripPayload): Promise<RescheduleTripResult | null> {
    rescheduleLoading.value = true
    rescheduleError.value = null
    try {
      const result = await svc.rescheduleAnnouncement(tripId, payload)
      await Promise.all([fetchTrip(), fetchBids()])
      return result
    } catch (e) {
      const { code, detail } = extractProblem(e)
      if (code === 'arrival-too-far') {
        // Le serveur chiffre le plafond selon le mode du trajet ; repli local sur le même plafond.
        const days = maxArrivalDaysAfterDeparture(trip.value?.transportMode ?? null)
        rescheduleError.value =
          (detail && !TECHNICAL_ERROR_PATTERN.test(detail) ? detail : null) ||
          `L’arrivée doit avoir lieu au plus ${days} jours après le départ.`
        return null
      }
      rescheduleError.value =
        (code && rescheduleErrorMessages[code]) || detail || 'Impossible de reporter ce trajet.'
      return null
    } finally {
      rescheduleLoading.value = false
    }
  }

  /** Annonce un retard aux expéditeurs ; retourne le retard enregistré ou null en cas d'échec. */
  async function announceDelay(payload: AnnounceDelayPayload): Promise<TripDelay | null> {
    delayLoading.value = true
    delayError.value = null
    try {
      const delay = await svc.announceDelay(tripId, payload)
      await Promise.all([fetchTrip(), fetchBids()])
      return delay
    } catch (e) {
      const { code, detail } = extractProblem(e)
      if (code === 'arrival-too-far') {
        delayError.value =
          (detail && !TECHNICAL_ERROR_PATTERN.test(detail) ? detail : null)
          || arrivalRangeError(trip.value?.departureDate ?? '', payload.arrivalDate, payload.arrivalDateMax)
          || "L'arrivée estimée est trop éloignée du départ."
        return null
      }
      delayError.value =
        (code && delayErrorMessages[code]) || detail || "Impossible d'annoncer ce retard."
      return null
    } finally {
      delayLoading.value = false
    }
  }

  /** Ouvre la conversation avec le destinataire du colis ; false si elle n'est pas disponible. */
  async function openRecipientChat(bidId: string): Promise<boolean> {
    recipientChatError.value = null
    try {
      const conversation = await conversationsSvc.getRecipientConversation(bidId)
      await router.push(`/messages/${conversation.id}`)
      return true
    } catch {
      recipientChatError.value = "Impossible d'ouvrir la conversation avec le destinataire."
      return false
    }
  }

  async function acceptBid(bidId: string): Promise<void> {
    await svc.acceptBid(bidId)
    await fetchBids()
    await fetchTrip()
  }

  async function rejectBid(bidId: string): Promise<void> {
    await svc.rejectBid(bidId)
    await fetchBids()
    await fetchTrip()
  }

  async function acceptBidNegotiation(bidId: string): Promise<void> {
    await svc.acceptBidNegotiation(bidId)
    await fetchBids()
    await fetchTrip()
  }

  async function rejectBidNegotiation(bidId: string): Promise<void> {
    await svc.rejectBidNegotiation(bidId)
    await fetchBids()
    await fetchTrip()
  }

  async function counterBidNegotiation(bidId: string, proposedTotalEur: number, body: string | null = null): Promise<void> {
    await svc.counterBidNegotiation(bidId, { proposedTotalEur, body })
    await fetchBids()
    await fetchTrip()
  }

  async function confirmDelivery(bidId: string, code: string): Promise<void> {
    await svc.confirmDelivery(bidId, code)
    await fetchBids()
    await fetchTrip()
  }

  async function confirmPresence(bidId: string): Promise<void> {
    await svc.confirmPresence(bidId)
    await fetchBids()
    await fetchTrip()
  }

  async function refuseParcel(bidId: string, reason: string, photo: File | null = null): Promise<void> {
    let photoUrl: string | null = null
    if (photo) {
      try {
        photoUrl = await svc.uploadRefusalPhoto(bidId, photo)
      } catch {
        // La photo est une preuve optionnelle : un échec d'upload ne doit pas bloquer le refus.
        photoUrl = null
      }
    }
    await svc.refuseParcel(bidId, reason, photoUrl)
    await fetchBids()
    await fetchTrip()
  }

  async function cancelBid(bidId: string): Promise<void> {
    await svc.cancelBid(bidId)
    await fetchBids()
    await fetchTrip()
  }

  async function markTrackingEvent(
    bidId: string,
    eventType: 'DEPART' | 'TRANSIT' | 'ARRIVEE',
  ): Promise<void> {
    await svc.postTrackingEvent(bidId, eventType)
    await fetchBids()
    await fetchTrip()
  }

  // L'expéditeur ne s'est pas présenté à la remise → NO_SHOW.
  async function reportNoShow(bidId: string): Promise<void> {
    await cancellationSvc.reportNoShow(bidId)
    await fetchBids()
    await fetchTrip()
  }

  // Annulation d'un colis déjà remis → retour à organiser.
  async function cancelAfterHandover(bidId: string): Promise<void> {
    await cancellationSvc.cancelAfterHandover(bidId)
    await fetchBids()
    await fetchTrip()
  }

  // Confirme le retour du colis avec le code fourni par l'expéditeur.
  async function confirmReturn(bidId: string, returnCode: string): Promise<void> {
    await cancellationSvc.confirmReturn(bidId, returnCode)
    await fetchBids()
    await fetchTrip()
  }

  const kpis = computed<TripKpis>(() => {
    const t = trip.value
    if (!t) return { fillRatePct: 0, grossRevenueEuros: 0, commissionEuros: 0, netRevenueEuros: 0, revenuePerKg: 0 }
    const confirmed = bids.value.filter((b) =>
      ['ACCEPTED', 'HANDED_OVER', 'IN_TRANSIT', 'ARRIVED', 'COMPLETED'].includes(b.status),
    )
    // Sommes dans la devise du trajet, arrondies à sa précision : en francs CFA
    // un centime n'existe pas. Net et total payé viennent des bids (montants du
    // backend : accord négocié, grille ou taux figé).
    const currency = t.currency
    const gross = confirmed.reduce((sum, b) => sum + b.paymentAmountEuros, 0)
    const net = roundToCurrency(confirmed.reduce((sum, b) => sum + b.earningsEuros, 0), currency)
    const commission = roundToCurrency(gross - net, currency)
    const used = t.usedWeightKg ?? 0
    return {
      fillRatePct: capacityView(t).pct,
      grossRevenueEuros: roundToCurrency(gross, currency),
      commissionEuros: commission,
      netRevenueEuros: net,
      revenuePerKg: used > 0 ? roundToCurrency(net / used, currency) : 0,
    }
  })

  function exportBidsCsv(): string {
    const header = 'id,expéditeur,envois,poids (kg),statut,revenus nets,devise,créé le'
    const rows = bids.value.map((b) =>
      [
        b.id,
        `"${b.senderName}"`,
        b.senderTotalShipments,
        b.weightKg,
        b.status,
        b.earningsEuros,
        b.currency,
        new Date(b.createdAt).toLocaleDateString('fr-FR'),
      ].join(','),
    )
    return [header, ...rows].join('\n')
  }

  return {
    trip,
    bids,
    insights,
    isLoading,
    bidsLoading,
    error,
    deleteLoading,
    publishLoading,
    publishError,
    publishErrorCode,
    rescheduleLoading,
    rescheduleError,
    delayLoading,
    delayError,
    recipientChatError,
    kpis,
    fetchTrip,
    fetchBids,
    fetchInsights,
    deleteTrip,
    publishTrip,
    rescheduleTrip,
    announceDelay,
    openRecipientChat,
    acceptBid,
    rejectBid,
    acceptBidNegotiation,
    rejectBidNegotiation,
    counterBidNegotiation,
    confirmDelivery,
    confirmPresence,
    refuseParcel,
    cancelBid,
    markTrackingEvent,
    reportNoShow,
    cancelAfterHandover,
    confirmReturn,
    exportBidsCsv,
  }
}
