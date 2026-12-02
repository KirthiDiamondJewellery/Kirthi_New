import { describe, expect, it } from 'vitest'
import { findBanned, scanDocument } from '@/lib/bannedVocabulary'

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
