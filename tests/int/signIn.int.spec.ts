import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgotten, ownerLink } from '@/lib/ownerLink'
import config from '@/payload.config'

/** Everything here is asked over the net, by a stranger or by somebody who has an account. */
let payload: Payload
const PASSWORD = 'a long enough pass phrase'
const OWNER = 'owner@test.invalid', COLLEAGUE = 'contributor@test.invalid', NOBODY = 'nobody@test.invalid'
const call = (path: string, body?: unknown, headers: Record<string, string> = {}, method = 'POST') =>
  handleEndpoints({ config, request: new Request(`http://localhost${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) }) })
/** A browser with its cookies. A stranger comes with a new one. */
const browser = () => {
  const jar = new Map<string, string>()
  const ask = async (path: string, body?: unknown, method = 'POST') => {
    const r = await call(path, body, { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), 'sec-fetch-site': 'same-origin' }, method)
    for (const c of r.headers.getSetCookie()) { const [pair] = c.split(';'); jar.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)) }
    return r
  }
  /** The same sign-in from inside the house. It has the same rules, without the second that a refusal over the net takes. */
  const guess = async (email: string, times: number) => { for (let i = 0; i < times; i++) await payload.login({ collection: 'users', data: { email, password: `wrong guess ${i}` }, req: { headers: new Headers({ cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }) } as never }).catch(() => null) }
  return { jar, ask, guess, signIn: (email: string, password = PASSWORD) => ask('/api/users/login', { email, password }) }
}
const user = async (email: string) => (await payload.db.findOne({ collection: 'users', where: { email: { equals: email } } })) as unknown as Record<string, string | number | null> & { id: number }
const mails: { to: string; subject: string; html: string }[] = []
const logged = (action: string) => payload.count({ collection: 'audit-log', where: { action: { equals: action } } }).then((r) => r.totalDocs)

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const [email, role] of [[OWNER, 'owner'], [COLLEAGUE, 'contributor']] as const) await payload.create({ collection: 'users', data: { email, password: PASSWORD, role } })
  payload.sendEmail = async (m) => { mails.push(m as never) }
}, 120_000)
beforeEach(async () => {
  mails.length = 0
  for (const email of [OWNER, COLLEAGUE]) await payload.db.updateOne({ collection: 'users', where: { email: { equals: email } }, data: { lockUntil: null, loginAttempts: 0, strangersLockedUntil: null, resetPasswordToken: null, resetPasswordExpiration: null, resetPasswordRequestedAt: null } })
})
afterAll(async () => { await payload.db.destroy?.() })

describe('the lock on an account', () => {
  it('is lifted by the owner alone, and that stands in the record of changes', async () => {
    const colleague = browser(), owner = browser()
    await colleague.signIn(COLLEAGUE)
    await owner.signIn(OWNER)
    await browser().guess(OWNER, 5)
    expect((await user(OWNER)).lockUntil).toBeTruthy()
    const before = await logged('lock lifted')
    expect((await colleague.ask('/api/users/unlock', { email: OWNER })).status).toBe(403)
    expect((await call('/api/users/unlock', { email: OWNER })).status).toBe(403)
    expect((await user(OWNER)).lockUntil).toBeTruthy()
    expect((await browser().signIn(OWNER)).status).toBe(401)
    await browser().guess(COLLEAGUE, 5)
    expect((await owner.ask('/api/users/unlock', { email: COLLEAGUE })).status).toBe(200)
    expect((await browser().signIn(COLLEAGUE)).status).toBe(200)
    expect(await logged('lock lifted')).toBe(before + 1)
    const line = (await payload.find({ collection: 'audit-log', where: { action: { equals: 'lock lifted' } }, sort: '-id', limit: 1 })).docs[0]
    expect([line.userEmail, line.area, line.document]).toEqual([OWNER, 'users', String((await user(COLLEAGUE)).id)])
  })

  it('is lifted over one connection, when the site has no more or others are using them', async () => {
    const owner = browser(), { pool } = payload.db
    await owner.signIn(OWNER)
    await browser().guess(COLLEAGUE, 5)
    const taken = await Promise.all(Array.from({ length: pool.options.max - 1 }, () => pool.connect()))
    try { expect((await owner.ask('/api/users/unlock', { email: COLLEAGUE })).status).toBe(200) } finally { taken.forEach((c) => c.release()) }
    expect((await user(COLLEAGUE)).lockUntil).toBeNull()
  })

  it('stays when that cannot be written down, as the owner is told then', async () => {
    const owner = browser(), create = payload.create.bind(payload)
    await owner.signIn(OWNER)
    await browser().guess(COLLEAGUE, 5)
    const full = vi.spyOn(payload, 'create').mockImplementation(((asked: { collection: string }) => (asked.collection === 'audit-log' ? Promise.reject(new Error('No room.')) : create(asked as never))) as never)
    const said = await owner.ask('/api/users/unlock', { email: COLLEAGUE })
    full.mockRestore()
    expect([said.status, (await said.json()).errors[0].message]).toEqual([500, 'Nothing was saved, because this change could not be written into the record of changes. Please try again.'])
    expect((await user(COLLEAGUE)).lockUntil).toBeTruthy()
    expect((await owner.ask('/api/users/unlock', { email: COLLEAGUE })).status).toBe(200)
    expect((await browser().signIn(COLLEAGUE)).status).toBe(200)
  })

  it('that strangers bring about does not shut out somebody who has signed in on this device before', async () => {
    const own = browser()
    expect((await own.signIn(COLLEAGUE)).status).toBe(200)
    await browser().guess(COLLEAGUE, 6)
    expect((await browser().signIn(COLLEAGUE)).status).toBe(401)
    expect((await own.signIn(COLLEAGUE)).status).toBe(200)
    // The strangers stay out, also when they go on trying: signing in has not given them new tries.
    expect((await browser().signIn(COLLEAGUE)).status).toBe(401)
    await browser().guess(COLLEAGUE, 5)
    expect((await own.signIn(COLLEAGUE)).status).toBe(200)
  })

  it('holds for a device that is known as well: nobody can guess without end on it', async () => {
    const own = browser()
    await own.signIn(COLLEAGUE)
    await browser().guess(COLLEAGUE, 5)
    await own.guess(COLLEAGUE, 12)
    expect((await own.signIn(COLLEAGUE)).status).toBe(401)
  })

  it('knows a device for one person only, and by a mark that cannot be made up', async () => {
    const other = browser()
    await other.signIn(COLLEAGUE)
    await browser().guess(OWNER, 5)
    expect((await other.signIn(OWNER)).status).toBe(401)
    const { id } = await user(OWNER)
    for (const [name, value] of [...other.jar]) other.jar.set(name.replace(/\d+$/, String(id)), value)
    expect((await other.signIn(OWNER)).status).toBe(401)
  })
})

describe('somebody who may not come in', () => {
  const tell = async (email: string) => {
    const from = performance.now()
    const r = await browser().signIn(email, 'not the right pass phrase')
    return { answer: `${r.status} ${await r.text()}`, took: performance.now() - from }
  }
  it('hears the same, after the same time, whether the address is unknown, the password wrong or the account locked', async () => {
    const apart = async () => {
      await payload.db.updateOne({ collection: 'users', where: { email: { equals: OWNER } }, data: { lockUntil: null, loginAttempts: 0 } })
      const wrong = await tell(OWNER), unknown = await tell(NOBODY)
      await browser().guess(OWNER, 5)
      const all = [wrong, unknown, await tell(OWNER)], times = all.map((t) => t.took)
      for (const t of all) { expect(t.answer).toBe(wrong.answer); expect(t.took).toBeGreaterThan(990) }
      return Math.max(...times) - Math.min(...times)
    }
    // A busy machine can hold one of the three up, and that one is refused a whole second later. What really told them apart would do so every time.
    let least = await apart()
    for (let again = 0; again < 4 && least >= 120; again++) least = Math.min(least, await apart())
    expect(least).toBeLessThan(120)
  })
  it('hears it at the next full second when the site is slow, because the time would tell then too', async () => {
    const ask = payload.db.findOne
    payload.db.findOne = (async (args: never) => { await new Promise((r) => setTimeout(r, 600)); return ask.call(payload.db, args) }) as typeof ask
    // A timer may ring a fraction of a millisecond early, by the other clock.
    try { for (const email of [NOBODY, OWNER]) expect(((await tell(email)).took + 5) % 1000).toBeLessThan(155) } finally { payload.db.findOne = ask }
  })
  it('makes the site do the same work each time, or a busy hour would tell them apart', async () => {
    const work = async (email: string) => {
      const all: number[] = []
      for (let i = 0; i < 3; i++) { const before = process.cpuUsage(); await browser().guess(email, 1); const { user, system } = process.cpuUsage(before); all.push(user + system) }
      return Math.min(...all)
    }
    const wrong = await work(COLLEAGUE)
    await browser().guess(OWNER, 5)
    for (const email of [NOBODY, OWNER]) expect(await work(email), email).toBeGreaterThan(wrong / 2)
  })
  it('is told what to do in plain words', async () => {
    expect(await (await browser().signIn(NOBODY)).text()).toMatch(/quarter of an hour/)
  })
  it('finds out nothing with a mark for every account that is none', async () => {
    const odd = browser(), said = async (email: string) => { const r = await odd.signIn(email, 'not the right pass phrase'); return `${r.status} ${await r.text()}` }
    const ids = (await payload.find({ collection: 'users', limit: 50, depth: 0 })).docs.map((u) => u.id)
    // As many letters as a true one has, and more bytes.
    for (const id of ids) odd.jar.set(`payload-device-${id}`, `1.${encodeURIComponent('é'.repeat(32))}`)
    expect(await said(OWNER)).toBe(await said(NOBODY))
  })
})

describe('a new password', () => {
  it('signs out every other device, so a phone or a computer that was lost opens nothing', async () => {
    const lost = browser(), own = browser(), inside = async (b: ReturnType<typeof browser>) => ((await (await b.ask('/api/users/me', undefined, 'GET')).json()) as { user?: { email: string } | null }).user?.email ?? null
    for (const b of [lost, own]) await b.signIn(COLLEAGUE)
    expect([await inside(lost), await inside(own)]).toEqual([COLLEAGUE, COLLEAGUE])
    expect((await own.ask(`/api/users/${(await user(COLLEAGUE)).id}`, { password: PASSWORD }, 'PATCH')).status).toBe(200)
    expect([await inside(lost), await inside(own)]).toEqual([null, COLLEAGUE])
    const { link } = await ownerLink(payload, COLLEAGUE, 'https://house.test')
    expect((await lost.ask('/api/users/reset-password', { token: link.split('/').pop(), password: PASSWORD })).status).toBe(200)
    expect([await inside(lost), await inside(own)]).toEqual([COLLEAGUE, null])
  })
})

describe('a forgotten password', () => {
  beforeEach(() => { vi.stubEnv('SMTP_HOST', 'mail.test.invalid') })
  afterEach(() => { vi.unstubAllEnvs() })
  const ask = (email: string) => call('/api/users/forgot-password', { email })
  /** The work comes after the answer. */
  const settled = () => new Promise((r) => setTimeout(r, 400))
  const aMomentAgo = (minutes: number) => payload.db.updateOne({ collection: 'users', where: { email: { equals: OWNER } }, data: { resetPasswordRequestedAt: new Date(Date.now() - minutes * 60_000).toISOString() } })

  it('brings a link by mail, which sets a new password and opens the account', async () => {
    expect((await ask(COLLEAGUE)).status).toBe(200)
    await settled()
    expect(mails.map((m) => m.to)).toEqual([COLLEAGUE])
    const token = /\/admin\/reset\/([0-9a-f]{40})/.exec(mails[0].html)?.[1]
    const own = browser()
    expect((await own.ask('/api/users/reset-password', { token, password: PASSWORD })).status).toBe(200)
    // From then on the device is known.
    await browser().guess(COLLEAGUE, 5)
    expect((await own.signIn(COLLEAGUE)).status).toBe(200)
  })
  it('of a stranger does not make the link of the owner worthless, however often they ask', async () => {
    const { link } = await ownerLink(payload, OWNER, 'https://house.test')
    const until = (await user(OWNER)).resetPasswordExpiration
    await Promise.all(Array.from({ length: 20 }, () => ask(OWNER)))
    await settled()
    expect((await user(OWNER)).resetPasswordExpiration).toBe(until)
    expect(mails).toHaveLength(1)
    expect(mails[0].html).toContain(link.split('/').pop())
    expect((await call('/api/users/reset-password', { token: link.split('/').pop(), password: PASSWORD })).status).toBe(200)
  })
  it('fills no mailbox: the same link is sent again after ten minutes, and then more and more seldom', async () => {
    await ask(OWNER)
    await settled()
    await aMomentAgo(9)
    await ask(OWNER)
    await settled()
    expect(mails).toHaveLength(1)
    let sent = 0
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const from = Date.now()
      for (let minute = 0; minute < 24 * 60; minute += 5) {
        vi.setSystemTime(from + minute * 60_000)
        const before = mails.length
        await ask(OWNER)
        await new Promise((r) => setTimeout(r, 15))
        sent += mails.length - before
      }
    } finally { vi.useRealTimers() }
    expect(sent).toBeGreaterThan(4)
    expect(sent).toBeLessThan(12)
    expect(new Set(mails.map((m) => /reset\/([0-9a-f]{40})/.exec(m.html)?.[1])).size).toBe(1)
  })
  it('is answered alike and at once for an address with an account and one without, also when no mail goes out', async () => {
    const answers: string[] = [], times: number[] = []
    const send = payload.sendEmail
    payload.sendEmail = async () => { await new Promise((r) => setTimeout(r, 300)); throw new Error('The mail server refuses.') }
    try {
      for (const email of [OWNER, NOBODY, COLLEAGUE, NOBODY]) {
        const from = performance.now()
        const r = await ask(email)
        answers.push(`${r.status} ${await r.text()}`)
        times.push(performance.now() - from)
        await settled()
      }
    } finally { payload.sendEmail = send }
    expect(new Set(answers).size).toBe(1)
    expect(answers[0]).toMatch(/^200/)
    expect(Math.max(...times)).toBeLessThan(200)
    // Somebody has to hear that the mail did not go out.
    expect((await payload.count({ collection: 'problems', where: { message: { contains: 'link' } } })).totalDocs).toBe(1)
  })
})

describe('the pages for a forgotten password', () => {
  const words = async () => Object.values((await config).i18n.translations.en!.authentication as Record<string, string>)
  it('say nothing that is not true for everybody: nobody is told that a mail went out', async () => {
    expect(await words()).toHaveLength(3)
    for (const w of await words()) expect(w).toMatch(/^(This site sends no mail yet|No mail was sent)/)
    expect(Object.values(forgotten(true)).join(' ')).toMatch(/If this address has an account, a link is on its way/)
    for (const w of [...Object.values(forgotten(true)), ...(await words())]) expect(w).not.toMatch(/[!–—]|e-?mail sent/i)
  })
  it('say of a link that was used, or is too old, what to do instead', async () => {
    const { link } = await ownerLink(payload, COLLEAGUE, 'https://house.test'), set = () => call('/api/users/reset-password', { token: link.split('/').pop(), password: PASSWORD })
    expect((await set()).status).toBe(200)
    const again = await set()
    expect([again.status, (await again.json()).errors]).toEqual([403, [{ message: 'This link does not work any more. A link works once, for a day. Ask for a new one on the sign-in page.' }]])
  })
})

describe('what a stranger learns by asking for one number after another', () => {
  it('is nothing: a record that exists and one that does not get the same answer', async () => {
    const told: string[] = []
    let looked = 0
    for (const { slug, endpoints, versions } of payload.config.collections) {
      const data = SAMPLE[slug] ?? {}, now = new Date().toISOString()
      const there = await payload.db.create({ collection: slug, data })
      const version = versions && (await payload.db.createVersion({ collectionSlug: slug as never, parent: there.id, versionData: data as never, autosave: false, createdAt: now, updatedAt: now }))
      for (const e of endpoints || []) {
        if (!/:id/.test(e.path)) continue
        const ask = async (id: number | string) => {
          const r = await call(`/api/${slug}${e.path.replace(/:id\??/, String(id))}`, ['get', 'delete'].includes(e.method) ? undefined : {}, {}, e.method.toUpperCase())
          const raw = await r.text()
          // The number asked for may be said again. In a page in words it is not, and a 2 in its styles is not that number.
          return `${r.status} ${raw.startsWith('<!doctype') ? raw : raw.replaceAll(String(id), 'N')}`
        }
        const [yes, no] = [await ask(version && e.path.startsWith('/versions') ? version.id : there.id), await ask(999_999)]
        looked++
        if (yes !== no) told.push(`${e.method} /api/${slug}${e.path}: ${yes.slice(0, 60)} | ${no.slice(0, 60)}`)
      }
    }
    expect(told).toEqual([])
    expect(looked).toBeGreaterThan(150)
  })
  it('while staff still hear what they may do with an entry', async () => {
    const piece = await payload.create({ collection: 'pieces', data: { name: 'Asked about' } as never })
    const own = browser()
    await own.signIn(COLLEAGUE)
    const may = (await (await own.ask(`/api/pieces/access/${piece.id}`, {})).json()) as { read?: unknown; delete?: unknown }
    expect([Boolean(may.read), Boolean(may.delete)]).toEqual([true, false])
  })
})
const SAMPLE: Record<string, Record<string, unknown>> = {
  authors: { name: 'Somebody', credentials: 'A goldsmith' }, people: { name: 'Somebody', role: 'Goldsmith' }, testimonials: { source: 'Somebody', text: 'A sentence.' }, timeline: { year: '2006', title: 'A year' }, techniques: { name: 'A technique', explanation: 'A sentence.' },
  enquiries: { name: 'Somebody', phone: '+910000000000' }, redirects: { from: '/old', to: '/new' }, leftovers: { path: 'media/sample.webp', library: 'media' }, users: { email: 'sample@test.invalid', role: 'contributor' }, 'second-steps': { account: 999_998, sealed: 'x', last: 1, spares: [] }, 'payload-kv': { key: 'sample', data: {} },
  orders: { mode: 'test', state: 'expired', reference: 'SAMPLE2345', token: 'a'.repeat(40) }, 'order-events': { at: '2026-12-25T09:00:00.000Z', kind: 'note', what: 'note' }, complaints: { name: 'Somebody', phone: '+910000000000', text: 'A sentence.', state: 'new' },
}
