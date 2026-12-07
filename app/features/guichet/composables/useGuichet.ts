import { computed, getCurrentInstance, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { gestureRequest, guichetService, LookupRateLimitedError } from '@/features/guichet/services/guichetService'
import { httpStatusOf, problemCode, societeErrorMessage } from '@/features/societe/lib/errors'
import { sendKeepalive } from '@/features/guichet/lib/keepalive'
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
  | { type: 'other-store'; kind: ParcelKind; otherStoreName: string | null }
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

  // Colis par onglet : même table que le back. Seules les lignes qui ont un geste comptent.
  const receptionRows = computed(() => toReceive.value.filter((r) => {
    const a = actionOfRow(r)
    return a === 'RECEIVE' || a === 'MARK_ARRIVED'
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

  async function loadList(which: 'TO_RECEIVE' | 'TO_DELIVER'): Promise<void> {
    listsLoading.value = true
    listsError.value = null
    try {
      const rows = await loadAll(which)
      if (which === 'TO_RECEIVE') toReceive.value = rows
      else toDeliver.value = rows
    } catch (e) {
      listsError.value = societeErrorMessage(e, 'Impossible de charger les colis. Veuillez réessayer.')
    } finally {
      listsLoading.value = false
    }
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

  /** Liste de l'onglet affiché : Livraison lit TO_DELIVER, Réception et Remise partagent TO_RECEIVE. */
  function loadVisibleList(): Promise<void> {
    return loadList(tab.value === 'LIVRAISON' ? 'TO_DELIVER' : 'TO_RECEIVE')
  }

  async function loadJournal(): Promise<void> {
    try {
      journal.value = await svc.journal(storeId)
    } catch {
      // Le journal est un confort : une panne ne bloque pas le guichet.
      journal.value = []
    }
  }

  /** Relecture complète (ouverture de la page, « Réessayer », colis créé). */
  async function refresh(): Promise<void> {
    await Promise.all([loadLists(), loadJournal()])
  }

  // Après un geste, seule la liste de l'onglet affiché et le journal sont relus, au plus une fois toutes les 2,5 s :
  // une rafale de lectures ne déclenche pas une rafale de requêtes. Les autres onglets se relisent à l'ouverture.
  const MIN_REFRESH_GAP_MS = 2500
  let lastRefreshAt = 0
  let refreshTimer: ReturnType<typeof setTimeout> | null = null
  let batchTimer: ReturnType<typeof setTimeout> | null = null

  async function runRefresh(): Promise<void> {
    lastRefreshAt = Date.now()
    await Promise.all([loadVisibleList(), loadJournal()])
  }

  function requestRefresh(): Promise<void> {
    const wait = lastRefreshAt + MIN_REFRESH_GAP_MS - Date.now()
    if (wait <= 0) return runRefresh()
    if (!refreshTimer) {
      refreshTimer = setTimeout(() => { refreshTimer = null; void runRefresh() }, wait)
    }
    return Promise.resolve()
  }

  watch(tab, () => { void loadVisibleList() })

  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      if (refreshTimer) clearTimeout(refreshTimer)
      if (batchTimer) clearTimeout(batchTimer)
    })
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
    sendKeepalive,
    onSent: (g, { outcome, action }) => {
      notice(outcome.replayed ? alreadyDoneMessage(action, outcome) : `${DONE_LABEL[action]} : ${g.detail}`)
      void requestRefresh()
    },
    onFailed: () => { void requestRefresh() },
  })

  /** Programme le geste d'un colis reconnu, annulable pendant 8 s. Faux quand ce colis en a déjà un en attente. */
  function scheduleAction(r: FoundLookup, action: GuichetAction, ctx: ScanContext): boolean {
    const key = `${r.kind}:${r.bidId ?? r.externalParcelId}`
    const id = gestures.schedule({
      key,
      label: DONE_LABEL[action],
      detail: r.trackingNumber,
      run: async () => ({ outcome: await perform(r, action, ctx), action }),
      // Fermeture de l'onglet : le geste part tel quel en `keepalive`.
      request: isAutomatic(action) ? gestureRequest(refOf(r), action as 'RECEIVE' | 'HAND_OVER' | 'MARK_ARRIVED', ctx) : undefined,
    })
    return id !== null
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
      void requestRefresh()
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
      void requestRefresh()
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

  /** Refus qui veulent dire « déjà fait » : ni une erreur, ni un colis à reprendre. */
  const ALREADY_DONE_CODES = new Set(['external-parcel-invalid-transition', 'scan-already-recorded'])

  /** Repli d'un back sans le lot : chaque colis un par un, jusqu'au bout ; « x remis, y refusés ». */
  async function handOverOneByOne(group: TripGroup): Promise<void> {
    let done = 0
    let refused = 0
    for (const r of group.rows) {
      try {
        await svc.handOver(refOfRow(r), { method: 'MANUAL' })
        done++
      } catch (e) {
        if (httpStatusOf(e) === 409 && ALREADY_DONE_CODES.has(problemCode(e) ?? '')) done++
        else refused++
      }
    }
    feedback.value = refused === 0
      ? { type: 'done', message: `${done} colis remis au voyageur` }
      : { type: 'error', message: `${done} remis, ${refused} refusés` }
  }

  /**
   * « Remettre les N colis » : un seul appel au lot du trajet, comme l'app. Le back remet aussi les colis hors Yadony
   * (écouteur asynchrone après le lot, même sans colis Yadony) : les listes sont relues après environ 1 s.
   * Lot absent (404) : repli colis par colis.
   */
  async function handOverTrip(group: TripGroup): Promise<void> {
    busy.value = true
    try {
      try {
        await svc.handOverBatch(group.announcementId)
        feedback.value = { type: 'done', message: `${group.count} colis remis au voyageur` }
      } catch (e) {
        if (httpStatusOf(e) !== 404) throw e
        await handOverOneByOne(group)
      }
      if (batchTimer) clearTimeout(batchTimer)
      batchTimer = setTimeout(() => { batchTimer = null; void runRefresh() }, 1000)
    } catch (e) {
      feedback.value = { type: 'error', message: societeErrorMessage(e, 'Le geste n’a pas pu être enregistré.') }
    } finally {
      busy.value = false
    }
  }

  /** Livraison confirmée avec le code (carte ou dialogue) : message, puis listes et journal relus. */
  async function afterDelivery(trackingNumber: string): Promise<void> {
    feedback.value = { type: 'done', message: `${DONE_LABEL.DELIVER_WITH_CODE} : ${trackingNumber}` }
    await requestRefresh()
  }

  let lookupSeq = 0

  /**
   * Une saisie du champ unique (lecteur, caméra ou clavier) : plusieurs peuvent être en cours à la fois. Chaque
   * colis reconnu garde son geste, mais seule la dernière lecture écrit dans la carte de résultat : la réponse
   * d'une lecture plus ancienne, arrivée en retard, ne la remplace pas.
   */
  async function handleScan(raw: string): Promise<void> {
    const q = cleanScan(raw)
    if (!q) return
    const ctx = scanContext(q)
    const activeTab = tab.value
    const mine = ++lookupSeq
    const show = (f: Feedback | null) => { if (mine === lookupSeq) feedback.value = f }
    try {
      const result = await svc.lookup(storeId, q)
      switch (result.match) {
        case 'NOT_FOUND':
          show({ type: 'not-found' })
          return
        case 'OTHER_STORE':
          show({ type: 'other-store', kind: result.kind, otherStoreName: result.otherStoreName })
          return
        case 'UNSUPPORTED': {
          // Back sans le lot 3a : on cherche dans la liste de l'onglet.
          const res = await svc.listParcels(storeId, activeTab === 'LIVRAISON' ? 'TO_DELIVER' : 'TO_RECEIVE', { q })
          show({ type: 'search', q, rows: res.content })
          return
        }
        case 'FOUND': {
          const action = actionForTab(result, activeTab)
          if (action && isAutomatic(action)) {
            show(null)
            if (!scheduleAction(result, action, ctx)) show({ type: 'done', message: 'Ce colis est déjà en attente d’envoi.' })
          } else {
            // Livraison (code ou « Colis livré »), ou geste d'un autre onglet : la carte décide.
            show({ type: 'found', result, ctx, tab: activeTab })
          }
        }
      }
    } catch (e) {
      show(e instanceof LookupRateLimitedError
        ? { type: 'rate-limited' }
        : { type: 'error', message: societeErrorMessage(e, 'Recherche impossible. Réessayez.') })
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
    gestures, handleScan, runNow, afterDelivery, scheduleAction, refresh, requestRefresh, loadLists, loadJournal, tabLabelOfFound,
    actionLabel: (a: GuichetAction) => ACTION_LABEL[a],
  }
}
