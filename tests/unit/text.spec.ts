import { describe, expect, it } from 'vitest'
import { addressLine, sentences, street, together } from '@/lib/text'

describe('words that are put together from several boxes', () => {
  it('are sentences, each with one mark at its end', () => {
    expect(sentences('On the bench', 'Photograph: the house')).toBe('On the bench. Photograph: the house')
    expect(sentences('Which one?', 'Read on')).toBe('Which one? Read on')
    expect(sentences('Which “fire”?', 'The house')).toBe('Which “fire”? The house')
    expect(sentences('Said and done.', null, ' ', 'More')).toBe('Said and done. More')
    expect([sentences('Alone'), sentences(null, 'Alone'), sentences(undefined, '')]).toEqual(['Alone', 'Alone', ''])
  })
  it('keep what belongs to a number beside it at the end of a line', () => {
    const tied = (s: string) => together(s).replaceAll('\u00a0', '_')
    expect(['Phone and WhatsApp are +91 98470 86990 in Kochi and +91 98470 86002 in Calicut.', 'Monday to Saturday, 10:00 to 19:00, and closed on Sunday', 'A solitaire takes 2 weeks, a bridal set 2 to 4 weeks.',
      'Under 2 g, above 0.30 carat, about 30 km away, and ₹ 1,20,000', 'By Pass Road, Palarivattom, Kochi 682024', 'Reports dated after 1 July 2010, read on 25 December 2026'].map(tied)).toEqual([
      'Phone and WhatsApp are +91_98470_86990 in Kochi and +91_98470_86002 in Calicut.', 'Monday to Saturday, 10:00_to_19:00, and closed on Sunday', 'A solitaire takes 2_weeks, a bridal set 2_to_4_weeks.',
      'Under 2_g, above 0.30_carat, about 30_km away, and ₹_1,20,000', 'By Pass Road, Palarivattom, Kochi_682024', 'Reports dated after 1_July 2010, read on 25_December 2026'])
    // Everything else stays as it was typed.
    for (const s of ['', 'In 1975 we had 2 grand doors and 12 lamps.', 'The Indian Standard IS 19469:2025', 'Between 2 and 4 of them, 7 mayflies']) expect(together(s)).toBe(s)
  })
  it('keep the lines of an address apart', () => {
    expect(street('61/11508A, Opposite Federal Bank\nPuthiyara')).toBe('61/11508A, Opposite Federal Bank, Puthiyara')
    expect(street(' 1 Test Road, \r\n\n Second floor ,\n')).toBe('1 Test Road, Second floor')
    expect(addressLine({ streetAddress: 'By Pass Road\nPalarivattom', locality: 'Kochi', postalCode: '682024' })).toBe('By Pass Road, Palarivattom, Kochi 682024')
    expect(addressLine({ streetAddress: '1 Test Road', locality: 'Kochi' })).toBe('1 Test Road, Kochi')
  })
})
