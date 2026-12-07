// Libellés des statuts de colis (BidStatus du back) pour « Colis du magasin ».
const PARCEL_STATUS_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: 'Paiement attendu',
  PENDING: 'En attente',
  PAYMENT_ESCROWED: 'Paiement sécurisé',
  ACCEPTED: 'Accepté',
  HANDED_OVER: 'Remis',
  IN_TRANSIT: 'En transit',
  ARRIVED: 'Arrivé',
  REJECTED: 'Refusé',
  CANCELLED: 'Annulé',
  COMPLETED: 'Livré',
  NO_SHOW: 'Absent',
  PARCEL_REFUSED: 'Colis refusé',
  EXPIRED: 'Expiré',
}

export function parcelStatusLabel(status: string): string {
  return PARCEL_STATUS_LABEL[status] ?? status
}
