import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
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
  it('is hidden from visitors until it is complete', async () => {
    const m = await payload.create({ collection: 'media', data: { peopleShown: 'A client', usageRights: 'Not cleared' }, file: file('private.png') })
    await expect(payload.findByID({ collection: 'media', id: m.id, overrideAccess: false })).rejects.toThrow()
    const ready = await payload.create({ collection: 'media', data: { ...complete, peopleShown: 'A client', usageRights: 'Cleared until 2030', aiNote: 'n/a' }, file: file('public.png') })
    const seen = (await payload.findByID({ collection: 'media', id: ready.id, overrideAccess: false })) as unknown as Record<string, unknown>
    expect(seen.alt).toBe('A ring')
    expect(seen.peopleShown).toBeUndefined()
    expect(seen.usageRights).toBeUndefined()
  })
})

describe('private notes', () => {
  it('consent details never reach a visitor', async () => {
    const doc = await payload.create({ collection: 'documents', data: { title: 'Consent form' }, file: file('consent.png') })
    const s = await payload.create({ collection: 'bridal-stories', data: { title: 'A wedding', consent: { confirmed: true, document: doc.id, notes: 'PRIVATE: surname withheld' }, _status: 'published' } as never })
    const seen = (await payload.findByID({ collection: 'bridal-stories', id: s.id, overrideAccess: false })) as unknown as Record<string, unknown>
    expect(seen.title).toBe('A wedding')
    expect(seen.consent).toBeUndefined()
  })
  it('redirect notes never reach a visitor', async () => {
    const r = await payload.create({ collection: 'redirects', data: { from: '/old-note', to: '/shop', note: 'internal reason' } })
    expect(((await payload.findByID({ collection: 'redirects', id: r.id, overrideAccess: false })) as unknown as Record<string, unknown>).note).toBeUndefined()
  })
})

describe('addresses', () => {
  it('a page, a policy and a boutique cannot share one address', async () => {
    await payload.create({ collection: 'pages', data: { title: 'Dup', slug: 'dup', _status: 'published' } as never })
    await expect(payload.create({ collection: 'policies', data: { title: 'Dup policy', slug: 'dup', body: { root: { type: 'root', children: [], direction: 'ltr', format: '', indent: 0, version: 1 } }, _status: 'draft' } as never, draft: true })).rejects.toThrow(/already in use/)
    await expect(payload.create({ collection: 'boutiques', data: { name: 'Dup shop', slug: 'dup', _status: 'draft' } as never, draft: true })).rejects.toThrow(/already in use/)
  })
  it('a page cannot take an address the site itself uses', async () => {
    for (const slug of ['shop', 'journal', 'admin', 'api/pieces', 'shop/some-piece', 'contact'])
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
  it('a boutique refuses impossible coordinates and times', async () => {
    const base = { name: 'Test shop', streetAddress: '1 Road', locality: 'Kochi', phone: '+910000000000', _status: 'published' }
    await expect(payload.create({ collection: 'boutiques', data: { ...base, latitude: 999, hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] } as never })).rejects.toThrow()
    await expect(payload.create({ collection: 'boutiques', data: { ...base, hours: [{ days: ['Monday'], opens: '25:99 <script>', closes: '19:00' }] } as never })).rejects.toThrow()
  })
})
