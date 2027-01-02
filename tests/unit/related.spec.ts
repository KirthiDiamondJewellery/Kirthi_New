import { describe, expect, it } from 'vitest'
import { related } from '@/lib/related'

/** The list comes as the site has it: the newest first. */
const all = [
  { id: 1, category: 'Craft', tags: null }, { id: 2, category: 'Diamonds', tags: ['Solitaires'] }, { id: 3, category: 'Craft', tags: [' GIA ', 'solitaires', 'gia'] },
  { id: 4, category: 'Diamonds', tags: ['gold'] }, { id: 5, category: 'Diamonds' }, { id: 6, category: 'Craft', tags: ['certificates', 'GIA', 'Solitaires'] },
]
const ids = (a: { id: number; category?: string | null; tags?: string[] | null }, list = all) => related(a, list).map((x) => x.id)

describe('what an article leads on to, when nobody has chosen', () => {
  it('are those with most tags in common, whatever their capitals and spaces, then those of its category, then the newest', () => {
    expect(ids({ id: 9, category: 'Diamonds', tags: ['gia', 'Solitaires', 'Certificates'] })).toEqual([6, 3, 2])
    expect(ids({ id: 9, category: 'Diamonds', tags: ['gia'] })).toEqual([3, 6, 2])
  })
  it('stay as they were without a tag: its category first, then the newest', () => {
    expect(ids({ id: 9, category: 'Diamonds' })).toEqual([2, 4, 5])
    expect(ids({ id: 9, category: 'Diamonds', tags: ['', '  '] })).toEqual([2, 4, 5])
  })
  it('are never the article itself, and three at most', () => expect(ids({ id: 6, category: 'Craft', tags: ['GIA', 'solitaires'] })).toEqual([3, 2, 1]))
})
