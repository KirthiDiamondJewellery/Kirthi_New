import { getPayload, handleEndpoints, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { bySlug, home, livePaths, publishedPieces } from '@/lib/cms'
import { keepHouse } from '@/lib/housekeeping'
import { indiaDate } from '@/lib/india'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** What staff do in the admin, sent the way the admin sends it. */
let payload: Payload
const token: Record<string, string> = {}, person: Record<string, { id: number; email: string }> = {}
const ask = async (method: string, path: string, who: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', authorization: `JWT ${token[who]}` }, body: data === undefined ? undefined : JSON.stringify(data) }) })
  const text = await r.text()
  const json = (() => { try { return JSON.parse(text) } catch { return {} } })()
  return { status: r.status, text, json, says: ((json.errors ?? []) as { message: string }[]).map((e) => e.message).join(' ') }
}
const TYPING = '?autosave=true&depth=0&draft=true'
/** The address with which the list changes all that was ticked. */
const several = (ids: number[], more = '') => `?${ids.map((id, i) => `where[id][in][${i}]=${id}`).join('&')}${more}`
type Entry = { id: number; slug: string; name: string; _status: string; updatedAt: string; shortDescription?: string }
/** Made to order, because a ready one is taken off the site on a tab of its own (pieces.int.spec.ts), and here the button of the form is pressed, as in every other list. */
const piece = async (data: Record<string, unknown>) => (await payload.create({ collection: 'pieces', data: { _status: 'published', availability: 'made-to-order', ...data } as never })) as unknown as Entry
/** What the form holds that was opened just now: the newest version, with the time at which it was saved. */
const open = async (id: number) => (await payload.findByID({ collection: 'pieces', id, draft: true, depth: 0 })) as unknown as Entry
const onSite = async (id: number) => (await payload.findByID({ collection: 'pieces', id, depth: 0, disableErrors: true })) as unknown as Entry | null
const log = async (area: string, id: number) => (await payload.find({ collection: 'audit-log', where: { and: [{ area: { equals: area } }, { document: { equals: String(id) } }] }, sort: '-id' })).docs.map((d) => d.action)
const screen = async (role = 'owner') => renderToStaticMarkup(await Dashboard({ payload, user: { role } as never })).replace(/<!-- -->/g, '')
/** The words of one card of the first screen. */
const card = async (title: string) => (await screen()).split('<section').find((c) => c.includes(`<h3>${title}`))?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') ?? ''
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
let n = 0
const photo = (data: Record<string, unknown> = {}) => payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'House', takenOn: '2026-01-01T00:00:00.000Z', ...data } as never, file: { data: png, mimetype: 'image/png', name: `staff-${++n}.png`, size: png.length } })
const text = (...children: unknown[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: null, textFormat: 0, children }] } })
const words = (t: string) => ({ type: 'text', text: t, detail: 0, format: 0, mode: 'normal', style: '', version: 1 })
const plan = (type: 'publish' | 'unpublish', id: number, hours: number, who = 'owner') =>
  payload.jobs.queue({ task: 'schedulePublish', waitUntil: new Date(Date.now() + hours * 3600_000), input: { type, doc: { relationTo: 'pieces', value: String(id) }, user: { relationTo: 'users', value: person[who].id } } as never })
/** Everything saved of this entry was saved a minute earlier than it was. */
const aMinuteAgo = async (id: number) => {
  for (const v of (await payload.findVersions({ collection: 'pieces', where: { parent: { equals: id } }, pagination: false, depth: 0 })).docs) {
    const earlier = (iso: string) => new Date(Date.parse(iso) - 60_000).toISOString()
    await payload.db.updateVersion({ collection: 'pieces', id: v.id, versionData: { ...v, version: { ...v.version, updatedAt: earlier(v.version.updatedAt) }, updatedAt: earlier(v.updatedAt) } as never })
  }
}
const versions = async (id: number) => (await payload.findVersions({ collection: 'pieces', where: { parent: { equals: id } }, sort: '-updatedAt', pagination: false, depth: 0 })).docs as unknown as { id: number; autosave: boolean; version: Entry }[]
const paper = () => payload.create({ collection: 'documents', data: { title: 'Signed', kind: 'Consent' } as never, file: { data: png, mimetype: 'image/png', name: `staff-consent-${++n}.png`, size: png.length } })
const plans = async (id: number) => (await payload.find({ collection: 'payload-jobs', where: { 'input.doc.value': { equals: String(id) } }, sort: 'waitUntil', pagination: false })).docs.map((j) => (j.input as { type: string }).type)

/** Two saves in the same moment: the first is just about to be written, in this step of the database, when the second arrives. */
const overlap = async (step: 'createVersion' | 'updateOne' | 'updateGlobal', first: () => ReturnType<typeof ask>, second: () => ReturnType<typeof ask>) => {
  const write = payload.db[step] as unknown as (args: never) => Promise<never>
  const begun = new Promise<void>((on) => { vi.spyOn(payload.db, step).mockImplementationOnce(async (args: unknown) => { on(); await new Promise((r) => setTimeout(r, 1500)); return write.call(payload.db, args as never) }) })
  const one = first()
  await begun
  return Promise.all([one, second()]).finally(() => vi.mocked(payload.db[step]).mockRestore())
}
/** The database itself, for another program that writes there. */
const db = () => payload.db as unknown as { beginTransaction: () => Promise<string>; sessions: Record<string, { db: { execute: (question: string) => Promise<unknown> } }> } & Record<'commitTransaction' | 'rollbackTransaction', (step: string) => Promise<void>>

const CONTENT = ['pieces', 'collections', 'journal', 'pages', 'bridal-stories', 'case-studies', 'faqs', 'policies', 'boutiques'] as const
beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await payload.updateGlobal({ slug: 'home', data: { layout: [] }, context: { internal: true } })
  for (const c of ['audit-log', 'redirects', 'payload-jobs', ...CONTENT, 'authors', 'testimonials', 'users'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true }, trash: true } as never)
  for (const [name, role] of [['owner', 'owner'], ['editor', 'editor'], ['anna', 'editor'], ['contributor', 'contributor']] as const) {
    const account = { email: `${name}@staff.invalid`, password: 'a long enough pass phrase' }
    person[name] = (await payload.create({ collection: 'users', data: { ...account, name: name === 'anna' ? 'Anna' : undefined, role } })) as never
    token[name] = (JSON.parse(await (await handleEndpoints({ config, request: new Request('http://localhost/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).text()) as { token: string }).token
  }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('an entry is a draft or published, and nothing between the two', () => {
  it('a contributor cannot leave it without a state, and from anybody else no state means a draft', async () => {
    const ring = await piece({ name: 'Nowhere yet', _status: 'draft' })
    for (const state of [null, '', 'live']) expect((await ask('PATCH', `/pieces/${ring.id}`, 'contributor', { _status: state, shortDescription: 'Slipped in.' })).status, String(state)).toBe(403)
    expect((await ask('POST', '/pieces', 'contributor', { name: 'Made without a state', _status: null })).status).toBe(403)
    expect((await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'contributor', { _status: 'draft', shortDescription: 'As a draft.' })).status).toBe(200)
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { _status: null })).json.doc._status).toBe('draft')
    expect(await onSite(ring.id)).toMatchObject({ _status: 'draft' })
  })
})

describe('what the site has to say about a save', () => {
  it('arrives as it was written, and boxes at fault are still marked', async () => {
    // The admin cuts a message at its first colon and at every comma after that. One named for the whole answer it shows as it is.
    const paper = await ask('POST', '/documents', 'contributor', { title: 'A paper', kind: 'Consent' })
    const refused = await ask('PATCH', `/pieces/${(await piece({ name: 'Published already' })).id}`, 'contributor', { shortDescription: 'x' })
    for (const r of [paper, refused]) { expect(r.status).toBeGreaterThanOrEqual(400); expect(r.json.message, r.text).toBe(r.says) }
    const empty = await ask('POST', '/pieces', 'editor', { name: '', _status: 'published' })
    expect([empty.status, empty.json.message]).toEqual([400, undefined])
    expect(empty.json.errors[0].data.errors.map((e: { path: string }) => e.path)).toContain('name')
  })
  it('says what to do also where the reason is not known, for one entry and for several', async () => {
    const [one, two] = [await payload.create({ collection: 'authors', data: { name: 'Known by name', credentials: 'Writes' } }), await payload.create({ collection: 'authors', data: { name: 'Another', credentials: 'Writes' } })]
    const lost = vi.spyOn(payload.db, 'updateOne').mockRejectedValue(new Error('connection to 10.0.0.7 lost')), next = 'The site could not do this. Try once more. If it happens again, tell whoever looks after the site.'
    const fault = 'A fault in the site stopped this. Nothing was saved. Please try again. If it happens again, tell whoever looks after the site.'
    const [alone, both] = [await ask('PATCH', `/authors/${one.id}`, 'editor', { credentials: 'Draws' }), await ask('PATCH', `/authors${several([one.id, two.id])}`, 'editor', { credentials: 'Draws' })]
    lost.mockRestore()
    expect([alone.status, alone.json.message, both.json.errors.length]).toEqual([500, fault, 1])
    expect(both.says).toMatch(new RegExp(`^(“Known by name”, “Another”|“Another”, “Known by name”): ${next}$`))
    expect(both.json.message).toBe(`Unable to update 2 out of 2 Authors.\n${both.says}`)
    expect(alone.text + both.text).not.toContain('10.0.0.7')
  })
})

describe('a page that stands open in two places', () => {
  it('does not write over what was saved since on another screen, and says who saved it and when', async () => {
    const ring = await piece({ name: 'Two desks', shortDescription: 'Morning.' })
    const phone = await open(ring.id)
    const desk = await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'anna', { ...(await open(ring.id)), shortDescription: 'Morning. An hour of work.', _status: 'draft' })
    expect([desk.status, desk.says]).toEqual([200, ''])
    for (const [path, state] of [[TYPING, 'draft'], ['', 'published']] as const) {
      const late = await ask('PATCH', `/pieces/${ring.id}${path}`, 'editor', { ...phone, name: 'Two desks!', _status: state })
      expect([late.status, late.says]).toEqual([409, expect.stringMatching(/Anna changed this .*after it was opened here.*Copy what you have typed/)])
    }
    expect((await open(ring.id)).shortDescription).toBe('Morning. An hour of work.')
    expect((await onSite(ring.id))?.shortDescription).toBe('Morning.')
    // Opened again, it holds the new words, and everything goes on.
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { ...(await open(ring.id)), name: 'Two desks!', _status: 'published' })).status).toBe(200)
    expect(await onSite(ring.id)).toMatchObject({ name: 'Two desks!', shortDescription: 'Morning. An hour of work.' })
  })
  it('knows the same person on a second screen, but lets their own quick saves overtake one another', async () => {
    const ring = await piece({ name: 'One person' })
    const form = await open(ring.id)
    expect((await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...form, shortDescription: 'Typ', _status: 'draft' })).status).toBe(200)
    // “Publish changes” is pressed while the save of the last letters is still on its way: the form does not know of it yet.
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { ...form, shortDescription: 'Typed.', _status: 'published' })).status).toBe(200)
    await aMinuteAgo(ring.id)
    const late = await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...form, updatedAt: new Date(Date.now() - 120_000).toISOString(), shortDescription: 'Old.', _status: 'draft' })
    expect([late.status, late.says]).toEqual([409, expect.stringMatching(/^You changed this .*on another screen/)])
  })
  it('tells the screens of one person apart by the name each has given itself', async () => {
    const ring = await piece({ name: 'Phone and desk' })
    const form = await open(ring.id), from = (savedFrom: string, shortDescription: string, sent = form) => ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...sent, savedFrom, shortDescription, _status: 'draft' })
    expect((await from('desk', 'At the desk.')).status).toBe(200)
    // The answer to the desk was lost with the connection. A minute later it goes on from where it was.
    await aMinuteAgo(ring.id)
    expect((await from('desk', 'At the desk. More.', { ...form, updatedAt: new Date(Date.now() - 120_000).toISOString() })).status).toBe(200)
    // The phone was opened before all that. It is told at once, not only after half a minute.
    const phone = await from('phone', 'On the phone.')
    expect([phone.status, phone.says]).toEqual([409, expect.stringMatching(/^You changed this .*on another screen/)])
    expect((await open(ring.id)).shortDescription).toBe('At the desk. More.')
    // What the site does by itself, in somebody's name, is nobody's screen.
    await payload.update({ collection: 'pieces', id: ring.id, data: { reference: 'S 1' }, user: { ...person.anna, collection: 'users' } as never })
    expect((await from('phone', 'On the phone.')).says).toMatch(/^This was changed on /)
  })
  it('“Revert to published” goes over a colleague’s draft, as whoever presses it means to', async () => {
    const ring = await piece({ name: 'Reverted', shortDescription: 'On the site.', gallery: [{ item: (await photo()).id }] })
    for (const savedFrom of ['one', 'two']) await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'anna', { ...(await open(ring.id)), savedFrom, shortDescription: `Anna writes ${savedFrom}.`, _status: 'draft' })
    // The admin reads the entry as it is on the site and sends back exactly that.
    const live = (await ask('GET', `/pieces/${ring.id}?fallback-locale=null&depth=0`, 'editor')).json
    expect(live.shortDescription).toBe('On the site.')
    const r = await ask('PATCH', `/pieces/${ring.id}?fallback-locale=null&depth=0`, 'editor', live)
    expect([r.status, r.says]).toEqual([200, ''])
    expect((await open(ring.id)).shortDescription).toBe('On the site.')
    // The same words sent from an old form are no such thing.
    await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'anna', { ...(await open(ring.id)), savedFrom: 'one', shortDescription: 'Anna again.', _status: 'draft' })
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { ...live, shortDescription: 'On the site, nearly.' })).status).toBe(409)
  })
  it('“Revert to published” on the phone is not undone by the desk from which the page was published', async () => {
    const ring = await piece({ name: 'Reverted on the phone' }), desk = async (shortDescription: string, form: Entry, state = 'draft') => ask('PATCH', `/pieces/${ring.id}${state === 'draft' ? TYPING : ''}`, 'editor', { ...form, savedFrom: 'desk', shortDescription, _status: state })
    expect((await desk('On the site.', await open(ring.id), 'published')).status).toBe(200)
    expect((await desk('Half a thought', await open(ring.id))).status).toBe(200)
    const older = await open(ring.id)
    expect((await ask('PATCH', `/pieces/${ring.id}?fallback-locale=null&depth=0`, 'editor', (await ask('GET', `/pieces/${ring.id}?fallback-locale=null&depth=0`, 'editor')).json)).status).toBe(200)
    expect((await desk('Half a thought more', older)).says).toMatch(/^You changed this .*on another screen/)
    expect((await open(ring.id)).shortDescription).toBe('On the site.')
  })
  it('“Revert to published” leaves the site as it is, so it is not asked what is asked of a change', async () => {
    const gone = await piece({ name: 'Gone by now' }), link = { type: 'link', version: 3, format: '', indent: 0, direction: null, fields: { linkType: 'internal', newTab: false, url: null, doc: { relationTo: 'pieces', value: gone.id } }, children: [words('it')] }
    const ring = await piece({ name: 'Made long ago', shortDescription: 'Made with love.', designStory: text(words('See '), link) }), live = async () => (await ask('GET', `/pieces/${ring.id}?fallback-locale=null&depth=0`, 'editor')).json as Entry
    // Since it was published the word is no longer used, and what the text leads to is gone.
    const { terms } = await payload.findGlobal({ slug: 'banned-vocabulary' })
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [{ term: 'with love' }] } })
    expect((await ask('PATCH', `/pieces/${gone.id}`, 'editor', { deletedAt: new Date().toISOString() })).status).toBe(200)
    await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'anna', { ...(await open(ring.id)), shortDescription: 'Half a thought', _status: 'draft' })
    expect((await ask('PATCH', `/pieces/${ring.id}?depth=0`, 'contributor', await live())).status).toBe(403)
    const back = await ask('PATCH', `/pieces/${ring.id}?depth=0`, 'editor', await live())
    expect([back.status, back.says]).toEqual([200, ''])
    expect([await open(ring.id), await onSite(ring.id)]).toMatchObject([{ shortDescription: 'Made with love.', _status: 'published' }, { shortDescription: 'Made with love.', _status: 'published' }])
    expect(await log('pieces', ring.id)).toEqual(['draft given up', 'created'])
    // A change is asked all of it, however small.
    const change = await ask('PATCH', `/pieces/${ring.id}?depth=0`, 'editor', { ...(await live()), metal: 'Gold' })
    expect([change.status, change.says]).toEqual([400, expect.stringMatching(/“with love”.*has been deleted/)])
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms } })
  })
  it('what somebody has just done elsewhere stays, such as restoring a version or changing one box in the list', async () => {
    const ring = await piece({ name: 'Two tabs', shortDescription: 'First.' }), first = (await versions(ring.id))[0].id
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { shortDescription: 'Second.', _status: 'published' })).status).toBe(200)
    for (const elsewhere of [() => ask('POST', `/pieces/versions/${first}`, 'editor'), () => ask('PATCH', `/pieces${several([ring.id], '&draft=true')}`, 'editor', { reference: 'S 2029', _status: 'published' })]) {
      const form = await open(ring.id)
      expect((await elsewhere()).status).toBe(200)
      expect((await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...form, savedFrom: 'desk', metal: 'Gold', _status: 'draft' })).says).toMatch(/^You changed this .*on another screen/)
    }
    expect(await open(ring.id)).toMatchObject({ shortDescription: 'First.', reference: 'S 2029', _status: 'published' })
  })
  it('the screen on which “Unpublish” was pressed goes on, whether anything was typed there before or not', async () => {
    for (const before of [null, 'Typed before.']) {
      const ring = await piece({ name: 'Taken down to be rewritten' }), older = await open(ring.id)
      const types = (who: string, form: Entry, savedFrom: string, shortDescription: string) => ask('PATCH', `/pieces/${ring.id}${TYPING}`, who, { ...form, savedFrom, shortDescription, _status: 'draft' })
      if (before) expect((await types('editor', older, 'desk', before)).status).toBe(200)
      else expect((await ask('PATCH', `/pieces/${ring.id}`, 'owner', { reference: 'S 7' })).status).toBe(200)
      // The button sends the new state and nothing else. The form is then filled with what it held before, its old time too.
      const form = await open(ring.id)
      expect((await ask('PATCH', `/pieces/${ring.id}?depth=0&unpublishAllLocales=true`, 'editor', { _status: 'draft' })).status).toBe(200)
      expect((await types('anna', form, 'hers', 'By Anna.')).says).toMatch(/ changed this /)
      expect((await types('editor', older, 'phone', 'On the phone.')).says).toMatch(/^You changed this .*on another screen/)
      const on = await types('editor', form, 'desk', 'Rewritten.')
      expect([on.status, on.says]).toEqual([200, ''])
      expect(await open(ring.id)).toMatchObject({ shortDescription: 'Rewritten.', _status: 'draft' })
    }
  })
  it('says so when the entry lies in the trash by now', async () => {
    const ring = await piece({ name: 'Gone meanwhile' }), form = await open(ring.id)
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'anna', { deletedAt: new Date().toISOString() })).status).toBe(200)
    const late = await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...form, savedFrom: 'desk', shortDescription: 'Still typing.', _status: 'draft' })
    expect([late.status, late.says]).toEqual([409, expect.stringMatching(/^Anna put this in the trash on .*Copy what you have typed, and have the entry brought back first\.$/)])
  })
  it('leaves the reason at the name of the screen, in words the admin does not cut up', async () => {
    const ring = await piece({ name: 'Kept in one piece' }), form = await open(ring.id)
    await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'anna', { ...form, savedFrom: 'desk', shortDescription: 'Newer.', _status: 'draft' })
    const late = await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...form, savedFrom: 'phone', shortDescription: 'Older.', _status: 'draft' })
    expect(late.json.errors[0].data.errors).toEqual([{ path: 'savedFrom', message: late.says }])
    expect([late.says.includes(':'), late.json.message]).toEqual([false, undefined])
    expect(late.says).toMatch(/ at \d{1,2}\.\d\d [ap]m, after it was opened here/)
  })
  describe('two saves of one entry that overlap', () => {
    const inList = async (id: number) => (await payload.find({ collection: 'pieces', where: { id: { equals: id } }, draft: true, depth: 0 })).docs.map((d) => `${d._status} ${d.shortDescription}`)
    const OVERTAKEN = 'This was saved from somewhere else in the same moment, so it stays as it is. Do it once more for this one.'
    it('“Publish” pressed while the last letters are on their way: the entry stands in its list once, as it was published', async () => {
      const ring = await piece({ name: 'Typed and published' }), form = { ...(await open(ring.id)), savedFrom: 'desk' }
      const [typing, publishing] = await overlap('createVersion', () => ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...form, shortDescription: 'Typed and mo', _status: 'draft' }), () => ask('PATCH', `/pieces/${ring.id}?depth=0`, 'editor', { ...form, shortDescription: 'Typed and more.', _status: 'published' }))
      expect([typing.status, publishing.status]).toEqual([200, 200])
      expect(await inList(ring.id)).toEqual(['published Typed and more.'])
    })
    it('two people save in the same moment: the second is told of the first', async () => {
      const ring = await piece({ name: 'Two in one moment' }), form = await open(ring.id)
      const [anna, editor] = await overlap('createVersion', ...(['anna', 'editor'] as const).map((who) => () => ask('PATCH', `/pieces/${ring.id}?draft=true&depth=0`, who, { ...form, savedFrom: who, shortDescription: `Written by ${who}.`, _status: 'draft' })) as [() => ReturnType<typeof ask>, () => ReturnType<typeof ask>])
      expect([anna.status, editor.status, editor.says]).toEqual([200, 409, expect.stringMatching(/^Anna changed this/)])
      expect(await inList(ring.id)).toEqual(['draft Written by anna.'])
    })
    it('a box changed in the list while somebody types there: the words stay, and whoever changed the box is told', async () => {
      const ring = await piece({ name: 'Typed and ticked', _status: 'draft' }), form = { ...(await open(ring.id)), savedFrom: 'desk' }
      const [typing, ticked] = await overlap('createVersion', () => ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'anna', { ...form, shortDescription: 'Typed.', _status: 'draft' }), () => ask('PATCH', `/pieces${several([ring.id], '&draft=true')}`, 'editor', { reference: 'S 2033', _status: 'draft' }))
      expect([typing.status, ticked.status, ticked.says]).toEqual([200, 400, `“Typed and ticked”: ${OVERTAKEN}`])
      expect(await inList(ring.id)).toEqual(['draft Typed.'])
    })
    it('the same when all were read before the words arrived, and that entry’s turn comes after; the others are changed', async () => {
      const ids = [(await piece({ name: 'Changed at once', _status: 'draft' })).id, (await piece({ name: 'Typed in meanwhile', _status: 'draft' })).id], form = { ...(await open(ids[1])), savedFrom: 'desk' }, read = payload.db.queryDrafts
      const begun = new Promise<void>((on) => { vi.spyOn(payload.db, 'queryDrafts').mockImplementationOnce(async (args) => { const all = await read.call(payload.db, args); on(); await new Promise((r) => setTimeout(r, 1500)); return all as never }) })
      const many = ask('PATCH', `/pieces${several(ids, '&draft=true')}`, 'anna', { metal: 'Gold', _status: 'draft' })
      await begun
      expect((await ask('PATCH', `/pieces/${ids[1]}${TYPING}`, 'editor', { ...form, shortDescription: 'The last words.', _status: 'draft' })).status).toBe(200)
      expect([(await many).status, (await many).says]).toEqual([400, `“Typed in meanwhile”: ${OVERTAKEN}`])
      expect(await Promise.all(ids.map(open))).toMatchObject([{ metal: 'Gold' }, { metal: null, shortDescription: 'The last words.' }])
    })
    it('two people change one box each of the same entries, from lists in opposite orders: both boxes stand there', async () => {
      const ids = [(await piece({ name: 'First of both', _status: 'draft' })).id, (await piece({ name: 'Second of both', _status: 'draft' })).id]
      const both = await overlap('createVersion', () => ask('PATCH', `/pieces${several(ids, '&draft=true&sort=id')}`, 'anna', { metal: 'Gold', _status: 'draft' }), () => ask('PATCH', `/pieces${several(ids, '&draft=true&sort=-id')}`, 'editor', { reference: 'S 2034', _status: 'draft' }))
      expect(both.map((r) => r.status)).toEqual([200, 200])
      for (const id of ids) expect(await open(id)).toMatchObject({ metal: 'Gold', reference: 'S 2034' })
    })
  })
  it('somebody who goes on in another person’s draft leaves that one’s words in the list of versions, and a line in the log', async () => {
    const ring = (await ask('POST', '/pieces?draft=true&depth=0', 'anna', { name: 'Anna’s ring', _status: 'draft' })).json.doc as Entry
    const types = async (who: string, savedFrom: string, shortDescription: string) => expect((await ask('PATCH', `/pieces/${ring.id}${TYPING}`, who, { ...(await open(ring.id)), savedFrom, shortDescription, _status: 'draft' })).status).toBe(200)
    for (const t of ['An hour', 'An hour of work', 'An hour of work, and more.']) await types('anna', 'desk', t)
    const before = (await versions(ring.id)).length
    for (const t of ['x', '', 'Short.']) await types('contributor', 'phone', t)
    expect((await versions(ring.id)).map((v) => v.version.shortDescription).slice(0, 3)).toEqual(['Short.', 'x', 'An hour of work, and more.'])
    expect((await versions(ring.id)).length).toBe(before + 2)
    const said = (await payload.find({ collection: 'audit-log', where: { document: { equals: String(ring.id) }, area: { equals: 'pieces' } }, sort: 'id' })).docs.map((d) => `${d.userEmail?.split('@')[0]} ${d.action}`)
    expect(said).toEqual(['anna created', 'contributor updated'])
  })
  it('and so does somebody who has first taken that page down', async () => {
    const ring = await piece({ name: 'Anna’s ring on the site' })
    const types = async (who: string, savedFrom: string, shortDescription: string) => expect((await ask('PATCH', `/pieces/${ring.id}${TYPING}`, who, { ...(await open(ring.id)), savedFrom, shortDescription, _status: 'draft' })).status).toBe(200)
    await types('anna', 'desk', 'An hour of work.')
    expect((await ask('PATCH', `/pieces/${ring.id}?unpublishAllLocales=true`, 'editor', { _status: 'draft' })).status).toBe(200)
    for (const t of ['Sh', 'Short.']) await types('editor', 'phone', t)
    expect((await versions(ring.id)).map((v) => v.version.shortDescription).slice(0, 3)).toEqual(['Short.', 'Sh', 'An hour of work.'])
  })
  it('the end of a consent is not undone by a form that was open before, not even by the same person’s', async () => {
    const hero = (await photo()).id, story = (await ask('POST', '/bridal-stories?depth=0', 'editor', { title: 'A wedding', hero, consent: { confirmed: true, document: (await paper()).id }, _status: 'published' })).json.doc
    const read = async () => (await payload.findByID({ collection: 'bridal-stories', id: story.id, draft: true, depth: 0 }))
    const form = await read()
    expect((await ask('POST', `/bridal-stories/${story.id}/consent-taken-back`, 'editor')).status).toBe(200)
    for (const [path, state] of [[TYPING, 'draft'], ['', 'published']] as const) {
      const late = await ask('PATCH', `/bridal-stories/${story.id}${path}`, 'editor', { ...form, savedFrom: 'desk', location: 'Kochi', _status: state })
      expect([late.status, late.says]).toEqual([409, expect.stringMatching(/^This was changed on /)])
    }
    expect([(await read()).consent?.takenBackOn, (await read())._status]).toEqual([expect.stringMatching(/T12:00/), 'draft'])
  })
  it('nor by somebody who publishes a change to that story in the same moment', async () => {
    const story = (await ask('POST', '/bridal-stories?depth=0', 'editor', { title: 'Another wedding', consent: { confirmed: true, document: (await paper()).id }, _status: 'published' })).json.doc
    const [takenBack, published] = await overlap('createVersion', () => ask('POST', `/bridal-stories/${story.id}/consent-taken-back`, 'owner'), () => ask('PATCH', `/bridal-stories/${story.id}?depth=0`, 'editor', { ...story, savedFrom: 'desk', location: 'Kochi', _status: 'published' }))
    expect([takenBack.status, published.status, published.says]).toEqual([200, 409, expect.stringMatching(/^This was changed on /)])
    const now = await payload.findByID({ collection: 'bridal-stories', id: story.id, depth: 0 })
    expect([now._status, now.consent?.takenBackOn]).toEqual(['draft', expect.stringMatching(/T12:00/)])
  })
  it('asks nothing of the buttons that change only the state', async () => {
    const ring = await piece({ name: 'Only the state' })
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { _status: 'draft' })).status).toBe(200)
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { _status: 'published' })).status).toBe(200)
  })
})

describe('settings, photographs and the short lists, which are on the site as soon as they are saved', () => {
  const sooner = (iso: string, seconds = 60) => new Date(Date.parse(iso) - seconds * 1000).toISOString()
  const opened = async (path: string) => { const f = (await ask('GET', `${path}?depth=0`, 'editor')).json; return { ...f, updatedAt: sooner(f.updatedAt) } }
  it('a form that was open before does not write over what somebody else has saved since', async () => {
    const author = (await ask('POST', '/authors', 'editor', { name: 'A writer', credentials: 'Writes' })).json.doc
    await ask('POST', '/globals/navigation', 'editor', { menu: [] })
    for (const [path, method, mine, hers] of [
      ['/globals/navigation', 'POST', { footer: [] }, { menu: [{ label: 'The Boutique', link: '/shop' }] }],
      [`/authors/${author.id}`, 'PATCH', { credentials: 'Writer' }, { name: 'A better name' }],
      [`/media/${(await photo()).id}`, 'PATCH', { alt: 'Another ring' }, { withheld: true }],
    ] as const) {
      const form = await opened(path)
      expect((await ask(method, path, 'anna', { ...(await ask('GET', `${path}?depth=0`, 'anna')).json, ...hers })).status, path).toBe(200)
      const late = await ask(method, path, 'editor', { ...form, ...mine })
      expect([path, late.status, late.says, late.json.message]).toEqual([path, 409, expect.stringMatching(/^Anna changed this on .*Nothing was saved from this screen/), late.says])
      const now = (await ask('GET', `${path}?depth=0`, 'editor')).json
      expect(now).toMatchObject('menu' in hers ? { menu: [{ link: '/shop' }] } : hers)
      expect((await ask(method, path, 'editor', { ...now, ...mine })).says, path).toBe('')
    }
    await ask('POST', '/globals/navigation', 'editor', { menu: [] })
  })
  it('two people save in the same moment: the second is told of the first', async () => {
    const author = await payload.create({ collection: 'authors', data: { name: 'One of two', credentials: 'Writes' } as never })
    await payload.updateGlobal({ slug: 'facts', data: {} })
    for (const [step, path, method, hers] of [['updateGlobal', '/globals/facts', 'POST', { history: 'By Anna.' }], ['updateOne', `/authors/${author.id}`, 'PATCH', { credentials: 'By Anna' }]] as const) {
      const form = await opened(path)
      const [first, second] = await overlap(step, () => ask(method, path, 'anna', { ...form, ...hers }), () => ask(method, path, 'editor', form))
      expect([path, first.status, second.status, second.says]).toEqual([path, 200, 409, expect.stringMatching(/^Anna changed this on/)])
      expect((await ask('GET', `${path}?depth=0`, 'editor')).json, path).toMatchObject(hers)
    }
  })
  it.each([
    ['authors', { credentials: 'Writes, and edits' }, { biography: 'Has written for ten years.' }],
    ['media', { source: 'Another house' }, { alt: 'A gold ring on wood' }],
    ['documents', { kind: 'Certificate' }, { title: 'Signed by both' }],
  ] as const)('%s, several at once: what somebody saves in one of them after all were read is not covered, for there are no versions to look it up in', async (list, all, one) => {
    const make = () => (list === 'media' ? photo() : list === 'documents' ? paper() : payload.create({ collection: list, data: { name: 'One of two', credentials: 'Writes' } as never })), made = [await make(), await make()], read = payload.db.find
    for (const d of made) await payload.db.updateOne({ collection: list, id: d.id, data: { updatedAt: sooner(d.updatedAt, 60) } as never })
    const form = await payload.findByID({ collection: list, id: made[1].id, depth: 0 })
    const begun = new Promise<void>((on) => { vi.spyOn(payload.db, 'find').mockImplementation(async (args) => { const found = await read.call(payload.db, args); if (args.collection === list && !args.select) { vi.mocked(payload.db.find).mockRestore(); on(); await new Promise((r) => setTimeout(r, 1500)) } return found as never }) })
    const many = ask('PATCH', `/${list}${several(made.map((d) => d.id as number))}`, 'anna', all)
    await begun
    const single = await ask('PATCH', `/${list}/${made[1].id}`, 'editor', { ...form, ...one })
    // Whichever comes first: the other one is told, and what was answered as saved stands there.
    expect([single, await many].filter((r) => r.status !== 200).map((r) => r.says)).toEqual([expect.stringMatching(/^“[^”]+”: This was saved from somewhere else in the same moment, so it stays as it is\. Do it once more for this one\.$|^Anna changed this on /)])
    expect(await Promise.all(made.map((d) => payload.findByID({ collection: list, id: d.id, depth: 0 })))).toMatchObject([all, single.status === 200 ? one : all])
  })
  it('and two changes of the same authors at the same moment both stand there', async () => {
    const ids = [] as number[]
    for (const name of ['Anna’s author', 'The editor’s author']) ids.push((await payload.create({ collection: 'authors', data: { name, credentials: 'Writes' } as never })).id)
    const both = await overlap('updateOne', () => ask('PATCH', `/authors${several(ids, '&sort=id')}`, 'anna', { credentials: 'Writes, and edits' }), () => ask('PATCH', `/authors${several(ids, '&sort=-id')}`, 'editor', { biography: 'Has written for ten years.' }))
    expect(both.map((r) => r.status)).toEqual([200, 200])
    for (const id of ids) expect(await payload.findByID({ collection: 'authors', id })).toMatchObject({ credentials: 'Writes, and edits', biography: 'Has written for ten years.' })
  })
  it('a program that holds an entry while it writes, and a person who saves it just then, do not stop one another', async () => {
    const { id } = await payload.create({ collection: 'authors', data: { name: 'Held for a moment', credentials: 'Writes' } as never })
    const step = await db().beginTransaction()
    await db().sessions[step].db.execute(`SELECT 1 FROM authors WHERE id = ${id} FOR UPDATE`)
    const saved = ask('PATCH', `/authors/${id}`, 'editor', { credentials: 'By a person' })
    await new Promise((r) => setTimeout(r, 1000))
    await payload.update({ collection: 'authors', id, data: { credentials: 'By a program' }, req: { transactionID: step } as never })
    await db().commitTransaction(step)
    expect([(await saved).status, (await payload.findByID({ collection: 'authors', id })).credentials]).toEqual([200, 'By a person'])
  })
  it.each([['an entry', '/authors', 'SELECT 1 FROM authors FOR UPDATE'], ['a page of settings', '/globals/facts', "SELECT pg_advisory_xact_lock(hashtext('facts'))"]])('whoever finds %s held by a save that is stuck is told so after a moment, and can save as soon as it lets go', async (_what, list, hold) => {
    const { id } = await payload.create({ collection: 'authors', data: { name: 'Held by a stuck save', credentials: 'Writes' } as never })
    const [method, path, data] = list === '/authors' ? ['PATCH', `/authors/${id}`, { credentials: 'By a person' }] : ['POST', list, { history: 'By a person' }]
    const step = await db().beginTransaction()
    await db().sessions[step].db.execute(hold)
    const first = await Promise.race([ask(method, path, 'editor', data), new Promise<null>((r) => setTimeout(() => r(null), 9000))])
    await db().rollbackTransaction(step)
    expect([first?.status, first?.says]).toEqual([409, 'This is still being saved from somewhere else, so nothing was saved from this screen. Try once more in a moment.'])
    expect((await ask(method, path, 'editor', data)).status).toBe(200)
  })
  it('a save that was cut off in the middle, and whose connection nobody closed, is given up by the database after five minutes', async () => {
    const { id } = await payload.create({ collection: 'authors', data: { name: 'Cut off', credentials: 'Writes' } as never }), write = payload.db.updateOne, limit = vi.fn()
    vi.spyOn(payload.db, 'updateOne').mockImplementationOnce(async (args) => {
      limit(((await db().sessions[String(await args.req!.transactionID)].db.execute('SHOW idle_in_transaction_session_timeout')) as { rows: object[] }).rows)
      return write.call(payload.db, args)
    })
    expect((await ask('PATCH', `/authors/${id}`, 'editor', { credentials: 'By a person' })).status).toBe(200)
    expect(limit).toHaveBeenCalledWith([{ idle_in_transaction_session_timeout: '5min' }])
  })
  it('one’s own saves overtake one another, but not from a second screen; and what the site notes down puts nobody off', async () => {
    await ask('POST', '/globals/facts', 'editor', {})
    const form = await opened('/globals/facts'), save = (more: object) => ask('POST', '/globals/facts', 'editor', { ...form, ...more })
    expect([(await save({ history: 'Once.' })).status, (await save({ history: 'Twice.' })).status]).toEqual([200, 200])
    for (const line of (await payload.find({ collection: 'audit-log', where: { area: { equals: 'facts' } }, pagination: false })).docs) await payload.db.updateOne({ collection: 'audit-log', id: line.id, data: { ...line, at: sooner(line.at!, 40) } as never })
    expect((await save({ history: 'Old.', updatedAt: sooner(form.updatedAt) })).says).toMatch(/^You changed this on .* on another screen/)
    await ask('POST', '/globals/gold-rate', 'editor', { rate22: 10900 })
    const rate = await opened('/globals/gold-rate')
    await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 11000, rateDate: `${indiaDate(new Date())}T00:00:00.000Z` }, context: { internal: true } })
    expect((await ask('POST', '/globals/gold-rate', 'editor', { ...rate, keepDays: 4 })).says).toBe('')
  })
})

describe('what is on the site comes off it', () => {
  it('whatever its boxes say by now, alone and with others, and is kept as it was in the list of versions', async () => {
    // A box is needed that was not when these were published.
    const without = async (name: string) => {
      const ring = await piece({ name, shortDescription: 'As it was.' })
      await payload.db.updateOne({ collection: 'pieces', id: ring.id, data: { name: null } as never })
      for (const v of await versions(ring.id)) await payload.db.updateVersion({ collection: 'pieces', id: v.id, versionData: { ...v, version: { ...v.version, name: null } } as never })
      return ring
    }
    const [alone, one, two] = [await without('Alone'), await without('One of two'), await without('Two of two')]
    expect((await ask('PATCH', `/pieces/${alone.id}`, 'editor', { _status: 'published' })).status).toBe(400)
    for (const r of [await ask('PATCH', `/pieces/${alone.id}`, 'editor', { _status: 'draft' }), await ask('PATCH', `/pieces?where[id][in][0]=${one.id}&where[id][in][1]=${two.id}`, 'editor', { _status: 'draft' })]) expect([r.status, r.says]).toEqual([200, ''])
    for (const ring of [alone, one, two]) {
      expect((await onSite(ring.id))?._status).toBe('draft')
      expect((await versions(ring.id)).map((v) => v.version._status)).toEqual(['draft', 'published'])
    }
  })
})

describe('what is on the site, for a contributor', () => {
  it('stays as it is in every list that is written in drafts, also where there is a text with links and headings', async () => {
    const run = text(words('As it is.')), signed = { confirmed: true, document: (await paper()).id }, author = (await payload.create({ collection: 'authors', data: { name: 'Signs these', credentials: 'Writes' } })).id
    const shop = { streetAddress: 'A road', locality: 'Kochi', phone: '+91 90000 00000', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] }
    const lists: Record<string, Record<string, unknown>> = {
      pieces: { name: 'Guarded', description: run }, collections: { name: 'Guarded', concept: run }, boutiques: { name: 'Guarded', ...shop }, faqs: { question: 'Guarded?', answer: 'Yes.', detail: run }, policies: { title: 'Guarded', body: run },
      pages: { title: 'Guarded', layout: [{ blockType: 'richText', body: run }] }, journal: { title: 'Guarded', summary: 'S.', directAnswer: 'A.', author }, 'bridal-stories': { title: 'Guarded', consent: signed }, 'case-studies': { title: 'Guarded', consent: signed, brief: run },
    }
    // Every list with drafts there is, so that a new one is not forgotten here.
    expect(payload.config.collections.filter((c) => typeof c.versions === 'object' && c.versions.drafts).map((c) => c.slug).sort()).toEqual(Object.keys(lists).sort())
    for (const [list, data] of Object.entries(lists)) {
      const { id } = await payload.create({ collection: list as 'pieces', data: { ...data, _status: 'published' } as never })
      const kept = async () => { const now = await payload.findByID({ collection: list as 'pieces', id, depth: 0, trash: true }); return [now._status, now.deletedAt ?? null, now.updatedAt] }
      const before = await kept()
      for (const sent of [{ _status: 'draft' }, { sort: 7 }, { ...data, _status: 'draft' }, { ...data, _status: 'published' }, { deletedAt: new Date().toISOString() }])
        for (const address of [`/${list}/${id}`, `/${list}/${id}?autosave=true`, `/${list}${several([id])}`]) {
          const r = await ask('PATCH', address, 'contributor', sent)
          expect([address, JSON.stringify(sent).slice(0, 60), r.status >= 400, await kept()]).toEqual([address, JSON.stringify(sent).slice(0, 60), true, before])
        }
      expect([list, (await ask('DELETE', `/${list}/${id}`, 'contributor')).status, await kept()]).toEqual([list, 403, before])
    }
  })
})

describe('the log', () => {
  it('has a line for whatever changes the site, also when it calls itself automatic', async () => {
    const ring = await piece({ name: 'Said to be automatic' })
    for (const [path, state] of [['?autosave=true', 'published'], [TYPING, 'published'], ['?autosave=true', 'draft'], [TYPING, 'draft']]) expect((await ask('PATCH', `/pieces/${ring.id}${path}`, 'editor', { shortDescription: `${path} ${state}`, _status: state })).status).toBe(200)
    expect(await log('pieces', ring.id)).toEqual(['unpublished', 'published', 'published', 'created'])
  })
  it('gives the time of the save itself, by which an older screen is known', async () => {
    const made = (await ask('POST', '/authors?depth=0', 'editor', { name: 'On time', credentials: 'Writes' })).json.doc
    await ask('PATCH', `/media/${(await photo()).id}`, 'editor', { alt: 'On time' }); await ask('POST', '/globals/facts', 'editor', { history: 'On time.' })
    const at = async (area: string) => (await payload.find({ collection: 'audit-log', where: { area: { equals: area } }, sort: '-id', limit: 1 })).docs[0].at
    const saved = [made.updatedAt, (await payload.find({ collection: 'media', sort: '-updatedAt', limit: 1 })).docs[0].updatedAt, (await payload.findGlobal({ slug: 'facts' })).updatedAt]
    expect([await at('authors'), await at('media'), await at('facts')]).toEqual(saved)
  })
})

describe('several entries changed from the list', () => {
  it('one with a change that waits is left alone and named; the others are changed', async () => {
    const [one, two] = [await piece({ name: 'List one' }), await piece({ name: 'List two' })]
    await ask('PATCH', `/pieces/${two.id}${TYPING}`, 'anna', { ...(await open(two.id)), shortDescription: 'Half a sen', _status: 'draft' })
    const r = await ask('PATCH', `/pieces${several([one.id, two.id], '&draft=true')}`, 'editor', { reference: 'S 2027', _status: 'published' })
    expect(r.says).toMatch(/^“List two”: This has a change that is not published yet/)
    // The window for one box shows this line and nothing else.
    expect(r.json.message).toBe(`Unable to update 1 out of 2 Pieces.\n${r.says}`)
    expect([await onSite(one.id), await onSite(two.id)]).toMatchObject([{ reference: 'S 2027' }, { reference: null, shortDescription: null }])
    // “Publish” above the list sends nothing but the state: it is meant for exactly what waits.
    expect((await ask('PATCH', `/pieces${several([one.id, two.id], '&draft=true')}`, 'editor', { _status: 'published' })).says).toBe('')
    expect((await onSite(two.id))?.shortDescription).toBe('Half a sen')
  })
  it('taking several down keeps the change that waits, by asking for that page on its own', async () => {
    const [one, two] = [await piece({ name: 'Down one' }), await piece({ name: 'Down two' })]
    await ask('PATCH', `/pieces/${two.id}${TYPING}`, 'anna', { ...(await open(two.id)), shortDescription: 'A change waiting', _status: 'draft' })
    const r = await ask('PATCH', `/pieces${several([one.id, two.id])}`, 'editor', { _status: 'draft' })
    expect(r.says).toMatch(/^“Down two”: This has a change that is not published yet/)
    expect([(await onSite(one.id))?._status, (await onSite(two.id))?._status]).toEqual(['draft', 'published'])
    expect((await open(two.id)).shortDescription).toBe('A change waiting')
    expect((await ask('PATCH', `/pieces/${two.id}`, 'editor', { _status: 'draft' })).status).toBe(200)
    expect((await open(two.id)).shortDescription).toBe('A change waiting')
  })
  it('taking several down leaves alone what is not on the site, also when nobody has sorted those out first', async () => {
    const [half, live] = [(await ask('POST', '/pieces?draft=true', 'anna', { name: 'Still being written', _status: 'draft' })).json.doc as Entry, await piece({ name: 'To come down' })]
    await ask('PATCH', `/pieces/${half.id}${TYPING}`, 'anna', { ...(await open(half.id)), shortDescription: 'An hour of work.', _status: 'draft' })
    const r = await ask('PATCH', `/pieces${several([half.id, live.id])}`, 'editor', { _status: 'draft' })
    expect([r.status, r.json.docs.map((d: Entry) => d.name)]).toEqual([200, ['To come down']])
    expect([(await onSite(live.id))?._status, (await open(half.id)).shortDescription]).toEqual(['draft', 'An hour of work.'])
  })
  it('one that nobody has published yet does not go on the site together with one box', async () => {
    const [half, live] = [(await ask('POST', '/pieces?draft=true', 'anna', { name: 'Half written', shortDescription: 'Half a sen', _status: 'draft' })).json.doc as Entry, await piece({ name: 'Long there' })]
    const r = await ask('PATCH', `/pieces${several([half.id, live.id], '&draft=true')}`, 'editor', { reference: 'S 2028', _status: 'published' })
    expect(r.says).toMatch(/^“Half written”: This is not on the site yet.*“Save Draft”/)
    expect([await onSite(half.id), await onSite(live.id)]).toMatchObject([{ _status: 'draft', reference: null }, { _status: 'published', reference: 'S 2028' }])
    // “Save Draft” changes it, and “Publish” above the list is meant for exactly those that wait.
    expect((await ask('PATCH', `/pieces${several([half.id], '&draft=true')}`, 'editor', { reference: 'S 2028', _status: 'draft' })).says).toBe('')
    expect((await ask('PATCH', `/pieces${several([half.id], '&draft=true')}`, 'editor', { _status: 'published' })).says).toBe('')
    expect(await onSite(half.id)).toMatchObject({ _status: 'published', reference: 'S 2028' })
  })
  it('many refusals are one message: each reason once, after the names of all it holds for', async () => {
    const half = [], waits = []
    for (const n of [1, 2, 3]) half.push(await piece({ name: `Half ${n}`, _status: 'draft' }))
    for (const n of [1, 2, 3]) { waits.push(await piece({ name: `Waits ${n}` })); await ask('PATCH', `/pieces/${waits.at(-1)!.id}?draft=true`, 'editor', { shortDescription: 'A change waiting', _status: 'draft' }) }
    const free = await piece({ name: 'Free' }), all = [...half, ...waits, free].map((p) => p.id)
    const names = (list: Entry[]) => expect.arrayContaining(list.map((p) => `“${p.name}”`))
    const box = await ask('PATCH', `/pieces${several(all, '&draft=true')}`, 'editor', { reference: 'S 2031', _status: 'published' }), [count, ...lines] = box.json.message.split('\n') as string[]
    expect([box.status, count, lines.length, box.json.errors.length, box.json.docs.length]).toEqual([400, 'Unable to update 6 out of 7 Pieces.', 2, 1, 1])
    const said = Object.fromEntries(lines.map((l) => { const [who, why] = l.split('”: '); return [why, `${who}”`.split(', ')] }))
    expect(said).toEqual({ [Object.keys(said).find((w) => w.startsWith('This is not on the site yet.'))!]: names(half), [Object.keys(said).find((w) => w.startsWith('This has a change'))!]: names(waits) })
    // Above the list, where nothing but the state is sent, the admin puts the reasons beneath the number by itself.
    const down = await ask('PATCH', `/pieces${several(waits.map((p) => p.id))}`, 'editor', { _status: 'draft' })
    expect([down.json.message, down.json.errors.length, down.says.match(/Take it down on its own page/g)?.length]).toEqual(['Unable to update 3 out of 3 Pieces.', 1, 1])
    // A script of the house is told of each entry by itself.
    const own = await payload.update({ collection: 'pieces', where: { id: { in: waits.map((p) => p.id) } }, data: { _status: 'draft' }, user: { ...person.editor, collection: 'users', role: 'editor' } as never, overrideAccess: false })
    expect(own.errors.map((e) => [e.id, e.message.slice(0, 17)]).sort()).toEqual(waits.map((p) => [p.id, 'This has a change']).sort())
  })
  it('a refusal names the entry it is about, in every list and also when several are deleted', async () => {
    const [good, bad] = [await piece({ name: 'Good words', _status: 'draft' }), await piece({ name: 'Bad words', shortDescription: 'A private consultation.', _status: 'draft' })]
    const r = await ask('PATCH', `/pieces${several([good.id, bad.id], '&draft=true')}`, 'editor', { _status: 'published' })
    expect([r.says, r.json.message]).toEqual([expect.stringMatching(/^“Bad words”: This cannot be published yet\. /), 'Unable to update 1 out of 2 Pieces.'])
    expect([(await onSite(good.id))?._status, (await onSite(bad.id))?._status]).toEqual(['published', 'draft'])
    const [signs, idle] = [await payload.create({ collection: 'authors', data: { name: 'Signs', credentials: 'Writes' } }), await payload.create({ collection: 'authors', data: { name: 'Idle', credentials: 'Writes' } })]
    const article = await payload.create({ collection: 'journal', data: { title: 'Signed', summary: 'S.', directAnswer: 'A.', author: signs.id, _status: 'published' } as never })
    const gone = await ask('DELETE', `/authors${several([signs.id, idle.id])}`, 'owner')
    expect([gone.says, gone.json.message]).toEqual([expect.stringMatching(/^“Signs”: This is in use and cannot be deleted/), 'Unable to delete 1 out of 2 Authors.'])
    // What nobody has named yet is counted: its number would read like a name.
    const nameless = () => payload.create({ collection: 'pieces', draft: true, data: { _status: 'draft' } as never }), blank = [await nameless(), await nameless()]
    expect((await ask('PATCH', `/pieces${several([...blank, bad].map((p) => p.id), '&draft=true')}`, 'editor', { reference: 'S 2032', _status: 'published' })).says).toMatch(/^“Bad words”, 2 without a name: This is not on the site yet/)
    // A name as long as a paragraph is known by its beginning.
    const long = await piece({ name: `A ring ${'of a very long name '.repeat(20)}`, shortDescription: 'A private consultation.', _status: 'draft' })
    expect((await ask('PATCH', `/pieces${several([long.id, good.id], '&draft=true')}`, 'editor', { _status: 'published' })).says).toMatch(/^“A ring of a very long name[^”]{20,33}…”: This cannot/)
    await payload.delete({ collection: 'journal', id: article.id }); await payload.delete({ collection: 'authors', id: signs.id })
  })
})

describe('plans to publish and to take down', () => {
  beforeEach(async () => { await payload.delete({ collection: 'payload-jobs', where: { id: { exists: true } } }) })
  it('publishing by hand carries out the plan that was waiting for it, and leaves the ones after it', async () => {
    const ring = await piece({ name: 'Planned', _status: 'draft' })
    for (const [type, hours] of [['publish', 2], ['unpublish', 48], ['publish', 72]] as const) await plan(type, ring.id, hours)
    // A draft that is saved meanwhile changes nothing.
    await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'editor', { ...(await open(ring.id)), shortDescription: 'On', _status: 'draft' })
    expect(await plans(ring.id)).toEqual(['publish', 'unpublish', 'publish'])
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { _status: 'published' })).status).toBe(200)
    expect(await plans(ring.id)).toEqual(['unpublish', 'publish'])
  })
  it('taking down by hand carries out the plan to take down, and leaves a plan to publish', async () => {
    const ring = await piece({ name: 'Planned to end' })
    for (const [type, hours] of [['unpublish', 48], ['publish', 72], ['unpublish', 96]] as const) await plan(type, ring.id, hours)
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'editor', { _status: 'draft' })).status).toBe(200)
    expect(await plans(ring.id)).toEqual(['publish', 'unpublish'])
  })
  it('a plan whose time came while the entry lay in the trash says so, and does not blame anybody’s account', async () => {
    const ring = await piece({ name: 'In the trash then', _status: 'draft' }), job = await plan('publish', ring.id, -0.01)
    await ask('PATCH', `/pieces/${ring.id}`, 'editor', { deletedAt: new Date().toISOString() })
    await payload.jobs.runByID({ id: job.id, silent: true }).catch(() => null)
    await ask('PATCH', `/pieces/${ring.id}?trash=true`, 'editor', { deletedAt: null, _status: 'draft' })
    expect(await card('Plans that did not happen')).toMatch(/In the trash then was not published at its time\. It was in the trash at that time\. Plan it again\./)
  })
  it('a plan that runs at its time leaves the plans after it alone', async () => {
    const ring = await piece({ name: 'Planned twice', _status: 'draft' })
    const first = await plan('publish', ring.id, -0.01)
    await plan('publish', ring.id, 5)
    await payload.jobs.runByID({ id: first.id })
    expect((await onSite(ring.id))?._status).toBe('published')
    expect(await plans(ring.id)).toEqual(['publish'])
  })
  it('the first screen says what is planned and when, and that a plan to take down what is not on the site does nothing', async () => {
    const [a, b] = [await piece({ name: 'New year ring', _status: 'draft' }), await piece({ name: 'Never shown ring', _status: 'draft' })]
    await payload.jobs.queue({ task: 'schedulePublish', waitUntil: new Date('2031-01-01T02:30:00Z'), input: { type: 'publish', doc: { relationTo: 'pieces', value: String(a.id) }, user: { relationTo: 'users', value: person.owner.id } } as never })
    await payload.jobs.queue({ task: 'schedulePublish', waitUntil: new Date('2031-01-02T02:30:00Z'), input: { type: 'unpublish', doc: { relationTo: 'pieces', value: String(b.id) }, user: { relationTo: 'users', value: person.owner.id } } as never })
    const planned = await card('Planned')
    expect(planned).toMatch(/Planned 2 .*New year ring .*goes online on 1 Jan 2031 at 8:00 am/i)
    expect(planned).toMatch(/Never shown ring .*not on the site, so nothing will happen/)
    // One plan after another: what is there by then counts, not what is there today.
    for (const [type, days] of [['publish', 1], ['unpublish', 2], ['unpublish', 3], ['publish', 4], ['unpublish', 5]] as const) await payload.jobs.queue({ task: 'schedulePublish', waitUntil: new Date(Date.UTC(2032, 0, days, 2, 30)), input: { type, doc: { relationTo: 'pieces', value: String(a.id) }, user: { relationTo: 'users', value: person.owner.id } } as never })
    const days = (await card('Planned')).split('New year ring ').filter((l) => l.includes('2032')).map((l) => [Number(l.match(/on (\d) Jan 2032/)?.[1]), /nothing will happen/.test(l)])
    expect(days).toEqual([[1, false], [2, false], [3, true], [4, false], [5, false]])
  })
  it('the note of a failed plan does not come back once somebody has done by hand what it was for', async () => {
    const [ring, offer, change] = [await piece({ name: 'Late ring', _status: 'draft' }), await piece({ name: 'Old offer', _status: 'published' }), await piece({ name: 'Live ring', _status: 'published' })]
    await ask('PATCH', `/pieces/${change.id}?draft=true`, 'editor', { name: 'Live ring, new words', _status: 'draft' })
    for (const [type, entry] of [['publish', ring], ['unpublish', offer], ['publish', change]] as const) {
      const job = await plan(type, entry.id, -0.01)
      await payload.db.updateOne({ collection: 'payload-jobs', id: job.id, data: { hasError: true, processing: false, error: { message: 'The line was cut.' } } })
    }
    const notes = () => card('Plans that did not happen')
    // A planned change of something that is on the site already is named too.
    for (const said of [/Late ring was not published/, /Old offer was not taken down/, /Live ring, new words was not published/]) expect(await notes()).toMatch(said)
    const save = async (id: number, mark: string, data: object) => expect((await ask('PATCH', `/pieces/${id}${mark}`, 'editor', data)).status).toBe(200)
    // Somebody goes on writing: nothing is settled by that.
    await save(offer.id, '?draft=true', { shortDescription: 'Still an offer', _status: 'draft' })
    expect(await notes()).toMatch(/Old offer was not taken down/)
    await save(ring.id, '', { _status: 'published' }); await save(ring.id, '?draft=true', { shortDescription: 'More words', _status: 'draft' })
    await save(offer.id, '', { _status: 'draft' }); await save(offer.id, '', { _status: 'published' })
    const left = await notes()
    expect(left).toMatch(/Live ring, new words was not published/)
    expect(left).not.toMatch(/Late ring|Old offer/)
  })
  it('a plan that failed is named with its reason, and forgotten once it is as planned or the entry is gone', async () => {
    const unnamed = async () => (await payload.create({ collection: 'pieces', data: { _status: 'draft' } as never, draft: true })) as unknown as Entry
    const [missing, repaired, gone, left] = [await unnamed(), await unnamed(), await unnamed(), await piece({ name: 'By somebody who left', _status: 'draft' })]
    // Nothing is missing where the entry was as planned all along.
    const [there, never] = [await piece({ name: 'There already' }), await piece({ name: 'Never there', _status: 'draft' })]
    const guest = (await payload.create({ collection: 'users', data: { email: `left-${Date.now()}@staff.invalid`, password: 'a long enough pass phrase', role: 'editor' } })) as { id: number; email: string }
    person.guest = guest
    const jobs = [await plan('publish', missing.id, -0.01), await plan('publish', repaired.id, -0.01), await plan('publish', gone.id, -0.01), await plan('publish', left.id, -0.01, 'guest'), await plan('publish', there.id, -0.01, 'guest'), await plan('unpublish', never.id, -0.01, 'guest')]
    await payload.delete({ collection: 'users', id: guest.id })
    for (const j of jobs) await payload.jobs.runByID({ id: j.id, silent: true }).catch(() => null)
    expect((await payload.count({ collection: 'payload-jobs', where: { hasError: { equals: true } } })).totalDocs).toBe(jobs.length)
    await payload.update({ collection: 'pieces', id: repaired.id, data: { name: 'Repaired', _status: 'published' } })
    await payload.delete({ collection: 'pieces', id: gone.id })
    const missed = await card('Plans that did not happen')
    expect(missed).toMatch(/Plans that did not happen 2 /)
    expect(missed).toMatch(/Name/)
    expect(missed).toMatch(/By somebody who left .*account .* is gone.*[Pp]lan it again/)
    expect(missed).not.toMatch(/Repaired|entry that is gone|There already|Never there/)
    await keepHouse(payload)
    expect((await payload.find({ collection: 'payload-jobs', where: { hasError: { equals: true } }, pagination: false })).docs.map((j) => (j.input as { doc: { value: string } }).doc.value).sort()).toEqual([missing.id, left.id].map(String).sort())
  })
})

describe('the first screen', () => {
  it('counts every draft of every kind, names the newest, and leaves out what nobody has written yet', async () => {
    await payload.delete({ collection: 'pieces', where: { id: { exists: true } } })
    for (const c of CONTENT) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
    expect(await card('Drafts not yet published')).toMatch(/Everything written has been published/)
    await payload.create({ collection: 'collections', data: { name: 'Spring', _status: 'draft' } as never, draft: true })
    expect(await card('Drafts not yet published')).toMatch(/published 1 Spring/)
    for (let i = 1; i <= 7; i++) await payload.create({ collection: 'pieces', data: { name: `Draft ${i}`, _status: 'draft' } as never, draft: true })
    for (let i = 0; i < 3; i++) await payload.create({ collection: 'policies', data: { _status: 'draft' } as never, draft: true })
    const drafts = await card('Drafts not yet published')
    expect(drafts).toMatch(/published 8 Draft 7/)
    expect(drafts).not.toMatch(/Untitled/)
  })
  it('names every picture whose last day comes within a month, and gives those that ended as a number', async () => {
    const day = (days: number) => `${indiaDate(new Date(Date.now() + days * 86400_000))}T12:00:00.000Z`
    for (let i = 1; i <= 6; i++) await photo({ alt: `Ended ${i}`, rightsExpire: day(-30 * i) })
    const soon = [(await photo({ rightsExpire: day(0) })).filename, (await photo({ rightsExpire: day(7) })).filename, (await photo({ rightsExpire: day(30) })).filename]
    const late = (await photo({ rightsExpire: day(60) })).filename
    const rights = await card('Pictures with a last day')
    expect(rights).toMatch(/last day 3 /)
    for (const f of soon) expect(rights).toContain(f)
    expect(rights).not.toContain(late)
    expect(rights).toMatch(/6 more .*ended/)
    expect(rights.indexOf(soon[0]!)).toBeLessThan(rights.indexOf(soon[1]!))
  })
  it('names the next twelve of a long list, and says how many more there are', async () => {
    for (let i = 1; i <= 14; i++) { await plan('publish', (await piece({ name: `Later ${i}`, _status: 'draft' })).id, 24 * i); await photo({ rightsExpire: `${indiaDate(new Date(Date.now() + 20 * 86400_000))}T12:00:00.000Z` }) }
    const [planned, pictures] = [await card('Planned'), await card('Pictures with a last day')]
    expect([planned.match(/Later 12 goes online/)?.length, planned.includes('Later 13'), planned.match(/And \d+ more/)?.[0]]).toEqual([1, false, 'And 2 more'])
    expect([pictures.match(/last day (\d+) /)?.[1], pictures.match(/until \d/g)?.length, pictures.match(/And \d+ more/)?.[0]]).toEqual(['17', 12, 'And 5 more'])
    await payload.delete({ collection: 'payload-jobs', where: { id: { exists: true } } })
  })
  it('gives the days as they are in India, also in the small hours', async () => {
    const e = await payload.create({ collection: 'enquiries', data: { name: 'Night visitor', phone: '+91 98470 00000', message: 'Hello.' } as never, context: { internal: true } })
    await payload.db.updateOne({ collection: 'enquiries', id: e.id, data: { createdAt: '2026-12-24T19:30:00.000Z' } as never })
    expect(await card('New enquiries')).toMatch(/Night visitor .*25 Dec/)
    await payload.delete({ collection: 'enquiries', id: e.id })
  })
})

describe('what was deleted', () => {
  const trash = { deletedAt: new Date().toISOString() }
  it('is off the site at once, can be brought back for a month, and is then gone for good', async () => {
    const ring = await piece({ name: 'Thrown away' })
    const reader = await payload.create({ collection: 'pages', data: { title: 'Reader', slug: 'reader', layout: [{ blockType: 'richText', body: text(words('See '), { type: 'link', version: 3, format: '', indent: 0, direction: null, fields: { linkType: 'internal', doc: { relationTo: 'pieces', value: ring.id }, newTab: false }, children: [words('the ring')] }) }, { blockType: 'pieceSelection', mode: 'manual', pieces: [ring.id] }], _status: 'published' } as never })
    expect((await ask('PATCH', `/pieces/${ring.id}`, 'contributor', trash)).status).toBe(403)
    const gone = await ask('PATCH', `/pieces/${ring.id}`, 'editor', trash)
    expect([gone.status, gone.says]).toEqual([200, ''])
    expect([await bySlug('pieces', ring.slug), (await publishedPieces()).some((p) => p.id === ring.id), (await livePaths()).has(`/shop/${ring.slug}`)]).toEqual([null, false, false])
    expect(JSON.stringify(await bySlug('pages', 'reader'))).not.toContain('thrown-away')
    expect(await log('pieces', ring.id)).toEqual(['put in the trash', 'created'])
    // Back again, as it was, though not by somebody who writes drafts.
    for (const state of ['draft', 'published']) expect((await ask('PATCH', `/pieces/${ring.id}?trash=true`, 'contributor', { deletedAt: null, _status: state })).status).toBe(403)
    const back = await ask('PATCH', `/pieces/${ring.id}?trash=true`, 'editor', { deletedAt: null, _status: 'published' })
    expect([back.status, back.says]).toEqual([200, ''])
    expect((await bySlug('pieces', ring.slug))?.name).toBe('Thrown away')
    expect((await log('pieces', ring.id))[0]).toBe('brought back from the trash')
    // And after a month in the trash nothing is left of it.
    await ask('PATCH', `/pieces/${ring.id}`, 'editor', trash)
    await keepHouse(payload, new Date(Date.now() + 29 * 86400_000))
    const kept = () => payload.count({ collection: 'pieces', where: { id: { equals: ring.id } }, trash: true })
    expect((await kept()).totalDocs).toBe(1)
    await keepHouse(payload, new Date(Date.now() + 31 * 86400_000))
    expect((await kept()).totalDocs).toBe(0)
    expect((await payload.findVersions({ collection: 'pieces', where: { parent: { equals: ring.id } } })).totalDocs).toBe(0)
    expect((await log('pieces', ring.id))[0]).toBe('deleted')
    await payload.delete({ collection: 'pages', id: reader.id })
  })
  it('goes into the trash although a later rule would not let it be published, and keeps its address there', async () => {
    const q = await piece({ name: 'Old wording', shortDescription: 'Fine.' }), before = { shortDescription: 'A private consultation.' }
    await payload.db.updateOne({ collection: 'pieces', id: q.id, data: before as never })
    for (const v of await versions(q.id)) await payload.db.updateVersion({ collection: 'pieces', id: v.id, versionData: { ...v, version: { ...v.version, ...before } } as never })
    expect((await ask('PATCH', `/pieces/${q.id}`, 'editor', { reference: 'S 2030' })).says).toMatch(/The house does not use/)
    expect((await ask('PATCH', `/pieces/${q.id}`, 'editor', trash)).status).toBe(200)
    const another = await piece({ name: 'Old wording' })
    expect(another.slug).toBe('old-wording-2')
    const typed = await ask('POST', '/pieces', 'editor', { name: 'Third', slug: 'old-wording', _status: 'draft' })
    expect([typed.status, typed.says]).toEqual([400, expect.stringMatching(/trash/)])
  })
  it('goes into the trash as well when a page of another list has the same address, and comes back only with one of its own', async () => {
    // Two such entries can only be from a time before the lists were compared with one another.
    const [page, policy] = [await payload.create({ collection: 'pages', data: { title: 'House rules', _status: 'published' } as never }), await payload.create({ collection: 'policies', data: { title: 'Rules', body: text(words('As they are.')), _status: 'published' } as never })]
    const same = { slug: page.slug, publishedSlug: page.slug }
    await payload.db.updateOne({ collection: 'policies', id: policy.id, data: same as never })
    for (const v of (await payload.findVersions({ collection: 'policies', where: { parent: { equals: policy.id } }, depth: 0 })).docs) await payload.db.updateVersion({ collection: 'policies', id: v.id, versionData: { ...v, version: { ...v.version, ...same } } as never })
    expect((await ask('PATCH', `/policies/${policy.id}`, 'editor', trash)).status).toBe(200)
    expect((await payload.findByID({ collection: 'policies', id: policy.id, trash: true })).slug).toBe(page.slug)
    const back = await ask('PATCH', `/policies/${policy.id}?trash=true`, 'editor', { deletedAt: null, _status: 'published' })
    expect([back.status, back.says]).toEqual([400, expect.stringMatching(/already in use/)])
    expect((await ask('PATCH', `/policies/${policy.id}?trash=true`, 'editor', { deletedAt: null, slug: 'rules-of-old', _status: 'published' })).status).toBe(200)
  })
  it('goes into the trash as well when somebody else has meanwhile taken the address in its draft, and keeps the one visitors know', async () => {
    const drafted = async (name: string) => {
      const ring = await piece({ name })
      expect((await ask('PATCH', `/pieces/${ring.id}${TYPING}`, 'anna', { ...(await open(ring.id)), slug: `${ring.slug}-of-old`, _status: 'draft' })).json.doc.slug).toBe(`${ring.slug}-of-old`)
      await piece({ name: `The other ${name}`, slug: `${ring.slug}-of-old` })
      return ring
    }
    const [alone, first, second] = [await drafted('Shell ring'), await drafted('Wave ring'), await drafted('Moon ring')]
    for (const [path, rings] of [[`/${alone.id}`, [alone]], [several([first.id, second.id]), [first, second]]] as const) {
      const r = await ask('PATCH', `/pieces${path}`, 'editor', trash)
      expect([r.status, r.says]).toEqual([200, ''])
      for (const ring of rings) expect(await payload.findByID({ collection: 'pieces', id: ring.id, trash: true })).toMatchObject({ slug: ring.slug, deletedAt: expect.any(String) })
    }
    expect((await ask('PATCH', `/pieces/${alone.id}?trash=true`, 'editor', { deletedAt: null, _status: 'published' })).status).toBe(200)
    expect(await onSite(alone.id)).toMatchObject({ slug: 'shell-ring', _status: 'published' })
  })
  it('an author or a testimonial that a page needs cannot be deleted, and the page is named', async () => {
    const author = await payload.create({ collection: 'authors', data: { name: 'Needed', credentials: 'Writer' } })
    const article = await payload.create({ collection: 'journal', data: { title: 'Signed article', summary: 'S.', directAnswer: 'A.', author: author.id, _status: 'published' } as never })
    const quote = await payload.create({ collection: 'testimonials', data: { source: 'A client', text: 'Kind words.', consentConfirmed: true } })
    await payload.updateGlobal({ slug: 'home', data: { layout: [{ blockType: 'testimonial', testimonial: quote.id }] } })
    for (const [path, name] of [[`/authors/${author.id}`, /Signed article/], [`/testimonials/${quote.id}`, /Home page/]] as const)
      for (const r of [await ask('DELETE', path, 'owner'), await ask('PATCH', path, 'owner', trash)]) expect([r.status, r.says]).toEqual([400, expect.stringMatching(name)])
    // Once nothing needs them, they go, although earlier versions of the home page still know them.
    await payload.updateGlobal({ slug: 'home', data: { layout: [] } })
    await payload.delete({ collection: 'journal', id: article.id })
    for (const path of [`/authors/${author.id}`, `/testimonials/${quote.id}`]) { const r = await ask('DELETE', path, 'owner'); expect([r.status, r.says]).toEqual([200, '']) }
  })
  it('a picture that once stood on the home page can be deleted after it was taken off', async () => {
    const [one, two] = [await photo(), await photo()]
    await payload.updateGlobal({ slug: 'home', data: { layout: [{ blockType: 'image', media: one.id }, { blockType: 'imagePair', first: one.id, second: two.id }, { blockType: 'gallery', items: [{ item: two.id }] }] } })
    expect((await home()).layout).toHaveLength(3)
    // It is still asked for: without a picture such a section cannot be saved.
    await expect(payload.updateGlobal({ slug: 'home', data: { layout: [{ blockType: 'image' }] } as never })).rejects.toThrow(/Image/)
    await payload.updateGlobal({ slug: 'home', data: { layout: [] } })
    for (const m of [one, two]) { const r = await ask('DELETE', `/media/${m.id}`, 'owner'); expect([r.status, r.says]).toEqual([200, '']) }
  })
  it('an entry that was opened and never written is cleared away after a day; anything with a word in it stays', async () => {
    const empty = await payload.create({ collection: 'policies', data: { _status: 'draft' } as never, draft: true })
    const begun = await payload.create({ collection: 'policies', data: { _status: 'draft' } as never, draft: true })
    await payload.update({ collection: 'policies', id: begun.id, data: { summary: 'Something.', _status: 'draft' } as never, draft: true })
    const there = async (id: number) => (await payload.count({ collection: 'policies', where: { id: { equals: id } }, trash: true })).totalDocs
    await keepHouse(payload, new Date(Date.now() + 23 * 3600_000))
    expect([await there(empty.id), await there(begun.id)]).toEqual([1, 1])
    await keepHouse(payload, new Date(Date.now() + 25 * 3600_000))
    expect([await there(empty.id), await there(begun.id)]).toEqual([0, 1])
  })
  it('of what somebody has begun nothing is cleared away, whichever box it stands in', async () => {
    const make = async (list: string, data = {}) => ({ list, id: (await payload.create({ collection: list as 'pieces', data: { ...data, _status: 'draft' } as never, draft: true })).id, data: JSON.stringify(data).slice(0, 60) })
    const picture = { type: 'upload', version: 3, format: '', id: 'one', relationTo: 'media', value: (await photo()).id, fields: null }
    const begun = [
      await make('boutiques', { email: 'calicut@staff.invalid' }), await make('pieces', { description: text(words('Only this.')) }), await make('pieces', { images: [{ image: (await photo()).id }] }), await make('pieces', { sellingMode: 'enquire' }),
      await make('pages', { slug: 'an-address-somebody-typed' }), await make('pages', { layout: [{ blockType: 'divider' }] }), await make('policies', { body: { root: { ...text().root, children: [picture] } } }), await make('journal', { seo: { title: 'For search engines' } }),
    ]
    // Lists in which the form fills some boxes by itself, and an address the site has made.
    const empty: Awaited<ReturnType<typeof make>>[] = []
    for (const list of CONTENT) empty.push({ list, id: (await ask('POST', `/${list}?draft=true&depth=0`, 'editor', { _status: 'draft' })).json.doc.id, data: '{}' })
    const left = async (all: typeof empty) => (await Promise.all(all.map(async (e) => ((await payload.count({ collection: e.list as 'pieces', where: { id: { equals: e.id } }, trash: true })).totalDocs ? `${e.list} ${e.data}` : null)))).filter(Boolean)
    // One that cannot go today holds up none of the others.
    const remove = payload.delete.bind(payload), stuck = vi.spyOn(payload, 'delete').mockImplementation(((a: { collection: string; id?: number }) => (a.collection === empty[1].list && a.id === empty[1].id ? Promise.reject(new Error('It is needed.')) : remove(a as never))) as never)
    await keepHouse(payload, new Date(Date.now() + 25 * 3600_000))
    stuck.mockRestore()
    expect(await left(begun)).toEqual(begun.map((e) => `${e.list} ${e.data}`))
    expect(await left(empty)).toEqual([`${empty[1].list} {}`])
  })
})

describe('a copy', () => {
  it('of a story or a quote has nobody’s consent yet', async () => {
    const paper = await payload.create({ collection: 'documents', data: { title: 'Signed', kind: 'Consent' } as never, file: { data: png, mimetype: 'image/png', name: 'staff-consent.png', size: png.length } })
    const story = await payload.create({ collection: 'bridal-stories', data: { title: 'Her story', consent: { confirmed: true, document: paper.id, coversAi: true, signedOn: '2026-12-01T12:00:00.000Z', notes: 'Hers alone.' }, _status: 'published' } as never })
    const copy = (await ask('POST', `/bridal-stories/${story.id}/duplicate?draft=true`, 'editor', { _status: 'draft' })).json.doc
    expect(copy.consent).toMatchObject({ confirmed: false, document: null, coversAi: false, signedOn: null, notes: null })
    const straight = await ask('PATCH', `/bridal-stories/${copy.id}`, 'editor', { title: 'Another story', _status: 'published' })
    expect([straight.status, straight.says]).toEqual([400, expect.stringMatching(/Consent to publish must be confirmed/)])
    const quote = await payload.create({ collection: 'testimonials', data: { source: 'She', text: 'Hers.', consentConfirmed: true } })
    expect((await ask('POST', `/testimonials/${quote.id}/duplicate`, 'editor', {})).json.doc).toMatchObject({ source: 'She', consentConfirmed: false })
  })
  it('of a piece has none of what belongs to one piece alone', async () => {
    const paper = await payload.create({ collection: 'documents', data: { title: 'Report', kind: 'Certificate' } as never, file: { data: png, mimetype: 'image/png', name: 'staff-report.png', size: png.length } })
    const own = { reference: 'K 7', certificateLab: 'GIA', certificateNumber: '1234567', certificateFile: paper.id, huid: 'AB12CD' } as const
    const ring = await payload.create({ collection: 'pieces', data: { name: 'Ring seven', metal: 'Gold', ...own, _status: 'published' } as never })
    const copy = (await ask('POST', `/pieces/${ring.id}/duplicate?draft=true&depth=0`, 'editor', { _status: 'draft' })).json.doc
    expect(copy).toMatchObject({ name: 'Ring seven', metal: 'Gold', ...Object.fromEntries(Object.keys(own).map((name) => [name, null])) })
    expect(await payload.findByID({ collection: 'pieces', id: ring.id, depth: 0 })).toMatchObject(own)
  })
})

describe('before something is published', () => {
  it('a gap in square brackets is found wherever it stands, and named with its place', async () => {
    const page = { title: 'With gaps', introduction: 'We hold a piece for [number of days].', layout: [{ blockType: 'richText', body: text(words('A ring at about ₹'), { ...words('[am'), format: 1 }, words('ount].')) }], _status: 'published' }
    const r = await ask('POST', '/pages', 'owner', page)
    expect([r.status, r.says]).toEqual([400, expect.stringMatching(/\[number of days\].*Introduction[\s\S]*\[amount\].*Text/)])
    expect((await ask('POST', '/pages', 'owner', { ...page, _status: 'draft' })).status).toBe(201)
    // Figures in brackets, such as a note, are no gap.
    const fine = await ask('POST', '/pages', 'owner', { title: 'Without gaps', introduction: 'Since 1975 [1].', _status: 'published' })
    expect([fine.status, fine.says]).toEqual([201, ''])
  })
  it('a box that is needed is not filled by spaces alone', async () => {
    for (const [list, entry, box] of [['pieces', { name: '  ' }, 'Name'], ['faqs', { question: 'Open on Sundays?', answer: ' \n ' }, 'Direct answer'], ['pages', { title: 'About', layout: [{ blockType: 'pullQuote', quote: ' ' }] }, 'Quote']] as const) {
      const r = await ask('POST', `/${list}`, 'editor', { ...entry, _status: 'published' })
      expect([list, r.status, r.says]).toEqual([list, 400, expect.stringMatching(new RegExp(`${box}$`))])
      // While it is being written nothing is asked.
      expect((await ask('POST', `/${list}?draft=true`, 'editor', { ...entry, _status: 'draft' })).status).toBe(201)
    }
  })
  it('an address typed by hand is kept, also when it looks like one the site would make', async () => {
    const ring = (await ask('POST', '/pieces?draft=true', 'editor', { name: 'Third ring', slug: 'third-ring-3', _status: 'draft' })).json.doc as Entry
    expect(ring.slug).toBe('third-ring-3')
    const save = async (data: object, path = '?draft=true') => (await ask('PATCH', `/pieces/${ring.id}${path}`, 'editor', { ...(await open(ring.id)), _status: 'draft', ...data })).json.doc.slug
    // Sent back as it was given, it stays as long as the title does.
    expect([await save({ shortDescription: 'x' }), await save({ slug: 'third-ring-7' })]).toEqual(['third-ring-3', 'third-ring-7'])
    expect([await save({ _status: 'published' }, ''), await save({ slug: 'third-ring-9', _status: 'published' }, '')]).toEqual(['third-ring-7', 'third-ring-9'])
  })
  it('an address typed by hand that somebody has taken meanwhile is said, not numbered', async () => {
    const draft = (await ask('POST', '/pieces?draft=true', 'editor', { name: 'My ring', slug: 'the-wedding-ring', _status: 'draft' })).json.doc as Entry
    expect(draft.slug).toBe('the-wedding-ring')
    await payload.db.updateOne({ collection: 'pieces', id: draft.id, data: { slug: 'the-wedding-ring-aside' } as never })
    await piece({ name: 'Other ring', slug: 'the-wedding-ring' })
    await payload.db.updateVersion({ collection: 'pieces', id: (await payload.findVersions({ collection: 'pieces', where: { parent: { equals: draft.id } }, sort: '-updatedAt', limit: 1 })).docs[0].id, versionData: { version: { ...draft, slug: 'the-wedding-ring' } } as never })
    const r = await ask('PATCH', `/pieces/${draft.id}`, 'editor', { _status: 'published' })
    expect([r.status, r.says]).toEqual([400, expect.stringMatching(/the-wedding-ring is already in use/)])
  })
})
