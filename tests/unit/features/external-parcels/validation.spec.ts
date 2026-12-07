import { describe, it, expect } from 'vitest'
import { parseWeightKg } from '@/features/external-parcels/lib/validation'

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
