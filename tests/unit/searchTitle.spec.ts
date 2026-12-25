import { describe, expect, it } from 'vitest'
import { searchTitle, titleNote } from '@/lib/searchTitle'

const HOUSE = 'Kirthi Diamond Jewellery'
describe('the title in a search result', () => {
  it('is the page’s own words and the name of the house, once', () => {
    expect(['Custom Jewellery', 'Celebrated craftsmanship.', 'Which should you choose?', ' The Boutique ', '', 'Kirthi Diamond Jewellery, bespoke in Kochi'].map((t) => searchTitle(t, HOUSE))).toEqual([
      'Custom Jewellery. Kirthi Diamond Jewellery', 'Celebrated craftsmanship. Kirthi Diamond Jewellery', 'Which should you choose? Kirthi Diamond Jewellery', 'The Boutique. Kirthi Diamond Jewellery', HOUSE, 'Kirthi Diamond Jewellery, bespoke in Kochi',
    ])
    expect(searchTitle('Diamonds in Kochi', HOUSE, true)).toBe('Diamonds in Kochi')
  })
  it('is counted with what the site adds, and only words of one’s own that are cut are a warning', () => {
    const note = (n: number, alone = false) => titleNote('x'.repeat(n), HOUSE, alone)
    expect(note(34)).toEqual({ ok: true, says: 'Title: 60 of about 60 characters, with the name of the house' })
    expect(note(45)).toEqual({ ok: true, says: 'Title: 45 characters, and 71 with the name of the house. About 60 are shown, so the name is cut.' })
    expect(note(61)).toEqual({ ok: false, says: 'Title: 87 of about 60 characters, with the name of the house. The end of your words is cut.' })
    expect([note(45, true), note(61, true)]).toEqual([{ ok: true, says: 'Title: 45 of about 60 characters' }, { ok: false, says: 'Title: 61 of about 60 characters. The end of your words is cut.' }])
  })
})
