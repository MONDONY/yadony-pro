import type { TrialKind } from '@/features/abonnement/types/index'

/**
 * Durée d'un essai, dite comme on la dit : 90 jours font « 3 mois », 30 jours « 1 mois », le reste
 * reste en jours. Seules ces deux durées sont arrondies : 60 jours ne devient pas « 2 mois »,
 * pour ne jamais annoncer une durée autre que celle que le back accorde.
 */
export function trialLabel(days: number): string {
  if (days === 90) return '3 mois'
  if (days === 30) return '1 mois'
  return days === 1 ? '1 jour' : `${days} jours`
}

/**
 * Libellé de durée affiché au voyageur. Les comptes standard gardent l'expression en jours, comme
 * avant l'essai des sociétés : seule une société voit « 3 mois ». Une nature absente (back plus
 * ancien) vaut `STANDARD`.
 */
export function trialDurationLabel(days: number, kind?: TrialKind | null): string {
  return kind === 'COMPANY' ? trialLabel(days) : `${days} jours`
}
