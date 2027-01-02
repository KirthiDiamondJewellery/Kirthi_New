import { describe, expect, it } from 'vitest'
import { searchTitle, titleNote } from '@/lib/searchTitle'

const HOUSE = 'Kirthi Diamond Jewellery', BOTH = { name: HOUSE, shortName: 'Kirthi' }, FULL = { name: HOUSE }
describe('the title in a search result', () => {
  it('is the page’s own words and the name of the house, once', () => {
    expect(['Custom Jewellery', 'Celebrated craftsmanship.', 'Which should you choose?', ' The Boutique ', '', 'Kirthi Diamond Jewellery, bespoke in Kochi'].map((t) => searchTitle(t, BOTH))).toEqual([
      'Custom Jewellery. Kirthi Diamond Jewellery', 'Celebrated craftsmanship. Kirthi Diamond Jewellery', 'Which should you choose? Kirthi Diamond Jewellery', 'The Boutique. Kirthi Diamond Jewellery', HOUSE, 'Kirthi Diamond Jewellery, bespoke in Kochi',
    ])
    expect(searchTitle('Diamonds in Kochi', BOTH, true)).toBe('Diamonds in Kochi')
  })
  it('has the short name instead where the full one does not fit', () => {
    const long = 'How a solitaire is set, from the first drawing'
    expect(searchTitle(long, BOTH)).toBe(`${long}. Kirthi`)
    expect(searchTitle('x'.repeat(34), BOTH)).toBe(`${'x'.repeat(34)}. ${HOUSE}`)
    for (const shortName of [null, '', '  ', HOUSE]) expect(searchTitle(long, { name: HOUSE, shortName })).toBe(`${long}. ${HOUSE}`)
    // Who has written the short name already does not read it twice.
    expect(searchTitle('Why a stone is cut by hand in the workshop of Kirthi', BOTH)).toBe('Why a stone is cut by hand in the workshop of Kirthi')
  })
  it('says which of the two names is shown', () => {
    const note = (n: number) => titleNote('x'.repeat(n), BOTH)
    expect([note(34), note(45)]).toEqual([{ ok: true, says: 'Title: 60 of about 60 characters, with the name of the house' }, { ok: true, says: 'Title: 53 of about 60 characters, with the short name of the house, because the full one does not fit' }])
    expect(note(55)).toEqual({ ok: true, says: 'Title: 55 characters, and 63 with the short name of the house. About 60 are shown, so the name is cut.' })
    expect(note(61)).toEqual({ ok: false, says: 'Title: 69 of about 60 characters, with the short name of the house. The end of your words is cut.' })
  })
  it('is counted with what the site adds, and only words of one’s own that are cut are a warning', () => {
    const note = (n: number, alone = false) => titleNote('x'.repeat(n), FULL, alone)
    expect(note(34)).toEqual({ ok: true, says: 'Title: 60 of about 60 characters, with the name of the house' })
    expect(note(45)).toEqual({ ok: true, says: 'Title: 45 characters, and 71 with the name of the house. About 60 are shown, so the name is cut.' })
    expect(note(61)).toEqual({ ok: false, says: 'Title: 87 of about 60 characters, with the name of the house. The end of your words is cut.' })
    expect([note(45, true), note(61, true)]).toEqual([{ ok: true, says: 'Title: 45 of about 60 characters' }, { ok: false, says: 'Title: 61 of about 60 characters. The end of your words is cut.' }])
  })
})
