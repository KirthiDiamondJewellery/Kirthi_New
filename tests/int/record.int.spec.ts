import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepHouse } from '@/lib/housekeeping'
import config from '@/payload.config'
import { asBrowser, says } from '../asBrowser'
import { orderFor } from '../shop'

/** Who did what, and when. Everything is read as the owner reads it, or straight from the table. All names are made up. */
let payload: Payload
const PASSWORD = 'a long enough pass phrase', OWNER = 'owner@test.invalid', EDITOR = 'editor@test.invalid', OTHER = 'other.editor@test.invalid', WRITER = 'writer@test.invalid'
const owner = asBrowser(config), editor = asBrowser(config, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/149.0.0.0 Safari/537.36'), other = asBrowser(config), writer = asBrowser(config)
type Line = { id: number; at: string; user: number | null; userEmail: string; action: string; area: string; document: string; title?: string | null; about?: string | null }
/** As they lie in the table, and as the owner sees them. */
const stored = async (area: string, more = '') => (await payload.db.pool.query(`SELECT * FROM audit_log WHERE area = $1 ${more} ORDER BY id`, [area])).rows as Record<string, unknown>[]
const seen = async (area: string) => (await owner.get<{ docs: Line[] }>(`/api/audit-log?limit=100&sort=id&depth=0&where[area][equals]=${area}`)).docs
const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000)
const request = (name: string) => payload.create({ collection: 'enquiries', data: { name, phone: '+91 90000 00002', message: 'Made up for a test.' } as never })
/** The site at its own work, in the name of somebody who is signed in and does something else. */
const inTheNameOf = async (email: string) => ({ user: { ...(await payload.find({ collection: 'users', where: { email: { equals: email } }, depth: 0 })).docs[0], collection: 'users' } as never })
/** What is done after the answer has to be waited for. */
const until = async (done: () => Promise<boolean>) => { for (let i = 0; i < 100 && !(await done()); i++) await new Promise((r) => setTimeout(r, 20)) }
const quiet = () => new Promise((r) => setTimeout(r, 250))

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const [b, email, role] of [[owner, OWNER, 'owner'], [editor, EDITOR, 'editor'], [other, OTHER, 'editor'], [writer, WRITER, 'contributor']] as const) {
    await payload.create({ collection: 'users', data: { email, password: PASSWORD, role } })
    expect((await b.signIn(email, PASSWORD)).status).toBe(200)
  }
}, 120_000)
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: Date.now() }) })
afterEach(async () => {
  const away = Math.abs(vi.getRealSystemTime() - Date.now()) > 3600_000
  vi.useRealTimers(); vi.restoreAllMocks()
  // Whoever has signed in on another day is signed out again as soon as that day is over.
  if (away) for (const [b, email] of [[owner, OWNER], [editor, EDITOR], [other, OTHER], [writer, WRITER]] as const) await b.signIn(email, PASSWORD)
})
afterAll(async () => { await payload.db.destroy?.() })

describe('a line about an entry', () => {
  it('holds its list and its number, and never what it is called', async () => {
    const NAME = 'Anjali Made Up'
    const piece = await payload.create({ collection: 'pieces', data: { name: `Ring for ${NAME}`, _status: 'draft' } as never })
    await payload.update({ collection: 'pieces', id: piece.id, data: { name: `Necklace for ${NAME}` } })
    const asked = await request(NAME)
    await payload.update({ collection: 'enquiries', id: asked.id, data: { status: 'done' } })
    const quote = await payload.create({ collection: 'testimonials', data: { text: 'Made up.', source: NAME } as never })
    await payload.create({ collection: 'redirects', data: { from: '/shop/anjali-made-up', to: '/shop' } })
    const colleague = await payload.create({ collection: 'users', data: { email: 'anjali.made.up@test.invalid', name: NAME, password: PASSWORD, role: 'editor' } })
    for (const [collection, id] of [['pieces', piece.id], ['enquiries', asked.id], ['testimonials', quote.id], ['users', colleague.id]] as const) await payload.delete({ collection, id })
    const all = JSON.stringify((await payload.db.pool.query('SELECT * FROM audit_log')).rows)
    expect(all).not.toMatch(/anjali/i)
    expect((await stored('pieces')).map((l) => [l.action, l.document, l.title])).toEqual(['created', 'updated', 'deleted'].map((did) => [did, String(piece.id), null]))
  })
  it('is shown with the title the entry has now, and with its kind and number once it is gone', async () => {
    const piece = await payload.create({ collection: 'pieces', data: { name: 'First name', _status: 'draft' } as never })
    const about = async () => [...new Set((await seen('pieces')).filter((l) => l.document === String(piece.id)).map((l) => l.about))]
    expect(await about()).toEqual(['First name'])
    // What staff see in the list of pieces is the newest version, also while it is a draft, and also in the trash.
    later(1)
    await payload.update({ collection: 'pieces', id: piece.id, data: { name: 'Second name' }, draft: true })
    expect(await about()).toEqual(['Second name'])
    await payload.update({ collection: 'pieces', id: piece.id, data: { deletedAt: new Date().toISOString() } as never })
    expect(await about()).toEqual(['Second name'])
    await payload.delete({ collection: 'pieces', id: piece.id, trash: true })
    expect(await about()).toEqual([`Piece ${piece.id}`])
    // The same on the page of one line, whose heading it is.
    const [line] = (await seen('pieces')).slice(-1)
    expect(await owner.get(`/api/audit-log/${line.id}`)).toMatchObject({ about: `Piece ${piece.id}`, title: `Piece ${piece.id}` })
    // And when nothing is asked for but the title.
    expect((await owner.get<{ docs: Line[] }>(`/api/audit-log?where[id][equals]=${line.id}&select[about]=true`)).docs.map((l) => l.about)).toEqual([`Piece ${piece.id}`])
  })
  it('names a request by whoever sent it, for as long as the house keeps it', async () => {
    const { id } = await request('Meera Made Up')
    expect((await seen('enquiries')).at(-1)).toMatchObject({ action: 'created', document: String(id), about: 'Meera Made Up' })
    await payload.delete({ collection: 'enquiries', id })
    expect((await seen('enquiries')).slice(-2).map((l) => l.about)).toEqual([`Enquiry ${id}`, `Enquiry ${id}`])
  })
  it('names a setting by its label, and says of the gold rate what was changed', async () => {
    await payload.updateGlobal({ slug: 'facts', data: { foundedYear: '2006' } })
    expect((await seen('facts')).at(-1)).toMatchObject({ action: 'updated', about: 'Facts' })
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: false, rate22: 9000 } as never })
    expect((await seen('gold-rate')).at(-1)!.about).toMatch(/^Gold rate: .*22kt nothing to 9,000/)
  })
  it('from an earlier time keeps the words it was written with', async () => {
    await payload.db.pool.query(`INSERT INTO audit_log (at, user_email, action, area, document, title) VALUES ('2025-01-02', 'left@test.invalid', 'published', 'pieces', '999999', 'A ring of long ago'), ('2025-01-02', 'left@test.invalid', 'deleted', 'a-list-that-is-gone', '3', NULL)`)
    expect((await seen('pieces')).find((l) => l.document === '999999')).toMatchObject({ about: 'A ring of long ago', title: 'A ring of long ago' })
    expect((await seen('a-list-that-is-gone'))[0].about).toBe('a-list-that-is-gone 3')
  })
  it('costs one question for each list that is shown, however many lines there are', async () => {
    for (let i = 0; i < 12; i++) await payload.create({ collection: 'faqs', data: { question: `Made up ${i}`, _status: 'draft' } as never, draft: true })
    const asked: string[] = []
    for (const does of ['find', 'queryDrafts', 'findOne'] as const) { const real = payload.db[does].bind(payload.db) as (a: { collection: string }) => Promise<unknown>; vi.spyOn(payload.db, does).mockImplementation(((a: { collection: string }) => { asked.push(a.collection); return real(a) }) as never) }
    expect((await seen('faqs')).map((l) => l.about)).toEqual(Array.from({ length: 12 }, (_, i) => `Made up ${i}`))
    expect(asked.filter((c) => c === 'faqs')).toHaveLength(1)
  })
  it('is still readable when a title cannot be looked up', async () => {
    vi.spyOn(payload.db, 'queryDrafts').mockRejectedValue(new Error('The table is gone.'))
    vi.spyOn(payload.logger, 'error').mockImplementation(() => {})
    const [line] = await seen('faqs')
    expect(line.about).toBe(`Question ${line.document}`)
  })
  it('is for the owner alone, and nobody can change it', async () => {
    const [line] = await seen('pieces')
    for (const b of [editor, writer, asBrowser(config)]) for (const path of ['/api/audit-log', `/api/audit-log/${line.id}`]) expect((await b.ask(path, undefined, 'GET')).status).toBe(403)
    expect((await owner.ask(`/api/audit-log/${line.id}`, { action: 'x' }, 'PATCH')).status).toBe(403)
    expect((await owner.ask(`/api/audit-log/${line.id}`, undefined, 'DELETE')).status).toBe(403)
  })
})

describe('who signed in', () => {
  it('is written down with the kind of device in words, and nothing else of what the browser says', async () => {
    const lines = (await stored('users', `AND action = 'signed in'`))
    expect(lines.map((l) => [l.user_email, l.title])).toEqual([[OWNER, 'a phone with Android'], [EDITOR, 'a computer with Windows'], [OTHER, 'a phone with Android'], [WRITER, 'a phone with Android']])
    expect(JSON.stringify(lines)).not.toMatch(/Mozilla|Chrome|Pixel|Win64/)
    expect((await seen('users')).find((l) => l.action === 'signed in')).toMatchObject({ userEmail: OWNER, about: 'a phone with Android' })
  })
  it('does not count as a change of the account, so nobody is told that somebody else has saved', async () => {
    const { id, updatedAt } = await payload.find({ collection: 'users', where: { email: { equals: EDITOR } } }).then((r) => r.docs[0])
    later(60)
    await asBrowser(config).signIn(EDITOR, PASSWORD)
    expect((await owner.ask(`/api/users/${id}`, { name: 'Made Up', updatedAt }, 'PATCH')).status).toBe(200)
  })
})

describe('who opened a request', () => {
  const opened = (id: number) => stored('enquiries', `AND action = 'opened' AND document = '${id}'`)
  it('is one line for each person, request and day in India', async () => {
    // A sign-in lasts for eight hours, so everybody comes anew.
    const at = async (moment: string) => { vi.setSystemTime(new Date(moment)); for (const [b, email] of [[owner, OWNER], [editor, EDITOR], [other, OTHER]] as const) await b.signIn(email, PASSWORD) }
    await at('2027-01-05T10:00:00+05:30')
    const { id } = await request('Lakshmi Made Up'), second = await request('Devi Made Up')
    for (const b of [editor, editor, other]) expect((await b.ask(`/api/enquiries/${id}`, undefined, 'GET')).status).toBe(200)
    expect((await editor.ask(`/api/enquiries/${second.id}`, undefined, 'GET')).status).toBe(200)
    await until(async () => (await opened(second.id)).length > 0)
    expect((await opened(id)).map((l) => l.user_email).sort()).toEqual([EDITOR, OTHER])
    expect(await opened(second.id)).toHaveLength(1)
    // Midnight is midnight in India.
    await at('2027-01-05T23:59:00+05:30')
    await editor.ask(`/api/enquiries/${id}`, undefined, 'GET')
    await quiet()
    expect(await opened(id)).toHaveLength(2)
    await at('2027-01-06T00:01:00+05:30')
    await editor.ask(`/api/enquiries/${id}`, undefined, 'GET')
    await until(async () => (await opened(id)).length > 2)
    expect(await opened(id)).toHaveLength(3)
    expect((await seen('enquiries')).at(-1)).toMatchObject({ action: 'opened', userEmail: EDITOR, about: 'Lakshmi Made Up' })
    expect(JSON.stringify(await stored('enquiries'))).not.toMatch(/Lakshmi|Devi/)
    // How it is found again is the site's own business.
    expect(JSON.stringify(await seen('enquiries'))).not.toContain('"once"')
  })
  it('also when five ask in the same moment', async () => {
    const { id } = await request('Latha Made Up'), error = vi.spyOn(payload.logger, 'error').mockImplementation(() => {})
    await Promise.all(Array.from({ length: 5 }, () => editor.ask(`/api/enquiries/${id}`, undefined, 'GET')))
    await until(async () => (await opened(id)).length > 0)
    await quiet()
    expect(await opened(id)).toHaveLength(1)
    expect(error).not.toHaveBeenCalled()
  })
  it('is not written for the list, for whoever may not see it, nor for what the site reads for itself', async () => {
    const { id } = await request('Radha Made Up')
    expect((await editor.ask('/api/enquiries?limit=100', undefined, 'GET')).status).toBe(200)
    for (const b of [writer, asBrowser(config)]) expect((await b.ask(`/api/enquiries/${id}`, undefined, 'GET')).status).toBeGreaterThanOrEqual(400)
    await payload.findByID({ collection: 'enquiries', id })
    await payload.findByID({ collection: 'enquiries', id, ...(await inTheNameOf(EDITOR)) })
    expect((await editor.ask('/api/enquiries/999999', undefined, 'GET')).status).toBe(404)
    await quiet()
    expect(await opened(id)).toEqual([])
    expect(await opened(999999)).toEqual([])
  })
  it('is not all: who reads the list, which shows names and numbers too, stands there once for each person and day', async () => {
    // As the day begins in the house. A sign-in lasts for eight hours, so everybody comes anew.
    const at = async (moment: string) => { vi.setSystemTime(new Date(moment)); for (const [b, email] of [[editor, EDITOR], [other, OTHER], [writer, WRITER]] as const) await b.signIn(email, PASSWORD) }
    const { id } = await request('Rohini Made Up'), lists = () => stored('enquiries', `AND action = 'list opened' AND at > '2041-02-01'`)
    await at('2041-02-03T10:00:00+05:30')
    // The whole list, one page of it, and a single request asked for in the way of a list.
    for (const [b, how] of [[editor, '?limit=100'], [editor, `?where[id][equals]=${id}`], [other, '?limit=1&page=1']] as const) expect((await b.ask(`/api/enquiries${how}`, undefined, 'GET')).status).toBe(200)
    await Promise.all(Array.from({ length: 4 }, () => editor.ask('/api/enquiries', undefined, 'GET')))
    // Whoever may not read it, whoever is told only how many there are, and what the site reads for itself.
    expect((await writer.ask('/api/enquiries', undefined, 'GET')).status).toBeGreaterThanOrEqual(400)
    expect((await writer.ask('/api/enquiries/count', undefined, 'GET')).status).toBeGreaterThanOrEqual(400)
    await payload.find({ collection: 'enquiries' })
    await payload.find({ collection: 'enquiries', ...(await inTheNameOf(WRITER)) })
    await until(async () => (await lists()).length > 1)
    await quiet()
    expect((await lists()).map((l) => [l.user_email, l.document]).sort()).toEqual([[EDITOR, null], [OTHER, null]])
    await at('2041-02-04T10:00:00+05:30')
    await editor.ask('/api/enquiries', undefined, 'GET')
    await until(async () => (await lists()).length > 2)
    expect(await lists()).toHaveLength(3)
    await owner.signIn(OWNER, PASSWORD)
    expect((await seen('enquiries')).at(-1)).toMatchObject({ action: 'list opened', userEmail: EDITOR, about: 'Enquiries' })
    expect(await opened(id)).toEqual([])
    expect(JSON.stringify(await stored('enquiries'))).not.toContain('Rohini')
  })
  it('so are orders and complaints, which hold the same and more', async () => {
    vi.setSystemTime(new Date('2027-02-06T10:00:00+05:30')); await editor.signIn(EDITOR, PASSWORD)
    const order = await payload.create({ collection: 'orders', data: { ...orderFor(1), piece: null, buyerName: 'Rohini Made Up' } as never }), complaint = await payload.create({ collection: 'complaints', data: { name: 'Rohini Made Up', phone: '+91 98470 11223', text: 'The box came open.' } as never })
    for (const [list, { id }] of [['orders', order], ['complaints', complaint]] as const) for (const how of [`/${id}`, `/${id}`, '']) expect((await editor.ask(`/api/${list}${how}`, undefined, 'GET')).status).toBe(200)
    await until(async () => (await stored('orders', `AND action LIKE '%opened'`)).length > 1 && (await stored('complaints', `AND action LIKE '%opened'`)).length > 1)
    await quiet()
    expect((await stored('orders', `AND action LIKE '%opened'`)).map((l) => [l.action, l.document, l.title]).sort()).toEqual([['list opened', null, 'Orders'], ['opened', String(order.id), null]])
    expect((await stored('complaints', `AND action LIKE '%opened'`)).map((l) => [l.action, l.document, l.title]).sort()).toEqual([['list opened', null, 'Complaints'], ['opened', String(complaint.id), null]])
    for (const list of ['orders', 'complaints']) expect(JSON.stringify(await stored(list))).not.toContain('Rohini')
    await owner.signIn(OWNER, PASSWORD)
    expect((await seen('complaints')).find((l) => l.action === 'opened')).toMatchObject({ about: complaint.number })
    await payload.delete({ collection: 'complaints', id: complaint.id }); await payload.delete({ collection: 'orders', id: order.id })
  })
  it('neither stops nor slows the reading when it cannot be written', async () => {
    const { id } = await request('Usha Made Up'), error = vi.spyOn(payload.logger, 'error').mockImplementation(() => {}), create = payload.db.create.bind(payload.db)
    // The line is held up until the answer has been read. Whoever waited for it would wait for ever.
    let goOn = () => {}
    const heldUp = new Promise<void>((r) => { goOn = r })
    vi.spyOn(payload.db, 'create').mockImplementation((async (args: { collection: string }) => { if (args.collection !== 'audit-log') return create(args as never); await heldUp; throw Object.assign(new Error('params: Usha Made Up'), { cause: { code: '25006' } }) }) as never)
    const r = await editor.ask(`/api/enquiries/${id}`, undefined, 'GET')
    expect([r.status, ((await r.json()) as { name: string }).name]).toEqual([200, 'Usha Made Up'])
    expect(error).not.toHaveBeenCalled()
    goOn()
    await until(async () => error.mock.calls.length > 0)
    // Why and which request, and nobody's name or address.
    expect(error.mock.calls).toEqual([[{ code: '25006', area: 'enquiries', entry: String(id) }, 'That an entry was opened could not be written into the record of changes.']])
  })
  it('does not count as a change of the request, so whoever has it open can save', async () => {
    const { id, updatedAt } = await request('Sita Made Up')
    later(60)
    await other.ask(`/api/enquiries/${id}`, undefined, 'GET')
    await until(async () => (await opened(id)).length > 0)
    expect((await editor.ask(`/api/enquiries/${id}`, { notes: 'Called back.', updatedAt }, 'PATCH')).status).toBe(200)
    // A real change by somebody else still does.
    later(60)
    const r = await other.ask(`/api/enquiries/${id}`, { notes: 'Something else.', updatedAt }, 'PATCH')
    expect([r.status, await says(r)]).toEqual([409, expect.stringContaining('changed this on')])
  })
})

describe('how long the lines stay', () => {
  const line = (at: string) => payload.db.pool.query(`INSERT INTO audit_log (at, user_email, action, area, document) VALUES ($1, 'left@test.invalid', 'updated', 'old-lines', '1')`, [at])
  const left = async () => (await stored('old-lines')).map((l) => (l.at as Date).toISOString().slice(0, 10))
  const period = (recordMonths: number | null) => owner.ask('/api/globals/site-settings', { recordMonths })
  beforeEach(async () => { await payload.db.pool.query(`DELETE FROM audit_log WHERE area = 'old-lines'`) })
  it('is for good while the box is empty, as the site is delivered', async () => {
    expect((await payload.findGlobal({ slug: 'site-settings' })).recordMonths ?? null).toBeNull()
    await line('2001-01-01')
    await keepHouse(payload)
    expect(await left()).toEqual(['2001-01-01'])
  })
  it('is a whole number between one year and ten, because the night stumbles over a day that no calendar has', async () => {
    for (const months of [0, -13, 11, 12.5, 13.9, 121, 100_000, 1e9]) { const r = await period(months); expect([r.status, await says(r)], String(months)).toEqual([400, expect.stringContaining('Months the record of changes is kept')]) }
    const told = await period(100_000).then((r) => r.json()) as { errors: { data: { errors: { message: string }[] } }[] }
    expect(told.errors[0].data.errors[0].message).toBe('Give a whole number between 12 and 120, or leave the box empty and the lines stay.')
    for (const months of [12, 120]) { expect((await period(months)).status).toBe(200); await line('2001-01-01'); await keepHouse(payload); expect(await left()).toEqual([]) }
    expect((await period(null)).status).toBe(200)
  })
  it('is what the box says, counted from the day in India, and never less than a year', async () => {
    expect((await period(11)).status).toBe(400)
    expect((await period(13)).status).toBe(200)
    // On the last day of March, thirteen months back there is no such day in February.
    const now = new Date('2027-03-31T09:00:00+05:30')
    for (const at of ['2026-02-27T00:00:00+05:30', '2026-02-27T23:00:00+05:30', '2026-02-28T01:00:00+05:30', '2026-03-02T00:00:00+05:30', '2027-03-30T00:00:00+05:30']) await line(at)
    await keepHouse(payload, now)
    expect(await left()).toEqual(['2026-02-27', '2026-03-01', '2027-03-29'])
    // That the period was set is itself on record, and stays.
    expect((await stored('site-settings')).length).toBeGreaterThan(0)
    expect((await period(null)).status).toBe(200)
    await line('2001-01-01')
    await keepHouse(payload, now)
    expect(await left()).toContain('2001-01-01')
  })
})
