import { computed, ref, shallowRef } from 'vue'
import { guichetService, LookupRateLimitedError } from '@/features/guichet/services/guichetService'
import { societeErrorMessage } from '@/features/societe/lib/errors'
import { ACTION_LABEL, DONE_LABEL, TAB_LABEL, actionForTab, actionOfRow, isAutomatic, tabOfAction } from '@/features/guichet/lib/actions'
import { cleanScan, scanContext } from '@/features/guichet/lib/scan'
import { formatTime } from '@/features/guichet/lib/format'
import { departureTrips as tripsOf, groupByTrip, type TripGroup } from '@/features/guichet/lib/trips'
import { usePendingGestures } from '@/features/guichet/composables/usePendingGestures'
import type {
  FoundLookup,
  GestureOutcome,
  GuichetAction,
  GuichetParcel,
  GuichetTab,
  JournalEntry,
  ParcelKind,
  ParcelRef,
  ScanContext,
} from '@/features/guichet/types'

/** Ce que la carte de résultat affiche après une lecture. */
export type Feedback =
  | { type: 'not-found' }
  | { type: 'rate-limited' }
  | { type: 'error'; message: string }
  | { type: 'other-store'; kind: ParcelKind; otherStoreName: string | null; tab: GuichetTab }
  | { type: 'found'; result: FoundLookup; ctx: ScanContext; tab: GuichetTab }
  | { type: 'search'; q: string; rows: GuichetParcel[] }
  | { type: 'done'; message: string }

const ALREADY_LABEL: Record<GuichetAction, string> = {
  RECEIVE: 'Déjà reçu',
  MARK_ARRIVED: 'Déjà reçu',
  HAND_OVER: 'Déjà remis',
  DELIVER_WITH_CODE: 'Déjà livré',
  DELIVER: 'Déjà livré',
}

const PAGE_SIZE = 100
const MAX_PAGES = 10

function refOf(r: Pick<FoundLookup, 'kind' | 'bidId' | 'externalParcelId' | 'trackingNumber'>): ParcelRef {
  return { kind: r.kind, bidId: r.bidId, externalParcelId: r.externalParcelId, trackingNumber: r.trackingNumber }
}

/** Message d'un geste déjà enregistré : « Déjà reçu à 09:15 par Moussa ». */
export function alreadyDoneMessage(action: GuichetAction, outcome: GestureOutcome): string {
  const when = outcome.at ? ` à ${formatTime(outcome.at)}` : ''
  const who = outcome.actorName ? ` par ${outcome.actorName}` : ''
  return `${ALREADY_LABEL[action]}${when}${who}`
}

/** Cœur du guichet : lecture d'une saisie, gestes (avec « Annuler »), listes des onglets et journal du jour. */
export function useGuichet(storeId: string) {
  const svc = guichetService()

  const tab = ref<GuichetTab>('RECEPTION')
  const feedback = shallowRef<Feedback | null>(null)
  const toReceive = ref<GuichetParcel[]>([])
  const toDeliver = ref<GuichetParcel[]>([])
  const listsLoading = ref(false)
  const listsError = ref<string | null>(null)
  const journal = ref<JournalEntry[] | null>([])
  /** Gestes faits ou refusés par le serveur depuis l'ouverture de la page, du plus récent au plus ancien. */
  const notices = ref<Array<{ id: number; message: string }>>([])
  const busy = ref(false)
  let noticeId = 0

  function notice(message: string) {
    notices.value = [{ id: ++noticeId, message }, ...notices.value].slice(0, 5)
  }

  // Colis par onglet : même table que le back. Un statut inattendu reste visible dans Réception.
  const receptionRows = computed(() => toReceive.value.filter((r) => {
    const a = actionOfRow(r)
    return a !== 'HAND_OVER'
  }))
  const remiseRows = computed(() => toReceive.value.filter(r => actionOfRow(r) === 'HAND_OVER'))
  const livraisonRows = computed(() => toDeliver.value)
  const counts = computed(() => ({
    RECEPTION: receptionRows.value.length,
    REMISE: remiseRows.value.length,
    LIVRAISON: livraisonRows.value.length,
  }))

  async function loadAll(listTab: 'TO_RECEIVE' | 'TO_DELIVER'): Promise<GuichetParcel[]> {
    const rows: GuichetParcel[] = []
    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await svc.listParcels(storeId, listTab, { page, size: PAGE_SIZE })
      rows.push(...res.content)
      if (res.last || res.content.length === 0) break
    }
    return rows
  }

  async function loadLists(): Promise<void> {
    listsLoading.value = true
    listsError.value = null
    try {
      const [recv, deliver] = await Promise.all([loadAll('TO_RECEIVE'), loadAll('TO_DELIVER')])
      toReceive.value = recv
      toDeliver.value = deliver
    } catch (e) {
      listsError.value = societeErrorMessage(e, 'Impossible de charger les colis. Veuillez réessayer.')
    } finally {
      listsLoading.value = false
    }
  }

  async function loadJournal(): Promise<void> {
    try {
      journal.value = await svc.journal(storeId)
    } catch {
      // Le journal est un confort : une panne ne bloque pas le guichet.
      journal.value = []
    }
  }

  async function refresh(): Promise<void> {
    await Promise.all([loadLists(), loadJournal()])
  }

  /** Fait le geste d'un colis reconnu. */
  function perform(r: FoundLookup, action: GuichetAction, ctx: ScanContext): Promise<GestureOutcome> {
    const ref = refOf(r)
    switch (action) {
      case 'RECEIVE': return svc.receive(ref, ctx)
      case 'HAND_OVER': return svc.handOver(ref, ctx)
      case 'MARK_ARRIVED': return svc.markArrived(ref, ctx)
      case 'DELIVER':
        return svc.deliver(r.externalParcelId ?? '')
      default:
        throw new Error('Cette livraison passe par le code de retrait')
    }
  }

  const gestures = usePendingGestures<{ outcome: GestureOutcome; action: GuichetAction }>({
    errorMessage: e => societeErrorMessage(e, 'Le geste n’a pas pu être enregistré.'),
    onSent: (g, { outcome, action }) => {
      notice(outcome.replayed ? alreadyDoneMessage(action, outcome) : `${DONE_LABEL[action]} : ${g.detail}`)
      void refresh()
    },
    onFailed: () => { void refresh() },
  })

  /** Programme le geste d'un colis reconnu, annulable pendant 8 s. */
  function scheduleAction(r: FoundLookup, action: GuichetAction, ctx: ScanContext) {
    const key = `${r.kind}:${r.bidId ?? r.externalParcelId}`
    const id = gestures.schedule({
      key,
      label: DONE_LABEL[action],
      detail: r.trackingNumber,
      run: async () => ({ outcome: await perform(r, action, ctx), action }),
    })
    if (id === null) feedback.value = { type: 'done', message: 'Ce colis est déjà en attente d’envoi.' }
  }

  /** Geste demandé par un bouton : il part tout de suite, le clic est déjà un choix. */
  async function runNow(r: FoundLookup, action: GuichetAction, ctx: ScanContext): Promise<void> {
    busy.value = true
    try {
      const outcome = await perform(r, action, ctx)
      feedback.value = {
        type: 'done',
        message: outcome.replayed ? alreadyDoneMessage(action, outcome) : `${DONE_LABEL[action]} : ${r.trackingNumber}`,
      }
      await refresh()
    } catch (e) {
      feedback.value = { type: 'error', message: societeErrorMessage(e, 'Le geste n’a pas pu être enregistré.') }
    } finally {
      busy.value = false
    }
  }

  const tripGroups = computed(() => groupByTrip(remiseRows.value))
  /** Trajets qui partent de ce magasin et apparaissent dans les listes (« Nouveau colis »). */
  const departureTrips = computed(() => tripsOf(toReceive.value))

  function refOfRow(r: GuichetParcel): ParcelRef {
    return { kind: r.kind, bidId: r.bidId, externalParcelId: r.externalParcelId, trackingNumber: r.trackingNumber }
  }

  /** Lance un geste de liste : message ou erreur, puis listes et journal relus. */
  async function act(work: () => Promise<string>): Promise<void> {
    busy.value = true
    try {
      feedback.value = { type: 'done', message: await work() }
      await refresh()
    } catch (e) {
      feedback.value = { type: 'error', message: societeErrorMessage(e, 'Le geste n’a pas pu être enregistré.') }
    } finally {
      busy.value = false
    }
  }

  /** Remise d'un colis de la liste au voyageur. */
  function handOverRow(r: GuichetParcel): Promise<void> {
    return act(async () => {
      const outcome = await svc.handOver(refOfRow(r), { method: 'MANUAL' })
      return outcome.replayed ? alreadyDoneMessage('HAND_OVER', outcome) : `${DONE_LABEL.HAND_OVER} : ${r.trackingNumber}`
    })
  }

  /** « Colis livré » d'un colis hors Yadony de la liste. */
  function deliverRow(r: GuichetParcel): Promise<void> {
    return act(async () => {
      await svc.deliver(r.externalParcelId ?? '')
      return `${DONE_LABEL.DELIVER} : ${r.trackingNumber}`
    })
  }

  /** « Remettre les N colis » : lot Yadony du trajet, puis chaque colis hors Yadony du trajet un par un. */
  function handOverTrip(group: TripGroup): Promise<void> {
    return act(async () => {
      const external = group.rows.filter(r => r.kind === 'EXTERNAL')
      if (group.rows.some(r => r.kind === 'APP') || external.length < group.count) {
        await svc.handOverBatch(group.announcementId)
      }
      for (const r of external) await svc.handOver(refOfRow(r), { method: 'MANUAL' })
      return `${group.count} colis remis au voyageur`
    })
  }

  /** Livraison confirmée avec le code (carte ou dialogue) : message, puis listes et journal relus. */
  async function afterDelivery(trackingNumber: string): Promise<void> {
    feedback.value = { type: 'done', message: `${DONE_LABEL.DELIVER_WITH_CODE} : ${trackingNumber}` }
    await refresh()
  }

  /** Une saisie du champ unique (lecteur, caméra ou clavier) : plusieurs peuvent être en cours à la fois. */
  async function handleScan(raw: string): Promise<void> {
    const q = cleanScan(raw)
    if (!q) return
    const ctx = scanContext(q)
    const activeTab = tab.value
    try {
      const result = await svc.lookup(storeId, q)
      switch (result.match) {
        case 'NOT_FOUND':
          feedback.value = { type: 'not-found' }
          return
        case 'OTHER_STORE':
          feedback.value = { type: 'other-store', kind: result.kind, otherStoreName: result.otherStoreName, tab: activeTab }
          return
        case 'UNSUPPORTED': {
          // Back sans le lot 3a : on cherche dans la liste de l'onglet.
          const res = await svc.listParcels(storeId, activeTab === 'LIVRAISON' ? 'TO_DELIVER' : 'TO_RECEIVE', { q })
          feedback.value = { type: 'search', q, rows: res.content }
          return
        }
        case 'FOUND': {
          const action = actionForTab(result, activeTab)
          if (action && isAutomatic(action)) {
            feedback.value = null
            scheduleAction(result, action, ctx)
          } else {
            // Livraison (code ou « Colis livré »), ou geste d'un autre onglet : la carte décide.
            feedback.value = { type: 'found', result, ctx, tab: activeTab }
          }
        }
      }
    } catch (e) {
      feedback.value = e instanceof LookupRateLimitedError
        ? { type: 'rate-limited' }
        : { type: 'error', message: societeErrorMessage(e, 'Recherche impossible. Réessayez.') }
    }
  }

  /** « Ce colis est à {onglet} » : onglet du premier geste disponible, ou null s'il n'y en a pas. */
  function tabLabelOfFound(r: FoundLookup): string | null {
    const first = r.actions[0]
    return first ? TAB_LABEL[tabOfAction(first)] : null
  }

  return {
    tab, feedback, notices, busy, journal,
    toReceive, toDeliver, receptionRows, remiseRows, livraisonRows, counts,
    listsLoading, listsError,
    tripGroups, departureTrips, handOverRow, deliverRow, handOverTrip,
    gestures, handleScan, runNow, afterDelivery, scheduleAction, refresh, loadLists, loadJournal, tabLabelOfFound,
    actionLabel: (a: GuichetAction) => ACTION_LABEL[a],
  }
}
