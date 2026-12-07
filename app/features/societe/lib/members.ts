import type { CompanyMember, MemberRole, MemberStatus } from '@/features/societe/types/index'

export const ROLE_LABEL: Record<MemberRole, string> = {
  TRAVELER: 'Voyageur',
  STOREKEEPER: 'Magasinier',
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  ACCEPTED: 'Acceptée',
  INVITED: 'Invitée',
  PENDING_CONFIRMATION: 'À confirmer',
  REFUSED: 'Refusée',
  REMOVED: 'Retirée',
  LEFT: 'Partie',
}

export type StatusVariant = 'success' | 'info' | 'warning' | 'danger' | 'neutral'

export const STATUS_VARIANT: Record<MemberStatus, StatusVariant> = {
  ACCEPTED: 'success',
  INVITED: 'info',
  PENDING_CONFIRMATION: 'warning',
  REFUSED: 'danger',
  REMOVED: 'neutral',
  LEFT: 'neutral',
}

/** Liens vivants côté back : invités, à confirmer, acceptés. Le reste est de l'histoire. */
export function isLive(status: MemberStatus): boolean {
  return status === 'INVITED' || status === 'PENDING_CONFIRMATION' || status === 'ACCEPTED'
}

/** Prénom quand la personne a choisi de rejoindre l'équipe, sinon son pseudo. */
export function memberName(m: Pick<CompanyMember, 'firstName' | 'username'>): string {
  return m.firstName?.trim() || m.username
}

export function memberInitials(m: Pick<CompanyMember, 'firstName' | 'username'>): string {
  return memberName(m).slice(0, 2).toUpperCase()
}

/** Message WhatsApp prêt à envoyer avec le lien d'invitation. */
export function whatsappInviteUrl(inviteUrl: string, role: MemberRole, storeName?: string | null): string {
  const where = role === 'STOREKEEPER' && storeName ? ` comme magasinier de ${storeName}` : ' comme voyageur'
  const text = `Je t’invite à rejoindre mon équipe sur Yadony${where}. Ouvre ce lien : ${inviteUrl}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
