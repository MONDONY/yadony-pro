import { useCompanyStore } from '@/stores/company'
import { useGuichetStore } from '@/stores/guichet'

/**
 * Après la création, la modification ou l'archivage d'un magasin : le menu (liens Guichet) et la garde du guichet
 * lisaient une liste d'avant. On relit les magasins de la société et on oublie l'accès du guichet puis on le recharge.
 * Jamais bloquant ni en erreur : l'action du patron a réussi, ce n'est qu'un rafraîchissement.
 */
export async function refreshStoreAccess(): Promise<void> {
  try {
    await useCompanyStore().reload()
    const guichet = useGuichetStore()
    guichet.reset()
    // Rechargé tout de suite : le menu ne relit le guichet qu'au montage, sans cela ses liens disparaîtraient.
    void guichet.load()
  } catch {
    // Pas de session Pinia active (tests, démontage) ou panne : la prochaine sonde corrigera.
  }
}
