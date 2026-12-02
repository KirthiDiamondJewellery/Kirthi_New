import { describe, expect, it } from 'vitest'
import { slugify } from '@/lib/slug'

describe('slugify', () => {
  it('lowercases and hyphenates', () => expect(slugify('GIA vs IGI: Which Report?')).toBe('gia-vs-igi-which-report'))
  it('strips accents', () => expect(slugify('Élan Café')).toBe('elan-cafe'))
  it('collapses and trims hyphens', () => expect(slugify('  --A  &  B--  ')).toBe('a-b'))
  it('caps the length without a trailing hyphen', () => expect(slugify('a'.repeat(70) + ' b', 71)).toBe('a'.repeat(70)))
  it('returns an empty string for nothing usable', () => expect(slugify('!!!')).toBe(''))
})
