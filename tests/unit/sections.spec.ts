import { existsSync, readdirSync, readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import { blocks } from '@/blocks'
import { drawings, sheet } from '../../scripts/draw-sections'
import config from '@/payload.config'

const pictureOf = (b: (typeof blocks)[number]) => (b.admin?.images?.thumbnail as { url: string; alt?: string } | undefined) ?? { url: '' }

describe('the window in which a section is chosen', () => {
  it('has a drawing for every section, three wide and two high, and no two alike', () => {
    expect(blocks.length).toBeGreaterThan(20)
    expect(blocks.filter((b) => !existsSync(`public${pictureOf(b).url}`) || !pictureOf(b).url).map((b) => b.slug)).toEqual([])
    const drawn = blocks.map((b) => readFileSync(`public${pictureOf(b).url}`, 'utf8'))
    expect(drawn.filter((d) => !d.includes('viewBox="0 0 180 120"'))).toEqual([])
    expect(new Set(drawn).size).toBe(blocks.length)
    // The name stands beneath each drawing, so a screen reader does not read it twice.
    expect(blocks.map((b) => pictureOf(b).alt).filter((alt) => alt !== '')).toEqual([])
  })
  it('shows the drawings as the script makes them, and keeps none that nobody uses', () => {
    for (const b of blocks) expect(readFileSync(`public${pictureOf(b).url}`, 'utf8'), b.slug).toBe(sheet(drawings[b.slug]))
    expect(readdirSync('public/admin').filter((f) => f.startsWith('section-')).sort()).toEqual(blocks.map((b) => `section-${b.slug}.svg`).sort())
  })
  it('puts them in groups, in the order in which a page is put together', () => {
    expect([...new Set(blocks.map((b) => b.admin?.group))]).toEqual(['Text', 'Pictures and films', 'Lists', 'The house', 'Contact', 'Space'])
  })
  it('asks for a section, not for a block', async () => {
    expect((await config).i18n.translations?.en).toMatchObject({ fields: { searchForBlock: 'Search for a section' } })
  })
})
