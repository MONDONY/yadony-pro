import type { ScanContext } from '@/features/guichet/types'

/** Retours chariot retirés et espaces de bord : un lecteur de codes-barres termine souvent par un saut de ligne. */
export function cleanScan(raw: string): string {
  return raw.replace(/[\r\n]+/g, '').trim()
}

const APP_QR = /\/tracking\/[0-9a-f-]{36}\/scan/i
const EXTERNAL_QR = /\/c\/[A-Za-z0-9_-]{43}(?:[/?#]|$)/

/**
 * Provenance de la saisie, envoyée avec le geste comme le fait l'app mobile : une URL de QR du colis est `QR`
 * (avec son jeton `k` s'il y en a un), un numéro tapé ou lu au lecteur est `MANUAL`.
 */
export function scanContext(raw: string): ScanContext {
  const text = cleanScan(raw)
  if (!APP_QR.test(text) && !EXTERNAL_QR.test(text)) return { method: 'MANUAL' }
  let token: string | null = null
  try {
    token = new URL(text).searchParams.get('k')
  } catch {
    // URL incomplète : le jeton reste inconnu.
  }
  return token ? { method: 'QR', qrToken: token } : { method: 'QR' }
}
