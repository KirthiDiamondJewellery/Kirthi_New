import fs from 'node:fs'
import { createServer, connect, type AddressInfo, type Server, type Socket } from 'node:net'
import { inspect } from 'node:util'
import { NextRequest } from 'next/server'
import pg from 'pg'
import { handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { void work() } }))

/**
 * What happens when the database is there and does not do its work: it falls silent, or it takes nothing new. The site
 * reaches it through a gate, as it reaches a real one through a network.
 */
let gate: Server, open = true, closesAt: RegExp | null = null, cutsAt: RegExp | null = null
const lines = new Set<Socket>(), dead = new WeakSet<Socket>()
const OWNER = { email: 'owner@test.invalid', password: 'a long enough pass phrase' }
let payload: Payload, config: never, cookie = '', enquire: (r: NextRequest) => Promise<Response>, flushProblems: () => void
const real = new URL(process.env.DATABASE_URL!)

const api = async (method: string, path: string, body?: object) => {
  const t = Date.now()
  const r = await handleEndpoints({ config, request: new Request(`http://localhost:3000/api${path}`, { method, headers: { origin: 'http://localhost:3000', host: 'localhost:3000', cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }) })
  return { status: r.status, cookies: r.headers.getSetCookie(), said: ((await r.json()) as { errors?: { message: string }[] }).errors?.[0].message, seconds: (Date.now() - t) / 1000 }
}
const ask = async () => {
  const t = Date.now()
  const r = await enquire(new NextRequest('http://localhost:3000/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-real-ip': `10.9.0.${Math.ceil(Math.random() * 250)}` }, body: JSON.stringify({ name: 'Anita Test', phone: '+91 90000 00001', message: 'A ring.' }) }))
  return { status: r.status, said: ((await r.json()) as { errors?: { form?: string } }).errors?.form, seconds: (Date.now() - t) / 1000 }
}

beforeAll(async () => {
  gate = createServer((visitor) => {
    const base = connect(Number(real.port || 5432), real.hostname)
    lines.add(visitor)
    visitor.on('data', (d) => { if (dead.has(visitor)) return; if (cutsAt?.test(d.toString('latin1'))) { cutsAt = null; visitor.destroy(); return } if (closesAt?.test(d.toString('latin1'))) { open = false; closesAt = null } if (open) base.write(d) }).on('error', () => {}).on('close', () => { lines.delete(visitor); base.destroy() })
    base.on('data', (d) => { if (open) visitor.write(d) }).on('error', () => {}).on('close', () => visitor.destroy())
  })
  await new Promise<void>((ready) => gate.listen(0, '127.0.0.1', ready))
  vi.stubEnv('DATABASE_URL', Object.assign(new URL(real), { port: String((gate.address() as AddressInfo).port) }).href)
  // As in the site that is running. A script or a build has all the time it needs.
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  config = (await import('@/payload.config')).default as never
  payload = await (await import('payload')).getPayload({ config: await config })
  enquire = (await import('@/app/(frontend)/enquire/route')).POST
  flushProblems = (await import('@/lib/problems')).flushProblems
  await payload.create({ collection: 'users', data: { ...OWNER, role: 'owner' } })
  cookie = (await api('POST', '/users/login', OWNER)).cookies.map((c) => c.split(';')[0]).join('; ')
}, 120_000)
afterEach(() => { open = true; closesAt = null; cutsAt = null; vi.restoreAllMocks() })
afterAll(async () => { await payload.db.destroy?.(); for (const l of lines) l.destroy(); gate.close(); vi.unstubAllEnvs() })

describe('a database that falls silent', () => {
  it('keeps no visitor waiting: they are told within ten seconds, and nobody is thanked', async () => {
    open = false
    const r = await ask()
    expect(r).toMatchObject({ status: 503, said: expect.stringMatching(/^Your request could not be stored just now\. Please call/) })
    expect(r.seconds).toBeLessThan(10.5)
  })
  it('tells a colleague that it does not answer, and not that they may not do this', async () => {
    open = false
    for (const [method, path] of [['POST', '/timeline'], ['PATCH', '/timeline/1'], ['GET', '/timeline'], ['DELETE', '/timeline/1']] as const) {
      const r = await api(method, path, method === 'GET' || method === 'DELETE' ? undefined : { year: '1984', title: 'A year', text: 'Words' })
      expect(r, `${method} ${path}`).toMatchObject({ status: 503, said: `At the moment the database does not answer, so this could not be done.${method === 'GET' ? '' : ' Nothing was saved.'} Please try again in a few minutes.` })
      expect(r.seconds).toBeLessThan(10.5)
    }
  })
  it('in the middle of a save ends that too, and leaves nothing half done', async () => {
    const before = (await payload.count({ collection: 'timeline' })).totalDocs
    closesAt = /insert into "timeline"/
    const r = await api('POST', '/timeline', { year: '1984', title: 'A year', text: 'Words' })
    expect(open).toBe(false)
    expect(r).toMatchObject({ status: 503, said: expect.stringMatching(/does not answer.*Nothing was saved/) })
    expect(r.seconds).toBeLessThan(10.5)
    open = true
    expect((await payload.count({ collection: 'timeline' })).totalDocs).toBe(before)
  })
  it('is found again as soon as it answers, however many asked meanwhile', async () => {
    open = false
    const meanwhile = await Promise.all([...Array(8).fill(null).map(ask), ...Array(8).fill(null).map(() => api('POST', '/timeline', { year: '1984', title: 'A year', text: 'Words' }))])
    // The time in the queue for a connection counts too.
    for (const r of meanwhile) { expect(r.status).toBe(503); expect(r.seconds).toBeLessThan(9) }
    // That nothing comes is known by now, so whoever comes next does not find it out anew.
    const next = await ask()
    expect(next.status).toBe(503)
    expect(next.seconds).toBeLessThan(4.9)
    open = true
    // A connection that was being made in the silence may still need its five seconds to end.
    for (const now of [await ask(), await api('POST', '/timeline', { year: '1985', title: 'Another year', text: 'Words' })]) {
      expect([200, 201]).toContain(now.status)
      expect(now.seconds).toBeLessThan(6)
    }
  }, 90_000)
})

describe('a copy of the site that starts while it is away', () => {
  it('tells whoever asked, and leaves nothing behind for which the host would stop it', async () => {
    const heard: unknown[] = [], hear = (e: unknown) => { heard.push(e) }
    process.on('unhandledRejection', hear)
    try {
      open = false
      vi.spyOn(process.stdout, 'write').mockReturnValue(true)
      const from = Date.now()
      await expect((await import('payload')).getPayload({ config: await config, key: 'a new copy' })).rejects.toThrow(/cannot connect to Postgres/)
      expect(Date.now() - from).toBeLessThan(10_500)
      await new Promise((later) => setTimeout(later, 50))
      expect(heard).toEqual([])
    } finally { process.off('unhandledRejection', hear) }
  }, 30_000)
})

describe('saves that had only just begun when it fell silent', () => {
  it('give their connections back, or a few of them would leave the site without any', async () => {
    // All that the site may have are there, and none has rested long enough to be asked for a sign of life.
    const all = await Promise.all(Array(5).fill(null).map(() => payload.db.pool.connect()))
    for (const one of all) one.release()
    open = false
    const begun = Array(5).fill(null).map(() => payload.create({ collection: 'timeline', data: { year: '1986', title: 'One more year', text: 'Words' } as never }))
    expect((await Promise.allSettled(begun)).map((r) => r.status)).toEqual(Array(5).fill('rejected'))
    open = true
    expect(await api('POST', '/timeline', { year: '1986', title: 'One more year', text: 'Words' })).toMatchObject({ status: 201 })
  })
})

describe('a connection that is cut off in the middle of a save', () => {
  it('fails that one save, and does not end the whole site for everybody else', async () => {
    const ended = vi.fn(), before = (await payload.count({ collection: 'timeline' })).totalDocs
    process.on('uncaughtException', ended)
    // Payload listens to its very first connection only, so that one goes.
    for (const l of lines) l.destroy()
    await new Promise((r) => setTimeout(r, 200))
    try {
      cutsAt = /insert into "timeline"/
      expect(await api('POST', '/timeline', { year: '1984', title: 'A year', text: 'Words' })).toMatchObject({ status: 503, said: expect.stringMatching(/does not answer.*Nothing was saved/) })
      expect(cutsAt).toBe(null)
      await new Promise((r) => setTimeout(r, 200))
      expect(ended.mock.calls.map(([e]) => e.message)).toEqual([])
      expect((await payload.count({ collection: 'timeline' })).totalDocs).toBe(before)
    } finally { process.off('uncaughtException', ended) }
  })
})

describe('connections that went dead while nobody used them, as when the host stops a copy of the site between two visitors', () => {
  const later = (now = Date.now) => { vi.spyOn(Date, 'now').mockImplementation(() => now() + 60_000) }
  it('do not cost the next visitor a page, nor a colleague a save', async () => {
    // Several at once, so that there are several connections.
    await Promise.all(Array(5).fill(null).map(() => api('GET', '/timeline')))
    expect(lines.size).toBeGreaterThan(2)
    for (const l of lines) dead.add(l)
    later()
    const saved = await api('POST', '/timeline', { year: '1987', title: 'A later year', text: 'Words' })
    expect(saved).toMatchObject({ status: 201 })
    expect(saved.seconds).toBeLessThan(3)
    const all = await Promise.all(Array(5).fill(null).map(() => api('GET', '/timeline')))
    for (const r of all) { expect(r.status).toBe(200); expect(r.seconds).toBeLessThan(3) }
  })
  it('make nobody wait longer when the whole database is silent', async () => {
    await Promise.all(Array(5).fill(null).map(() => api('GET', '/timeline')))
    open = false
    later()
    const r = await ask()
    expect(r.status).toBe(503)
    expect(r.seconds).toBeLessThan(9)
  })
})

describe('a table that is locked for a while, as in a change of the tables', () => {
  it('makes nobody wait longer than for one question, and the rest of the site does its work', async () => {
    const other = new pg.Client(real.href)
    await other.connect()
    await other.query('BEGIN; LOCK TABLE timeline IN ACCESS EXCLUSIVE MODE')
    try {
      const all = await Promise.all(Array(12).fill(null).map(() => api('GET', '/timeline')))
      for (const r of all) { expect(r.status).toBe(503); expect(r.seconds).toBeLessThan(6) }
      const well = await api('GET', '/techniques')
      expect(well.status).toBe(200)
    } finally { await other.query('ROLLBACK'); await other.end() }
    expect((await api('GET', '/timeline')).status).toBe(200)
  }, 60_000)
})

describe('a database that takes nothing new', () => {
  /** Everything that goes to the host's log, whoever writes it. */
  let printed = ''
  const WORDS = ['Anitha Varghese', '98765', 'anitha@customer.test', 'my daughter', 'four lakh', 'owner@test.invalid', 'pbkdf2', 'a long enough']
  const listen = () => {
    printed = ''
    for (const how of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, how).mockImplementation((...said) => { printed += said.map((x) => (typeof x === 'string' ? x : inspect(x, { depth: 9 }))).join(' ') })
    const { write, writeSync } = fs
    vi.spyOn(fs, 'write').mockImplementation(((fd: number, ...rest: unknown[]) => { if (fd < 3) printed += String(rest[0]); return (write as (...a: unknown[]) => void)(fd, ...rest) }) as never)
    vi.spyOn(fs, 'writeSync').mockImplementation(((fd: number, ...rest: unknown[]) => { if (fd < 3) printed += String(rest[0]); return (writeSync as (...a: unknown[]) => number)(fd, ...rest) }) as never)
  }
  const sql = (question: string) => payload.db.pool.query(question)
  const full = (table: string) => sql(`CREATE TRIGGER disk_full BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION disk_full()`)
  let request = 0

  beforeAll(async () => {
    await sql(`CREATE FUNCTION disk_full() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'could not extend file: No space left on device' USING ERRCODE = '53100', DETAIL = 'Failing row contains (' || NEW::text || ').'; END $$`)
    request = (await payload.create({ collection: 'enquiries', data: { name: 'Anitha Varghese', phone: '+91 98765 43210', email: 'anitha@customer.test', message: 'For my daughter', status: 'new', mail: 'off' } as never })).id as number
  })
  afterEach(async () => { for (const t of ['enquiries', 'users']) await sql(`DROP TRIGGER IF EXISTS disk_full ON ${t}`) })
  afterAll(() => sql('DROP FUNCTION disk_full() CASCADE'))

  it('is known from the host’s log, where no word about a customer or a colleague stands', async () => {
    await full('enquiries'); await full('users')
    listen()
    flushProblems()
    const saved = await api('PATCH', `/enquiries/${request}`, { notes: 'Rang her, budget four lakh' })
    const signedIn = await api('POST', '/users/login', OWNER)
    await api('POST', '/users/forgot-password', { email: OWNER.email })
    await new Promise((r) => setTimeout(r, 500))
    expect(printed).toContain('53100')
    expect(printed).toMatch(/enquiries[\s\S]*users/)
    for (const word of WORDS) expect(printed).not.toContain(word)
    for (const r of [saved, signedIn]) expect(r).toMatchObject({ status: 503, said: 'At the moment the database takes nothing new, so this could not be done. Nothing was saved. Please tell whoever looks after the site.' })
  })
  it('stands on the owner’s first screen, by the kind of address and never by the record', async () => {
    const noted = (await payload.find({ collection: 'problems', limit: 50, depth: 0 })).docs
    expect(noted.map((n) => n.page)).toEqual(expect.arrayContaining(['/api/enquiries/[id]', '/api/users/login']))
    for (const word of [...WORDS, `/${request}`]) expect(JSON.stringify(noted)).not.toContain(word)
  })
  it('gives nothing away through an error that somebody else prints either', async () => {
    await full('enquiries')
    const e = (await payload.update({ collection: 'enquiries', id: request, data: { notes: 'Rang her\n    at home, budget four lakh' } }).catch((x) => x)) as Error & { cause: { code: string } }
    expect(e.cause.code).toBe('53100')
    for (const word of WORDS) expect(`${e.message} ${e.stack} ${inspect({ ...e, cause: undefined }, { depth: 9 })}`).not.toContain(word)
  })
})

describe('what a colleague is told', () => {
  it('does not reach the log when it is only for them: it can name a client whose story is not published', async () => {
    const data = await sharp({ create: { width: 40, height: 50, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer()
    const paper = await payload.create({ collection: 'documents', data: { title: 'Consent', kind: 'Consent' }, file: { name: 'consent.jpg', data, mimetype: 'image/jpeg', size: data.length } })
    await payload.create({ collection: 'bridal-stories', data: { title: 'Anitha and Rahul', consent: { document: paper.id } } as never, draft: true })
    const printed: string[] = []
    vi.spyOn(payload.logger, 'error').mockImplementation(((...x: unknown[]) => { printed.push(inspect(x, { depth: 9 })) }) as never)
    vi.spyOn(payload.logger, 'info').mockImplementation(((...x: unknown[]) => { printed.push(inspect(x, { depth: 9 })) }) as never)
    const r = await api('DELETE', `/documents/${paper.id}`)
    expect(r).toMatchObject({ status: 400, said: expect.stringContaining('Anitha and Rahul') })
    expect(printed.join()).not.toContain('Anitha')
  })
  it('says that it was the site, when it was the site, and the owner hears of it', async () => {
    flushProblems()
    const { create } = payload.db
    // The second one is also what comes of half a form that a stranger sends. This time the request had been read.
    for (const fault of [new TypeError('x is undefined'), new SyntaxError('Unexpected token \'A\', "Anitha"... is not valid JSON')]) {
      payload.db.create = ((args: { collection: string }) => (args.collection === 'timeline' ? Promise.reject(fault) : create.call(payload.db, args as never))) as never
      try {
        expect(await api('POST', '/timeline', { year: '1986', title: 'A year', text: 'Words' })).toMatchObject({ status: 500, said: 'A fault in the site stopped this. Nothing was saved. Please try again. If it happens again, tell whoever looks after the site.' })
      } finally { payload.db.create = create }
    }
    const told = async () => (await payload.find({ collection: 'problems', where: { page: { equals: '/api/timeline' }, kind: { in: ['TypeError', 'SyntaxError'] } }, sort: '-kind' })).docs.map((d) => d.message)
    await vi.waitFor(async () => expect(await told()).toEqual(['x is undefined', "Unexpected token 'A', … is not valid JSON"]))
  })
})
