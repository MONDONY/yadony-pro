import type { GuichetAction, GuichetParcel, GuichetTab } from '@/features/guichet/types'

export const TAB_LABEL: Record<GuichetTab, string> = {
  RECEPTION: 'Réception',
  REMISE: 'Remise',
  LIVRAISON: 'Livraison',
}

/** Gestes de chaque onglet : le premier présent dans les `actions` du colis est celui de l'onglet. */
const TAB_ACTIONS: Record<GuichetTab, readonly GuichetAction[]> = {
  RECEPTION: ['RECEIVE', 'MARK_ARRIVED'],
  REMISE: ['HAND_OVER'],
  LIVRAISON: ['DELIVER_WITH_CODE', 'DELIVER'],
}

/** Gestes qui partent seuls après une lecture, avec « Annuler » : la livraison n'en fait jamais partie. */
export function isAutomatic(action: GuichetAction): boolean {
  return action === 'RECEIVE' || action === 'HAND_OVER' || action === 'MARK_ARRIVED'
}

/** Geste de l'onglet pour un colis reconnu, ou null s'il relève d'un autre onglet. */
export function actionForTab(result: { actions: readonly GuichetAction[] }, tab: GuichetTab): GuichetAction | null {
  return TAB_ACTIONS[tab].find(a => result.actions.includes(a)) ?? null
}

/** Onglet où se fait un geste. */
export function tabOfAction(action: GuichetAction): GuichetTab {
  return (Object.keys(TAB_ACTIONS) as GuichetTab[]).find(t => TAB_ACTIONS[t].includes(action))!
}

/** Libellé court du bouton d'un geste. */
export const ACTION_LABEL: Record<GuichetAction, string> = {
  RECEIVE: 'Recevoir',
  HAND_OVER: 'Remettre',
  MARK_ARRIVED: 'Marquer arrivé',
  DELIVER_WITH_CODE: 'Saisir le code',
  DELIVER: 'Colis livré',
}

/** Message d'un geste fait ou programmé. */
export const DONE_LABEL: Record<GuichetAction, string> = {
  RECEIVE: 'Colis reçu',
  HAND_OVER: 'Remis au voyageur',
  MARK_ARRIVED: 'Arrivé au magasin',
  DELIVER_WITH_CODE: 'Colis livré',
  DELIVER: 'Colis livré',
}

/**
 * Geste attendu d'une ligne de liste : même table que le back (`lookup`).
 * Yadony : départ ACCEPTED = recevoir, HANDED_OVER = remettre ; arrivée HANDED_OVER/IN_TRANSIT = marquer arrivé,
 * ARRIVED = livrer avec le code. Hors Yadony : départ AT_DEPARTURE_STORE = remettre ; arrivée WITH_TRAVELER =
 * marquer arrivé, ARRIVED = livrer.
 */
export function actionOfRow(row: Pick<GuichetParcel, 'kind' | 'side' | 'status'>): GuichetAction | null {
  if (row.kind === 'EXTERNAL') {
    if (row.side === 'DEPARTURE') return row.status === 'AT_DEPARTURE_STORE' ? 'HAND_OVER' : null
    if (row.status === 'WITH_TRAVELER') return 'MARK_ARRIVED'
    return row.status === 'ARRIVED' ? 'DELIVER' : null
  }
  if (row.side === 'DEPARTURE') {
    if (row.status === 'ACCEPTED') return 'RECEIVE'
    return row.status === 'HANDED_OVER' ? 'HAND_OVER' : null
  }
  if (row.status === 'HANDED_OVER' || row.status === 'IN_TRANSIT') return 'MARK_ARRIVED'
  return row.status === 'ARRIVED' ? 'DELIVER_WITH_CODE' : null
}
