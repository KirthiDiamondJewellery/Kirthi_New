import { describe, expect, it } from 'vitest'
import { codedSlug, madeFrom, slugify } from '@/lib/slug'

describe('slugify', () => {
  it('lowercases and hyphenates', () => expect(slugify('GIA vs IGI: Which Report?')).toBe('gia-vs-igi-which-report'))
  it('strips accents', () => expect(slugify('Élan Café')).toBe('elan-cafe'))
  it('collapses and trims hyphens', () => expect(slugify('  --A  &  B--  ')).toBe('a-b'))
  it('caps the length without a trailing hyphen', () => expect(slugify('a'.repeat(70) + ' b', 71)).toBe('a'.repeat(70)))
  it('returns an empty string for nothing usable', () => expect(slugify('!!!')).toBe(''))
})

it('entries without a name that are begun in the same moment each get an address of their own, which is known as one the site made', () => {
  const made = Array.from({ length: 500 }, () => codedSlug('piece'))
  expect(new Set(made).size).toBe(made.length)
  expect(made.filter((slug) => !madeFrom(slug, '', 'piece'))).toEqual([])
})
