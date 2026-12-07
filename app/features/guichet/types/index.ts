// Types du guichet d'un magasin, calqués sur les DTO du paquet `company` du back (lot 3a).

export type ParcelKind = 'APP' | 'EXTERNAL'
export type ParcelSide = 'DEPARTURE' | 'ARRIVAL'
export type GuichetAction = 'RECEIVE' | 'HAND_OVER' | 'MARK_ARRIVED' | 'DELIVER_WITH_CODE' | 'DELIVER'

/** Onglets du guichet. */
export type GuichetTab = 'RECEPTION' | 'REMISE' | 'LIVRAISON'

/** Appartenance acceptée de `GET /me/memberships`. */
export interface Membership {
  linkId: string
  companyId: string
  companyName: string
  role: 'TRAVELER' | 'STOREKEEPER'
  storeId: string | null
  storeName: string | null
}

/** Magasin ouvrable au guichet : celui d'un magasinier, ou l'un des magasins du patron. */
export interface GuichetStore {
  storeId: string
  storeName: string
  companyName: string | null
  role: 'STOREKEEPER' | 'OWNER'
}
