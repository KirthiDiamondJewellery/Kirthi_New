import { getPayload, handleEndpoints, type Field, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as siteIndex } from '@/app/(frontend)/site-index/route'
import { Consent } from '@/components/admin/Consent'
import { bySlug, livePaths, people, previewing, publishedCommissions, publishedStories, techniques, timeline, wayBack } from '@/lib/cms'
import { shownElsewhere } from '@/lib/consent'
import { mediaUsage } from '@/lib/mediaUsage'
import { bannedInPublished } from '@/lib/publishedTexts'
import config from '@/payload.config'

/** Bridal stories, commissions and the lists of the house, as the site reads them and as a visitor may ask for them. */
let payload: Payload
let paper: number
// Whether someone is previewing is known only inside a request. Here the test says so.
const preview = vi.hoisted(() => ({ on: false, as: '' }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: preview.on }), headers: async () => new Headers(preview.as ? { authorization: `JWT ${preview.as}` } : {}) }))
// Every time the kept pages are refreshed.
const refreshed = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath: refreshed }))
// The button itself runs in the browser. Here it stands for itself.
vi.mock('@/components/admin/TakeBackConsent', () => ({ TakeBackConsent: () => 'THE BUTTON' }))

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const file = (name: string) => ({ data: png, mimetype: 'image/png', name, size: png.length })
const visitor = { overrideAccess: false as const }
const both = ['bridal-stories', 'case-studies'] as const
const touched = ['redirects', 'pages', 'bridal-stories', 'case-studies', 'pieces', 'people', 'timeline', 'techniques', 'media', 'documents', 'users'] as const
const empty = async () => { for (const c of touched) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } }) }
const make = async (collection: (typeof touched)[number], data: Record<string, unknown>) => payload.create({ collection, data: data as never }) as unknown as Promise<{ id: number; slug: string }>
// The record holds words that are used nowhere else, so one trace of it anywhere is found.
const consent = () => ({ confirmed: true, document: paper, notes: 'PRIVATE-NOTE: surname withheld' })
const complete = { alt: 'A picture', provenance: 'original' as const, source: 'Studio', takenOn: '2026-01-01' }
const picture = async (name: string, data = {}) => (await payload.create({ collection: 'media', data: { ...complete, ...data }, file: file(name) })).id as number
/** Asks the way the admin and everybody else does, over the net. There the flags in an address arrive as yes or no, not as words. */
const ask = async (method: string, path: string, token = '', data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `JWT ${token}` } : {}) }, body: data ? JSON.stringify(data) : undefined }) })
  return { status: r.status, text: await r.text() }
}
const signIn = async (email: string, role: 'owner' | 'contributor') => {
  await payload.create({ collection: 'users', data: { email, password: 'a long enough pass phrase', role } })
  return (JSON.parse((await ask('POST', '/users/login', '', { email, password: 'a long enough pass phrase' })).text) as { token: string }).token
}
const clean = (value: unknown) => { const t = JSON.stringify(value); expect(t).not.toMatch(/PRIVATE-NOTE|private-paper|Private paper/); expect(t).not.toContain('"consent"') }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await empty()
  paper = (await payload.create({ collection: 'documents', data: { title: 'Private paper', kind: 'Consent' }, file: file('private-paper.png') })).id as number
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
    // Nor does a photograph bring along who is in it and the paper in which they agree.
    const of = await picture('of-somebody.png', { consentPaper: paper, peopleShown: 'PRIVATE-NOTE: a guest', usageRights: 'PRIVATE-NOTE: until the summer' })
    const story = await make('bridal-stories', { title: 'Read by the site', hero: of, gallery: [{ item: of }], consent: consent(), _status: 'published' })
    const commission = await make('case-studies', { title: 'Also read by the site', finished: [{ item: of }], consent: consent(), _status: 'published' })
    const piece = await make('pieces', { name: 'Worn that day', bridalStories: [story.id], _status: 'published' })
    const page = await make('pages', { title: 'A page of stories', layout: [{ blockType: 'image', media: of }, { blockType: 'bridalSelection', mode: 'manual', stories: [story.id] }, { blockType: 'commissionSelection', mode: 'manual', commissions: [commission.id] }], _status: 'published' })
    // As a visitor, and as somebody signed in who looks at a preview.
    for (const as of ['', await signIn('previews@stories.invalid', 'owner')]) {
      Object.assign(preview, { on: Boolean(as), as })
      expect(await previewing()).toBe(Boolean(as))
      const read = [await bySlug('bridal-stories', story.slug), await bySlug('case-studies', commission.slug), await bySlug('pieces', piece.slug), await bySlug('pages', page.slug)]
      expect(read.map((d) => d?.id)).toEqual([story.id, commission.id, piece.id, page.id])
      clean(read)
    }
    Object.assign(preview, { on: false, as: '' })
    const lists = [await publishedStories(), await publishedCommissions()]
    expect(lists.every((l) => l.length > 0)).toBe(true)
    clean(lists)
  })

  it.each(both)('%s: a visitor gets nothing from the API, whatever is asked for', async (collection) => {
    const id = (await payload.find({ collection, where: { _status: { equals: 'published' } } })).docs[0].id
    for (const path of ['', `/${id}`, '?depth=5', '?select[consent]=true', '?select[weddingDate]=true', '?sort=consent.notes', '?where[consent.notes][like]=PRIVATE', '/versions?depth=2']) expect([path, (await ask('GET', `/${collection}${path}`)).status]).toEqual([path, 403])
    for (const other of ['pieces', 'pages', 'media', 'documents', 'redirects', 'people', 'timeline', 'techniques']) expect([other, (await ask('GET', `/${other}?depth=5`)).status]).toEqual([other, 403])
  })

  it('the document itself is closed to visitors', async () => {
    await expect(payload.find({ collection: 'documents', ...visitor })).rejects.toThrow()
    await expect(payload.findByID({ collection: 'documents', id: paper, ...visitor })).rejects.toThrow()
  })
})

describe('a client who takes back their consent', () => {
  const back = (collection: string, id: number, token: string) => ask('POST', `/${collection}/${id}/consent-taken-back`, token)
  const off = async (id: number) => { const m = await payload.findByID({ collection: 'media', id }); return [Boolean(m.withheld), m.readyToPublish] }
  it.each(both)('%s: the page, and the pictures no other page shows, are off the site with one step', async (collection) => {
    const token = await signIn(`takes-back-${collection}@stories.invalid`, 'owner')
    const [main, before, shared, still] = [await picture('main-one.png'), await picture('shown-before.png'), await picture('also-elsewhere.png'), await picture('still-of-film.png')]
    const film = await picture('film-of-day.png', { alt: 'A film', poster: still })
    await payload.db.updateOne({ collection: 'media', id: film, data: { mimeType: 'video/mp4' } })
    const pictures = (...ids: number[]) => (collection === 'bridal-stories' ? { gallery: ids.map((item) => ({ item })) } : { finished: ids.map((item) => ({ item })) })
    const told = await make(collection, { title: 'Told for a while', ...pictures(main, before), consent: consent(), _status: 'published' })
    await payload.update({ collection, id: told.id, data: { ...pictures(main, shared, film), _status: 'published' } as never })
    await make('pages', { title: 'Another page', layout: [{ blockType: 'image', media: shared }], _status: 'published' })
    refreshed.mockClear()

    expect(await back(collection, told.id, token)).toEqual({ status: 200, text: JSON.stringify({ off: 4 }) })
    expect(await bySlug(collection, told.slug)).toBeNull()
    expect((await livePaths()).has((collection === 'bridal-stories' ? '/brides/' : '/bespoke/') + told.slug)).toBe(false)
    expect(refreshed).toHaveBeenCalledWith('/', 'layout')
    for (const id of [main, before, film, still]) expect([id, await off(id)]).toEqual([id, [true, false]])
    // What another page shows stays, and the admin names it: a person decides.
    expect(await off(shared)).toEqual([false, true])
    expect((await shownElsewhere(payload, collection, told.id)).filter((p) => p.places.length).map((p) => [p.picture.id, p.places.map((u) => u.title)])).toEqual([[shared, ['Another page']]])
    const log = (await payload.find({ collection: 'audit-log', where: { and: [{ area: { equals: collection } }, { document: { equals: String(told.id) } }] }, sort: '-id', limit: 1 })).docs[0]
    expect(log).toMatchObject({ action: 'consent taken back', userEmail: `takes-back-${collection}@stories.invalid` })

    // It cannot come back by mistake. With a new paper, and once the day is cleared, it can.
    await expect(payload.update({ collection, id: told.id, data: { _status: 'published' } as never })).rejects.toThrow(/took back their consent on \d+ \w+ \d{4}\./)
    await payload.update({ collection, id: told.id, data: { ...pictures(shared), consent: { ...consent(), takenBackOn: null }, _status: 'published' } as never })
    expect((await bySlug(collection, told.slug))?.id).toBe(told.id)
  })

  it('may be described in any words: no visitor reads the notes of the staff', async () => {
    const told = await make('bridal-stories', { title: 'With a note', consent: { ...consent(), notes: 'Signed after a private consultation. [Ask her about the film.]' }, _status: 'published' })
    expect((await bySlug('bridal-stories', told.slug))?.id).toBe(told.id)
    expect((await bannedInPublished(payload, ['private consultation'])).map((f) => f.title)).toEqual([])
    await payload.delete({ collection: 'bridal-stories', id: told.id })
  })

  it.each(both)('%s: an earlier version, from when they still agreed, does not bring the page back', async (collection) => {
    const token = await signIn(`restores-${collection}@stories.invalid`, 'owner')
    const told = await make(collection, { title: 'Words only', consent: consent(), _status: 'published' })
    await payload.update({ collection, id: told.id, data: { title: 'Words only, changed', _status: 'published' } as never })
    expect((await back(collection, told.id, token)).status).toBe(200)
    const agreed = (await payload.findVersions({ collection: collection as 'bridal-stories', where: { and: [{ parent: { equals: told.id } }, { 'version._status': { equals: 'published' } }] } })).docs[0]
    const again = await ask('POST', `/${collection}/versions/${agreed.id}`, token)
    expect([again.status, again.text]).toEqual([400, expect.stringContaining('took back their consent')])
    expect(await bySlug(collection, told.slug)).toBeNull()
    // As a draft it may come back, to be read again. The day stays with it.
    expect((await ask('POST', `/${collection}/versions/${agreed.id}?draft=true`, token)).status).toBe(200)
    expect((await payload.findByID({ collection: collection as 'bridal-stories', id: told.id, draft: true })).consent?.takenBackOn).toMatch(/T12:00:00.000Z$/)
    expect(await bySlug(collection, told.slug)).toBeNull()
  })

  it.each(both)('%s: the page comes down although a change to it is half finished', async (collection) => {
    const token = await signIn(`half-${collection}@stories.invalid`, 'owner')
    const told = await make(collection, { title: 'Being changed', consent: consent(), _status: 'published' })
    expect((await ask('PATCH', `/${collection}/${told.id}?draft=true&autosave=true`, token, { title: '', layout: [{ blockType: 'pullQuote' }], _status: 'draft' })).status).toBe(200)
    expect(await back(collection, told.id, token)).toEqual({ status: 200, text: JSON.stringify({ off: 0 }) })
    expect(await bySlug(collection, told.slug)).toBeNull()
  })

  it('is heard whatever the entry holds, also something that a later rule would no longer allow', async () => {
    const token = await signIn('old-rules@stories.invalid', 'owner')
    const told = await make('bridal-stories', { title: 'From before a rule', consent: consent(), _status: 'published' })
    const newest = (await payload.findVersions({ collection: 'bridal-stories', where: { parent: { equals: told.id } }, sort: '-updatedAt', limit: 1, depth: 0 })).docs[0]
    await payload.db.updateVersion({ collection: 'bridal-stories', id: newest.id, versionData: { ...newest, version: { ...newest.version, title: null } } as never })
    await expect(payload.update({ collection: 'bridal-stories', id: told.id, data: { _status: 'published' } as never })).rejects.toThrow(/Title/)
    expect((await back('bridal-stories', told.id, token)).status).toBe(200)
    expect(await bySlug('bridal-stories', told.slug)).toBeNull()
  })

  it('is heard for an entry in the trash as well: its photographs would still answer at their own addresses', async () => {
    const token = await signIn('from-the-trash@stories.invalid', 'owner'), photograph = await picture('of-the-day.png')
    const told = await make('bridal-stories', { title: 'Deleted first', hero: photograph, consent: consent(), _status: 'published' })
    expect((await ask('PATCH', `/bridal-stories/${told.id}`, token, { deletedAt: new Date().toISOString() })).status).toBe(200)
    expect(await off(photograph)).toEqual([false, true])
    expect(await back('bridal-stories', told.id, token)).toEqual({ status: 200, text: JSON.stringify({ off: 1 }) })
    expect(await off(photograph)).toEqual([true, false])
    const lies = await payload.findByID({ collection: 'bridal-stories', id: told.id, trash: true, draft: true })
    expect([Boolean(lies.deletedAt), lies.consent?.takenBackOn]).toEqual([true, expect.stringMatching(/T12:00:00.000Z$/)])
    // Its page in the trash still names what is left to decide.
    expect((await shownElsewhere(payload, 'bridal-stories', told.id)).map((p) => p.picture.id)).toEqual([photograph])
    // Brought back, it is a draft. To be on the site again it needs a new paper.
    const bring = async (_status: string) => { const r = await ask('PATCH', `/bridal-stories/${told.id}?trash=true`, token, { deletedAt: null, _status }); return [r.status, /took back their consent/.test(r.text), await bySlug('bridal-stories', told.slug)] }
    expect([await bring('published'), await bring('draft')]).toEqual([[400, true, null], [200, false, null]])
  })

  it('is not done while a photograph that no page shows still answers: the screen says so, and the same step takes it off', async () => {
    const token = await signIn('half-done@stories.invalid', 'owner'), [first, second, shared] = [await picture('first-of-three.png'), await picture('second-of-three.png'), await picture('third-of-three.png')]
    const told = await make('bridal-stories', { title: 'Broken off', gallery: [first, second, shared].map((item) => ({ item })), consent: consent(), _status: 'published' })
    const other = await make('pages', { title: 'Another page', layout: [{ blockType: 'image', media: shared }], _status: 'published' })
    const entry = () => payload.findByID({ collection: 'bridal-stories', id: told.id, draft: true, depth: 0 })
    const card = async (role = 'owner') => renderToStaticMarkup(await Consent({ payload, id: told.id, collectionSlug: 'bridal-stories', data: await entry(), user: { role } })).replace(/<[^>]+>/g, ' ')
    const all = /so is every photograph and film of it that no other page shows/

    // It breaks off after the first photograph, as it does when the host ends a request that takes too long.
    const update = payload.update.bind(payload)
    const broken = vi.spyOn(payload, 'update').mockImplementation(((a: { collection: string; id: number }) => (a.collection === 'media' && a.id === second ? Promise.reject(new Error('no answer')) : update(a as never))) as never)
    expect((await back('bridal-stories', told.id, token)).text).toMatch(/not be taken off with it: “second-of-three[^“]*”\. Try once more/)
    broken.mockRestore()
    await payload.update({ collection: 'bridal-stories', id: told.id, data: { consent: { ...consent(), takenBackOn: '2026-01-05T12:00:00.000Z' }, _status: 'draft' } as never })
    expect(await card()).toMatch(/second-of-three.*THE BUTTON/)
    expect(await card()).not.toMatch(all)
    expect(await card('contributor')).toMatch(/second-of-three(?!.*THE BUTTON).*Tell one of them now/)
    expect(await back('bridal-stories', told.id, token)).toEqual({ status: 200, text: JSON.stringify({ off: 1 }) })
    // The day stays the one on which the client said it.
    expect((await entry()).consent?.takenBackOn).toBe('2026-01-05T12:00:00.000Z')
    expect(await card()).toMatch(all)

    // What another page showed is taken from there, which is not yet off the site.
    await payload.update({ collection: 'pages', id: other.id, data: { layout: [], _status: 'published' } as never })
    expect(await off(shared)).toEqual([false, true])
    expect(await card()).toMatch(/third-of-three.*THE BUTTON/)
    expect(await back('bridal-stories', told.id, token)).toEqual({ status: 200, text: JSON.stringify({ off: 1 }) })
    expect(await card()).not.toMatch(/of-three|THE BUTTON/)
  })

  it('is heard by the owner and editors only, also when nothing was published yet', async () => {
    const [owner, contributor] = [await signIn('owner-hears@stories.invalid', 'owner'), await signIn('contributor-hears@stories.invalid', 'contributor')]
    const draft = await make('bridal-stories', { title: 'Not published yet', _status: 'draft' })
    expect((await back('bridal-stories', draft.id, '')).status).toBe(403)
    expect((await back('bridal-stories', draft.id, contributor)).status).toBe(403)
    // Nor can a contributor write or clear the day by hand.
    await ask('PATCH', `/bridal-stories/${draft.id}?draft=true`, contributor, { consent: { takenBackOn: '2026-01-05T12:00:00.000Z' }, _status: 'draft' })
    const day = async () => (await payload.findByID({ collection: 'bridal-stories', id: draft.id, draft: true })).consent?.takenBackOn
    expect(await day()).toBeFalsy()
    expect((await back('bridal-stories', draft.id, owner)).status).toBe(200)
    expect(await day()).toMatch(/T12:00:00.000Z$/)
    expect((await back('bridal-stories', 999_999, owner)).status).toBe(404)
  })
})

describe('pictures extended with AI in the story of a client', () => {
  it('are shown only when the consent says that it covers them', async () => {
    const original = await picture('as-taken.png'), wider = await picture('wider.png', { provenance: 'ai-extended', sourceOriginal: original, aiTool: 'A tool', aiNote: 'The ground was made wider.', approved: true })
    await payload.db.updateOne({ collection: 'media', id: wider, data: { approvedBy: 'The owner', approvedOn: '2026-01-02T12:00:00.000Z', readyToPublish: true } })
    const told = { title: 'With a wider picture', hero: wider, _status: 'published' }
    await expect(make('bridal-stories', { ...told, consent: consent() })).rejects.toThrow(/“wider[^”]*”: extended with AI, and the consent does not say that it covers this/)
    const story = await make('bridal-stories', { ...told, consent: { ...consent(), coversAi: true } })
    expect((await bySlug('bridal-stories', story.slug))?.id).toBe(story.id)
    // Taking the consent back takes the original with it, which the page never showed itself.
    const token = await signIn('ai-owner@stories.invalid', 'owner')
    expect((await ask('POST', `/bridal-stories/${story.id}/consent-taken-back`, token)).text).toBe(JSON.stringify({ off: 2 }))
  })
  it('need no such word where no client is shown', async () => {
    const extended = (await payload.find({ collection: 'media', where: { provenance: { equals: 'ai-extended' } }, limit: 1 })).docs[0]
    await payload.update({ collection: 'media', id: extended.id, data: { withheld: false } })
    await payload.update({ collection: 'media', id: (extended.sourceOriginal as { id: number }).id, data: { withheld: false } })
    expect((await make('pages', { title: 'A page of the house', layout: [{ blockType: 'image', media: extended.id }], _status: 'published' })).id).toBeTruthy()
  })
})

describe('on the site, and taken down', () => {
  it.each([['bridal-stories', '/brides/', publishedStories], ['case-studies', '/bespoke/', publishedCommissions]] as const)('%s: a draft is nowhere, a published one everywhere, one taken down nowhere again', async (collection, prefix, list) => {
    const d = await make(collection, { title: 'Here and gone', consent: consent(), _status: 'draft' })
    const seen = async () => [(await livePaths()).has(prefix + d.slug), (await list()).some((e) => e.id === d.id), Boolean(await bySlug(collection, d.slug))]
    expect(await seen()).toEqual([false, false, false])
    await payload.update({ collection, id: d.id, data: { _status: 'published' } as never })
    expect(await seen()).toEqual([true, true, true])
    await payload.update({ collection, id: d.id, data: { _status: 'draft' } as never })
    expect(await seen()).toEqual([false, false, false])
  })

  it('numbered entries come first, then the newest wedding, then those without a date', async () => {
    await payload.delete({ collection: 'bridal-stories', where: { id: { exists: true } } })
    for (const [title, more] of [['Undated', {}], ['Older', { weddingDate: '2024-01-10' }], ['Second', { sortOrder: 2, weddingDate: '2020-01-10' }], ['Newer', { weddingDate: '2026-01-10' }], ['First', { sortOrder: 1 }]] as const) await make('bridal-stories', { title, ...more, consent: consent(), _status: 'published' })
    expect((await publishedStories()).map((s) => s.title)).toEqual(['First', 'Second', 'Newer', 'Older', 'Undated'])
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

describe('a story on the site while a change to it is waiting', () => {
  const token: Record<string, string> = {}
  let story: { id: number; slug: string }, main: number, still: number, film: number
  const at = (flags = '') => `/bridal-stories/${story.id}${flags}`
  const onSite = async () => (await payload.findByID({ collection: 'bridal-stories', id: story.id, draft: false, depth: 0 })) as unknown as { _status: string; quote?: string; hero: number | null }
  const actions = async () => (await payload.find({ collection: 'audit-log', where: { and: [{ area: { equals: 'bridal-stories' } }, { document: { equals: String(story.id) } }] }, sort: 'id', limit: 100 })).docs.map((l) => l.action)
  beforeAll(async () => {
    for (const role of ['owner', 'contributor'] as const) token[role] = await signIn(`${role}@stories.invalid`, role)
    main = await picture('main.png'); still = await picture('still.png')
    // The kind of a file is read from what is in it, so a picture is made first and called a film afterwards.
    film = await picture('film.png', { alt: 'A film', poster: still })
    await payload.db.updateOne({ collection: 'media', id: film, data: { mimeType: 'video/mp4' } })
  })
  beforeEach(async () => {
    story = await make('bridal-stories', { title: 'With a change waiting', hero: main, films: [{ item: film }], consent: consent(), _status: 'published' })
    // The admin does this two seconds after somebody has typed.
    expect((await ask('PATCH', at('?draft=true&autosave=true'), token.owner, { quote: 'Not ready yet.', hero: null, films: [], _status: 'draft' })).status).toBe(200)
    refreshed.mockClear()
  })
  afterEach(async () => { await payload.delete({ collection: 'bridal-stories', where: { id: { exists: true } } }) })

  it('stays as it is, and no page is refreshed, while drafts are saved', async () => {
    for (const who of ['owner', 'contributor']) for (const flags of ['?draft=true&autosave=true', '?draft=true']) expect((await ask('PATCH', at(flags), token[who], { quote: `By the ${who}.`, _status: 'draft' })).status).toBe(200)
    expect(await onSite()).toMatchObject({ _status: 'published', hero: main })
    expect((await onSite()).quote ?? null).toBeNull()
    expect(refreshed).not.toHaveBeenCalled()
    // What is saved by itself while somebody types is not in the record of changes. The two drafts saved on purpose are, and
    // that the contributor went on in the owner's draft.
    expect(await actions()).toEqual(['created', 'updated', 'updated', 'updated'])
  })
  it('is not taken down, changed or published by a contributor', async () => {
    for (const [flags, data] of [['', { _status: 'draft' }], ['?autosave=true', { _status: 'draft' }], ['', { quote: 'Straight in.' }], ['?draft=true', { _status: 'published' }], ['', { _status: 'published' }]] as const) expect((await ask('PATCH', at(flags), token.contributor, data)).status).toBeGreaterThanOrEqual(400)
    expect(await onSite()).toMatchObject({ _status: 'published', hero: main })
    expect(refreshed).not.toHaveBeenCalled()
  })
  it('is gone from every kept page at once when the owner takes it down, and the record says so', async () => {
    expect((await ask('PATCH', at(), token.owner, { _status: 'draft' })).status).toBe(200)
    expect((await onSite())._status).toBe('draft')
    expect(refreshed).toHaveBeenCalledWith('/', 'layout')
    expect((await actions()).at(-1)).toBe('unpublished')
  })
  it('is gone just as fast when a date set for it takes it down, or when it is deleted', async () => {
    await payload.update({ collection: 'bridal-stories', id: story.id, data: { _status: 'draft' } as never }) // what the timed job does
    expect(refreshed).toHaveBeenCalledTimes(1)
    await payload.delete({ collection: 'bridal-stories', id: story.id })
    expect(refreshed).toHaveBeenCalledTimes(2)
  })
  it('keeps the photograph, the film, the still of the film and the signed paper it needs', async () => {
    for (const [collection, id] of [['media', main], ['media', film], ['media', still], ['documents', paper]] as const) {
      const r = await ask('DELETE', `/${collection}/${id}`, token.owner)
      expect([id, r.status]).toEqual([id, 400])
      expect(r.text).toMatch(collection === 'documents' ? /This paper belongs to With a change waiting/ : id === still ? /poster frame of the film/ : /in use and cannot be deleted\. Remove it first from: /)
    }
    expect((await ask('PATCH', `/media/${main}`, token.owner, { alt: '' })).text).toMatch(/shown on the site/)
    expect((await ask('PATCH', `/media/${main}`, token.contributor, { alt: 'Other words' })).status).toBe(403)
    // The still is on the site because the film is, in this story.
    expect(await mediaUsage(payload, still)).toEqual([expect.objectContaining({ area: 'bridal-stories', id: story.id, published: true })])
  })
  it('lets go of them once it is deleted, and of the addresses it had', async () => {
    const old = `/brides/${story.slug}`
    await payload.update({ collection: 'bridal-stories', id: story.id, data: { slug: 'another-address', _status: 'published' } as never })
    const known = async () => (await (await siteIndex()).text()).includes(old)
    expect(await known()).toBe(true)
    await payload.update({ collection: 'bridal-stories', id: story.id, data: { _status: 'draft' } as never })
    expect(await known()).toBe(false) // taken down: nobody is told what it was called
    await payload.delete({ collection: 'bridal-stories', id: story.id })
    expect((await payload.find({ collection: 'redirects', where: { from: { equals: old } } })).totalDocs).toBe(0)
    const own = await picture('own.png')
    expect((await ask('DELETE', `/media/${own}`, token.owner)).status).toBe(200)
  })
  it('is announced once more when it is hidden from search engines, and then no longer', async () => {
    const sent: string[] = []
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => { sent.push(...(JSON.parse(String(init.body)) as { urlList: string[] }).urlList); return new Response() })
    for (const [k, v] of [['INDEXNOW_KEY', 'test'], ['NEXT_PUBLIC_SITE_URL', 'https://house.test'], ['VERCEL_ENV', '']]) vi.stubEnv(k, v)
    // The tick is saved by itself as a draft first. Only then somebody presses Publish.
    const tick = async () => { await ask('PATCH', at('?draft=true&autosave=true'), token.owner, { hero: main, seo: { noindex: true }, _status: 'draft' }); expect((await ask('PATCH', at(), token.owner, { hero: main, seo: { noindex: true }, _status: 'published' })).status).toBe(200) }
    await tick()
    expect(sent).toEqual([`https://house.test/brides/${story.slug}`])
    await tick()
    expect(sent).toHaveLength(1)
    vi.unstubAllGlobals(); vi.unstubAllEnvs()
  })
})

describe('the record of changes, which outlives what it tells of', () => {
  it('holds no name of a client, only what was changed and its number', async () => {
    const name = 'Zuleikha Panikkar', slug = 'zuleikha-panikkar'
    const portrait = await picture(`${slug}.png`, { peopleShown: name })
    const signed = (await payload.create({ collection: 'documents', data: { title: `Consent of ${name}`, kind: 'Consent' }, file: file(`${slug}-consent.png`) })).id
    const own = { title: `The wedding of ${name}`, slug, consent: { confirmed: true, document: signed }, _status: 'published' }
    const story = await make('bridal-stories', { ...own, hero: portrait }), commission = await make('case-studies', own)
    for (const [c, d] of [['bridal-stories', story], ['case-studies', commission]] as const) await payload.update({ collection: c, id: d.id, data: { slug: `for-${slug}`, _status: 'published' } as never })
    const quote = await payload.create({ collection: 'testimonials', data: { source: name, text: 'It was ready in time.' } })
    for (const [collection, id] of [['bridal-stories', story.id], ['case-studies', commission.id], ['testimonials', quote.id], ['media', portrait], ['documents', signed]] as const) await payload.delete({ collection, id })
    const lines = (await payload.find({ collection: 'audit-log', limit: 0, pagination: false })).docs
    expect(lines.filter((l) => /zuleikha|panikkar/i.test(JSON.stringify(l)))).toEqual([])
    const said = lines.map((l) => `${l.action} ${l.area} ${l.document}`)
    for (const line of [`published bridal-stories ${story.id}`, `deleted case-studies ${commission.id}`, `created testimonials ${quote.id}`, `deleted media ${portrait}`, `created documents ${signed}`]) expect(said).toContain(line)
    expect(said.some((t) => /^created redirects \d+$/.test(t))).toBe(true)
  })
})

describe('in the admin', () => {
  it('every day is typed and shown with the day first', async () => {
    const wrong: string[] = []
    const look = (fields: Field[], where: string) => { for (const f of fields) {
      if (f.type === 'date' && f.admin?.date?.displayFormat !== 'dd/MM/yyyy' && f.admin?.date?.pickerAppearance !== 'dayAndTime' && !f.admin?.hidden) wrong.push(`${where}.${f.name}`)
      if (f.type === 'tabs') f.tabs.forEach((t) => look(t.fields, where))
      else if (f.type === 'blocks') f.blocks.forEach((b) => look(b.fields, `${where}.${b.slug}`))
      else if ('fields' in f) look(f.fields, where)
    } }
    // The accounts have only the dates Payload keeps for itself.
    for (const c of [...payload.config.collections, ...payload.config.globals]) if (!c.slug.startsWith('payload-') && c.slug !== 'users') look(c.fields, c.slug)
    expect(wrong).toEqual([])
  })
  it('a page that already stands beneath /brides can still be saved and taken down, but no new one is put there', async () => {
    // Put into the database past the rule, as one that was made before there was a rule.
    const page = await payload.db.create({ collection: 'pages', data: { title: 'A guide', slug: 'brides/guide', publishedSlug: 'brides/guide', _status: 'published' } })
    expect((await payload.update({ collection: 'pages', id: page.id, data: { title: 'A guide, corrected', slug: 'brides/guide', _status: 'published' } as never })).slug).toBe('brides/guide')
    await expect(payload.update({ collection: 'pages', id: page.id, data: { slug: 'bespoke/guide' } as never })).rejects.toThrow(/custom commissions/)
    expect((await payload.update({ collection: 'pages', id: page.id, data: { _status: 'draft' } as never }))._status).toBe('draft')
  })
  it.each([['bridal-stories', /^story-[a-z0-9]+$/], ['case-studies', /^commission-[a-z0-9]+$/]] as const)('%s: a title in Malayalam gets an address that says what it is', async (collection, address) => {
    expect((await make(collection, { title: 'തൃശ്ശൂരിലെ വിവാഹം', _status: 'draft' })).slug).toMatch(address)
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
