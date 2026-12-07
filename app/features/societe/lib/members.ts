import type { CompanyMember, MemberRole, MemberStatus } from '@/features/societe/types/index'

export const ROLE_LABEL: Record<MemberRole, string> = {
  TRAVELER: 'Voyageur',
  STOREKEEPER: 'Magasinier',
}

/** Le back ne renvoie que les liens vivants : invités, à confirmer, acceptés (le type garde tous les statuts). */
export type LiveMemberStatus = 'INVITED' | 'PENDING_CONFIRMATION' | 'ACCEPTED'

export const STATUS_LABEL: Record<LiveMemberStatus, string> = {
  ACCEPTED: 'Acceptée',
  INVITED: 'Invitée',
  PENDING_CONFIRMATION: 'À confirmer',
}

export type StatusVariant = 'success' | 'info' | 'warning' | 'danger' | 'neutral'

export const STATUS_VARIANT: Record<LiveMemberStatus, StatusVariant> = {
  ACCEPTED: 'success',
  INVITED: 'info',
  PENDING_CONFIRMATION: 'warning',
}

export function statusLabel(status: MemberStatus): string {
  return STATUS_LABEL[status as LiveMemberStatus] ?? status
}

export function statusVariant(status: MemberStatus): StatusVariant {
  return STATUS_VARIANT[status as LiveMemberStatus] ?? 'neutral'
}

/**
 * Délai avant de pouvoir réinviter une personne retirée ou refusée : réglable côté back
 * (`yadony.company.invitation-cooldown-days`, 7 par défaut), mais non exposé par l'API. On affiche la valeur par défaut.
 */
export const INVITATION_COOLDOWN_DAYS = 7

const NO_NAME = 'Utilisateur'

type Named = Pick<CompanyMember, 'firstName' | 'username'>

/** Prénom quand la personne a choisi de rejoindre l'équipe, sinon son pseudo, sinon « Utilisateur ». */
export function memberName(m: Named): string {
  return m.firstName?.trim() || m.username?.trim() || NO_NAME
}

export function memberInitials(m: Named): string {
  return memberName(m).slice(0, 2).toUpperCase()
}

export type MemberAction = 'remove' | 'cancel' | 'reject'

export interface ConfirmCopy {
  title: string
  confirmLabel: string
  cancelLabel: string
  lines: string[]
}

const COOLDOWN_LINE = `Vous ne pourrez pas réinviter cette personne avant ${INVITATION_COOLDOWN_DAYS} jours.`

/** Texte de la confirmation avant Retirer, Annuler une invitation ou Refuser : toutes trois bloquent la réinvitation. */
export function confirmCopy(action: MemberAction, m: CompanyMember): ConfirmCopy {
  const name = memberName(m)
  if (action === 'cancel') {
    return {
      title: 'Annuler cette invitation ?',
      confirmLabel: 'Annuler l’invitation',
      cancelLabel: 'Garder',
      lines: [`${name} ne pourra plus rejoindre votre équipe avec cette invitation.`, COOLDOWN_LINE],
    }
  }
  if (action === 'reject') {
    return {
      title: `Refuser ${name} ?`,
      confirmLabel: 'Refuser',
      cancelLabel: 'Garder',
      lines: ['Cette personne ne rejoindra pas votre équipe.', COOLDOWN_LINE],
    }
  }
  return {
    title: `Retirer ${name} ?`,
    confirmLabel: 'Retirer',
    cancelLabel: 'Annuler',
    lines: [
      m.role === 'TRAVELER'
        ? 'Il sera retiré des trajets à venir où il est porteur.'
        : 'Cette personne ne pourra plus recevoir ni remettre de colis pour votre magasin.',
      COOLDOWN_LINE,
    ],
  }
}

/** Message WhatsApp prêt à envoyer avec le lien d'invitation. */
export function whatsappInviteUrl(inviteUrl: string, role: MemberRole, storeName?: string | null): string {
  const where = role === 'STOREKEEPER' && storeName ? ` comme magasinier de ${storeName}` : ' comme voyageur'
  const text = `Je t’invite à rejoindre mon équipe sur Yadony${where}. Ouvre ce lien : ${inviteUrl}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
