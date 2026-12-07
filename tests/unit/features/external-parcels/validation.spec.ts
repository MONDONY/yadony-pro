import { describe, it, expect } from 'vitest'
import { parseWeightKg, checkPhoto, MAX_PHOTO_BYTES } from '@/features/external-parcels/lib/validation'

describe('parseWeightKg', () => {
  it.each([
    ['12,5', 12.5],
    ['12.5', 12.5],
    ['0,1', 0.1],
    [' 3 ', 3],
    ['9999,99', 9999.99],
    ['7,25', 7.25],
  ])('accepte %s', (raw, expected) => {
    expect(parseWeightKg(raw)).toBe(expected)
  })

  it.each(['', '0', '0,05', 'abc', '-3', '10000', '1,234', '1,2,3', '12 kg', '1e3'])('refuse « %s »', (raw) => {
    expect(parseWeightKg(raw)).toBeNull()
  })
})

describe('checkPhoto', () => {
  const file = (name: string, type: string, size = 1000) => {
    const f = new File(['x'], name, { type })
    Object.defineProperty(f, 'size', { value: size })
    return f
  }

  it('accepte JPEG, PNG et HEIC (type vide ou extension)', () => {
    expect(checkPhoto(file('a.jpg', 'image/jpeg'))).toBeNull()
    expect(checkPhoto(file('a.png', 'image/png'))).toBeNull()
    expect(checkPhoto(file('a.heic', 'image/heic'))).toBeNull()
    expect(checkPhoto(file('IMG_1.HEIC', ''))).toBeNull()
    expect(checkPhoto(file('IMG_1.heif', ''))).toBeNull()
  })

  it('refuse un autre format', () => {
    expect(checkPhoto(file('a.pdf', 'application/pdf'))).toBe('Format non pris en charge : JPEG, PNG ou HEIC.')
  })

  it('refuse une photo de plus de 10 Mo', () => {
    expect(checkPhoto(file('a.jpg', 'image/jpeg', MAX_PHOTO_BYTES + 1))).toBe('Photo trop lourde : 10 Mo au maximum.')
    expect(checkPhoto(file('a.jpg', 'image/jpeg', MAX_PHOTO_BYTES))).toBeNull()
  })
})
