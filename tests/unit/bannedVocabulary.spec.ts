import { describe, expect, it } from 'vitest'
import { findBanned, scanDocument, UNLAWFUL } from '@/lib/bannedVocabulary'

const list = ['concierge', 'private viewing', 'private appointment']

describe('findBanned', () => {
  it('finds a banned term regardless of case', () => {
    expect(findBanned('Ask our Concierge today', list)).toEqual(['concierge'])
  })
  it('finds phrases across any whitespace', () => {
    expect(findBanned('Book a private\n  viewing', list)).toEqual(['private viewing'])
  })
  it('does not match inside another word', () => {
    expect(findBanned('conciergerie', ['concierge'])).toEqual([])
  })
  it('returns nothing for clean text', () => {
    expect(findBanned('Request a consultation', list)).toEqual([])
  })
  it('ignores empty entries in the list', () => {
    expect(findBanned('anything', ['', '  '])).toEqual([])
  })
  it('finds a term that is written with a hyphen, however the text writes it', () => {
    for (const text of ['A tailor-made ring', 'A tailor made ring', 'A tailor\u2011made ring']) expect(findBanned(text, ['Tailor-made'])).toEqual(['tailor-made'])
  })
})

describe('what the rules on fair trade do not allow', () => {
  const found = (text: string) => findBanned(text, UNLAWFUL)
  it('is found in the ways it is usually written', () => {
    for (const text of ['No refund on made-to-order pieces.', 'Made-to-order pieces are not refundable.', 'This amount is non-refundable.', 'It is non refundable.', 'A worn ring will not be taken back.', 'Sent at no extra charge.', 'With free delivery.', 'Free shipping in India'])
      expect(found(text), text).toHaveLength(1)
  })
  it('is not found in what the house does promise', () => {
    for (const text of ['The price includes GST and insured delivery within India.', 'We refund what you paid.', 'We take it back and refund you in full.', 'It costs you nothing.', 'You can cancel without charge.']) expect(found(text), text).toEqual([])
  })
})

describe('scanDocument', () => {
  it('reports the field path of each hit, including nested rich text', () => {
    const doc = {
      title: 'A private viewing',
      layout: [{ blockType: 'richText', body: { root: { children: [{ text: 'our concierge' }] } } }],
      slug: 'fine',
    }
    expect(scanDocument(doc, list)).toEqual([
      { path: 'title', term: 'private viewing' },
      { path: 'layout.0.body.root.children.0.text', term: 'concierge' },
    ])
  })
  it('skips system keys', () => {
    expect(scanDocument({ id: 'concierge', _status: 'concierge', createdAt: 'concierge' }, list)).toEqual([])
  })
})
