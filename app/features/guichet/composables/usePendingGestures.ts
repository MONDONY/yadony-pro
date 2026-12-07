import { computed, getCurrentInstance, onBeforeUnmount, ref } from 'vue'

/** Délai d'« Annuler » d'un geste déclenché par une lecture. */
export const UNDO_DELAY_MS = 8000

export interface PendingGesture {
  id: number
  /** Un colis n'a qu'un geste en attente : la clé sert à refuser le doublon. */
  key: string
  label: string
  /** Numéro de suivi affiché dans le bandeau. */
  detail: string
  /** Échéance (ms epoch) au bout de laquelle le geste part. */
  deadline: number
}

export interface FailedGesture {
  id: number
  label: string
  detail: string
  message: string
}

interface Options<T> {
  delayMs?: number
  /** Geste parti avec succès. */
  onSent?: (gesture: PendingGesture, outcome: T) => void
  /** Geste refusé ou en échec. */
  onFailed?: (gesture: PendingGesture, error: unknown) => void
  /** Texte d'une erreur d'envoi. */
  errorMessage?: (error: unknown) => string
}

interface Entry<T> {
  gesture: PendingGesture
  run: () => Promise<T>
  timer: ReturnType<typeof setTimeout>
}

/**
 * File des gestes déclenchés par une lecture : chacun attend 8 s (« Annuler 8 s »), puis part. Annuler le retire
 * sans rien envoyer ; quitter la page (démontage) envoie tout de suite ceux qui restent.
 */
export function usePendingGestures<T = void>(options: Options<T> = {}) {
  const delay = options.delayMs ?? UNDO_DELAY_MS
  const entries = new Map<number, Entry<T>>()
  const pending = ref<PendingGesture[]>([])
  const failed = ref<FailedGesture[]>([])
  const now = ref(Date.now())
  let nextId = 0
  let ticker: ReturnType<typeof setInterval> | null = null

  function syncTicker() {
    if (pending.value.length > 0 && !ticker) {
      ticker = setInterval(() => { now.value = Date.now() }, 250)
    } else if (pending.value.length === 0 && ticker) {
      clearInterval(ticker)
      ticker = null
    }
  }

  function remove(id: number) {
    const entry = entries.get(id)
    if (!entry) return null
    clearTimeout(entry.timer)
    entries.delete(id)
    pending.value = pending.value.filter(g => g.id !== id)
    syncTicker()
    return entry
  }

  async function send(id: number): Promise<void> {
    const entry = remove(id)
    if (!entry) return
    try {
      const outcome = await entry.run()
      options.onSent?.(entry.gesture, outcome)
    } catch (e) {
      const g = entry.gesture
      failed.value = [...failed.value, {
        id: g.id,
        label: g.label,
        detail: g.detail,
        message: options.errorMessage?.(e) ?? 'Le geste n’a pas pu être enregistré.',
      }]
      options.onFailed?.(g, e)
    }
  }

  /** Programme un geste ; `null` quand ce colis en a déjà un en attente. */
  function schedule(input: { key: string; label: string; detail: string; run: () => Promise<T> }): number | null {
    if (pending.value.some(g => g.key === input.key)) return null
    const id = ++nextId
    const gesture: PendingGesture = {
      id, key: input.key, label: input.label, detail: input.detail, deadline: Date.now() + delay,
    }
    now.value = Date.now()
    entries.set(id, { gesture, run: input.run, timer: setTimeout(() => { void send(id) }, delay) })
    pending.value = [...pending.value, gesture]
    syncTicker()
    return id
  }

  /** « Annuler » : rien n'est envoyé. */
  function undo(id: number): boolean {
    return remove(id) !== null
  }

  /** Envoie tout de suite les gestes en attente (page quittée). */
  async function flush(): Promise<void> {
    await Promise.all([...entries.keys()].map(send))
  }

  function dismissFailure(id: number) {
    failed.value = failed.value.filter(f => f.id !== id)
  }

  /** Secondes restantes avant l'envoi. */
  function remaining(g: PendingGesture): number {
    return Math.max(0, Math.ceil((g.deadline - now.value) / 1000))
  }

  if (getCurrentInstance()) onBeforeUnmount(() => { void flush() })

  return {
    pending: computed(() => pending.value),
    failed: computed(() => failed.value),
    schedule,
    undo,
    flush,
    dismissFailure,
    remaining,
  }
}
