import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  MAX_INPUT_BYTES,
  MAX_UPLOAD_BYTES,
  PhotoError,
  TOO_LARGE,
  UNSUPPORTED_FORMAT,
  browserCodec,
  checkPhotoChoice,
  fitWithin,
  preparePhoto,
  uploadErrorMessage,
  type PhotoCodec,
} from '@/features/external-parcels/lib/photo'

function file(name: string, type: string, size = 1000) {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

describe('fitWithin', () => {
  it('ne touche pas une image déjà petite', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(1600, 1200)).toEqual({ width: 1600, height: 1200 })
  })

  it('ramène le côté long à 1600 px en gardant les proportions', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 6000)).toEqual({ width: 800, height: 1600 })
  })

  it('garde au moins 1 px', () => {
    expect(fitWithin(100000, 10)).toEqual({ width: 1600, height: 1 })
  })
})

describe('checkPhotoChoice', () => {
  it('accepte JPEG, PNG, WebP et laisse HEIC au décodage', () => {
    for (const [n, t] of [['a.jpg', 'image/jpeg'], ['a.png', 'image/png'], ['a.webp', 'image/webp'], ['a.heic', 'image/heic']]) {
      expect(checkPhotoChoice(file(n!, t!)), n).toBeNull()
    }
    expect(checkPhotoChoice(file('IMG_1.HEIC', ''))).toBeNull()
    expect(checkPhotoChoice(file('IMG_1.heif', ''))).toBeNull()
  })

  it('refuse ce qui n\'est pas une image', () => {
    expect(checkPhotoChoice(file('a.pdf', 'application/pdf'))).toBe(UNSUPPORTED_FORMAT)
    expect(checkPhotoChoice(file('notes', ''))).toBe(UNSUPPORTED_FORMAT)
  })

  it('refuse un fichier de plus de 30 Mo avant même de le décoder', () => {
    expect(checkPhotoChoice(file('a.jpg', 'image/jpeg', MAX_INPUT_BYTES + 1))).toContain('30 Mo')
    expect(checkPhotoChoice(file('a.jpg', 'image/jpeg', MAX_INPUT_BYTES))).toBeNull()
  })
})

function codec(over: Partial<PhotoCodec> = {}, sizes: number[] = [1000]) {
  const close = vi.fn()
  const encode = vi.fn(async () => new Blob(['x'.repeat(1)], { type: 'image/jpeg' }))
  let i = 0
  const c: PhotoCodec = {
    decode: vi.fn(async () => ({ width: 4000, height: 3000, close })),
    encode: vi.fn(async () => {
      const size = sizes[Math.min(i++, sizes.length - 1)]!
      const b = new Blob(['x'], { type: 'image/jpeg' })
      Object.defineProperty(b, 'size', { value: size })
      return b
    }),
    ...over,
  }
  return { c, close, encode }
}

describe('preparePhoto', () => {
  it('rend un JPEG réduit de moins de 5 Mo, nommé .jpg', async () => {
    const { c, close } = codec()
    const out = await preparePhoto(file('Vacances.PNG', 'image/png', 9_000_000), c)
    expect(out.type).toBe('image/jpeg')
    expect(out.name).toBe('Vacances.jpg')
    expect(c.encode).toHaveBeenCalledWith(expect.anything(), 1600, 1200, 0.85)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('baisse la qualité tant que le fichier dépasse 5 Mo', async () => {
    const { c } = codec({}, [MAX_UPLOAD_BYTES + 1, MAX_UPLOAD_BYTES + 1, 4_000_000])
    await preparePhoto(file('a.jpg', 'image/jpeg'), c)
    expect((c.encode as ReturnType<typeof vi.fn>).mock.calls.map((x) => x[3])).toEqual([0.85, 0.7, 0.55])
  })

  it('refuse une photo qui reste trop lourde, en libérant l\'image', async () => {
    const { c, close } = codec({}, [MAX_UPLOAD_BYTES + 1])
    await expect(preparePhoto(file('a.jpg', 'image/jpeg'), c)).rejects.toMatchObject({ userMessage: TOO_LARGE })
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('un encodage impossible est un format non pris en charge', async () => {
    const { c } = codec({ encode: vi.fn(async () => null) })
    await expect(preparePhoto(file('a.jpg', 'image/jpeg'), c)).rejects.toBeInstanceOf(PhotoError)
  })

  it('un nom sans extension devient photo.jpg', async () => {
    const { c } = codec()
    expect((await preparePhoto(file('', 'image/png'), c)).name).toBe('photo.jpg')
  })

  it('une image que le navigateur ne sait pas lire : message clair', async () => {
    const c: PhotoCodec = { decode: vi.fn(async () => { throw new PhotoError(UNSUPPORTED_FORMAT) }), encode: vi.fn() }
    await expect(preparePhoto(file('a.heic', 'image/heic'), c)).rejects.toMatchObject({ userMessage: UNSUPPORTED_FORMAT })
  })

  it('un décodeur sans close() passe aussi', async () => {
    const c: PhotoCodec = {
      decode: async () => ({ width: 100, height: 100 }),
      encode: async () => new Blob(['x']),
    }
    await expect(preparePhoto(file('a.jpg', 'image/jpeg'), c)).resolves.toBeInstanceOf(File)
  })
})

describe('browserCodec', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('decode : createImageBitmap absent ou en échec rend PhotoError', async () => {
    vi.stubGlobal('createImageBitmap', undefined)
    await expect(browserCodec.decode(file('a.jpg', 'image/jpeg'))).rejects.toBeInstanceOf(PhotoError)
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('heic')))
    await expect(browserCodec.decode(file('a.heic', 'image/heic'))).rejects.toMatchObject({ userMessage: UNSUPPORTED_FORMAT })
  })

  it('decode : rend l\'image décodée', async () => {
    const bitmap = { width: 10, height: 20 }
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap))
    await expect(browserCodec.decode(file('a.jpg', 'image/jpeg'))).resolves.toBe(bitmap)
  })

  it('encode : dessine sur un canvas et sort un JPEG à la qualité demandée', async () => {
    const drawImage = vi.fn()
    const toBlob = vi.fn((cb: (b: Blob | null) => void) => cb(new Blob(['j'])))
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toBlob }
    const create = vi.spyOn(document, 'createElement').mockReturnValue(canvas as unknown as HTMLElement)
    const blob = await browserCodec.encode({ width: 4000, height: 3000 }, 1600, 1200, 0.85)
    expect(canvas.width).toBe(1600)
    expect(canvas.height).toBe(1200)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85)
    expect(blob).toBeInstanceOf(Blob)
    create.mockRestore()
  })

  it('encode : sans contexte 2D, rend null', async () => {
    const create = vi.spyOn(document, 'createElement').mockReturnValue({ getContext: () => null } as unknown as HTMLElement)
    expect(await browserCodec.encode({ width: 1, height: 1 }, 1, 1, 0.8)).toBeNull()
    create.mockRestore()
  })
})

describe('uploadErrorMessage', () => {
  it('413 et file-too-large : photo trop lourde pour le serveur', () => {
    expect(uploadErrorMessage({ status: 413 })).toBe('Photo trop lourde pour le serveur (5 Mo au maximum).')
    expect(uploadErrorMessage({ statusCode: 413 })).toContain('5 Mo')
    expect(uploadErrorMessage({ status: 422, data: { code: 'FILE_TOO_LARGE' } })).toContain('5 Mo')
    expect(uploadErrorMessage({ data: { code: 'file-too-large' } })).toContain('5 Mo')
  })

  it('INVALID_FILE_TYPE : format non pris en charge', () => {
    expect(uploadErrorMessage({ status: 422, data: { code: 'INVALID_FILE_TYPE' } })).toBe(UNSUPPORTED_FORMAT)
    expect(uploadErrorMessage({ data: { code: 'invalid-file-type' } })).toBe(UNSUPPORTED_FORMAT)
  })

  it('FILE_EMPTY et autres erreurs', () => {
    expect(uploadErrorMessage({ status: 400, data: { code: 'FILE_EMPTY' } })).toContain('vide')
    expect(uploadErrorMessage({ status: 500 })).toBe('Envoi de la photo impossible. Réessayez.')
    expect(uploadErrorMessage(null)).toBe('Envoi de la photo impossible. Réessayez.')
  })
})
