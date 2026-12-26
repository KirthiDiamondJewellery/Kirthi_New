import { renameSync } from 'node:fs'
import { NextRequest } from 'next/server'
import pg from 'pg'
import { renderToStaticMarkup } from 'react-dom/server'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { onRequestError } from '@/instrumentation'
import { forget, health } from '@/lib/health'
import { flushProblems, forgetProblems } from '@/lib/problems'
import config from '@/payload.config'

vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { void work() } }))
const { POST: enquire } = await import('@/app/(frontend)/enquire/route')

let payload: Payload
const HOUR = 3600_000
const hoursAgo = (n: number) => new Date(Date.now() - n * HOUR).toISOString()
const where = { routerKind: 'App Router', routePath: '/(frontend)/shop/[slug]', routeType: 'render', renderSource: 'react-server-components', revalidateReason: undefined, renderType: 'dynamic' } as const
const fails = (error: unknown, path = '/shop/a-ring?name=Anita') => onRequestError(error, { path, method: 'GET', headers: { cookie: 'payload-token=secret' } }, where as never)
const noted = async () => (await payload.find({ collection: 'problems', limit: 50, depth: 0, sort: 'id' })).docs
const seen = async (role: string) => renderToStaticMarkup(await Dashboard({ payload, user: { role } as never }))
const CALLS = ['plans', 'gold rate', 'night']
const called = (call: string, hours: number) => payload.kv.set(`timed call: ${call}`, { at: hoursAgo(hours) })

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
beforeEach(async () => {
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  forget(); forgetProblems()
  await payload.delete({ collection: 'problems', where: { id: { exists: true } } })
  for (const c of CALLS) await called(c, 0)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs() })
afterAll(async () => { await payload.db.destroy?.() })

describe('a fault of the site', () => {
  it('is noted once, counted, and shown to the owner without a word of the visitor', async () => {
    const words = 'Failed query: select "id" from "pieces" where "phone" = $1 params: +919000000001,Anita Test'
    await fails(Object.assign(new Error(words), { digest: '1234567', code: '53300' }))
    await fails(Object.assign(new Error(words), { digest: '1234567', code: '53300' }))
    await fails(new TypeError("Cannot read properties of undefined (reading 'url') for anita@visitor.test, 90000 00001"))
    flushProblems()
    await fails(Object.assign(new Error(words), { digest: '1234567', code: '53300' }))
    const all = await noted()
    expect(all.map((p) => [p.page, p.example, p.times])).toEqual([['/shop/[slug]', '/shop/a-ring', 3], ['/shop/[slug]', '/shop/a-ring', 1]])
    expect(all[0]).toMatchObject({ kind: 'Error 53300 1234567' })
    expect(all[1].message).toMatch(/Cannot read properties/)
    expect(JSON.stringify(all)).not.toMatch(/Anita|anita@|90000|secret/)
    expect(await seen('owner')).toMatch(/Faults the site noted/)
    for (const role of ['editor', 'contributor']) expect(await seen(role)).not.toMatch(/Faults the site noted/)
  })
  it('does not name the client of a story by its address', async () => {
    await fails(new Error('x'), '/brides/anita-and-ravi?from=home')
    expect((await noted()).map((p) => p.example)).toEqual(['/brides/…'])
  })
  it('is for the owner alone, who may take it away', async () => {
    await fails(new Error('x'))
    const [p] = await noted()
    for (const role of ['editor', 'contributor']) await expect(payload.find({ collection: 'problems', overrideAccess: false, user: { id: 1, role, collection: 'users' } as never })).rejects.toThrow()
    await expect(payload.find({ collection: 'problems', overrideAccess: false })).rejects.toThrow()
    const owner = await payload.create({ collection: 'users', data: { email: 'owner@test.invalid', password: 'a long test phrase', name: 'Owner', role: 'owner' } as never })
    await payload.delete({ collection: 'problems', id: p.id, overrideAccess: false, user: { ...owner, collection: 'users' } as never })
    expect(await noted()).toHaveLength(0)
  })
  it('never makes matters worse when the database is what failed', async () => {
    vi.spyOn(payload, 'find').mockRejectedValue(new Error('down'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await expect(fails(new Error('Failed query params: Anita'))).resolves.toBeUndefined()
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Anita/)
  })
  it('a planned publication that failed is said on the first screen', async () => {
    const page = await payload.create({ collection: 'pages', data: { title: 'Planned page', _status: 'draft' } as never, draft: true })
    await payload.db.create({ collection: 'payload-jobs', data: { taskSlug: 'schedulePublish', hasError: true, input: { type: 'publish', doc: { relationTo: 'pages', value: page.id } } } })
    expect(await seen('editor')).toMatch(/Planned page.*was not published at its time/)
    await payload.delete({ collection: 'payload-jobs' as never, where: { id: { exists: true } } })
  })
})

describe('the health address', () => {
  const ask = async () => { forget(); const { GET } = await import('@/app/(frontend)/health/route'); const r = await GET(); return { status: r.status, body: await r.json(), robots: r.headers.get('x-robots-tag'), cache: r.headers.get('cache-control') } }
  const WELL = { ok: true, database: 'ok', signIn: 'ok', requests: 'ok', mail: 'ok', photographs: 'ok', timed: 'ok' }
  const well = async () => expect(await ask()).toMatchObject({ status: 200, body: WELL })
  /** What it says when one part does not work. The others are named too, and are well. */
  const ill = async (part: object) => expect(await ask()).toMatchObject({ status: 503, body: { ...WELL, ok: false, ...part } })
  let line = 0
  const visitor = async (fields: object = {}) => (await enquire(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-for': `10.7.0.${++line}` }, body: JSON.stringify({ name: 'Anita Test', phone: '+91 90000 00001', message: `Request ${line}`, ...fields }) }))).status
  const signIn = async (body: object = { email: 'staff@test.invalid', password: 'a long enough pass phrase' }) => (await handleEndpoints({ config, request: new Request('http://localhost:3000/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) })).status
  beforeAll(async () => { await payload.create({ collection: 'users', data: { email: 'staff@test.invalid', password: 'a long enough pass phrase', role: 'editor' } }) })

  it('says that all is well, in one word for each part', async () => {
    expect([await visitor(), await signIn()]).toEqual([200, 200])
    expect(await ask()).toEqual({ status: 200, body: WELL, robots: 'noindex', cache: 'no-store' })
  })
  it('says when the database does not answer, and does not wait for it', async () => {
    vi.spyOn(payload.db.pool, 'query').mockImplementation((() => new Promise(() => {})) as never)
    const t = Date.now()
    expect(await ask()).toMatchObject({ status: 503, body: { ok: false, database: 'down' } })
    expect(Date.now() - t).toBeLessThan(6000)
  })
  it('says when the database lets nobody write, as some do by themselves when the disk is nearly full', async () => {
    const url = process.env.DATABASE_URL!, name = url.split('/').pop()
    const admin = new pg.Client(url.replace(/[^/]+$/, 'postgres'))
    await admin.connect()
    const writing = async (how: string) => { await admin.query(`ALTER DATABASE ${name} ${how}`); await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${name}'`); await new Promise((r) => setTimeout(r, 200)) }
    try {
      await writing('SET default_transaction_read_only = on')
      await ill({ database: 'read-only' })
      expect([await visitor(), await signIn()]).toEqual([503, 503])
      await ill({ database: 'read-only', requests: 'lost', signIn: 'down' })
      expect(await noted()).toEqual([])
    } finally { await writing('RESET default_transaction_read_only'); await admin.end() }
    // Neither fault could be noted then. It is made up for as soon as the database takes it, with the time at which it happened.
    const since = Date.now()
    await ill({ requests: 'lost', signIn: 'down' })
    await vi.waitFor(async () => expect((await noted()).map((n) => [n.page, n.times]).sort()).toEqual([['/api/users/login', 1], ['/enquire', 1]]))
    for (const n of await noted()) expect(Date.parse(n.lastAt!)).toBeLessThan(since)
    await ask()
    expect((await noted()).map((n) => n.times)).toEqual([1, 1])
  })
  it('says for an hour that a visitor’s request could not be stored, and the owner’s first screen says it too', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3 * HOUR })
    for (const c of CALLS) await called(c, 0)
    await well()
    await payload.db.pool.query('ALTER TABLE audit_log RENAME TO audit_log_away')
    try { expect(await visitor()).toBe(503) } finally { await payload.db.pool.query('ALTER TABLE audit_log_away RENAME TO audit_log') }
    await vi.waitFor(async () => expect((await noted()).map((n) => n.page)).toEqual(['/enquire']))
    await ill({ requests: 'lost' })
    expect(await seen('owner')).toMatch(/\/enquire<span>once/)
    vi.setSystemTime(Date.now() + 61 * 60_000)
    for (const c of CALLS) await called(c, 0)
    await well()
  })
  it('does not say so because of what a stranger sends', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 6 * HOUR })
    for (const c of CALLS) await called(c, 0)
    await visitor({ name: 'A\u0000' })
    expect(await signIn({ email: 'a\u0000@b.co', password: 'x' })).toBe(400)
    // Half a form, one that does not say where its parts end, and one with something in it that is no data.
    const NO_DATA = '--q\r\nContent-Disposition: form-data; name="_payload"\r\n\r\n{\r\n--q--\r\n'
    for (const door of ['/api/users/login', '/api/users/second-step', '/api/users/second-step/set-up']) for (const [type, body] of [['; boundary=q', '--q'], ['', '--q'], ['; boundary=q', NO_DATA]]) {
      const answer = await handleEndpoints({ config, request: new Request(`http://localhost:3000${door}`, { method: 'POST', headers: { 'content-type': `multipart/form-data${type}` }, body }) })
      expect([door, type, body, answer.status]).toEqual([door, type, body, 400])
    }
    expect(await noted()).toEqual([])
    await well()
  })
  it('says when mails about requests do not get out, once an hour has passed and as long as nobody has answered', async () => {
    const request = (mail: string, hours: number, status = 'new') => payload.create({ collection: 'enquiries', data: { name: 'Anita Test', phone: '+919000000001', mail, status, createdAt: hoursAgo(hours) } as never })
    for (const [mail, hours, status] of [['failed', 0.5], ['sent', 5], ['off', 5], ['doubtful', 5], ['many', 5], ['failed', 100], ['failed', 5, 'in-hand']] as const) await request(mail, hours, status)
    await well()
    const one = await request('failed', 2)
    await ill({ mail: 'stuck' })
    await payload.delete({ collection: 'enquiries', id: one.id })
    await request('waiting', 2)
    await ill({ mail: 'stuck' })
    await payload.delete({ collection: 'enquiries', where: { id: { exists: true } } })
  })
  it('says when a photograph of the site cannot be opened, and when it is there again', async () => {
    const data = await sharp({ create: { width: 640, height: 800, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer()
    const m = await payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'House', takenOn: '2026-01-01' } as never, file: { name: 'ring.jpg', data, mimetype: 'image/jpeg', size: data.length } })
    expect(m.readyToPublish).toBe(true)
    await well()
    const file = `${process.env.FILES_DIR}/media/${m.sizes?.thumb?.filename}`
    renameSync(file, `${file}.away`)
    await ill({ photographs: 'down' })
    renameSync(`${file}.away`, file)
    await well()
  })
  it('says when one of the timed calls has stopped, also while the rate is kept by hand', async () => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: false } as never, context: { internal: true } })
    for (const [call, hours] of [['plans', 1.1], ['gold rate', 27], ['night', 27]] as const) {
      await called(call, hours)
      await ill({ timed: 'late' })
      await called(call, hours === 1.1 ? 0.8 : 25)
      await well()
    }
  })
  it('says when they have never come: a new site whose host was not given the secret', async () => {
    const [first] = (await payload.find({ collection: 'payload-migrations', sort: 'createdAt', limit: 1 })).docs
    const made = (createdAt: string) => payload.db.updateOne({ collection: 'payload-migrations', id: first.id, data: { createdAt } })
    for (const c of CALLS) await payload.kv.delete(`timed call: ${c}`)
    try {
      await made(hoursAgo(5))
      await well()
      await made(hoursAgo(27))
      await ill({ timed: 'late' })
    } finally { await made(first.createdAt) }
  })
  it('says when a plan waits although its time has passed, or was cut off and not taken up again', async () => {
    const plan = (data: object) => payload.db.create({ collection: 'payload-jobs', data: { taskSlug: 'schedulePublish', input: {}, processing: false, ...data } })
    try {
      await plan({ waitUntil: hoursAgo(-3) }); await plan({ waitUntil: hoursAgo(0.2) }); await plan({ processing: true })
      await well()
      const late = await plan({ waitUntil: hoursAgo(2) })
      await ill({ timed: 'late' })
      await payload.db.deleteOne({ collection: 'payload-jobs', where: { id: { equals: late.id } } })
      await plan({ processing: true, updatedAt: hoursAgo(2) })
      await ill({ timed: 'late' })
    } finally { await payload.delete({ collection: 'payload-jobs' as never, where: { id: { exists: true } } }) }
  })
  it('asks the database once in ten seconds, however often it is called', async () => {
    const asked = vi.spyOn(payload.db.pool, 'query')
    await health()
    const once = asked.mock.calls.length
    expect(once).toBeLessThan(12)
    await Promise.all([health(), health(), health()])
    expect(asked).toHaveBeenCalledTimes(once)
  })
})
