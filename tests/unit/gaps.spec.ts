import { describe, expect, it } from 'vitest'
import { gapsIn } from '@/lib/gaps'

const words = (text: string, more = {}) => ({ type: 'text', version: 1, text, ...more })
const paragraph = (...children: unknown[]) => ({ type: 'paragraph', version: 1, children })
const text = (...children: unknown[]) => ({ root: { type: 'root', version: 1, children } })
const found = (value: unknown) => gapsIn(value).map((g) => `${g.path}: ${g.gap}`)

describe('gaps left in a prepared text', () => {
  it('are found wherever they stand, each with its place', () => {
    expect(found({ title: 'x', introduction: 'For [number of days], or [a week].', steps: [{ text: 'fine' }, { text: '[Name]' }] })).toEqual(['introduction: [number of days]', 'introduction: [a week]', 'steps.1.text: [Name]'])
    expect(found({ body: text(paragraph(words('A ring')), { type: 'list', version: 1, children: [{ type: 'listitem', version: 1, children: [words('about ₹[amount]')] }] }) })).toEqual([expect.stringMatching(/^body\.root\.children\.1\.children\.0.*: \[amount\]$/)])
  })
  it('are read across words in bold, a link and the end of a line', () => {
    expect(found(text(paragraph(words('₹[am'), words('ount', { format: 1 }), words(']'))))).toEqual([expect.stringMatching(/: \[amount\]$/)])
    expect(found(text(paragraph(words('['), { type: 'link', children: [words('address of the shop')], fields: { url: '/x' } }, words(']'))))).toEqual([expect.stringMatching(/: \[address of the shop\]$/)])
    expect(found(text(paragraph(words('[the'), { type: 'linebreak' }, words('day]'))))).toEqual([expect.stringMatching(/: \[the day\]$/)])
    // Two paragraphs are two texts: what opens in one is not closed by the other.
    expect(found(text(paragraph(words('An open [bracket')), paragraph(words('and a closed] one'))))).toEqual([])
  })
  it('are written in any script', () => expect(found({ introduction: 'വില [തുക] മുതൽ' })).toEqual(['introduction: [തുക]']))
  it('are not a note with a figure, an empty pair, brackets of an address, or what no visitor reads', () => {
    expect(found({ introduction: 'Since 1975 [1], [2, 3] and [].', more: 'See https://example.com/a[b]c for it.', blockType: '[x]', id: '[y]', at: new Date(), n: 3, none: null })).toEqual([])
  })
})
