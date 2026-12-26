import { renderToStaticMarkup } from 'react-dom/server'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import config from '@/payload.config'

/** Each test here repeats something the independent review managed to do, and proves it can no longer be done. */
let payload: Payload
const users: Record<string, { id: number | string; collection: 'users' }> = {}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const file = (name: string) => ({ data: png, mimetype: 'image/png', name, size: png.length })
const as = (role: string) => ({ user: users[role] as never, overrideAccess: false })
const complete = { alt: 'A ring', provenance: 'original' as const, source: 'Studio', takenOn: '2026-01-01' }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['audit-log', 'redirects', 'pieces', 'pages', 'policies', 'boutiques', 'bridal-stories', 'media', 'documents', 'users'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
  for (const role of ['owner', 'editor', 'contributor']) users[role] = { ...(await payload.create({ collection: 'users', data: { email: `${role}@review.invalid`, password: 'test-password-1', role: role as never } })), collection: 'users' } as never
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('a contributor and published work', () => {
  it('cannot unpublish a published piece, alone or in bulk', async () => {
    const p = await payload.create({ collection: 'pieces', data: { name: 'Published ring', _status: 'published' } as never })
    await expect(payload.update({ collection: 'pieces', id: p.id, data: { _status: 'draft' } as never, ...as('contributor') })).rejects.toThrow(/Contributors can save a draft/)
    const bulk = await payload.update({ collection: 'pieces', where: { id: { in: [p.id] } }, data: { _status: 'draft' } as never, ...as('contributor') })
    expect(bulk.errors.length).toBe(1)
    expect((await payload.findByID({ collection: 'pieces', id: p.id }))._status).toBe('published')
  })
  it('an editor still can', async () => {
    const p = await payload.create({ collection: 'pieces', data: { name: 'Another ring', _status: 'published' } as never })
    expect((await payload.update({ collection: 'pieces', id: p.id, data: { _status: 'draft' } as never, ...as('editor') }))._status).toBe('draft')
  })
})

describe('settings pages', () => {
  it('refuse banned words on the home page, navigation and site settings', async () => {
    await expect(payload.updateGlobal({ slug: 'home', data: { headline: 'Concierge craft.' }, ...as('editor') })).rejects.toThrow(/does not use “concierge”/)
    await expect(payload.updateGlobal({ slug: 'navigation', data: { menu: [{ label: 'Concierge', link: '/shop' }] }, ...as('editor') })).rejects.toThrow(/does not use/)
    await expect(payload.updateGlobal({ slug: 'site-settings', data: { defaultDescription: 'Private viewing by appointment.' }, ...as('owner') })).rejects.toThrow(/does not use/)
  })
  it('the home page has no draft state a visitor could be shown', async () => {
    const h = await payload.updateGlobal({ slug: 'home', data: { headline: 'Celebrated craftsmanship.' }, ...as('editor') })
    expect((h as unknown as Record<string, unknown>)._status).toBeUndefined()
  })
})

describe('media that is on the site', () => {
  it('cannot have its alt text or provenance removed, and cannot be deleted', async () => {
    const m = await payload.create({ collection: 'media', data: complete, file: file('shown.png') })
    await payload.create({ collection: 'pieces', data: { name: 'Shows an image', images: [{ image: m.id }], _status: 'published' } as never })
    await expect(payload.update({ collection: 'media', id: m.id, data: { alt: '', provenance: null } as never, ...as('editor') })).rejects.toThrow(/must stay complete/)
    await expect(payload.update({ collection: 'media', id: m.id, data: { caption: 'Edited' }, ...as('contributor') })).rejects.toThrow(/An editor or the owner changes it/)
    await expect(payload.delete({ collection: 'media', id: m.id, ...as('editor') })).rejects.toThrow(/in use/)
  })
  it('has its own words checked', async () => {
    await expect(payload.create({ collection: 'media', data: { ...complete, alt: 'Our concierge at a private viewing' }, file: file('words.png') })).rejects.toThrow(/does not use/)
  })
  it('keeps its record, with the names and rights in it, inside the house, finished or not', async () => {
    const waiting = await payload.create({ collection: 'media', data: { peopleShown: 'A client', usageRights: 'Not cleared' }, file: file('private.png') })
    const ready = await payload.create({ collection: 'media', data: { ...complete, peopleShown: 'A client', usageRights: 'Cleared until 2030', aiNote: 'n/a' }, file: file('public.png') })
    for (const m of [waiting, ready]) await expect(payload.findByID({ collection: 'media', id: m.id, overrideAccess: false })).rejects.toThrow()
    expect((await payload.findByID({ collection: 'media', id: ready.id, ...as('contributor') })).peopleShown).toBe('A client')
  })
})

describe('private notes', () => {
  it('consent details never reach a visitor', async () => {
    const doc = await payload.create({ collection: 'documents', data: { title: 'Consent form' }, file: file('consent.png') })
    const s = await payload.create({ collection: 'bridal-stories', data: { title: 'A wedding', consent: { confirmed: true, document: doc.id, notes: 'PRIVATE: surname withheld' }, _status: 'published' } as never })
    await expect(payload.findByID({ collection: 'bridal-stories', id: s.id, overrideAccess: false })).rejects.toThrow()
  })
  it('redirect notes never reach a visitor', async () => {
    const r = await payload.create({ collection: 'redirects', data: { from: '/old-note', to: '/shop', note: 'internal reason' } })
    await expect(payload.findByID({ collection: 'redirects', id: r.id, overrideAccess: false })).rejects.toThrow()
  })
})

describe('addresses', () => {
  it('a page, a policy and a boutique cannot share one address', async () => {
    await payload.create({ collection: 'pages', data: { title: 'Dup', slug: 'dup', _status: 'published' } as never })
    await expect(payload.create({ collection: 'policies', data: { title: 'Dup policy', slug: 'dup', body: { root: { type: 'root', children: [], direction: 'ltr', format: '', indent: 0, version: 1 } }, _status: 'draft' } as never, draft: true })).rejects.toThrow(/already in use/)
    await expect(payload.create({ collection: 'boutiques', data: { name: 'Dup shop', slug: 'dup', _status: 'draft' } as never, draft: true })).rejects.toThrow(/already in use/)
  })
  it('a page cannot take an address the site itself uses', async () => {
    // The three that hold the words of a page the site makes itself are in frames.int.spec.ts.
    for (const slug of ['admin', 'api/pieces', 'shop/some-piece', 'journal/feed.xml', 'gold-rate'])
      await expect(payload.create({ collection: 'pages', data: { title: 'Clash', slug, _status: 'draft' } as never, draft: true })).rejects.toThrow(/already used by the site/)
  })
  it('a name with no Latin letters still gets an address', async () => {
    const p = await payload.create({ collection: 'pieces', data: { name: 'വജ്ര മോതിരം', _status: 'published' } as never })
    expect(p.slug).toMatch(/^piece-[a-z0-9]+$/)
  })
  it('two pieces with the same name get different addresses', async () => {
    const a = await payload.create({ collection: 'pieces', data: { name: 'Twin ring', _status: 'published' } as never })
    const b = await payload.create({ collection: 'pieces', data: { name: 'Twin ring', _status: 'published' } as never })
    expect([a.slug, b.slug]).toEqual(['twin-ring', 'twin-ring-2'])
  })
  it('a newly published piece is not hidden by an old redirect from its address', async () => {
    const a = await payload.create({ collection: 'pieces', data: { name: 'Alpha ring', _status: 'published' } as never })
    await payload.update({ collection: 'pieces', id: a.id, data: { slug: 'gamma-ring', _status: 'published' } as never })
    expect((await payload.find({ collection: 'redirects', where: { from: { equals: '/shop/alpha-ring' } } })).totalDocs).toBe(1)
    await payload.create({ collection: 'pieces', data: { name: 'Alpha ring', slug: 'alpha-ring', _status: 'published' } as never })
    expect((await payload.find({ collection: 'redirects', where: { from: { equals: '/shop/alpha-ring' } } })).totalDocs).toBe(0)
  })
  it('the home page cannot be redirected, and nothing redirects off-site by a double slash', async () => {
    await expect(payload.create({ collection: 'redirects', data: { from: '/', to: '/shop' } })).rejects.toThrow(/home page/)
    await expect(payload.create({ collection: 'redirects', data: { from: '/x', to: '//evil.example.com/phish' } })).rejects.toThrow(/full address/)
  })
  it('a redirect cannot send a page of the site away, nor lead to a page that is not there', async () => {
    const add = (from: string, to: string) => payload.create({ collection: 'redirects', data: { from, to }, ...as('editor') })
    await expect(add('/shop?product=aurora', '/journal')).rejects.toThrow(/question mark/)
    await expect(add('/shop', '/journal')).rejects.toThrow(/There is a page at \/shop/)
    await expect(add('/old-heritage', '/heritage-page')).rejects.toThrow(/no published page/)
    await payload.create({ collection: 'pages', data: { title: 'Heritage page', slug: 'heritage-page', _status: 'published' } as never })
    expect((await add('/Old-Heritage/', '/heritage-page')).from).toBe('/old-heritage')
    await expect(add('/heritage-page', '/shop')).rejects.toThrow(/There is a page at \/heritage-page/)
    // The remark is changed without typing the addresses again.
    const r = await add('/post/*', '/journal')
    expect((await payload.update({ collection: 'redirects', id: r.id, data: { note: 'The old blog' }, ...as('editor') })).to).toBe('/journal')
  })
  it('of the old site are loaded once, keep what somebody changed, and rest until their page is there', async () => {
    const { loadOldAddresses } = await import('@/lib/loadOldAddresses')
    const { OLD_ADDRESSES } = await import('@/data/oldAddresses')
    const { redirectProblem } = await import('@/lib/redirects')
    const rules = OLD_ADDRESSES.map(([from, to]) => ({ from, to }))
    for (const r of rules) expect([r.from, redirectProblem(r, rules.filter((x) => x !== r))]).toEqual([r.from, null])
    const count = async () => (await payload.count({ collection: 'redirects' })).totalDocs
    const before = await count(), first = await loadOldAddresses(payload)
    expect(await count()).toBe(before + first.added.length)
    const about = (await payload.find({ collection: 'redirects', where: { from: { equals: '/about' } } })).docs[0]
    await payload.update({ collection: 'redirects', id: about.id, data: { to: '/heritage-page' } })
    expect((await loadOldAddresses(payload)).added).toEqual([])
    // A rule that still waits for its page can be given a remark; leading it to a page that is not there is refused as before.
    const waits = (await payload.find({ collection: 'redirects', where: { from: { equals: '/portfolio' } } })).docs[0]
    const edit = (data: object) => payload.update({ collection: 'redirects', id: waits.id, data: { from: waits.from, to: waits.to, ...data }, ...as('editor') })
    expect((await edit({ note: 'Asked about in March' })).note).toBe('Asked about in March')
    await expect(edit({ to: '/also-not-there' })).rejects.toThrow(/no published page/)
    expect((await payload.findByID({ collection: 'redirects', id: about.id })).to).toBe('/heritage-page')
    const seen = renderToStaticMarkup(await Dashboard({ payload, user: { role: 'editor' } as never }))
    expect(seen).toMatch(/Old addresses that lead nowhere yet/)
    expect(seen).not.toContain('>/about<')
  })
  it('a boutique refuses impossible coordinates and times', async () => {
    const base = { name: 'Test shop', streetAddress: '1 Road', locality: 'Kochi', phone: '+91 90000 00000', _status: 'published' }
    const add = (data: object) => payload.create({ collection: 'boutiques', data: { ...base, latitude: 9.99, longitude: 76.3, hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], ...data } as never }).then((b) => b._status, (e: { data?: { errors?: { path: string }[] } }) => e.data?.errors?.map((x) => x.path))
    expect(await add({ latitude: 999 })).toEqual(['latitude'])
    expect(await add({ hours: [{ days: ['Monday'], opens: '25:99 <script>', closes: '19:00' }] })).toContain('hours.0.opens')
    expect(await add({})).toBe('published')
  })
})
