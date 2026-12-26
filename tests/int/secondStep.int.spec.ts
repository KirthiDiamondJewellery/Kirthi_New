import { spawnSync } from 'node:child_process'
import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { forTheLog } from '@/lib/failed'
import { forget, health } from '@/lib/health'
import { ownerLink } from '@/lib/ownerLink'
import { forgetProblems } from '@/lib/problems'
import { doorFor, lostPhone } from '@/lib/secondStep'
import config from '@/payload.config'
import { asBrowser, says } from '../asBrowser'
import { codeNow as now, keyOf, wrongCode } from '../phone'

/** A stranger who knows the password still needs the phone. Everything here is asked over the net, as a browser asks it. */
let payload: Payload
const PASSWORD = 'a long enough pass phrase', OWNER = 'owner@test.invalid', SECOND = 'second.owner@test.invalid', EDITOR = 'editor@test.invalid'
const REFUSED = 'You could not be signed in. The address or the password is not right, or there were too many tries. Check both, or try again in a quarter of an hour.'

/** A browser with its cookies, and what this file asks with it. */
const browser = () => {
  const b = asBrowser(config), { jar, headers, ask } = b
  const signIn = (email: string, password = PASSWORD) => b.signIn(email, password)
  const code = (typed: string, more = '') => ask(`/api/users/second-step${more}`, { code: typed })
  /** What the page after the password shows. */
  const page = () => doorFor(payload, headers())
  const inside = async () => (await b.get<{ user?: { email: string } | null }>('/api/users/me')).user?.email ?? null
  return { jar, headers, ask, signIn, code, page, inside }
}
type Browser = ReturnType<typeof browser>
/** Time goes on by itself nowhere in these tests, because a code counts for half a minute. */
const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000)

const row = async (email: string) => (await payload.db.findOne({ collection: 'users', where: { email: { equals: email } } })) as unknown as { id: number; sessions?: unknown[]; loginAttempts?: number; lockUntil?: string | null; hash: string; usedPasses?: Record<string, number> | null }
const held = async (email: string) => (await payload.db.find({ collection: 'second-steps', where: { account: { equals: (await row(email)).id } }, pagination: false })).docs as unknown as Record<string, unknown>[]
const lines = async (action: string) => (await payload.find({ collection: 'audit-log', where: { action: { equals: action } }, sort: 'id', pagination: false, depth: 0 })).docs
const ask = (who: 'nobody' | 'owner' | 'everybody') => payload.updateGlobal({ slug: 'site-settings', data: { secondStep: who } })
/** Goes through the whole set-up. The clock stands half a minute later than the code that proved it. */
async function setUp(b: Browser, email: string) {
  expect((await b.signIn(email)).status).toBe(202)
  const door = await b.page()
  if (door?.is !== 'set-up') throw new Error(`Not led to the set-up but to ${door?.is}`)
  const key = keyOf(door.letters), r = await b.code(now(key), '/set-up')
  expect(r.status).toBe(200)
  const { spares } = (await r.json()) as { spares: string[] }
  later(30)
  return { key, spares, used: Object.keys((await row(email)).usedPasses ?? {}) }
}

const people = async () => { for (const [email, role] of [[OWNER, 'owner'], [SECOND, 'owner'], [EDITOR, 'editor']] as const) await payload.create({ collection: 'users', data: { email, password: PASSWORD, role } }) }
beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await people()
}, 120_000)
/** Every refusal waits for a second. Two tests look at that, and the others do not sit through it. */
const wait = globalThis.setTimeout
const withoutWaiting = () => vi.stubGlobal('setTimeout', ((f: () => void, ms?: number, ...more: []) => wait(f, ms && ms > 900 && ms <= 1000 ? 0 : ms, ...more)) as never)
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
  withoutWaiting()
  await ask('nobody')
  await payload.db.deleteMany({ collection: 'second-steps', where: {} })
  await payload.db.pool.query('DELETE FROM users_sessions')
  await payload.db.pool.query('UPDATE users SET lock_until = NULL, login_attempts = 0, strangers_locked_until = NULL, reset_password_token = NULL, reset_password_expiration = NULL, reset_password_requested_at = NULL')
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
afterAll(async () => { await payload.db.destroy?.() })

describe('with nobody to be asked, as the site is delivered', () => {
  it('the setting says nobody', async () => {
    expect(payload.globals.config.find((g) => g.slug === 'site-settings')!.flattenedFields.find((f) => f.name === 'secondStep')).toMatchObject({ defaultValue: 'nobody' })
  })
  it('a sign-in is what it was: the same answer, the same cookies, and nothing is kept', async () => {
    for (const email of [OWNER, EDITOR]) {
      const b = browser(), r = await b.signIn(email)
      expect(r.status).toBe(200)
      expect(Object.keys((await r.json()) as object).sort()).toEqual(['exp', 'message', 'token', 'user'])
      expect([...b.jar.keys()].sort()).toEqual([`payload-device-${(await row(email)).id}`, 'payload-token'])
      expect(await b.inside()).toBe(email)
      expect(await b.page()).toBeNull()
    }
    expect((await payload.db.find({ collection: 'second-steps', pagination: false })).docs).toEqual([])
  })
  it('and so is a link for a new password: it signs in at once', async () => {
    const { link } = await ownerLink(payload, EDITOR, 'https://house.test'), b = browser()
    expect((await b.ask('/api/users/reset-password', { token: link.split('/').pop(), password: PASSWORD })).status).toBe(200)
    expect(await b.inside()).toBe(EDITOR)
  })
})

describe('between the password and the code', () => {
  it('nobody is signed in: no token, no session, only a pass for a quarter of an hour that no script can read', async () => {
    await ask('owner')
    const b = browser(), r = await b.signIn(OWNER), said = await r.text()
    expect(r.status).toBe(202)
    expect(JSON.parse(said)).not.toHaveProperty('token')
    expect(said).not.toContain(OWNER)
    expect([...b.jar.keys()]).toEqual(['payload-second-step'])
    expect(r.headers.getSetCookie()).toHaveLength(1)
    expect(r.headers.getSetCookie()[0]).toMatch(/; Max-Age=900; Path=\/; HttpOnly=true; SameSite=Strict$/)
    expect((await row(OWNER)).sessions ?? []).toEqual([])
    expect(await b.inside()).toBeNull()
    // Whoever is not asked comes in as ever.
    expect((await browser().signIn(EDITOR)).status).toBe(200)
  })
  it('the pass opens nothing that a stranger may not see', async () => {
    await ask('everybody')
    const b = browser(), stranger = browser()
    await b.signIn(OWNER)
    let looked = 0
    for (const { slug, endpoints } of payload.config.collections) for (const e of endpoints || []) {
      if (e.path.startsWith('/second-step') || /login|forgot-password|reset-password|first-register/.test(e.path)) continue
      const to = `/api/${slug}${e.path.replace(/:[a-z]+\??/gi, String((await row(OWNER)).id))}`, body = ['get', 'delete'].includes(e.method) ? undefined : {}
      const [with_, without] = [await b.ask(to, body, e.method.toUpperCase()), await stranger.ask(to, body, e.method.toUpperCase())]
      expect(`${with_.status} ${await with_.text()}`, `${e.method} ${to}`).toBe(`${without.status} ${await without.text()}`)
      looked++
    }
    expect(looked).toBeGreaterThan(200)
  })
  it('whoever does not get in hears the same as ever, after the same time, whatever was wrong', async () => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    await ask('everybody')
    const tell = async (email: string) => { const from = performance.now(), r = await browser().signIn(email, 'not the right pass phrase'); return { answer: `${r.status} ${await says(r)}`, took: performance.now() - from } }
    const lock = (until: string | null) => payload.db.updateOne({ collection: 'users', where: { email: { equals: OWNER } }, data: { lockUntil: until, loginAttempts: 0 } })
    const apart = async () => {
      await lock(null)
      const wrong = await tell(OWNER), unknown = await tell('nobody@test.invalid')
      await lock(new Date(Date.now() + 60_000).toISOString())
      const all = [wrong, unknown, await tell(OWNER)], times = all.map((t) => t.took)
      for (const t of all) { expect(t.answer).toBe(`401 ${REFUSED}`); expect(t.took).toBeGreaterThan(990) }
      return Math.max(...times) - Math.min(...times)
    }
    // A busy machine can hold one of the three up. What really told them apart would do so every time.
    let least = await apart()
    for (let again = 0; again < 4 && least >= 150; again++) least = Math.min(least, await apart())
    expect(least).toBeLessThan(150)
  })
  it('the pass is for one account, one password and one sign-in, for a quarter of an hour, and cannot be made up', async () => {
    await ask('everybody')
    const b = browser()
    const { key } = await setUp(b, OWNER), pass = 'payload-second-step'
    // Used: the browser has forgotten it, and one that has kept it gets nowhere with a code that would count.
    expect(b.jar.has(pass)).toBe(false)
    const kept = browser()
    await kept.signIn(OWNER)
    const used = kept.jar.get(pass)!
    expect((await kept.code(now(key))).status).toBe(200)
    later(30)
    const again = browser()
    again.jar.set(pass, used)
    expect(await again.page()).toBeNull()
    expect((await again.code(now(key))).status).toBe(403)
    // Another number in it, another time, another mark, and a signature with as many letters as a true one has but more bytes.
    const fresh = browser()
    await fresh.signIn(OWNER)
    const [id, nonce, at, mark] = fresh.jar.get(pass)!.split('.'), other = (await row(EDITOR)).id
    // Even somebody with the very same password in the database cannot use the pass of another.
    await payload.db.pool.query('UPDATE users SET hash = o.hash, salt = o.salt FROM users o WHERE o.email = $1 AND users.email = $2', [OWNER, EDITOR])
    for (const made of [`${other}.${nonce}.${at}.${mark}`, `${id}.${nonce.replace(/./, (c) => (c === 'a' ? 'b' : 'a'))}.${at}.${mark}`, `${id}.${nonce}.${Number(at) + 1}.${mark}`, `${id}.${nonce}.${at}.${'0'.repeat(32)}`, `${id}.${nonce}.${at}.${encodeURIComponent('é'.repeat(32))}`, `${id}.${nonce}`, id, '', '..', `${id}'.a.b.c`]) {
      const forger = browser()
      forger.jar.set(pass, made)
      expect(await forger.page(), made).toBeNull()
      expect((await forger.code(now(key))).status, made).toBe(403)
    }
    expect((await fresh.page())?.is).toBe('code')
    later(14 * 60)
    expect((await fresh.page())?.is).toBe('code')
    later(2 * 60)
    expect(await fresh.page()).toBeNull()
    expect((await fresh.code(now(key))).status).toBe(403)
    // A new password ends what began with the old one.
    const before = browser()
    await before.signIn(OWNER)
    await payload.update({ collection: 'users', where: { email: { equals: OWNER } }, data: { password: 'another long pass phrase' } })
    expect(await before.page()).toBeNull()
    expect((await before.code(now(key))).status).toBe(403)
    for (const email of [OWNER, EDITOR]) await payload.update({ collection: 'users', where: { email: { equals: email } }, data: { password: PASSWORD } })
  })
  it('a pass that was used stays used when the second step is taken off, and when it is switched off and on again', async () => {
    await ask('everybody')
    const pass = 'payload-second-step', own = browser(), next = browser(), copies: string[] = []
    // One with which the second step was set up, and one with which a code was given. Somebody has copied both.
    await own.signIn(OWNER)
    copies.push(own.jar.get(pass)!)
    const key = keyOf(((await own.page()) as { letters: string }).letters)
    expect((await own.code(now(key), '/set-up')).status).toBe(200)
    later(30)
    await next.signIn(OWNER)
    copies.push(next.jar.get(pass)!)
    expect((await next.code(now(key))).status).toBe(200)
    const opens = async () => { for (const copy of copies) { const thief = browser(); thief.jar.set(pass, copy); expect([await thief.page(), (await thief.code(now(key, 1), '/set-up')).status, await thief.inside()]).toEqual([null, 403, null]) } }
    await opens()
    // What is saved in between, as the admin does it, does not forget them. Nobody can make it forget them, and nobody is told.
    const saved = await own.ask(`/api/users/${(await row(OWNER)).id}`, { name: 'Made Up', usedPasses: {} }, 'PATCH')
    expect([saved.status, (await saved.text()).includes('usedPasses')]).toEqual([200, false])
    expect(await lostPhone(payload, OWNER)).toBe(true)
    await opens()
    await ask('nobody')
    await ask('everybody')
    await opens()
    // It is remembered no longer than it would have opened anything.
    later(16 * 60)
    const { used } = await setUp(browser(), OWNER)
    expect(used).toHaveLength(1)
  })
  it('one can go back to the sign-in page, and the pass is gone', async () => {
    await ask('everybody')
    const b = browser()
    await b.signIn(OWNER)
    expect((await b.ask('/api/users/second-step/leave')).status).toBe(200)
    expect([...b.jar.keys()]).toEqual([])
  })
})

describe('setting it up', () => {
  it('comes right after the password, once: a key, one code to prove it, and ten spare codes', async () => {
    await ask('owner')
    const b = browser()
    expect((await b.signIn(OWNER)).status).toBe(202)
    const door = await b.page()
    if (door?.is !== 'set-up') throw new Error('Not led to the set-up')
    // The same after the page is loaded again, and another one for another sign-in.
    expect(await b.page()).toEqual(door)
    const other = browser()
    await other.signIn(OWNER)
    expect(((await other.page()) as { letters: string }).letters).not.toBe(door.letters)
    expect(door.letters).toMatch(/^[A-Z2-7]{32}$/)
    expect(door.link).toContain(`secret=${door.letters}`)
    const key = keyOf(door.letters)
    // Nothing is kept until a code has proved that the phone has it, and a slip here is not a try at a door.
    const slip = await b.code(wrongCode(key), '/set-up')
    expect([slip.status, await held(OWNER), (await row(OWNER)).loginAttempts]).toEqual([401, [], 0])
    const copied = browser()
    copied.jar.set('payload-second-step', b.jar.get('payload-second-step')!)
    const done = await b.code(now(key), '/set-up'), { spares, ...rest } = (await done.json()) as { spares: string[] }
    expect([done.status, done.headers.get('cache-control')]).toEqual([200, 'no-store'])
    expect(rest).not.toHaveProperty('token')
    expect(spares).toHaveLength(10)
    expect(new Set(spares).size).toBe(10)
    for (const s of spares) expect(s).toMatch(/^\d{4} \d{4}$/)
    expect(await b.inside()).toBe(OWNER)
    expect([...b.jar.keys()].sort()).toEqual([`payload-device-${(await row(OWNER)).id}`, 'payload-token'])
    expect((await lines('second step set up')).at(-1)).toMatchObject({ userEmail: OWNER, area: 'users', title: 'a phone with Android' })
    // The pass with which it was set up is used up like any other.
    expect([await copied.page(), (await copied.code(now(key, 1))).status]).toEqual([null, 403])
    // The other browser was in the middle of it too. There is one phone, not two.
    expect((await other.page())?.is).toBe('code')
    expect((await other.code(now(keyOf(door.letters), 1), '/set-up')).status).toBe(403)
    // From now on the page asks for a code and tells nothing about the key.
    const next = browser()
    await next.signIn(OWNER)
    expect(await next.page()).toEqual({ is: 'code' })
  })
  it('begun anew shows a new picture, and who types the code of the older one is told so, there and at the next sign-in', async () => {
    await ask('owner')
    const b = browser(), letters = async () => { expect((await b.signIn(OWNER)).status).toBe(202); return keyOf(((await b.page()) as { letters: string }).letters) }
    const older = await letters()
    // The page was open for longer than a quarter of an hour, and the phone has the key already.
    later(16 * 60)
    expect((await b.code(now(older), '/set-up')).status).toBe(403)
    const newer = await letters(), slip = await b.code(now(older), '/set-up')
    expect([slip.status, await says(slip)]).toEqual([401, expect.stringContaining('add the account to the app once more, as in step 2: the picture is a new one at every sign-in')])
    expect((await b.code(now(newer), '/set-up')).status).toBe(200)
    await b.signIn(OWNER)
    const again = await b.code(now(older))
    expect([again.status, await says(again)]).toEqual([401, expect.stringContaining('if the app shows “Kirthi admin” twice, try the other entry')])
  })
  it('on a trial version has a name of its own in the app, and that is the one the site asks for', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    try {
      await ask('owner')
      const b = browser(), { key } = await setUp(b, OWNER)
      expect([(await b.signIn(OWNER)).status, await says(await b.code(wrongCode(key)))]).toEqual([202, expect.stringContaining('if the app shows “Kirthi admin trial” twice, try the other entry')])
      await payload.db.deleteMany({ collection: 'second-steps', where: {} })
      expect(new URL(((await b.page()) as { link: string }).link).searchParams.get('issuer')).toBe('Kirthi admin trial')
    } finally { vi.unstubAllEnvs() }
  })
  it('at the same moment in two browsers leaves one phone, and the code that proved it does not count again', async () => {
    await ask('owner')
    const both = [browser(), browser()]
    const keys: Buffer[] = []
    for (const b of both) { await b.signIn(OWNER); keys.push(keyOf(((await b.page()) as { letters: string }).letters)) }
    const answers = await Promise.all(both.map((b, i) => b.code(now(keys[i]), '/set-up')))
    expect(answers.map((r) => r.status).sort()).toEqual([200, 403])
    expect(await held(OWNER)).toHaveLength(1)
    const won = keys[answers.findIndex((r) => r.status === 200)], b = browser()
    await b.signIn(OWNER)
    expect((await b.code(now(won))).status).toBe(401)
    later(30)
    expect((await b.code(now(won))).status).toBe(200)
  })
})

describe('the first account', () => {
  it('of a copy whose settings ask for it is kept, and led there too', async () => {
    await ask('everybody')
    await payload.db.pool.query('DELETE FROM users')
    const b = browser(), first = 'first@test.invalid'
    expect((await b.ask('/api/users/first-register', { email: first, password: PASSWORD, 'confirm-password': PASSWORD })).status).toBe(202)
    expect([...b.jar.keys()]).toEqual(['payload-second-step'])
    expect(await row(first)).toMatchObject({ role: 'owner' })
    expect((await row(first)).sessions ?? []).toEqual([])
    const key = keyOf(((await b.page()) as { letters: string }).letters)
    expect((await b.code(now(key), '/set-up')).status).toBe(200)
    expect(await b.inside()).toBe(first)
    await payload.db.pool.query('DELETE FROM users')
    await people()
  })
})

describe('the code', () => {
  it('lets the right person in, however it is typed, and half a minute early or late', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), EDITOR)
    for (const typed of [(c: string) => c, (c: string) => `${c.slice(0, 3)} ${c.slice(3)}`, (c: string) => ` ${c.slice(0, 3)}-${c.slice(3)} `, (c: string) => [...c].map((n) => String.fromCharCode(0xd66 + Number(n))).join('')]) {
      later(30)
      const b = browser()
      expect((await b.signIn(EDITOR)).status).toBe(202)
      const r = await b.code(typed(now(key)))
      expect(r.status).toBe(200)
      expect(await r.json()).not.toHaveProperty('token')
      expect(await b.inside()).toBe(EDITOR)
    }
    later(90)
    for (const off of [-1, 1]) { const b = browser(); await b.signIn(EDITOR); expect((await b.code(now(key, off))).status, String(off)).toBe(200) }
    later(120)
    for (const off of [-2, 2]) { const b = browser(); await b.signIn(EDITOR); expect((await b.code(now(key, off))).status, String(off)).toBe(401) }
  })
  it('counts once, also for two who send it at the same moment', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), OWNER)
    for (let round = 0; round < 3; round++) {
      later(60)
      const all = await Promise.all(Array.from({ length: 4 }, async () => { const b = browser(); await b.signIn(OWNER); return b }))
      const answers = await Promise.all(all.map((b) => b.code(now(key))))
      expect(answers.map((r) => r.status).sort()).toEqual([200, 401, 401, 401])
      expect((await Promise.all(all.map((b) => b.inside()))).filter(Boolean)).toEqual([OWNER])
      await payload.db.updateOne({ collection: 'users', where: { email: { equals: OWNER } }, data: { lockUntil: null, loginAttempts: 0 } })
      const late = browser()
      await late.signIn(OWNER)
      expect((await late.code(now(key))).status).toBe(401)
    }
  })
  it('can be one of the ten spare ones instead, each of them once', async () => {
    await ask('everybody')
    const { spares } = await setUp(browser(), OWNER)
    const first = browser()
    await first.signIn(OWNER)
    const r = await first.code(spares[3])
    expect([r.status, ((await r.json()) as { left: number }).left]).toEqual([200, 9])
    const again = browser()
    await again.signIn(OWNER)
    const twice = await again.code(spares[3])
    expect([twice.status, await says(twice)]).toEqual([401, 'This spare code is not right, or it has been used already: each of them counts once. Read it from your paper once more, or take another one.'])
    // Without the gap, and two at once.
    const both = await Promise.all([browser(), browser()].map(async (b) => { await b.signIn(OWNER); return b }))
    expect((await Promise.all(both.map((b) => b.code(spares[4].replace(' ', ''))))).map((x) => x.status).sort()).toEqual([200, 401])
    expect(((await held(OWNER))[0].spares as string[])).toHaveLength(8)
  })
  it('that cannot be one is no try: too short, too long, nothing at all', async () => {
    await ask('everybody')
    await setUp(browser(), OWNER)
    const before = (await lines('wrong code refused')).length, b = browser()
    await b.signIn(OWNER)
    for (const typed of ['', '12345', '1234567', 'abcdef', '123456789']) { const r = await b.code(typed); expect([r.status, await says(r)]).toEqual([401, 'This is no code. A code from the app has six figures, a spare code has eight.']) }
    for (const body of [{}, { code: { a: 1 } }, { code: ['1', '2'] }, null]) expect((await b.ask('/api/users/second-step', body)).status).toBe(401)
    expect([(await row(OWNER)).loginAttempts, (await lines('wrong code refused')).length]).toEqual([0, before])
  })
})

describe('wrong codes', () => {
  /** So many wrong codes, one after the other or as many at once as may be. */
  const wrong = async (b: Browser, key: Buffer, times: number) => { const out: number[] = []; for (let i = 0; i < times; i++) out.push((await b.code(wrongCode(key))).status); return out }

  it('are refused after a second, say what to do, and stand in the record without the code', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), OWNER), b = browser(), typed = wrongCode(key)
    await b.signIn(OWNER)
    vi.unstubAllGlobals()
    const from = performance.now(), r = await b.code(typed)
    expect(performance.now() - from).toBeGreaterThan(990)
    expect([r.status, await says(r)]).toEqual([401, 'This code is not right. A code counts for half a minute and only once, so wait for the next one. If none is taken, let the phone set its clock by itself, and if the app shows “Kirthi admin” twice, try the other entry.'])
    const line = (await lines('wrong code refused')).at(-1)!
    expect(line).toMatchObject({ userEmail: OWNER, area: 'users', document: String((await row(OWNER)).id), title: 'a phone with Android' })
    expect(JSON.stringify(line)).not.toContain(typed)
    expect(await b.inside()).toBeNull()
  })
  it('are refused at the next full second when the site is slow, as a wrong password is, because the time would tell then too', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), OWNER), b = browser(), find = payload.db.findOne
    await b.signIn(OWNER)
    vi.useRealTimers()
    vi.unstubAllGlobals()
    payload.db.findOne = (async (asked: never) => { await new Promise((r) => setTimeout(r, 600)); return find.call(payload.db, asked) }) as typeof find
    const over = async (asked: () => Promise<Response>) => { const from = performance.now(); expect((await asked()).status).toBe(401); return (performance.now() - from) % 1000 }
    try {
      for (const asked of [() => b.code(wrongCode(key)), () => browser().signIn(OWNER, 'not the right pass phrase'), () => browser().signIn('nobody@test.invalid', 'not the right pass phrase')]) {
        // A busy machine can hold one answer up. What really tells would do so every time.
        let least = await over(asked)
        for (let again = 0; again < 3 && least >= 150; again++) least = Math.min(least, await over(asked))
        expect(least).toBeLessThan(150)
      }
    } finally { payload.db.findOne = find }
  }, 60_000)
  it('close the account for a quarter of an hour like wrong passwords do, together with them, and the password does not begin the count anew', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), OWNER), b = browser()
    for (let i = 0; i < 2; i++) await browser().signIn(OWNER, 'a wrong pass phrase')
    await b.signIn(OWNER)
    expect(await wrong(b, key, 2)).toEqual([401, 401])
    expect((await b.signIn(OWNER)).status).toBe(202)
    expect((await row(OWNER)).loginAttempts).toBe(4)
    await wrong(b, key, 1)
    expect((await row(OWNER)).lockUntil).toBeTruthy()
    // Now the right code does not help either, nor the right password.
    const right = await b.code(now(key))
    expect([right.status, await says(right)]).toEqual([401, 'There were too many wrong tries, so this account is closed for a quarter of an hour. After that, sign in again.'])
    const shut = await browser().signIn(OWNER)
    expect([shut.status, await says(shut)]).toEqual([401, REFUSED])
    later(15 * 60 + 1)
    const next = browser()
    expect((await next.signIn(OWNER)).status).toBe(202)
    expect((await next.code(now(key))).status).toBe(200)
    expect(await row(OWNER)).toMatchObject({ loginAttempts: 0, lockUntil: null })
  })
  it('sent all at once are not more than those one after the other', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), OWNER), before = (await lines('wrong code refused')).length, b = browser()
    await b.signIn(OWNER)
    const answers = await Promise.all(Array.from({ length: 20 }, () => b.code(wrongCode(key)).then(says)))
    expect(answers.filter((a) => a?.startsWith('This code is not right'))).toHaveLength(5)
    expect((await lines('wrong code refused')).length - before).toBe(5)
  })
  it('of a stranger do not shut out whoever has signed in on this device before', async () => {
    await ask('everybody')
    const own = browser(), { key } = await setUp(own, OWNER)
    // Strangers with no more than the address.
    for (let i = 0; i < 6; i++) await payload.login({ collection: 'users', data: { email: OWNER, password: `wrong guess ${i}` } }).catch(() => null)
    expect((await browser().signIn(OWNER)).status).toBe(401)
    expect((await own.signIn(OWNER)).status).toBe(202)
    expect((await own.code(now(key))).status).toBe(200)
    expect((await browser().signIn(OWNER)).status).toBe(401)
    // The lock comes just between the password and the code.
    later(16 * 60)
    expect((await own.signIn(OWNER)).status).toBe(202)
    for (let i = 0; i < 6; i++) await payload.login({ collection: 'users', data: { email: OWNER, password: `wrong guess ${i}` } }).catch(() => null)
    expect((await own.code(now(key))).status).toBe(200)
    // A stranger who knows the password, and has a pass.
    later(16 * 60)
    const thief = browser()
    await thief.signIn(OWNER)
    await wrong(thief, key, 5)
    expect((await thief.code(now(key))).status).toBe(401)
    expect((await own.signIn(OWNER)).status).toBe(202)
    expect((await own.code(now(key))).status).toBe(200)
    // Whoever has typed five wrong codes waits, on a device that is known too.
    later(16 * 60)
    expect((await own.signIn(OWNER)).status).toBe(202)
    await wrong(own, key, 5)
    expect((await own.signIn(OWNER)).status).toBe(202)
    expect(await says(await own.code(now(key)))).toMatch(/^Too many wrong codes were typed on this device/)
    later(15 * 60 + 1)
    expect((await own.signIn(OWNER)).status).toBe(202)
    expect((await own.code(now(key))).status).toBe(200)
  })
  /** Somebody who knows the password tries codes for so many hours, each time at the first moment at which one is looked at again. */
  async function guesses(b: Browser, key: Buffer, hours: number, password = PASSWORD) {
    let looked = 0
    for (const end = Date.now() + hours * 3600_000; Date.now() < end;) {
      await b.signIn(OWNER, password)
      for (let i = 0; i < 6; i++) if ((await says(await b.code(wrongCode(key))))?.startsWith('This code is not')) looked++
      const { lockUntil } = await row(OWNER), { by } = (await held(OWNER))[0].wrong as { by: Record<string, { until: number }> }
      later((Math.max(Date.parse(lockUntil ?? '') || Date.now(), ...Object.values(by).map((w) => w.until)) - Date.now()) / 1000 + 1)
    }
    return looked
  }
  it('are forgiven when the owner lifts the lock, on a strange device too', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), EDITOR), owner = browser(), fresh = browser(), entered = async () => { await fresh.signIn(EDITOR); return (await fresh.code(now(key))).status }
    await setUp(owner, OWNER)
    expect(await owner.inside()).toBe(OWNER)
    await fresh.signIn(EDITOR)
    await wrong(fresh, key, 5)
    later(15 * 60 + 1)
    await fresh.signIn(EDITOR)
    await wrong(fresh, key, 5)
    later(15 * 60 + 1)
    // The account is open again. The wait for a code is longer.
    expect(await entered()).toBe(401)
    expect((await owner.ask('/api/users/unlock', { email: EDITOR })).status).toBe(200)
    expect(await entered()).toBe(200)
    // Of somebody who has no second step nothing is made by it.
    expect((await owner.ask('/api/users/unlock', { email: SECOND })).status).toBe(200)
    expect([await held(EDITOR), await held(OWNER), await held(SECOND)].map((h) => h.length)).toEqual([1, 1, 0])
  })
  it('one after the other for days cost a strange device more and more time, until the password is a new one', async () => {
    await ask('everybody')
    const own = browser(), { key } = await setUp(own, OWNER)
    const thief = browser()
    const five = async () => { expect((await thief.signIn(OWNER)).status).toBe(202); return wrong(thief, key, 5) }
    await five()
    later(15 * 60 + 1)
    await five()
    later(15 * 60 + 1)
    // Ten in a row: the account is open again, the page for the code is not.
    expect((await thief.signIn(OWNER)).status).toBe(202)
    const told = await thief.code(now(key))
    expect([told.status, await says(told)]).toEqual([401, expect.stringMatching(/^Too many wrong codes were typed for this account on devices it does not know\. Such a device has to wait until .+\. If that was not you, somebody knows your password: choose a new one with “Forgot password\?” on the sign-in page\.$/)])
    // In three days that makes some fifty tries. With the lock alone it would be more than a thousand.
    const looked = await guesses(thief, key, 72)
    expect(looked).toBeGreaterThan(30)
    expect(looked).toBeLessThan(60)
    // The person it belongs to comes in all the while on their own phone.
    expect((await own.signIn(OWNER)).status).toBe(202)
    expect((await own.code(now(key))).status).toBe(200)
    // With a new password the others are out, and a new device need not wait.
    const { link } = await ownerLink(payload, OWNER, 'https://house.test'), fresh = browser()
    expect((await fresh.ask('/api/users/reset-password', { token: link.split('/').pop(), password: 'another long pass phrase' })).status).toBe(202)
    later(30)
    expect((await fresh.code(now(key))).status).toBe(200)
    await payload.update({ collection: 'users', where: { email: { equals: OWNER } }, data: { password: PASSWORD } })
  }, 300_000)
  it('cannot be tried without end with one new password after the other, by somebody who reads the mails', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), OWNER), thief = browser()
    let looked = 0
    // Nine links in a day are the most that go out by mail.
    for (let n = 1; n <= 9; n++) {
      const { link } = await ownerLink(payload, OWNER, 'https://house.test'), password = `pass phrase number ${n}`
      expect((await thief.ask('/api/users/reset-password', { token: link.split('/').pop(), password })).status).toBe(202)
      looked += await guesses(thief, key, 24 / 9, password)
    }
    expect(looked).toBeGreaterThan(40)
    expect(looked).toBeLessThan(70)
    await payload.update({ collection: 'users', where: { email: { equals: OWNER } }, data: { password: PASSWORD } })
  }, 300_000)
  it('on a device the account knows cost more and more time too, there and nowhere else', async () => {
    await ask('everybody')
    const own = browser(), { key } = await setUp(own, OWNER), shop = browser()
    await shop.signIn(OWNER)
    expect((await shop.code(now(key))).status).toBe(200)
    // Somebody sits down at the computer in the shop who knows the password.
    const looked = await guesses(shop, key, 24)
    expect(looked).toBeGreaterThan(20)
    expect(looked).toBeLessThan(45)
    // That was the moment at which the next five are looked at.
    await shop.signIn(OWNER)
    await wrong(shop, key, 5)
    expect(await says(await shop.code(now(key)))).toMatch(/^Too many wrong codes were typed on this device\. It has to wait until .+, India time\./)
    // The owner comes in on the phone all the same.
    expect((await own.signIn(OWNER)).status).toBe(202)
    expect((await own.code(now(key))).status).toBe(200)
  }, 300_000)
})

describe('a link for a new password', () => {
  it('keeps the new password and leads to the same page, signed in nowhere', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), EDITOR), NEW = 'quite another pass phrase'
    const { link } = await ownerLink(payload, EDITOR, 'https://house.test'), b = browser()
    const signedIn = browser()
    later(30)
    await signedIn.signIn(EDITOR)
    await signedIn.code(now(key))
    const r = await b.ask('/api/users/reset-password', { token: link.split('/').pop(), password: NEW })
    expect(r.status).toBe(202)
    expect(await r.json()).not.toHaveProperty('token')
    expect([...b.jar.keys()]).toEqual(['payload-second-step'])
    expect((await row(EDITOR)).sessions ?? []).toEqual([])
    expect([await b.inside(), await signedIn.inside()]).toEqual([null, null])
    expect(await b.page()).toEqual({ is: 'code' })
    expect((await lines('new password by link')).at(-1)).toMatchObject({ userEmail: EDITOR, area: 'users', title: 'a phone with Android' })
    // The link is used up, the old password is worth nothing, and the new one counts.
    expect((await b.ask('/api/users/reset-password', { token: link.split('/').pop(), password: PASSWORD })).status).toBe(403)
    expect((await browser().signIn(EDITOR)).status).toBe(401)
    expect((await browser().signIn(EDITOR, NEW)).status).toBe(202)
    later(30)
    expect((await b.code(now(key))).status).toBe(200)
    expect(await b.inside()).toBe(EDITOR)
    await payload.update({ collection: 'users', where: { email: { equals: EDITOR } }, data: { password: PASSWORD } })
  })
  it('is a way in while strangers keep the account closed, as it is without a second step', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), EDITOR), b = browser(), strangers = async () => { for (let i = 0; i < 6; i++) await payload.login({ collection: 'users', data: { email: EDITOR, password: `wrong guess ${i}` } }).catch(() => null) }
    await strangers()
    const { link } = await ownerLink(payload, EDITOR, 'https://house.test')
    expect((await b.ask('/api/users/reset-password', { token: link.split('/').pop(), password: PASSWORD })).status).toBe(202)
    await strangers()
    expect((await browser().signIn(EDITOR)).status).toBe(401)
    expect((await b.code(now(key))).status).toBe(200)
    expect(await b.inside()).toBe(EDITOR)
  })
  it('that could not be kept is not said to be: the old one still counts, and so does the link', async () => {
    await ask('everybody')
    const { link } = await ownerLink(payload, EDITOR, 'https://house.test'), token = link.split('/').pop(), b = browser(), commit = payload.db.commitTransaction
    // As when the connection breaks in the last moment: the database has dropped it all, and nobody says so.
    payload.db.commitTransaction = (id) => payload.db.rollbackTransaction(id)
    try {
      const r = await b.ask('/api/users/reset-password', { token, password: 'quite another pass phrase' })
      expect([r.status, await says(r), [...b.jar.keys()]]).toEqual([500, 'Your new password could not be kept. Please open the link once more.', []])
    } finally { payload.db.commitTransaction = commit }
    expect((await browser().signIn(EDITOR)).status).toBe(202)
    expect((await b.ask('/api/users/reset-password', { token, password: PASSWORD })).status).toBe(202)
  })
  it('leads to the set-up when there is none yet', async () => {
    await ask('everybody')
    const { link } = await ownerLink(payload, EDITOR, 'https://house.test'), b = browser()
    expect((await b.ask('/api/users/reset-password', { token: link.split('/').pop(), password: PASSWORD })).status).toBe(202)
    expect((await b.page())?.is).toBe('set-up')
  })
})

describe('a lost phone', () => {
  it('is taken off by another owner, and that stands in the record', async () => {
    await ask('everybody')
    await setUp(browser(), EDITOR)
    const lost = browser(), { key } = await setUp(lost, OWNER), second = browser(), editor = browser(), id = (await row(EDITOR)).id
    await setUp(second, SECOND)
    // Neither a stranger nor somebody who is no owner, nor the person without a code.
    await payload.db.deleteMany({ collection: 'second-steps', where: { account: { equals: id } } })
    await setUp(editor, EDITOR)
    const owner = (await row(OWNER)).id
    expect((await browser().ask(`/api/users/${owner}/second-step/take-off`)).status).toBe(403)
    expect((await editor.ask(`/api/users/${owner}/second-step/take-off`)).status).toBe(403)
    expect((await editor.ask(`/api/users/${id}/second-step/take-off`)).status).toBe(401)
    expect([await held(OWNER), await held(EDITOR)].map((h) => h.length)).toEqual([1, 1])
    expect((await second.ask(`/api/users/${owner}/second-step/take-off`)).status).toBe(200)
    expect(await held(OWNER)).toEqual([])
    expect((await lines('second step taken off')).at(-1)).toMatchObject({ userEmail: SECOND, area: 'users', document: String(owner) })
    // Whoever has found it with the admin still open is out as well. Nobody else is.
    expect([await lost.inside(), await second.inside(), await editor.inside()]).toEqual([null, SECOND, EDITOR])
    // The old phone is worth nothing, and a new one is set up at the next sign-in.
    const b = browser()
    await b.signIn(OWNER)
    expect((await b.page())?.is).toBe('set-up')
    expect((await b.code(now(key))).status).toBe(403)
    for (const gone of [owner, 999_999, 'nobody']) expect((await second.ask(`/api/users/${gone}/second-step/take-off`)).status, String(gone)).toBe(404)
  })
  /** As somebody types it at home. What Payload says of itself, such as that there is no mail server, is left out. */
  const type = (...words: string[]) => {
    const r = spawnSync('pnpm', ['-s', 'owner:link', ...words], { encoding: 'utf8', env: { ...process.env, NODE_ENV: 'production', VERCEL_ENV: '', NEXT_PUBLIC_SITE_URL: 'https://house.test' } })
    return { ok: r.status === 0, said: (r.stdout + r.stderr).split('\n').filter((l) => l && !l.includes('(payload)')) }
  }
  const LINK = expect.stringMatching(/^https:\/\/house\.test\/admin\/reset\/[0-9a-f]{40}$/), KNOWN = 'The account is known. This link sets its password. It works once, for a day:'
  it('of the only owner is taken off by the command for whoever looks after the site', async () => {
    await ask('owner')
    const lost = browser(), { key } = await setUp(lost, OWNER)
    // Without the word nothing is taken off, but it is said how.
    expect(type(OWNER)).toEqual({ ok: true, said: [KNOWN, LINK, `After it the site asks for the code from the phone. If the phone is lost: pnpm owner:link ${OWNER} lost-phone`] })
    expect([(await held(OWNER)).length, await lost.inside()]).toEqual([1, OWNER])
    expect(type(OWNER, 'lost-hope')).toEqual({ ok: false, said: ['“lost-hope” is not known. After the address can stand lost-phone or no-second-step.'] })
    expect(type('slip@test.invalid', 'lost-phone')).toEqual({ ok: false, said: ['There is no account with this address. This site has an owner, who adds people in the admin under Settings, Users.'] })
    const { ok, said } = type(` ${OWNER.toUpperCase()} `, 'lost-phone')
    expect({ ok, said }).toEqual({ ok: true, said: ['The second step is off this account, and it is signed out everywhere. It is set up anew at the next sign-in.', KNOWN, LINK] })
    expect([await held(OWNER), await lost.inside()]).toEqual([[], null])
    expect((await lines('second step taken off')).at(-1)).toMatchObject({ userEmail: 'system', area: 'users', document: String((await row(OWNER)).id) })
    // The link leads to a new phone, and the old one opens nothing.
    const b = browser()
    expect((await b.ask('/api/users/reset-password', { token: said[2].split('/').pop(), password: PASSWORD })).status).toBe(202)
    expect((await b.page())?.is).toBe('set-up')
    expect((await b.code(now(key))).status).toBe(403)
    expect(await lostPhone(payload, OWNER)).toBe(false)
    expect(await lostPhone(payload, 'nobody@test.invalid')).toBe(false)
  }, 180_000)
  it('and somebody whose phone takes no such app is no worse off: the command asks nobody any more', async () => {
    await ask('everybody')
    await setUp(browser(), EDITOR)
    const b = browser()
    await b.signIn(OWNER)
    expect((await b.page())?.is).toBe('set-up')
    // Another setting is not right any more, because its rule came later. Nobody can sign in to mend it, so it must not stand in the way.
    await payload.updateGlobal({ slug: 'site-settings', data: { social: [{ network: 'Made up', url: 'https://house.test/made-up' }], allowedEmbedHosts: ['house.test'] } })
    await payload.db.pool.query(`UPDATE site_settings SET whatsapp = 'no number'`)
    expect(type(OWNER, 'no-second-step')).toEqual({ ok: true, said: ['Nobody is asked for a second step any more, and what was set up is forgotten. An owner can switch it on again in the site settings.', KNOWN, LINK] })
    expect([await held(EDITOR), await b.page()]).toEqual([[], null])
    expect((await lines('second step for nobody')).at(-1)).toMatchObject({ userEmail: 'system', area: 'site-settings' })
    // Nothing else in the settings is touched.
    expect(await payload.findGlobal({ slug: 'site-settings' })).toMatchObject({ secondStep: 'nobody', whatsapp: 'no number', social: [{ network: 'Made up', url: 'https://house.test/made-up' }], allowedEmbedHosts: ['house.test'] })
    await payload.updateGlobal({ slug: 'site-settings', data: { whatsapp: null, social: [], allowedEmbedHosts: [] } })
    for (const email of [OWNER, EDITOR]) expect((await browser().signIn(email)).status).toBe(200)
  }, 180_000)
})

describe('one’s own second step', () => {
  it('can be given ten new spare codes, or taken off for a new phone, with a code that counts', async () => {
    await ask('everybody')
    const b = browser(), { key, spares } = await setUp(b, EDITOR), id = (await row(EDITOR)).id
    expect((await browser().code(now(key), '/spare-codes')).status).toBe(401)
    expect((await b.code(wrongCode(key), '/spare-codes')).status).toBe(401)
    expect((await row(EDITOR)).loginAttempts).toBe(1)
    const r = await b.code(now(key), '/spare-codes'), fresh = ((await r.json()) as { spares: string[] }).spares
    expect([r.status, fresh.length, fresh.some((s) => spares.includes(s))]).toEqual([200, 10, false])
    expect((await lines('new spare codes')).at(-1)).toMatchObject({ userEmail: EDITOR })
    const other = browser()
    await other.signIn(EDITOR)
    expect((await other.code(spares[0])).status).toBe(401)
    expect((await other.code(fresh[0])).status).toBe(200)
    expect((await b.ask(`/api/users/${id}/second-step/take-off`, { code: fresh[0] })).status).toBe(401)
    expect([await b.inside(), await other.inside()]).toEqual([EDITOR, EDITOR])
    expect((await b.ask(`/api/users/${id}/second-step/take-off`, { code: fresh[1] })).status).toBe(200)
    expect(await held(EDITOR)).toEqual([])
    // The old phone is somebody else's soon. Only the window in which it was taken off stays signed in.
    expect([await b.inside(), await other.inside()]).toEqual([EDITOR, null])
  })
})

describe('when it is decided who is asked', () => {
  it('nobody who is signed in is signed out, and the owner who switches it on is not locked out', async () => {
    const owner = browser(), editor = browser()
    await owner.signIn(OWNER)
    await editor.signIn(EDITOR)
    vi.useRealTimers()
    expect((await owner.ask('/api/globals/site-settings', { secondStep: 'everybody' })).status).toBe(200)
    // The line has the time of the save itself. With a later one the same screen would hear that somebody has saved after it.
    expect((await lines('second step for everybody')).at(-1)!.at).toBe((await payload.findGlobal({ slug: 'site-settings' })).updatedAt)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
    expect([await owner.inside(), await editor.inside()]).toEqual([OWNER, EDITOR])
    expect((await owner.ask('/api/users/refresh-token')).status).toBe(200)
    await owner.ask('/api/users/logout')
    await setUp(owner, OWNER)
    expect(await owner.inside()).toBe(OWNER)
    expect((await lines('second step for everybody')).at(-1)).toMatchObject({ userEmail: OWNER, area: 'site-settings' })
    expect((await editor.ask('/api/globals/site-settings', { secondStep: 'nobody' })).status).toBe(403)
  })
  it('what was set up is forgotten when somebody is no longer asked, so an old phone is never asked for again', async () => {
    await ask('everybody')
    const passed = browser()
    await setUp(browser(), OWNER)
    await setUp(browser(), EDITOR)
    await passed.signIn(EDITOR)
    await ask('owner')
    expect([await held(OWNER), await held(EDITOR)].map((h) => h.length)).toEqual([1, 0])
    // A pass from before opens nothing now. The password alone does.
    expect(await passed.page()).toBeNull()
    expect((await passed.signIn(EDITOR)).status).toBe(200)
    // Somebody who becomes an owner is asked from then on, and somebody who is one no longer is not.
    const { id } = await row(EDITOR)
    await payload.update({ collection: 'users', id, data: { role: 'owner' } })
    await setUp(browser(), EDITOR)
    await payload.update({ collection: 'users', id, data: { role: 'editor' } })
    expect(await held(EDITOR)).toEqual([])
    expect((await browser().signIn(EDITOR)).status).toBe(200)
    await ask('nobody')
    expect((await payload.db.find({ collection: 'second-steps', pagination: false })).docs).toEqual([])
    expect((await browser().signIn(OWNER)).status).toBe(200)
  })
  it('it goes with the account', async () => {
    await ask('everybody')
    const email = 'leaves@test.invalid', { id } = await payload.create({ collection: 'users', data: { email, password: PASSWORD, role: 'editor' } })
    await setUp(browser(), email)
    expect(await held(email)).toHaveLength(1)
    await payload.delete({ collection: 'users', id })
    expect((await payload.db.find({ collection: 'second-steps', pagination: false })).docs).toEqual([])
  })
})

describe('what is kept', () => {
  it('is nowhere to be read: not the key, not a spare code, not a pass, in no answer and no line, and only the owner of the key of the site could undo it', async () => {
    await ask('everybody')
    const b = browser()
    await b.signIn(OWNER)
    const pass = b.jar.get('payload-second-step')!, { letters } = (await b.page()) as { letters: string }, key = keyOf(letters)
    const { spares } = (await (await b.code(now(key), '/set-up')).json()) as { spares: string[] }
    const { rows: tables } = await payload.db.pool.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`)
    const all = (await Promise.all(tables.map(async ({ table_name }: { table_name: string }) => JSON.stringify((await payload.db.pool.query(`SELECT * FROM "${table_name}"`)).rows)))).join('\n')
    for (const secret of [letters, key.toString('hex'), key.toString('base64').replace(/=+$/, ''), key.toString('base64url'), key.toString('latin1'), pass, pass.split('.')[3], ...spares, ...spares.map((s) => s.replace(' ', ''))]) expect(all.includes(secret), secret.slice(0, 4)).toBe(false)
    // Asked for in every way the owner has.
    const answers: string[] = []
    for (const path of ['/api/second-steps', `/api/second-steps/${(await held(OWNER))[0].id}`, '/api/second-steps/versions', '/api/users', `/api/users/${(await row(OWNER)).id}?depth=3`, '/api/users/me', '/api/access', '/api/globals/site-settings', '/api/audit-log?limit=50']) {
      const r = await b.ask(path, undefined, 'GET'), text = await r.text()
      if (path.startsWith('/api/second-steps')) expect([403, 404, 501], path).toContain(r.status)
      answers.push(text)
    }
    for (const secret of [letters, pass.split('.')[1], String((await held(OWNER))[0].sealed), ...(((await held(OWNER))[0].spares as string[]))]) expect(answers.join('\n').includes(secret)).toBe(false)
    expect((await payload.find({ collection: 'second-steps', overrideAccess: true })).docs.map((d) => Object.keys(d).sort())).toEqual([['createdAt', 'id', 'updatedAt']])
  })
  it('of one account is worth nothing for another', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), EDITOR)
    const [{ sealed, spares, last }] = await held(EDITOR)
    await payload.db.create({ collection: 'second-steps', data: { account: (await row(OWNER)).id, sealed, spares, last } })
    const b = browser()
    await b.signIn(OWNER)
    expect((await b.code(now(key))).status).toBe(401)
    expect(await b.inside()).toBeNull()
  })
  it('cannot be read any more when the site has a new key: that is said, nobody is let in, and it is no wrong try', async () => {
    await ask('everybody')
    const { key } = await setUp(browser(), OWNER)
    const [{ id }] = await held(OWNER)
    await payload.db.updateOne({ collection: 'second-steps', id: id as number, data: { sealed: Buffer.alloc(60, 7).toString('base64') } })
    const b = browser()
    await b.signIn(OWNER)
    expect(await b.page()).toEqual({ is: 'lost' })
    const r = await b.code(now(key))
    expect([r.status, await says(r), (await row(OWNER)).loginAttempts]).toEqual([401, expect.stringMatching(/^The key of the site was changed\b.* Tell whoever looks after the site/), 0])
  })
})

describe('when something cannot be read or written', () => {
  const shut = (yes: boolean) => payload.db.pool.query(`ALTER TABLE second_steps ${yes ? 'ADD CONSTRAINT kept_shut CHECK (account < 0) NOT VALID' : 'DROP CONSTRAINT IF EXISTS kept_shut'}`)
  it('nobody is signed in while the setting cannot be read, and the database is left clean', async () => {
    const findGlobal = payload.db.findGlobal
    // As with tables that lag behind the site: the question itself is wrong, which spoils the whole step.
    payload.db.findGlobal = (async ({ req }: { req?: { transactionID?: string } }) => { const { sessions } = payload.db as never as { sessions: Record<string, { db: { execute: (q: string) => Promise<unknown> } }> }; await sessions[(await req?.transactionID)!].db.execute('SELECT no_such_column FROM users'); return {} }) as never
    try {
      const b = browser()
      expect((await b.signIn(EDITOR)).status).toBe(500)
      expect([...b.jar.keys()]).toEqual([])
    } finally { payload.db.findGlobal = findGlobal }
    expect((await row(EDITOR)).sessions ?? []).toEqual([])
    // The fault is noted for the owner once the answer is out, in a step of its own that ends in a moment. One that is left open stays.
    await vi.waitFor(async () => expect((await payload.db.pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND state LIKE 'idle in transaction%'`)).rows[0].n).toBe(0), 5000)
    expect((await browser().signIn(EDITOR)).status).toBe(200)
  })
  it('a second step that cannot be stored lets nobody in, uses nothing up, and leaves none of its secrets in the log', async () => {
    await ask('everybody')
    const log: string[] = []
    vi.spyOn(payload.logger, 'error').mockImplementation(((o: { err?: unknown }) => { log.push(JSON.stringify({ ...o, err: forTheLog(o.err) })) }) as never)
    const b = browser()
    await b.signIn(OWNER)
    const { letters } = (await b.page()) as { letters: string }, key = keyOf(letters)
    const refused = async (more = '') => { const r = await b.code(now(key), more); expect([r.status, await b.inside(), (await row(OWNER)).sessions ?? []]).toEqual([500, null, []]); log.push(await r.text()) }
    try {
      await shut(true)
      await refused('/set-up')
      expect(await held(OWNER)).toEqual([])
      await shut(false)
      expect((await b.code(now(key), '/set-up')).status).toBe(200)
      later(30)
      b.jar.delete('payload-token')
      await payload.db.pool.query('DELETE FROM users_sessions')
      await b.signIn(OWNER)
      await shut(true)
      await refused()
    } finally { await shut(false) }
    expect((await b.code(now(key))).status).toBe(200)
    const [{ sealed, spares }] = await held(OWNER), all = log.join('\n')
    expect(all).toContain('kept_shut')
    for (const secret of [letters, OWNER, String(sealed), ...(spares as string[]), 'params']) expect(all.includes(secret), secret.slice(0, 4)).toBe(false)
  })
  it('/health says that nobody can sign in, also when only the door after the password is broken', async () => {
    const word = async () => { forget(); return (await health()).signIn }
    await ask('everybody')
    const b = browser(), breaks = async (code: () => Promise<Response>) => {
      await payload.db.deleteMany({ collection: 'problems', where: {} })
      forgetProblems()
      expect([(await b.signIn(EDITOR)).status, await word()]).toEqual([202, 'ok'])
      await shut(true)
      try { expect((await code()).status).toBe(500) } finally { await shut(false) }
      expect(await word()).toBe('down')
    }
    await breaks(async () => b.code(now(keyOf(((await b.page()) as { letters: string }).letters)), '/set-up'))
    const { key } = await setUp(browser(), EDITOR)
    await breaks(() => b.code(now(key)))
  })
  it('nobody is signed in without the line in the record, and is told so', async () => {
    const create = payload.create, sign = async (b: Browser) => { const r = await b.signIn(EDITOR); return [r.status, await says(r)] }
    payload.create = (async (args: { collection: string }) => { if (args.collection === 'audit-log') throw new Error('The table is gone.'); return create.call(payload, args as never) }) as never
    try {
      const b = browser()
      expect(await sign(b)).toEqual([500, 'You were not signed in, because this could not be written into the record of changes. Please try again.'])
      expect([await b.inside(), (await row(EDITOR)).sessions ?? []]).toEqual([null, []])
    } finally { payload.create = create }
    expect((await browser().signIn(EDITOR)).status).toBe(200)
  })
})
