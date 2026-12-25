import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { bySlug, livePaths, people, publishedCommissions, publishedStories, techniques, timeline, wayBack } from '@/lib/cms'
import config from '@/payload.config'

/** Bridal stories, commissions and the lists of the house, as the site reads them and as a visitor may ask for them. */
let payload: Payload
let paper: number
// Whether someone is previewing is known only inside a request. Here the test says so.
const preview = vi.hoisted(() => ({ on: false }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: preview.on }) }))

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const file = (name: string) => ({ data: png, mimetype: 'image/png', name, size: png.length })
const visitor = { overrideAccess: false as const }
const both = ['bridal-stories', 'case-studies'] as const
const touched = ['redirects', 'pages', 'bridal-stories', 'case-studies', 'pieces', 'people', 'timeline', 'techniques', 'media', 'documents', 'users'] as const
const empty = async () => { for (const c of touched) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } }) }
const make = async (collection: (typeof touched)[number], data: Record<string, unknown>) => payload.create({ collection, data: data as never }) as unknown as Promise<{ id: number; slug: string }>
// The record holds words that are used nowhere else, so one trace of it anywhere is found.
const consent = () => ({ confirmed: true, document: paper, notes: 'PRIVATE-NOTE: surname withheld' })
const clean = (value: unknown) => { const t = JSON.stringify(value); expect(t).not.toMatch(/PRIVATE-NOTE|private-paper|Private paper/); expect(t).not.toContain('"consent"') }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await empty()
  paper = (await payload.create({ collection: 'documents', data: { title: 'Private paper' }, file: file('private-paper.png') })).id as number
}, 120_000)
afterAll(async () => { await empty(); await payload.db.destroy?.() })

describe('consent to publish', () => {
  it.each(both)('%s: nothing is published without both the tick and the document', async (collection) => {
    const missing = /Consent to publish must be confirmed, with the consent document attached/
    for (const part of [undefined, { confirmed: true }, { document: paper }, { confirmed: false, document: paper }]) await expect(make(collection, { title: 'Not agreed', consent: part, _status: 'published' })).rejects.toThrow(missing)
    const draft = await make(collection, { title: 'Agreed later', _status: 'draft' })
    await expect(payload.update({ collection, id: draft.id, data: { _status: 'published' } as never })).rejects.toThrow(missing)
    await payload.update({ collection, id: draft.id, data: { consent: consent(), _status: 'published' } as never })
    await expect(payload.update({ collection, id: draft.id, data: { consent: { confirmed: false, document: paper }, _status: 'published' } as never })).rejects.toThrow(missing)
  })

  it('what the site reads for a page never holds the record', async () => {
    const story = await make('bridal-stories', { title: 'Read by the site', consent: consent(), _status: 'published' })
    const commission = await make('case-studies', { title: 'Also read by the site', consent: consent(), _status: 'published' })
    const piece = await make('pieces', { name: 'Worn that day', bridalStories: [story.id], _status: 'published' })
    const page = await make('pages', { title: 'A page of stories', layout: [{ blockType: 'bridalSelection', mode: 'manual', stories: [story.id] }, { blockType: 'commissionSelection', mode: 'manual', commissions: [commission.id] }], _status: 'published' })
    for (const on of [false, true]) {
      preview.on = on
      const read = [await bySlug('bridal-stories', story.slug), await bySlug('case-studies', commission.slug), await bySlug('pieces', piece.slug), await bySlug('pages', page.slug)]
      expect(read.map((d) => d?.id)).toEqual([story.id, commission.id, piece.id, page.id])
      clean(read)
    }
    preview.on = false
    const lists = [await publishedStories(), await publishedCommissions()]
    expect(lists.every((l) => l.length > 0)).toBe(true)
    clean(lists)
  })

  it.each(both)('%s: a visitor gets nothing of it from the API, whatever is asked for', async (collection) => {
    const all = await payload.find({ collection, ...visitor, depth: 5 })
    expect(all.totalDocs).toBeGreaterThan(0)
    clean(all)
    clean(await payload.find({ collection, ...visitor, depth: 5, select: { title: true, consent: true } as never }))
    for (const c of ['pieces', 'pages'] as const) clean(await payload.find({ collection: c, ...visitor, depth: 5, populate: { [collection]: { title: true, consent: true } } as never }))
    // Nor can it be guessed at: neither a search nor an order by what the record says is answered.
    for (const where of [{ 'consent.notes': { like: 'PRIVATE' } }, { 'consent.confirmed': { equals: true } }, { 'consent.document': { equals: paper } }]) await expect(payload.find({ collection, ...visitor, where: where as never })).rejects.toThrow()
    await expect(payload.find({ collection, ...visitor, sort: 'consent.notes' })).rejects.toThrow()
    await expect(payload.findVersions({ collection, ...visitor })).rejects.toThrow()
  })

  it('the document itself is closed to visitors', async () => {
    await expect(payload.find({ collection: 'documents', ...visitor })).rejects.toThrow()
    await expect(payload.findByID({ collection: 'documents', id: paper, ...visitor })).rejects.toThrow()
  })
})

describe('on the site, and taken down', () => {
  it.each([['bridal-stories', '/brides/', publishedStories], ['case-studies', '/bespoke/', publishedCommissions]] as const)('%s: a draft is nowhere, a published one everywhere, one taken down nowhere again', async (collection, prefix, list) => {
    const d = await make(collection, { title: 'Here and gone', consent: consent(), _status: 'draft' })
    const seen = async () => [(await livePaths()).has(prefix + d.slug), (await list()).some((e) => e.id === d.id), Boolean(await bySlug(collection, d.slug)), (await payload.find({ collection, ...visitor, where: { id: { equals: d.id } } })).totalDocs === 1]
    expect(await seen()).toEqual([false, false, false, false])
    await payload.update({ collection, id: d.id, data: { _status: 'published' } as never })
    expect(await seen()).toEqual([true, true, true, true])
    await payload.update({ collection, id: d.id, data: { _status: 'draft' } as never })
    expect(await seen()).toEqual([false, false, false, false])
  })

  it('numbered entries come first, then the newest wedding', async () => {
    await payload.delete({ collection: 'bridal-stories', where: { id: { exists: true } } })
    for (const [title, more] of [['Older', { weddingDate: '2024-01-10' }], ['Second', { sortOrder: 2, weddingDate: '2020-01-10' }], ['Newer', { weddingDate: '2026-01-10' }], ['First', { sortOrder: 1 }]] as const) await make('bridal-stories', { title, ...more, consent: consent(), _status: 'published' })
    expect((await publishedStories()).map((s) => s.title)).toEqual(['First', 'Second', 'Newer', 'Older'])
  })

  it('a changed address leaves a redirect at the old one', async () => {
    const d = await make('case-studies', { title: 'First address', consent: consent(), _status: 'published' })
    await payload.update({ collection: 'case-studies', id: d.id, data: { slug: 'second-address', _status: 'published' } as never })
    expect((await payload.find({ collection: 'redirects', where: { from: { equals: '/bespoke/first-address' } } })).docs[0]).toMatchObject({ to: '/bespoke/second-address' })
  })

  it('the way back leads home until the page that lists the stories is published', async () => {
    expect((await wayBack('brides')).path).toBe('/')
    const page = await make('pages', { title: 'Our brides', slug: 'brides', _status: 'draft' })
    expect((await wayBack('brides')).path).toBe('/')
    await payload.update({ collection: 'pages', id: page.id, data: { _status: 'published' } })
    expect(await wayBack('brides')).toEqual({ name: 'Our brides', path: '/brides' })
  })
})

describe('the people, the dates and the techniques of the house', () => {
  it('stand in their order, and the dates in order of year', async () => {
    for (const [name, sortOrder] of [['Third', undefined], ['Second', 2], ['First', 1]] as const) { await make('people', { name, role: 'Setter', sortOrder }); await make('techniques', { name, explanation: 'How it is done.', sortOrder }) }
    for (const year of ['Today', '2006', 'Since 1975', '1989']) await make('timeline', { year, title: 'What happened' })
    expect((await people()).map((p) => p.name)).toEqual(['First', 'Second', 'Third'])
    expect((await techniques()).map((t) => t.name)).toEqual(['First', 'Second', 'Third'])
    expect((await timeline()).map((e) => e.year)).toEqual(['Since 1975', '1989', '2006', 'Today'])
  })

  it('the four blocks can be saved empty, and show the whole list unless told otherwise', async () => {
    const page = await make('pages', { title: 'Blocks of the house', layout: ['people', 'timeline', 'techniques', 'commissionSelection'].map((blockType) => ({ blockType })), _status: 'published' })
    const layout = (await payload.findByID({ collection: 'pages', id: page.id })).layout as { blockType: string; mode?: string }[]
    expect(layout.map((b) => [b.blockType, b.mode])).toEqual([['people', 'all'], ['timeline', 'all'], ['techniques', 'all'], ['commissionSelection', 'manual']])
  })

  it('a person whose portrait is not complete is not shown', async () => {
    const portrait = (await payload.create({ collection: 'media', data: { alt: 'A portrait' }, file: file('portrait.png') })).id
    await expect(make('people', { name: 'Not yet', role: 'Setter', portrait })).rejects.toThrow(/“portrait[^”]*” cannot be shown yet/)
  })
})
