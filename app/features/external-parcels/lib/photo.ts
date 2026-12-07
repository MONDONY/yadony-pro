/**
 * Photo d'un colis : le back n'accepte que JPEG, PNG et WebP, 5 Mo au plus (`StorageService`).
 * Le portail réduit donc l'image dans le navigateur avant l'envoi : JPEG, côté long ~1600 px.
 */

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
/** Fichier choisi, avant réduction : au-delà, le navigateur peinerait à le décoder. */
export const MAX_INPUT_BYTES = 30 * 1024 * 1024
export const MAX_SIDE_PX = 1600
const QUALITIES = [0.85, 0.7, 0.55]

export const UNSUPPORTED_FORMAT = 'Format non pris en charge, choisissez une photo JPEG, PNG ou WebP.'
export const TOO_LARGE = 'Photo trop lourde, choisissez-en une plus légère.'

export class PhotoError extends Error {
  constructor(readonly userMessage: string) {
    super(userMessage)
  }
}

/** Dimensions réduites pour que le côté long ne dépasse pas `maxSide` ; jamais d'agrandissement. */
export function fitWithin(width: number, height: number, maxSide = MAX_SIDE_PX): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxSide) return { width, height }
  const ratio = maxSide / longest
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) }
}

/** Choix du fichier : un non-image est refusé tout de suite ; HEIC et autres images passent au décodage. */
export function checkPhotoChoice(file: File): string | null {
  const isImage = file.type.toLowerCase().startsWith('image/')
  // Certains navigateurs ne donnent pas de type aux fichiers HEIC : l'extension fait foi.
  const heicWithoutType = file.type === '' && /\.(heic|heif)$/i.test(file.name)
  if (!isImage && !heicWithoutType) return UNSUPPORTED_FORMAT
  if (file.size > MAX_INPUT_BYTES) return 'Photo trop lourde : 30 Mo au maximum.'
  return null
}

export interface DecodedImage {
  width: number
  height: number
  close?: () => void
}

/** Accès au navigateur, remplaçable dans les tests. */
export interface PhotoCodec {
  decode(file: File): Promise<DecodedImage>
  encode(image: DecodedImage, width: number, height: number, quality: number): Promise<Blob | null>
}

export const browserCodec: PhotoCodec = {
  async decode(file) {
    if (typeof createImageBitmap !== 'function') throw new PhotoError(UNSUPPORTED_FORMAT)
    try {
      return await createImageBitmap(file)
    } catch {
      // Souvent un HEIC hors Safari : le navigateur ne sait pas le lire.
      throw new PhotoError(UNSUPPORTED_FORMAT)
    }
  },
  async encode(image, width, height, quality) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(image as unknown as CanvasImageSource, 0, 0, width, height)
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  },
}

/**
 * Rend le fichier à envoyer : JPEG réduit, 5 Mo au plus. Lève `PhotoError` (message affichable)
 * si le navigateur ne sait pas lire l'image ou si elle reste trop lourde.
 */
export async function preparePhoto(file: File, codec: PhotoCodec = browserCodec): Promise<File> {
  const image = await codec.decode(file)
  try {
    const { width, height } = fitWithin(image.width, image.height)
    for (const quality of QUALITIES) {
      const blob = await codec.encode(image, width, height, quality)
      if (!blob) throw new PhotoError(UNSUPPORTED_FORMAT)
      if (blob.size <= MAX_UPLOAD_BYTES) {
        const name = file.name.replace(/\.[^.]+$/, '') || 'photo'
        return new File([blob], `${name}.jpg`, { type: 'image/jpeg' })
      }
    }
    throw new PhotoError(TOO_LARGE)
  } finally {
    image.close?.()
  }
}

/** Message précis d'un refus du back à l'envoi : 413 / `file-too-large`, `INVALID_FILE_TYPE`. */
export function uploadErrorMessage(err: unknown): string {
  const e = err as { status?: number; statusCode?: number; data?: { code?: unknown } } | null | undefined
  const status = e?.status ?? e?.statusCode
  const code = typeof e?.data?.code === 'string' ? e.data.code.toLowerCase().replace(/_/g, '-') : ''
  if (status === 413 || code === 'file-too-large') return 'Photo trop lourde pour le serveur (5 Mo au maximum).'
  if (code === 'invalid-file-type') return UNSUPPORTED_FORMAT
  if (code === 'file-empty') return 'Cette photo est vide, choisissez-en une autre.'
  return "Envoi de la photo impossible. Réessayez."
}
