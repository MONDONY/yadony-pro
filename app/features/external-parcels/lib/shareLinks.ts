/** Liens de partage d'un colis hors Yadony. Yadony n'envoie aucun SMS : l'appareil de l'utilisateur le fait. */

/** `https://wa.me/<chiffres>?text=<message>` : WhatsApp ouvre la conversation avec le message prêt. */
export function whatsAppUrl(phoneE164: string, text: string): string {
  return `https://wa.me/${phoneE164.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
}

/** `sms:<numéro>?&body=<message>` : la forme `?&body=` s'ouvre aussi bien sur iOS que sur Android. */
export function smsUrl(phoneE164: string, text: string): string {
  return `sms:${phoneE164}?&body=${encodeURIComponent(text)}`
}

/**
 * Le navigateur sait-il ouvrir un SMS ? Seulement sur un appareil mobile ; sur un ordinateur le
 * lien `sms:` ne mène nulle part, on ne propose alors que WhatsApp et la copie du lien.
 */
export function canOpenSms(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  if (nav.userAgentData?.mobile === true) return true
  return /Android|iPhone|iPad/i.test(nav.userAgent ?? '')
}
