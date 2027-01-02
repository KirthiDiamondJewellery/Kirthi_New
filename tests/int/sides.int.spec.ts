import { getPayload, type Payload } from 'payload'
import { prerenderToNodeStream } from 'react-dom/static'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { default: PiecePage } = await import('@/app/(frontend)/shop/[slug]/page')

/** A piece that can be turned. The photographs are plain grounds, each a little darker than the one before. */
let payload: Payload, even: number[], lying: number
const draw = async (slug: string) => { let html = ''; for await (const part of (await prerenderToNodeStream(await PiecePage({ params: Promise.resolve({ slug }) }))).prelude) html += part; return html.replaceAll('<!-- -->', '') }
const photo = async (n: number, width = 300, height = 300) => {
  const data = await sharp({ create: { width, height, channels: 3, background: { r: 240 - n * 3, g: 230 - n * 3, b: 210 - n * 3 } } }).png().toBuffer()
  return (await payload.create({ collection: 'media', data: { alt: `From side ${n + 1}`, provenance: 'original', source: 'Test', takenOn: '2026-01-01' } as never, file: { data, mimetype: 'image/png', name: `side-${n}.png`, size: data.length } })).id
}
const publish = (ids: number[], more = {}) => payload.create({ collection: 'pieces', data: { name: 'A ring to turn', _status: 'published', spin: ids.map((item) => ({ item })), ...more } as never })
const said = (p: Promise<unknown>) => p.then(() => 'published', (e: Error) => e.message)

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['audit-log', 'pieces', 'media'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
  even = []; for (let i = 0; i < 9; i++) even.push(await photo(i)); lying = await photo(20, 400, 300)
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('the view of a piece from all sides', () => {
  it('goes on the site only with enough photographs of one size', async () => {
    expect(await said(publish(even.slice(0, 7)))).toBe('This cannot be published yet. The view from all sides needs at least 8 photographs, and 7 are there. Add the others, or take these out.')
    expect(await said(publish([...even.slice(0, 8), lying]))).toBe('This cannot be published yet. The photographs of the view from all sides have to be of one size. Row 9 differs from the first.')
    expect(await said(publish(Array.from({ length: 73 }, (_, i) => even[i % 9])))).toMatch(/takes 72 photographs at most, and 73 are there/)
    // A draft keeps whatever there is so far.
    expect((await payload.create({ collection: 'pieces', draft: true, data: { name: 'Begun', _status: 'draft', spin: even.slice(0, 2).map((item) => ({ item })) } as never })).spin).toHaveLength(2)
  })
  it('is one more stop in the gallery: its first photograph, and the addresses of the others for whoever turns it', async () => {
    const { slug, id } = await publish(even, { images: [{ image: lying, role: 'hero' }] }), html = await draw(slug!)
    expect(html).toMatch(/<span data-count="true">1<\/span> of 2<\/span>/)
    expect(html.match(/<img /g)).toHaveLength(2); expect(html).toContain('alt="From side 1"'); expect(html).not.toContain('side-1.png')
    // One that may no longer be shown is left out, and when too few are left there is no such view.
    await payload.update({ collection: 'media', id: even[3], data: { withheld: true } })
    expect(await draw(slug!)).toContain('alt="From side 1"')
    await payload.update({ collection: 'media', id: even[4], data: { withheld: true } })
    expect(await draw(slug!)).not.toContain('From side 1')
    await payload.delete({ collection: 'pieces', id })
  })
})
