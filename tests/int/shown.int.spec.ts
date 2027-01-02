import { readFileSync } from 'fs'
import { getPayload, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as nightly } from '@/app/(frontend)/housekeeping/route'
import { Dashboard } from '@/components/admin/Dashboard'
import { Media, stillOf } from '@/components/Media'
import { keepHouse } from '@/lib/housekeeping'
import { mayBeShown } from '@/lib/mediaRules'
import { sourceOf } from '@/lib/pictures'
import { flushProblems } from '@/lib/problems'
import { bannedInPublished } from '@/lib/publishedTexts'
import { shown } from '@/lib/shown'
import config from '@/payload.config'

/** The rules about pictures, papers and earlier versions, asked the way somebody would go round them. */
let payload: Payload
const users: Record<string, { id: number | string; role: string; name?: string | null; collection: 'users' }> = {}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const film = readFileSync(new URL('../film.mp4', import.meta.url))
let n = 0
const file = (name = `shown-${++n}.png`) => ({ data: png, mimetype: 'image/png', name, size: png.length })
const movie = () => ({ data: film, mimetype: 'video/mp4', name: `shown-${++n}.mp4`, size: film.length })
const as = (role: string) => ({ user: users[role] as never, overrideAccess: false })
const details = { alt: 'A ring', provenance: 'original', source: 'Studio', takenOn: '2026-01-01' } as const
const picture = (data = {}, f = file()) => payload.create({ collection: 'media', data: { ...details, ...data }, file: f })
const page = (title: string, image: number) => payload.create({ collection: 'pages', data: { title, _status: 'published', layout: [{ blockType: 'image', media: image }] } as never })
const said = async (p: Promise<unknown>) => p.then(() => 'nothing was refused', (e: Error) => e.message)
/** What stands beneath the boxes, where the message only names them. */
const beneath = async (p: Promise<unknown>) => p.then(() => [], (e: { data: { errors: { message: string }[] } }) => e.data.errors.map((x) => x.message))

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['audit-log', 'redirects', 'pieces', 'pages', 'policies', 'boutiques', 'journal', 'bridal-stories', 'case-studies', 'authors', 'media', 'documents', 'enquiries', 'users'] as const)
    await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
  await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [{ term: 'concierge' }] } })
  await payload.updateGlobal({ slug: 'home', data: { kicker: 'A house of diamonds', signaturePiece: null, signatureDrawing: null, layout: [] } as never })
  for (const role of ['owner', 'editor', 'contributor']) {
    const u = await payload.create({ collection: 'users', data: { email: `${role}@shown.invalid`, name: `Name of the ${role}`, password: 'test-password-1', role: role as never } })
    users[role] = { ...u, collection: 'users' } as never
  }
}, 120_000)
afterAll(async () => {
  await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [] } })
  await payload.updateGlobal({ slug: 'home', data: { signaturePiece: null, signatureDrawing: null, layout: [] } as never })
  await payload.db.destroy?.()
})

describe('an earlier version of the home page', () => {
  const version = async (kicker: string) => (await payload.findGlobalVersions({ slug: 'home', where: { 'version.kicker': { equals: kicker } }, limit: 1, sort: '-updatedAt' })).docs[0].id
  const now = async () => (await payload.findGlobal({ slug: 'home', depth: 0 })).kicker

  it('is not brought back when it holds a word that has been banned since', async () => {
    await payload.updateGlobal({ slug: 'home', data: { kicker: 'A quiet salon in Kochi' }, ...as('owner') })
    await payload.updateGlobal({ slug: 'home', data: { kicker: 'A house in Kochi' }, ...as('owner') })
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [{ term: 'concierge' }, { term: 'quiet salon' }] }, ...as('owner') })
    expect(await said(payload.restoreGlobalVersion({ slug: 'home', id: await version('A quiet salon in Kochi'), ...as('owner') }))).toMatch(/does not use “quiet salon”/)
    expect(await now()).toBe('A house in Kochi')
  })
  it('is not brought back with a picture that is no longer complete', async () => {
    const m = await picture()
    await payload.updateGlobal({ slug: 'home', data: { kicker: 'With a picture', signaturePiece: m.id } as never, ...as('owner') })
    await payload.updateGlobal({ slug: 'home', data: { kicker: 'Without it', signaturePiece: null } as never, ...as('owner') })
    await payload.update({ collection: 'media', id: m.id, data: { alt: '' }, ...as('owner') })
    expect(await said(payload.restoreGlobalVersion({ slug: 'home', id: await version('With a picture'), ...as('owner') }))).toMatch(/Alt text is missing/)
    expect(await now()).toBe('Without it')
  })
  it('comes back when nothing is wrong with it, and the log says that it was brought back', async () => {
    await payload.restoreGlobalVersion({ slug: 'home', id: await version('A house in Kochi'), ...as('owner') })
    expect(await now()).toBe('A house in Kochi')
    const log = await payload.find({ collection: 'audit-log', where: { area: { equals: 'home' } }, sort: '-createdAt', limit: 1 })
    expect(log.docs[0].action).toBe('restored')
  })
})

describe('the owner’s approval of a picture extended with AI', () => {
  const extended = async (more = {}) => {
    const original = await picture()
    return { original, ai: await picture({ provenance: 'ai-extended', source: undefined, takenOn: undefined, sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'Longer at the top', ...more }) }
  }
  const approve = (id: number) => payload.update({ collection: 'media', id, data: { approved: true }, ...as('owner') })

  it('is a tick of the owner, and the name and the day are written by the site', async () => {
    const { ai } = await extended()
    expect(ai.readyToPublish).toBe(false)
    const tried = await payload.update({ collection: 'media', id: ai.id, data: { approved: true, approvedBy: 'Somebody', approvedOn: '2026-02-01' }, ...as('editor') })
    expect([tried.approved ?? false, tried.approvedBy ?? null, tried.approvedOn ?? null, tried.readyToPublish]).toEqual([false, null, null, false])
    const done = await payload.update({ collection: 'media', id: ai.id, data: { approved: true, approvedBy: 'Somebody else', approvedOn: '2020-02-01' }, ...as('owner') })
    expect([done.approvedBy, done.readyToPublish]).toEqual(['Name of the owner', true])
    expect(Math.abs(Date.now() - Date.parse(done.approvedOn!))).toBeLessThan(60_000)
  })
  it('falls when the note, the tool, the original or the file is changed, and stays when the description is', async () => {
    const { ai } = await extended()
    const other = await picture()
    await approve(ai.id)
    const kept = await payload.update({ collection: 'media', id: ai.id, data: { alt: 'A ring, from the side' }, ...as('editor') })
    expect([kept.approved, kept.readyToPublish]).toEqual([true, true])
    for (const [what, change] of [['note', { data: { aiNote: 'A new hand' } }], ['tool', { data: { aiTool: 'Another tool' } }], ['original', { data: { sourceOriginal: other.id } }], ['file', { data: {}, file: file() }]] as const) {
      expect((await approve(ai.id)).readyToPublish, what).toBe(true)
      const after = await payload.update({ collection: 'media', id: ai.id, ...change, ...as('editor') } as never) as unknown as { approved?: boolean; approvedBy?: string | null; readyToPublish?: boolean }
      expect([after.approved ?? false, after.approvedBy ?? null, after.readyToPublish], what).toEqual([false, null, false])
    }
  })
  it('stands when the owner changes the note and approves in one step', async () => {
    const { ai } = await extended()
    const done = await payload.update({ collection: 'media', id: ai.id, data: { aiNote: 'Wider on the left', approved: true }, ...as('owner') })
    expect([done.approved, done.readyToPublish]).toEqual([true, true])
  })
  it('cannot be hollowed out: an original keeps its file and its details as long as something made from it is there', async () => {
    const { original, ai } = await extended()
    await approve(ai.id)
    expect(await said(payload.update({ collection: 'media', id: original.id, data: {}, file: file(), ...as('owner') }))).toMatch(/original of “shown-\d+/)
    const p = await page('With an extended picture', ai.id)
    expect(await said(payload.update({ collection: 'media', id: original.id, data: { source: '' }, ...as('owner') }))).toMatch(/With an extended picture/)
    await payload.delete({ collection: 'pages', id: p.id })
  })
  it('does not help when the original itself is not complete', async () => {
    const original = await picture({ source: '' })
    const ai = await picture({ provenance: 'ai-extended', sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'Longer at the top' })
    await approve(ai.id)
    expect(await said(page('Unknown original', ai.id))).toMatch(/Photographer or source is missing/)
  })
})

describe('a picture made from an original', () => {
  const asked: string[][] = [], context = Symbol.for('@vercel/request-context')
  beforeEach(() => { asked.length = 0; vi.stubGlobal(context as never, { get: () => ({ purge: { dangerouslyDeleteBySrcImage: async (s: string[]) => { asked.push(s) } } }) }) })
  afterEach(() => { delete (globalThis as Record<symbol, unknown>)[context]; vi.unstubAllGlobals(); vi.useRealTimers() })
  const pair = async (more = {}) => {
    const original = await picture(more)
    const made = await picture({ provenance: 'ai-extended', source: undefined, takenOn: undefined, sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'Longer at the top', tags: ['wide', 'hall'] })
    return { original, made: await payload.update({ collection: 'media', id: made.id, data: { approved: true }, ...as('owner') }) }
  }
  const change = (id: number, data: object, role = 'editor') => payload.update({ collection: 'media', id, data, ...as(role) })
  const now = (id: number) => payload.findByID({ collection: 'media', id, depth: 0 })
  const fileOpen = async (id: number) => {
    const { fileOrStaff } = await import('@/access')
    return (await payload.find({ collection: 'media', where: { and: [{ id: { equals: id } }, (await fileOrStaff({ req: { user: null }, isReadingStaticFile: true } as never)) as never] }, limit: 1 })).totalDocs === 1
  }
  const firstScreen = async () => renderToStaticMarkup(await Dashboard({ payload, user: { role: 'editor' } }))
  const onPage = async (id: number) => {
    const p = (await payload.find({ collection: 'pages', where: { title: { equals: 'With the wide one' } }, depth: 1 })).docs[0]
    const block = shown(p).layout![0] as { media?: { id: number } | null }
    return block.media?.id === id
  }

  it('leaves the site with it, at once and everywhere, and comes back with it', async () => {
    const { original, made } = await pair(), p = await page('With the wide one', made.id)
    expect([await onPage(made.id), await fileOpen(made.id)]).toEqual([true, true])
    await change(original.id, { withheld: true })
    expect([await onPage(made.id), await fileOpen(made.id), await fileOpen(original.id)]).toEqual([false, false, false])
    expect(asked.flat()).toEqual(expect.arrayContaining([made, original].map((m) => sourceOf(m.url!))))
    expect(await said(payload.update({ collection: 'pages', id: p.id, data: { title: 'With the wide one', _status: 'published' } as never, ...as('editor') }))).toMatch(new RegExp(`${made.filename}.*original.*${original.filename}.*taken off the site on purpose`))
    // It is not waiting for anybody, so the first screen does not ask for it.
    expect(await firstScreen()).not.toContain(made.filename)
    // Saving the picture itself does not bring it back.
    expect((await change(made.id, { caption: 'In the hall' })).readyToPublish).toBe(false)
    await change(original.id, { withheld: false })
    expect([await onPage(made.id), await fileOpen(made.id)]).toEqual([true, true])
    const after = await now(made.id)
    expect([after.approved, after.approvedBy, after.tags, after.caption]).toEqual([true, 'Name of the owner', ['wide', 'hall'], 'In the hall'])
    await payload.delete({ collection: 'pages', id: p.id })
  })
  it('waits for the details of its original, and the first screen says so', async () => {
    const original = await picture({ source: '' }), made = await picture({ provenance: 'ai-extended', source: undefined, takenOn: undefined, sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'Longer at the top' })
    expect((await change(made.id, { approved: true }, 'owner')).readyToPublish).toBe(false)
    expect(await firstScreen()).toMatch(new RegExp(`${made.filename}<span>Its original is not ready`))
    await change(original.id, { source: 'Studio' })
    expect((await now(made.id)).readyToPublish).toBe(true)
  })
  it('goes with the right to the original, on the day it ends', async () => {
    const { original, made } = await pair({ rightsExpire: '2126-03-10T12:00:00.000Z' })
    const at = (iso: string) => async () => mayBeShown((await now(made.id)) as never, new Date(iso))
    const last = at('2126-03-10T10:00:00Z'), over = at('2126-03-10T18:40:00Z')
    expect([await last(), await over()]).toEqual([true, false])
    await keepHouse(payload, new Date('2126-03-10T18:40:00Z'))
    expect(asked.flat().sort()).toEqual([made, original].map((m) => sourceOf(m.url!)).sort())
    // Its file is closed from midnight on, though nobody has saved anything.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2126-03-10T10:00:00Z') })
    expect(await fileOpen(made.id)).toBe(true)
    vi.setSystemTime(new Date('2126-03-10T18:40:00Z'))
    expect([(await now(made.id)).readyToPublish, await fileOpen(made.id)]).toEqual([true, false])
    vi.useRealTimers()
    // The right is shortened to a day that is over, then renewed.
    await change(original.id, { rightsExpire: '2026-03-01T12:00:00.000Z' })
    expect([await fileOpen(made.id), await said(page('Too late', made.id))]).toEqual([false, expect.stringMatching(/original.*The right to use it ended on 1 March 2026/)])
    await change(original.id, { rightsExpire: null })
    expect([await over(), await fileOpen(made.id)]).toEqual([true, true])
  })
  it('can be taken down through its original even when a word in its own texts has been banned since', async () => {
    const { original, made } = await pair()
    await change(made.id, { caption: 'In the great durbar' })
    await change(original.id, { caption: 'In the great durbar' })
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [{ term: 'concierge' }, { term: 'great durbar' }] }, ...as('owner') })
    await change(original.id, { withheld: true })
    expect([await fileOpen(original.id), await fileOpen(made.id)]).toEqual([false, false])
    // Before it is shown again, the word has to go.
    expect(await said(change(original.id, { withheld: false }))).toMatch(/does not use “great durbar”/)
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [{ term: 'concierge' }] }, ...as('owner') })
  })
  it('goes and stays whatever part of the answer is asked for', async () => {
    const { original, made } = await pair()
    await payload.update({ collection: 'media', id: original.id, data: { caption: 'In the hall' }, select: { caption: true }, ...as('editor') })
    expect(await fileOpen(made.id)).toBe(true)
    await payload.update({ collection: 'media', id: original.id, data: { withheld: true }, select: { provenance: true, source: true, takenOn: true }, ...as('editor') })
    expect(await fileOpen(made.id)).toBe(false)
  })
  it('stays off when it is saved at the very moment its original is taken off', async () => {
    const { original, made } = await pair(), step = (await payload.db.beginTransaction())!
    await payload.update({ collection: 'media', id: original.id, data: { withheld: true }, req: { transactionID: step } as never })
    const saving = change(made.id, { caption: 'In the hall' })
    await new Promise((r) => setTimeout(r, 1000))
    await payload.db.commitTransaction(step)
    expect((await saving).readyToPublish).toBe(false)
    expect(await fileOpen(made.id)).toBe(false)
  })
  it('can be saved while its original is being taken off, and neither waits for the other for good', async () => {
    const { original, made } = await pair(), store = payload.db.updateOne.bind(payload.db)
    let saving: ReturnType<typeof change> | undefined
    const spy = vi.spyOn(payload.db, 'updateOne').mockImplementationOnce(async (what) => { saving = change(made.id, { caption: 'In the hall' }); await new Promise((r) => setTimeout(r, 500)); return store(what) })
    await change(original.id, { withheld: true })
    spy.mockRestore()
    expect(await saving).toMatchObject({ caption: 'In the hall', readyToPublish: false })
    expect(await fileOpen(made.id)).toBe(false)
  })
  it('goes when its original turns out to have been made from another picture itself', async () => {
    const { original: between, made } = await pair(), first = await picture()
    await change(between.id, { provenance: 'ai-extended', sourceOriginal: first.id, aiTool: 'A tool', aiNote: 'A new ground' })
    await change(between.id, { approved: true }, 'owner')
    expect([(await now(between.id)).readyToPublish, (await now(made.id)).readyToPublish]).toEqual([true, false])
    expect(await said(page('Twice removed', made.id))).toMatch(new RegExp(`${between.filename}.*It was itself made from another picture`))
    await change(first.id, { withheld: true })
    expect([await fileOpen(between.id), await fileOpen(made.id)]).toEqual([false, false])
  })
  it('is found out as well when it is the still picture of a film', async () => {
    const { original, made } = await pair(), m = await picture({ poster: made.id }, movie())
    await change(original.id, { withheld: true })
    expect(await said(page('A film with a wide still', m.id))).toMatch(new RegExp(`${original.filename}.*taken off the site on purpose`))
  })
})

describe('the still picture of a film', () => {
  it('comes with the film into every list, where a film stands for itself in no other way', async () => {
    const poster = await picture(), cover = (await picture({ poster: poster.id }, movie())).id
    const author = (await payload.create({ collection: 'authors', data: { name: 'A writer', credentials: 'Test' } })).id
    await payload.create({ collection: 'journal', data: { title: 'Told in a film', slug: 'told-in-a-film', summary: 'A film.', directAnswer: 'A film.', author, cover, _status: 'published' } as never })
    await payload.create({ collection: 'collections', data: { name: 'Shown in a film', slug: 'shown-in-a-film', hero: cover, _status: 'published' } as never })
    const { articlesPage, publishedArticles, publishedCollections } = await import('@/lib/cms')
    for (const [what, film] of [['a page of the journal', (await articlesPage(1)).docs[0].cover], ['the articles', (await publishedArticles())[0].cover], ['the collections', (await publishedCollections()).find((c) => c.slug === 'shown-in-a-film')!.hero]] as const) expect(stillOf(film)?.filename, what).toBe(poster.filename)
    for (const collection of ['journal', 'collections'] as const) await payload.delete({ collection, where: { slug: { in: ['told-in-a-film', 'shown-in-a-film'] } } })
    await payload.delete({ collection: 'authors', id: author })
  })
  it('needs the same details as every picture, and is kept as long as the film uses it', async () => {
    const poster = await picture({ alt: '' })
    const m = await picture({ poster: poster.id }, movie())
    expect(await said(page('A film', m.id))).toMatch(new RegExp(`${poster.filename}.*Alt text is missing`))
    await payload.update({ collection: 'media', id: poster.id, data: { alt: 'The first frame' } })
    const p = await page('A film', m.id)
    expect(p._status).toBe('published')
    expect(await said(payload.update({ collection: 'media', id: poster.id, data: { alt: '' }, ...as('owner') }))).toMatch(/A film/)
    await payload.delete({ collection: 'pages', id: p.id })
    expect(await said(payload.delete({ collection: 'media', id: poster.id, ...as('owner') }))).toMatch(new RegExp(m.filename!))
    await payload.delete({ collection: 'media', id: m.id, ...as('owner') })
    await payload.delete({ collection: 'media', id: poster.id, ...as('owner') })
  })
  it('is chosen among photographs, and the film among films, wherever a page asks for the two', async () => {
    const still = (await picture()).id, film = (await picture({ poster: still }, movie())).id
    const shown = (data: object) => said(payload.create({ collection: 'pages', data: { title: 'Two films', _status: 'published', ...data } as never }))
    expect(await shown({ layout: [{ blockType: 'film', film: still }] })).toMatch(/Film/)
    expect(await shown({ layout: [{ blockType: 'film', film, poster: film }] })).toMatch(/Poster frame/)
    expect(await shown({ mainFilm: still })).toMatch(/Main film > Film/)
    expect(await shown({ mainFilm: film, mainFilmPoster: film })).toMatch(/Poster frame/)
    expect(await said(payload.create({ collection: 'pieces', data: { name: 'A ring in a film', film: still, _status: 'published' } as never }))).toMatch(/Film/)
    expect(await shown({ mainFilm: film, mainFilmPoster: still, layout: [{ blockType: 'film', film, poster: still }] })).toBe('nothing was refused')
    expect((await beneath(payload.create({ collection: 'pages', data: { title: 'Two films', _status: 'published', mainFilm: still, mainFilmPoster: film } as never }))).sort()).toEqual(['This is a film. Please choose a photograph here.', 'This is a photograph. Please choose a film here.'])
    expect(await beneath(picture({ poster: film }, movie()))).toEqual(['This is a film. Please choose a photograph here.'])
    // Nor does the one become the other by being given a new file.
    const exchange = (id: number, file: ReturnType<typeof movie>) => said(payload.update({ collection: 'media', id, data: {}, file, ...as('editor') }))
    expect([await exchange(film, file()), await exchange(still, movie())]).toEqual([expect.stringMatching(/^This is a film,.*Upload the photograph as an item of its own/), expect.stringMatching(/^This is a photograph,.*Upload the film/)])
    expect([await exchange(film, movie()), await exchange(still, file())]).toEqual(['nothing was refused', 'nothing was refused'])
  })
})

describe('the right to use a picture', () => {
  it('cannot be published once it has ended, and the file is closed to visitors from that day', async () => {
    const ended = await picture({ rightsExpire: '2026-03-01' })
    const open = await picture({ rightsExpire: '2126-03-01' })
    expect(await said(page('Too late', ended.id))).toMatch(/The right to use it ended on 1 March 2026/)
    const p = await page('In time', open.id)
    expect(p._status).toBe('published')
    const asked = async (id: number) => (await payload.find({ collection: 'media', where: { and: [{ id: { equals: id } }, (await openFiles()) as never] }, limit: 1 })).totalDocs
    expect([await asked(ended.id), await asked(open.id), await asked((await picture()).id)]).toEqual([0, 1, 1])
    await payload.delete({ collection: 'pages', id: p.id })
  })
  const openFiles = async () => (await import('@/access')).fileOrStaff({ req: { user: null }, isReadingStaticFile: true } as never)
})

describe('a paper', () => {
  it('is kept as long as a story or a piece rests on it', async () => {
    const paper = await payload.create({ collection: 'documents', data: { title: 'Consent', kind: 'Consent' }, file: file() })
    const story = await payload.create({ collection: 'bridal-stories', data: { title: 'A wedding in Kochi', _status: 'published', consent: { confirmed: true, document: paper.id } } as never })
    expect(await said(payload.delete({ collection: 'documents', id: paper.id, ...as('owner') }))).toMatch(/A wedding in Kochi/)
    // A change that waits as a draft, without the paper, does not open the way.
    await payload.update({ collection: 'bridal-stories', id: story.id, draft: true, data: { _status: 'draft', consent: { confirmed: false, document: null } } as never })
    expect(await said(payload.delete({ collection: 'documents', id: paper.id, ...as('owner') }))).toMatch(/A wedding in Kochi/)
    await payload.delete({ collection: 'bridal-stories', id: story.id, ...as('owner') })
    await payload.delete({ collection: 'documents', id: paper.id, ...as('owner') })
    const sheet = await payload.create({ collection: 'documents', data: { title: 'Report', kind: 'Certificate' }, file: file() })
    const piece = await payload.create({ collection: 'pieces', data: { name: 'A certified ring', certificateFile: sheet.id, _status: 'draft' } as never, draft: true })
    expect(await said(payload.delete({ collection: 'documents', id: sheet.id, ...as('owner') }))).toMatch(/A certified ring/)
    await payload.delete({ collection: 'pieces', id: piece.id, ...as('owner') })
    await payload.delete({ collection: 'documents', id: sheet.id, ...as('owner') })
  })
  it('that was filed elsewhere since, or that one may not see, keeps nobody from correcting a photograph or from taking it off the site', async () => {
    const paper = await payload.create({ collection: 'documents', data: { kind: 'Consent' }, file: file() }), original = await picture()
    const photo = await picture({ consentPaper: paper.id }), made = await picture({ provenance: 'ai-extended', sourceOriginal: original.id })
    const change = (id: number, data: object, role = 'editor') => payload.update({ collection: 'media', id, data, ...as(role) })
    // A contributor sees no consents, and no box for them.
    expect((await change(photo.id, { alt: 'A ring on a hand' }, 'contributor')).alt).toBe('A ring on a hand')
    const copy = await payload.duplicate({ collection: 'media', id: photo.id, ...as('contributor') })
    expect([copy.consentPaper, (await payload.findByID({ collection: 'media', id: copy.id, depth: 0 })).consentPaper]).toEqual([undefined, paper.id])
    await payload.update({ collection: 'documents', id: paper.id, data: { kind: 'Other', title: 'Withdrawn' }, ...as('owner') })
    // The same with an original that turned out to be none.
    await change(original.id, { provenance: 'ai-extended' })
    for (const { id } of [photo, made]) expect((await change(id, { withheld: true })).readyToPublish).toBe(false)
    expect((await change(photo.id, { withheld: false })).readyToPublish).toBe(true)
    // A new choice is looked at, and the reason stands beneath the box.
    expect(await beneath(picture({ consentPaper: paper.id }))).toEqual(['This paper is not filed as a consent. Change its kind first, or choose another.'])
    expect(await beneath(picture({ provenance: 'ai-extended', sourceOriginal: original.id }))).toEqual(['This is not marked as an original. Set its provenance first, or choose another.'])
  })
})

describe('a word that is banned later', () => {
  it('is found in what is already published, and in addresses', async () => {
    const p = await payload.create({ collection: 'pages', data: { title: 'Our salon', _status: 'published', layout: [{ blockType: 'pullQuote', quote: 'Come to the salon' }] } as never })
    await payload.create({ collection: 'pages', data: { title: 'A salon that waits', _status: 'draft' } as never, draft: true })
    const found = await bannedInPublished(payload, ['salon'])
    expect(found.map((f) => [f.area, f.title, f.words])).toEqual([['pages', 'Our salon', ['salon']]])
    expect(found[0].link).toBe(`/admin/collections/pages/${p.id}`)
    expect(await said(payload.create({ collection: 'pages', data: { title: 'Ask us', slug: 'ask-our-concierge', _status: 'published' } as never }))).toMatch(/does not use “concierge”/)
    await payload.delete({ collection: 'pages', where: { id: { exists: true } } })
  })
})

describe('the copies the host keeps of a photograph', () => {
  const asked: string[][] = [], context = Symbol.for('@vercel/request-context')
  const hostSays = (answer: () => Promise<void>) => vi.stubGlobal(context as never, { get: () => ({ purge: { dangerouslyDeleteBySrcImage: (s: string[]) => { asked.push(s); return answer() } } }) })
  afterEach(() => { asked.length = 0; delete (globalThis as Record<symbol, unknown>)[context]; vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  const change = (id: number, data: object, f?: ReturnType<typeof file>) => payload.update({ collection: 'media', id, data, file: f, ...as('owner') })
  /** The address a page asks the image service for. */
  const onPage = (m: unknown) => decodeURIComponent(renderToStaticMarkup(Media({ media: m })!).match(/_next\/image\?url=([^&]+)&/)![1])

  it('go when it is taken off the site, exchanged or deleted, under the very address the pages used', async () => {
    const m = await picture({}, file('a ring & a stone.png')), address = onPage(m)
    hostSays(async () => {})
    await change(m.id, { caption: 'Another line' })
    expect(asked).toEqual([])
    await change(m.id, { withheld: true })
    expect(asked).toEqual([[address]])
    const exchanged = await change(m.id, { withheld: false }, file('another ring.png'))
    expect(asked.at(-1)).toEqual([address])
    await payload.delete({ collection: 'media', id: m.id, ...as('owner') })
    expect(asked.at(-1)).toEqual([onPage(exchanged)])
  })
  it('that could not be taken away are told to the owner, and the change stands', async () => {
    const m = await picture()
    hostSays(async () => { throw new Error('not today') })
    expect((await change(m.id, { withheld: true })).withheld).toBe(true)
    flushProblems()
    const note = (await payload.find({ collection: 'problems', where: { page: { equals: 'Media library' } }, sort: '-lastAt', limit: 1 })).docs[0]
    expect(note.message).toMatch(new RegExp(`may still hand out “${m.filename}”`))
  })
  it('go in the night after the last day of a right, and not before it', async () => {
    const until = async (day: string) => (await picture({ rightsExpire: `${day}T12:00:00.000Z` }))
    const [ended, last, long] = [await until('2026-03-09'), await until('2026-03-10'), await until('2026-01-10')]
    hostSays(async () => {})
    // Ten past midnight in India on 10 March: the 9th is over, the 10th has just begun.
    expect(await keepHouse(payload, new Date('2026-03-09T18:40:00Z'))).toEqual({ rightsEnded: 1, filesLeft: 0 })
    expect(asked).toEqual([[onPage(ended)]])
    await keepHouse(payload, new Date('2026-03-10T18:40:00Z'))
    expect(asked.at(-1)!.sort()).toEqual([onPage(ended), onPage(last)].sort())
    expect(asked.flat()).not.toContain(onPage(long))
  })
  it('are looked after by the host alone', async () => {
    vi.stubEnv('CRON_SECRET', 'a-long-random-secret-for-the-host')
    const call = (authorization?: string) => nightly(new Request('http://localhost/housekeeping', { headers: authorization ? { authorization } : {} }))
    expect((await call()).status).toBe(401)
    expect((await call('Bearer something-else')).status).toBe(401)
    expect((await call('Bearer a-long-random-secret-for-the-host')).status).toBe(200)
  })
})
