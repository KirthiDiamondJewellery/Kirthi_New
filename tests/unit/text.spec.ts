import { describe, expect, it } from 'vitest'
import { addressLine, sentences, street, withHouse } from '@/lib/text'

describe('words that are put together from several boxes', () => {
  it('are sentences, each with one mark at its end', () => {
    expect(sentences('On the bench', 'Photograph: the house')).toBe('On the bench. Photograph: the house')
    expect(sentences('Which one?', 'Read on')).toBe('Which one? Read on')
    expect(sentences('Which “fire”?', 'The house')).toBe('Which “fire”? The house')
    expect(sentences('Said and done.', null, ' ', 'More')).toBe('Said and done. More')
    expect([sentences('Alone'), sentences(null, 'Alone'), sentences(undefined, '')]).toEqual(['Alone', 'Alone', ''])
  })
  it('name the house once behind a title', () => {
    expect(withHouse('GIA or IGI: which should you choose?', 'The House')).toBe('GIA or IGI: which should you choose? The House')
    expect(withHouse('The Boutique', 'The House')).toBe('The Boutique. The House')
    expect(withHouse('Celebrated craftsmanship.', 'The House')).toBe('Celebrated craftsmanship. The House')
    expect(withHouse('Rings by The House, Kochi', 'The House')).toBe('Rings by The House, Kochi')
  })
  it('keep the lines of an address apart', () => {
    expect(street('61/11508A, Opposite Federal Bank\nPuthiyara')).toBe('61/11508A, Opposite Federal Bank, Puthiyara')
    expect(street(' 1 Test Road, \r\n\n Second floor ,\n')).toBe('1 Test Road, Second floor')
    expect(addressLine({ streetAddress: 'By Pass Road\nPalarivattom', locality: 'Kochi', postalCode: '682024' })).toBe('By Pass Road, Palarivattom, Kochi 682024')
    expect(addressLine({ streetAddress: '1 Test Road', locality: 'Kochi' })).toBe('1 Test Road, Kochi')
  })
})
