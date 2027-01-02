import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { mediaUsage } from '@/lib/mediaUsage'

let payload: Payload
const users: Record<string, { id: number; role: string; collection: 'users' }> = {}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
/** What the admin screen sends: every save says in the address whether it is a draft. */
const as = (role: string, query: Record<string, string> = {}) => ({ user: users[role] as never, overrideAccess: false, req: { user: users[role], query } as never })
const piece = (data: Record<string, unknown>, draft = false) => payload.create({ collection: 'pieces', data: data as never, draft })
const change = (id: number, data: Record<string, unknown>, draft = false) => payload.update({ collection: 'pieces', id, data: data as never, draft })
const redirects = async () => (await payload.find({ collection: 'redirects', sort: 'from', limit: 100 })).docs.map((r) => `${r.from} > ${r.to}`)
const live = (id: number) => payload.findByID({ collection: 'pieces', id, draft: false })

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'])
    users[role] = { ...(await payload.create({ collection: 'users', data: { email: `${role}@test.invalid`, password: 'test-password-1', role: role as never } })), collection: 'users' } as never
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('a copy of a published page', () => {
  it('has an address of its own and never takes the address of the original', async () => {
    const original = await piece({ name: 'Trellis ring', _status: 'published' })
    const copy = await payload.duplicate({ collection: 'pieces', id: original.id, draft: true, data: { _status: 'draft' } as never })
    expect(copy.slug).toBe('trellis-ring-2')
    expect(copy.publishedSlug ?? null).toBeNull()
    await change(copy.id, { name: 'Lattice ring', slug: copy.slug, _status: 'published' })
    expect((await live(copy.id)).slug).toBe('lattice-ring')
    expect((await live(original.id)).slug).toBe('trellis-ring')
    expect(await redirects()).toEqual([])
  })
  it('an address that another live page has been given since is never sent away', async () => {
    const first = await piece({ name: 'Holder', _status: 'published' })
    await change(first.id, { slug: 'first-holder', _status: 'draft' }) // taken down, and given another address
    const second = await piece({ name: 'Holder', _status: 'published' })
    expect(second.slug).toBe('holder')
    await change(first.id, { _status: 'published' })
    expect((await redirects()).filter((r) => r.startsWith('/shop/holder'))).toEqual([])
  })
})

describe('the address of a page', () => {
  it('follows the title from the empty page the admin opens with, until the first publish, and then stays', async () => {
    let p = await piece({ _status: 'draft' }, true) // “Create new” saves an empty page at once
    expect(p.slug).toMatch(/^piece-[a-z0-9]+$/)
    p = await change(p.id, { name: 'Tre', slug: p.slug, _status: 'draft' }, true)
    expect(p.slug).toBe('tre')
    p = await change(p.id, { name: 'Trefoil pendant', slug: p.slug, _status: 'draft' }, true)
    expect(p.slug).toBe('trefoil-pendant')
    p = await change(p.id, { name: 'Trefoil pendant', slug: p.slug, _status: 'published' })
    p = await change(p.id, { name: 'Clover pendant', slug: p.slug, _status: 'published' })
    expect(p).toMatchObject({ name: 'Clover pendant', slug: 'trefoil-pendant' })
  })
  it('keeps what someone wrote by hand', async () => {
    let p = await piece({ name: 'Emerald ring', _status: 'draft' }, true)
    p = await change(p.id, { name: 'Emerald ring', slug: 'The green one', _status: 'draft' }, true)
    expect(p.slug).toBe('the-green-one')
    p = await change(p.id, { name: 'Emerald ring in gold', slug: p.slug, _status: 'draft' }, true)
    expect(p.slug).toBe('the-green-one')
  })
  it('is numbered quietly while it follows the title, and refused in words when typed by hand', async () => {
    await piece({ name: 'Twin', _status: 'published' })
    let p = await piece({ _status: 'draft' }, true)
    p = await change(p.id, { name: 'Twin', slug: p.slug, _status: 'draft' }, true)
    expect(p.slug).toBe('twin-2')
    p = await change(p.id, { name: 'Twin stones', slug: p.slug, _status: 'draft' }, true)
    expect(p.slug).toBe('twin-stones')
    await expect(change(p.id, { name: 'Twin stones', slug: 'twin', _status: 'draft' }, true)).rejects.toThrow(/already in use/)
  })
  it('never stops someone who is still typing a title that begins with an address of the site', async () => {
    let p = await payload.create({ collection: 'pages', data: { _status: 'draft' } as never, draft: true })
    const type = async (title: string) => (p = await payload.update({ collection: 'pages', id: p.id, data: { title, slug: p.slug, _status: 'draft' } as never, draft: true })).slug
    expect(await type('Preview')).toBe('preview-2')
    expect(await type('Preview of the spring')).toBe('preview-of-the-spring')
    // The three pages whose words are written in the admin: an entry of that name holds them, for as long as the title is no more than that.
    expect(await type('Shop')).toBe('shop')
    expect(await type('Shop with us')).toBe('shop-with-us')
  })
  it('is cut between words when a title is long, and kept whole when it was typed by hand', async () => {
    const long = 'How to read a diamond report from two laboratories without a teacher and choose the stone that suits you'
    const a = await payload.create({ collection: 'journal', data: { title: long, _status: 'draft' } as never, draft: true })
    expect(a.slug.length).toBeLessThanOrEqual(80)
    expect(long.toLowerCase().replace(/ /g, '-').startsWith(a.slug + '-')).toBe(true)
    const typed = 'gia-vs-igi-certified-diamonds-which-certification-should-you-trust-when-buying-in-kerala-india'
    const b = await payload.create({ collection: 'journal', data: { title: 'Reports', slug: typed, _status: 'draft' } as never, draft: true })
    expect(b.slug).toBe(typed)
  })
  it('of a published page is not lost when the field is emptied', async () => {
    const p = await piece({ name: 'Kept', _status: 'published' })
    expect((await change(p.id, { name: 'Renamed', slug: '', _status: 'published' })).slug).toBe('kept')
  })
})

describe('a live page with a newer draft waiting', () => {
  const withDraft = async (name: string, extra: Record<string, unknown> = {}, dropped: Record<string, unknown> = {}) => {
    const p = await piece({ name, ...extra, _status: 'published' })
    await change(p.id, { name: `${name}, changed`, ...dropped, _status: 'draft' }, true)
    expect((await live(p.id))._status).toBe('published')
    return p
  }
  it('cannot be taken down or changed by a contributor, alone or in bulk', async () => {
    const p = await withDraft('Guarded')
    await expect(payload.update({ collection: 'pieces', id: p.id, data: { _status: 'draft' } as never, ...as('contributor') })).rejects.toThrow()
    await payload.update({ collection: 'pieces', where: { id: { equals: p.id } }, data: { _status: 'draft' } as never, ...as('contributor') }).catch(() => null)
    await expect(payload.update({ collection: 'pieces', id: p.id, data: { name: 'Straight in' } as never, ...as('contributor') })).rejects.toThrow()
    expect(await live(p.id)).toMatchObject({ _status: 'published', name: 'Guarded' })
    // They can still write on the draft.
    await payload.update({ collection: 'pieces', id: p.id, data: { name: 'By a contributor', _status: 'draft' } as never, draft: true, ...as('contributor', { draft: 'true' }) })
    expect((await live(p.id)).name).toBe('Guarded')
  })
  it('is taken down by an editor, and the record of changes says so', async () => {
    const p = await withDraft('Taken down')
    await payload.update({ collection: 'pieces', id: p.id, data: { _status: 'draft' } as never, ...as('editor') })
    expect((await live(p.id))._status).toBe('draft')
    const log = await payload.find({ collection: 'audit-log', where: { and: [{ area: { equals: 'pieces' } }, { document: { equals: String(p.id) } }] }, sort: '-at', limit: 1 })
    expect(log.docs[0].action).toBe('unpublished')
  })
  it('is taken down although the draft is half finished: by hand, on the date set for it, and never published that way', async () => {
    const half = { name: '', stones: [{ type: '' }] }
    const [byHand, onDate] = [await withDraft('Half finished one', {}, half), await withDraft('Half finished two', {}, half)]
    await payload.update({ collection: 'pieces', id: byHand.id, data: { _status: 'draft' } as never, ...as('editor') })
    const job = await payload.jobs.queue({ task: 'schedulePublish', input: { type: 'unpublish', doc: { relationTo: 'pieces', value: onDate.id }, user: { relationTo: 'users', value: users.editor.id } } as never })
    await payload.jobs.runByID({ id: job.id })
    for (const p of [byHand, onDate]) {
      expect((await live(p.id))._status).toBe('draft')
      // What was being written is still there, and so is the version that was on the site.
      expect(await payload.findByID({ collection: 'pieces', id: p.id, draft: true })).toMatchObject({ name: '', stones: [{ type: '' }] })
      const kept = (await payload.findVersions({ collection: 'pieces', where: { parent: { equals: p.id } }, limit: 0 })).docs
      expect(kept.some((v) => v.version._status === 'published' && v.version.name === p.name)).toBe(true)
      await expect(change(p.id, { _status: 'published' })).rejects.toThrow(/Name/)
    }
  })
  it('still guards the picture it shows, even when the draft has dropped it', async () => {
    const m = await payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'House', takenOn: '2026-01-01T00:00:00.000Z' } as never, file: { data: png, mimetype: 'image/png', name: 'shown.png', size: png.length } })
    const p = await withDraft('With a picture', { images: [{ image: m.id }] }, { images: [] })
    expect(await mediaUsage(payload, m.id)).toEqual([expect.objectContaining({ area: 'pieces', id: p.id, published: true })])
    await expect(payload.delete({ collection: 'media', id: m.id })).rejects.toThrow(/in use/)
    await expect(payload.update({ collection: 'media', id: m.id, data: { alt: '' } })).rejects.toThrow(/shown on the site/)
  })
})

describe('a draft that was never on the site', () => {
  it('lets go of a picture as soon as it no longer has it', async () => {
    const m = await payload.create({ collection: 'media', data: {} as never, file: { data: png, mimetype: 'image/png', name: 'given-up.png', size: png.length } })
    const p = await piece({ name: 'Begun with a picture', images: [{ image: m.id }], _status: 'draft' }, true)
    await expect(payload.delete({ collection: 'media', id: m.id })).rejects.toThrow('Remove it first from: Begun with a picture (pieces).')
    await change(p.id, { images: [], _status: 'draft' }, true)
    expect(await mediaUsage(payload, m.id)).toEqual([])
    expect((await payload.delete({ collection: 'media', id: m.id })).id).toBe(m.id)
  })
})

describe('an article', () => {
  let author: { id: number }
  beforeAll(async () => { author = await payload.create({ collection: 'authors', data: { name: 'Test author', credentials: 'Tester' } }) })
  it('is dated on the day it is first published, and keeps that date', async () => {
    const a = await payload.create({ collection: 'journal', data: { title: 'Begun early', summary: 'S.', directAnswer: 'A.', author: author.id, _status: 'draft' } as never, draft: true })
    expect(a.publishedOn ?? null).toBeNull()
    const p = await payload.update({ collection: 'journal', id: a.id, data: { _status: 'published' } as never })
    expect(p.publishedOn!.slice(0, 10)).toBe(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()))
    const again = await payload.update({ collection: 'journal', id: a.id, data: { summary: 'Changed later.', _status: 'published' } as never })
    expect(again.publishedOn).toBe(p.publishedOn)
    expect((await payload.duplicate({ collection: 'journal', id: a.id, draft: true, data: { _status: 'draft' } as never })).publishedOn ?? null).toBeNull()
  })
})
