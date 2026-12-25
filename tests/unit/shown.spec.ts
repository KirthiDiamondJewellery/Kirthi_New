import { describe, expect, it } from 'vitest'
import { shown } from '@/lib/shown'

const now = new Date('2026-12-25T06:00:00Z')
const picture = (id: number, more = {}) => ({ id, filename: `p${id}.webp`, mimeType: 'image/webp', url: `/p${id}.webp`, readyToPublish: true, ...more })
const entry = (id: number, state: string, more = {}) => ({ id, name: `Entry ${id}`, _status: state, ...more })

describe('what of an entry may be drawn', () => {
  it('leaves out pictures that are not finished, were taken off the site, or may no longer be used', () => {
    const page = { title: 'x', hero: picture(1, { readyToPublish: false }), images: [{ id: 'a', image: picture(2) }, { id: 'b', image: picture(3, { withheld: true }) }], gallery: [picture(4), picture(5, { rightsExpire: '2026-12-24T12:00:00.000Z' }), picture(6, { rightsExpire: '2026-12-25T00:00:00.000Z' })] }
    const out = shown(page, { now })
    expect(out.hero).toBeNull()
    expect(out.images.map((i) => i.image?.id ?? null)).toEqual([2, null])
    expect(out.gallery.map((g) => g.id)).toEqual([4, 6])
    expect(page.hero.id).toBe(1)
  })
  it('keeps the smaller sizes of a picture that may be shown, for the blurred one stands there until it has loaded', () => {
    const sizes = { thumb: { filename: 'p1-320x400.webp', mimeType: 'image/webp', url: '/p1-320x400.webp' }, blur: { filename: 'p1-24x30.webp', mimeType: 'image/webp', url: '/p1-24x30.webp' } }
    const out = shown({ hero: picture(1, { sizes }), film: picture(2, { mimeType: 'video/mp4', poster: picture(3, { sizes }) }), other: picture(4, { sizes, withheld: true }), sizes: '52 to 56' }, { now })
    expect(out.hero).toMatchObject({ sizes })
    expect(out.film).toMatchObject({ poster: { sizes } })
    expect([out.other, out.sizes]).toEqual([null, '52 to 56'])
  })
  it('leaves out the poster frame of a film that is not finished, and keeps the film', () => {
    const film = picture(7, { mimeType: 'video/mp4', poster: picture(8, { readyToPublish: false }) })
    expect(shown({ film }, { now }).film).toMatchObject({ id: 7, poster: null })
  })
  it('leaves out what is not published, by itself, in lists, in blocks and in running text', () => {
    const doc = { collection: entry(1, 'draft'), pieces: [entry(2, 'published'), entry(3, 'draft')], layout: [{ blockType: 'boutiqueCard', boutiques: [entry(4, 'draft', { phone: '1' })] }], text: { root: { children: [{ type: 'link', fields: { doc: { relationTo: 'pages', value: entry(5, 'draft') } } }, { type: 'upload', relationTo: 'media', value: picture(6, { readyToPublish: false }) }] } } }
    const out = shown(doc, { now })
    expect(out.collection).toBeNull()
    expect(out.pieces.map((p) => p.id)).toEqual([2])
    expect(JSON.stringify(out)).not.toMatch(/Entry [1345]|p6/)
    const seen = shown(doc, { drafts: true, now })
    expect(JSON.stringify(seen)).toMatch(/Entry 1.*Entry 3.*Entry 4.*Entry 5/)
    expect(JSON.stringify(seen)).not.toMatch(/p6/)
  })
  it('takes only what is called published, and nothing out of the trash', () => {
    const doc = { pieces: [entry(1, 'published'), { id: 2, name: 'Entry 2', _status: null }, entry(3, 'published', { deletedAt: '2026-12-20T10:00:00.000Z' })], authors: [{ id: 4, name: 'Entry 4' }, { id: 5, name: 'Entry 5', deletedAt: '2026-12-20T10:00:00.000Z' }] }
    const out = shown(doc, { now })
    expect([out.pieces.map((p) => p.id), out.authors.map((a) => a.id)]).toEqual([[1], [4]])
    // Whoever looks at a preview sees what is waiting, but not what was thrown away.
    const seen = shown(doc, { drafts: true, now })
    expect([seen.pieces.map((p) => p.id), seen.authors.map((a) => a.id)]).toEqual([[1, 2], [4]])
  })
  it('never hands out a paper, whatever points to it', () => {
    const doc = { certificateFile: { id: 1, filename: 'report.pdf', mimeType: 'application/pdf', url: '/api/documents/file/report.pdf' } }
    expect(shown(doc, { drafts: true, now }).certificateFile).toBeNull()
  })
  it('looks at every entry of a list, keeps the order, and leaves plain values alone', () => {
    const list = [{ id: 1, name: 'a', cover: picture(1) }, { id: 2, name: 'b', cover: picture(2, { readyToPublish: false }), at: '2026-01-01', n: 0, none: null }]
    expect(shown(list, { now })).toEqual([list[0], { ...list[1], cover: null }])
    expect(shown(null, { now })).toBeNull()
  })
})
