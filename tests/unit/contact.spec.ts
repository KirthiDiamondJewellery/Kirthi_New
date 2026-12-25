import { describe, expect, it } from 'vitest'
import { askAbout, atTheBoutiques, chats, fullNumber, tel, towns, whatsapp } from '@/lib/contact'

describe('phone numbers', () => {
  it('reads a number the way staff type it', () => {
    for (const typed of ['+91 98470 86990', '98470 86990', '098470-86990', '+919847086990', '919847086990', '0091 98470 86990', ' +91 (98470) 86990 ']) expect(fullNumber(typed)).toBe('919847086990')
    expect(fullNumber('0484 234 5678')).toBe('914842345678')
    expect(fullNumber('+971 50 123 4567')).toBe('971501234567')
  })
  it('does not guess at a number it cannot tell', () => {
    for (const typed of ['', null, undefined, '12345', '234 5678', 'call us', '+91']) expect(fullNumber(typed)).toBeNull()
  })
  it('can be dialled from abroad', () => {
    expect(tel('98470 86990')).toBe('tel:+919847086990')
    expect(tel('+91 98470 86990')).toBe('tel:+919847086990')
    expect(tel('1800 123 456')).toBe('tel:1800123456')
  })
})

describe('WhatsApp', () => {
  it('opens a chat with the first message written', () => {
    expect(whatsapp('98470 86990')).toBe('https://wa.me/919847086990')
    const link = new URL(whatsapp('98470 86990', askAbout('Ring “A & B”?', 'https://kirthidiamonds.com/shop/ring'))!)
    expect(link.searchParams.get('text')).toBe('Hello. I would like to ask about Ring “A & B”?: https://kirthidiamonds.com/shop/ring')
    expect(whatsapp('12345')).toBeNull()
  })
  it('leads to each boutique, and to the number of the house only when no boutique has one', () => {
    const kochi = { id: 1, locality: 'Kochi', whatsapp: '+91 98470 86990' }, calicut = { id: 2, locality: 'Calicut', whatsapp: null }
    expect(chats([kochi, calicut], '+91 90000 00000').map((c) => [c.label, c.href])).toEqual([['WhatsApp Kochi', 'https://wa.me/919847086990']])
    expect(chats([calicut], '+91 90000 00000').map((c) => [c.label, c.href])).toEqual([['WhatsApp', 'https://wa.me/919000000000']])
    expect(chats([calicut], null)).toEqual([])
  })
})

describe('the towns in a sentence', () => {
  it('names each once', () => {
    const at = (...names: string[]) => names.map((locality) => ({ locality }))
    expect(towns(at('Calicut', 'Kochi'))).toBe('Calicut and Kochi')
    expect(towns(at('Kochi', 'Kochi', 'Calicut'))).toBe('Kochi and Calicut')
    expect(atTheBoutiques(at('Kochi', 'Calicut'))).toBe('at the boutiques in Kochi and Calicut')
    expect(atTheBoutiques(at('Kochi'))).toBe('at the boutique in Kochi')
    expect(atTheBoutiques([])).toBe('')
  })
})
