import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { addressesNow } from '@/lib/addresses'
import { newReference, newToken } from '@/lib/orders/rules'
import { KV, mailServer, pauseShop, resumeShop, SELLER_PAGES, shopNow, siteNow } from '@/lib/selling'
import config from '@/payload.config'

const refreshed = vi.hoisted(() => [] as unknown[][])
vi.mock('next/cache', () => ({ revalidatePath: (...what: unknown[]) => { refreshed.push(what) } }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { lockedPieces, sellerPages, shop } = await import('@/lib/cms'), { default: sitemap } = await import('@/app/sitemap')

/** Who may open online buying, and what closes it again: saved the way the owner saves it, and read the way every page reads it. */
let payload: Payload, token = ''
const ask = async (method: string, path: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', authorization: `JWT ${token}` }, body: data === undefined ? undefined : JSON.stringify(data) }) })
  const json = (await r.json().catch(() => ({}))) as { errors?: { message: string }[] }
  return { status: r.status, says: (json.errors ?? []).map((e) => e.message).join(' ') }
}
const save = (data: object) => ask('POST', '/globals/selling', data)
const saved = () => payload.findGlobal({ slug: 'selling', depth: 0 })

const key = (kind: string) => ({ RAZORPAY_KEY_ID: `${kind}made_up`, RAZORPAY_KEY_SECRET: 'made-up-secret', RAZORPAY_WEBHOOK_SECRET: 'made-up-webhook' })
const REAL = { VERCEL_ENV: 'production', ...key('rzp_live_'), SMTP_HOST: 'smtp.test.invalid', SMTP_USER: 'house', SMTP_FROM: 'house@test.invalid', CRON_SECRET: 'c'.repeat(16) }, TRIAL = { VERCEL_ENV: 'preview', ...key('rzp_test_') }
const on = (env: Record<string, string>) => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v) }
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const body = { root: { type: 'root', direction: 'ltr', format: '', indent: 0, version: 1, children: [{ type: 'paragraph', version: 1, direction: 'ltr', format: '', indent: 0, children: [{ type: 'text', text: 'What applies.', version: 1, detail: 0, format: 0, mode: 'normal', style: '' }] }] } }
const pages: Record<string, number> = {}
/** Everything the owner enters before the shop opens, but for the tick. */
const WHOLE = () => ({
  legalName: 'Test House', businessForm: 'proprietorship', headOffice: 'A street, a town', gstin: '32ABCDE1234F1Z5', mobile: '+91 98000 00001', enquiryMonths: 13, ...pages,
  checkFrom: daysAgo(30), checkTo: daysAgo(29), checkFixed: daysAgo(28), signedOn: daysAgo(27), checkedBy: 'Somebody', signedBy: 'The owner',
})

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const account = { email: 'owner@selling.invalid', password: 'a long enough pass phrase' }
  await payload.create({ collection: 'users', data: { ...account, role: 'owner' } })
  token = ((await (await handleEndpoints({ config, request: new Request('http://localhost/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).json()) as { token: string }).token
  for (const { field, name } of SELLER_PAGES) pages[field] = (await payload.create({ collection: 'policies', data: { title: name, body, _status: 'published' } as never })).id
}, 120_000)
afterEach(() => { vi.unstubAllEnvs(); refreshed.length = 0 })
afterAll(async () => { await payload.db.destroy?.() })

it('the pages “Complaints” and “Who you buy from” are there once everything is entered that they name, also while nothing can be bought', async () => {
  const both = ['/complaints', '/who-you-buy-from'], person = { name: 'Somebody', title: 'Officer', phone: '+91 98000 00002', email: 'help@test.invalid' }
  const there = async (complaints: object, legalName: string | null) => {
    await payload.updateGlobal({ slug: 'site-settings', data: { complaints } }); await payload.updateGlobal({ slug: 'selling', data: { legalName } })
    const [live, map] = [await addressesNow(payload), (await sitemap()).map((m) => new URL(m.url).pathname)]
    expect(both.filter((p) => map.includes(p))).toEqual(both.filter((p) => live.has(p)))
    return both.filter((p) => live.has(p))
  }
  const nobody = { name: null, title: null, phone: null, email: null }
  expect([await there(nobody, 'Test House'), await there({ ...person, title: ' ' }, 'Test House'), await there(person, null), await there(person, 'Test House'), await there(nobody, null)]).toEqual([[], [], ['/complaints'], both, []])
})

it('what the form never sends is refused with a sentence, and is no fault of the site', async () => {
  const gone = expect.stringMatching(/is not there any more, so nothing was saved/)
  expect(await save({ alertsTo: 'nobody' })).toMatchObject({ status: 400, says: expect.stringContaining('New orders and alarms go to') })
  expect(await save({ returnsPage: 99999 })).toMatchObject({ status: 400 })
  expect(await ask('POST', '/complaints', { name: 'Anitha', phone: '+91 98470 86990', text: 'The box came open.', order: 999999 })).toMatchObject({ status: 400, says: gone })
  expect(await ask('POST', '/pieces', { name: 'Lotus ring', liesAt: 9999, _status: 'draft' })).toMatchObject({ status: 400 })
  expect((await ask('PATCH', '/pieces/99999999999', { name: 'Lotus ring' })).status).toBeLessThan(500)
})

describe('the tick “Online buying is open”', () => {
  it('is off, and cannot be saved without keys', async () => {
    expect(await shopNow(payload)).toMatchObject({ state: 'closed', mode: 'live', pause: null, s: { on: false } })
    const refused = await save({ on: true, legalName: 'Test House' })
    expect([refused.status, refused.says]).toEqual([400, expect.stringMatching(/^Online buying cannot be open yet\. Razorpay’s three keys are not set\..*The form of business is missing\..*take the tick away/)])
    // Nothing of it is saved. Without the tick all of it is.
    expect([(await saved()).on, (await saved()).legalName ?? null]).toEqual([false, null])
    expect([(await save({ on: false, legalName: 'Test House' })).status, (await saved()).legalName]).toEqual([200, 'Test House'])
  })
  it('can be saved in a trial whatever is missing, and what is missing is said', async () => {
    on(TRIAL)
    expect((await save({ on: true })).status).toBe(200)
    const shop = await shopNow(payload)
    expect([shop.state, shop.mode, shop.missing.length > 5]).toEqual(['test', 'test', true])
    // The same database with the keys taken away: nothing can be bought, and new rows are real ones.
    vi.unstubAllEnvs()
    expect(await shopNow(payload)).toMatchObject({ state: 'closed', mode: 'live', s: { on: true } })
    await save({ on: false })
  })
  it('on the real site it can be saved once nothing is missing, and whatever goes later closes the shop again', async () => {
    on(REAL)
    await payload.updateGlobal({ slug: 'site-settings', data: { complaints: { name: 'Somebody', title: 'Officer', phone: '+91 98000 00002', email: 'help@test.invalid' } } })
    await payload.create({ collection: 'boutiques', data: { name: 'Test House, Kochi', slug: 'kochi', streetAddress: 'A street', locality: 'Kochi', phone: '+91 98000 00003', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' } })
    expect((await save({ ...WHOLE(), on: true })).says).toBe('Online buying cannot be open yet. No test mail has arrived yet. Put this right first. To save the rest now, take the tick away from “Online buying is open”.')
    await payload.updateGlobal({ slug: 'selling', data: { mailProvenAt: daysAgo(1), mailProvenFor: mailServer() } })
    expect((await save({ ...WHOLE(), on: true })).says).toBe('')
    expect(await shopNow(payload)).toMatchObject({ state: 'live', mode: 'live', missing: [] })

    // Somebody takes a page down, for whatever reason. Nobody has touched the settings.
    await payload.update({ collection: 'policies', id: pages.deliveryPage, data: { _status: 'draft' } })
    expect(await shopNow(payload)).toMatchObject({ state: 'closed', s: { on: true }, missing: ['This page is not published yet: Delivery.'] })
    expect((await save({ mobile: '+91 98000 00004' })).says).toContain('This page is not published yet: Delivery.')
    await payload.update({ collection: 'policies', id: pages.deliveryPage, data: { _status: 'published' } })
    expect((await shopNow(payload)).state).toBe('live')
    // So does a page in the trash, a key that is gone, and an officer who is no longer named.
    await payload.update({ collection: 'policies', id: pages.termsPage, data: { deletedAt: new Date().toISOString() } as never })
    expect((await shopNow(payload)).missing).toEqual(['This page is not published yet: Terms.'])
    await payload.update({ collection: 'policies', id: pages.termsPage, data: { deletedAt: null } as never, trash: true })
    vi.stubEnv('RAZORPAY_KEY_SECRET', '')
    expect((await shopNow(payload)).state).toBe('closed')
    vi.stubEnv('RAZORPAY_KEY_SECRET', REAL.RAZORPAY_KEY_SECRET)
    expect((await shopNow(payload)).state).toBe('live')
  })
  it('a yearly check that has run out is a warning, and next year’s can be entered while the shop is open', async () => {
    on(REAL)
    expect((await save({ checkFrom: daysAgo(400), checkTo: daysAgo(399), checkFixed: daysAgo(398), signedOn: daysAgo(397) })).status).toBe(200)
    const shop = await shopNow(payload)
    expect([shop.state, shop.warnings.filter((w) => /yearly/.test(w))]).toEqual(['live', [expect.stringMatching(/^The yearly check ran out on \d+ \w+ \d{4}\.$/)]])
    expect((await save({ checkFrom: daysAgo(1), checkTo: null, checkFixed: null, signedOn: null })).status).toBe(200)
    expect((await shopNow(payload)).state).toBe('live')
    // Once it is closed, it does not open again without.
    await save({ on: false })
    expect((await save({ on: true })).says).toContain('The yearly check is not signed, or older than a year.')
    expect((await save({ ...WHOLE(), on: true })).status).toBe(200)
  })
  it('does not come back with an earlier version of the page', async () => {
    on(REAL)
    const { docs } = await payload.findGlobalVersions({ slug: 'selling', where: { 'version.on': { equals: true } }, sort: '-createdAt', limit: 1 })
    await save({ on: false })
    await payload.updateGlobal({ slug: 'site-settings', data: { complaints: { name: null } } })
    const refused = await ask('POST', `/globals/selling/versions/${docs[0].id}`)
    expect([refused.status, refused.says, (await saved()).on]).toEqual([400, expect.stringContaining('Nobody is named for complaints'), false])
    await payload.updateGlobal({ slug: 'site-settings', data: { complaints: { name: 'Somebody' } } })
    expect([(await ask('POST', `/globals/selling/versions/${docs[0].id}`)).status, (await saved()).on]).toEqual([200, true])
  })
  it('does not stand in the way of what the site notes itself, also while the shop has closed itself', async () => {
    on({ ...REAL, SMTP_HOST: 'another.test.invalid' })
    await payload.update({ collection: 'policies', id: pages.deliveryPage, data: { _status: 'draft' } })
    const proof = { mailProvenAt: new Date().toISOString(), mailProvenFor: mailServer() }, changed = 'No test mail has arrived since the mail server was changed.'
    expect(await shopNow(payload)).toMatchObject({ state: 'closed', warnings: expect.arrayContaining([changed]) })
    await payload.updateGlobal({ slug: 'selling', data: proof, context: { internal: true } })
    expect(await shopNow(payload)).toMatchObject({ state: 'closed', s: { on: true, ...proof }, warnings: expect.not.arrayContaining([changed]) })
    await payload.update({ collection: 'policies', id: pages.deliveryPage, data: { _status: 'published' } })
  })
})

describe('the pause', () => {
  it('closes the shop with the reason, for every page at once, until somebody opens it again', async () => {
    on(REAL)
    await payload.kv.set(KV.refusals, { n: 2 })
    await pauseShop(payload, 'Payment Links are not enabled.')
    expect(await shopNow(payload)).toMatchObject({ state: 'closed', missing: [], pause: { at: expect.stringMatching(/^\d{4}-/), text: 'Payment Links are not enabled.' } })
    expect(refreshed).toEqual([['/', 'layout']])
    await resumeShop(payload)
    expect([await shopNow(payload), await payload.kv.get(KV.refusals), refreshed.length]).toMatchObject([{ state: 'live', pause: null }, null, 2])
    // The last number that was used before a backup was restored has nothing to do with it: without it the next order would get a number that stands on a voucher already.
    await payload.kv.set(KV.number, 'W2627-0042')
    await resumeShop(payload)
    expect(await payload.kv.get(KV.number)).toBe('W2627-0042')
    await payload.kv.delete(KV.number)
  })
})

describe('what the pages read', () => {
  it('is the same state, and at the foot of every page the pages that are published, in the order of the settings', async () => {
    on(REAL)
    expect(await shop()).toMatchObject({ state: 'live', missing: [] })
    await payload.update({ collection: 'policies', id: pages.paymentPage, data: { title: 'What a price is made of' } })
    await payload.update({ collection: 'policies', id: pages.accessPage, data: { _status: 'draft' } })
    expect(await sellerPages()).toEqual([{ name: 'Returns and cancelling', path: '/returns-and-cancelling' }, { name: 'Delivery', path: '/delivery' }, { name: 'What a price is made of', path: '/prices-and-payment' }, { name: 'Privacy', path: '/privacy' }, { name: 'Terms', path: '/terms' }])
    expect((await shop()).warnings).toContain('The page Accessibility is not published.')
  })
  it('of a trial, who has which piece there, and a real claim before one of the trial', async () => {
    const claim = async (holdsPiece: string, mode: 'test' | 'live', holdUntil: string | null = null) =>
      (await payload.create({ collection: 'orders', data: { mode, state: holdUntil ? 'held' : 'sold', holdsPiece, holdUntil, reference: newReference(), token: newToken() } })).id
    const until = new Date(Date.now() + 3600_000), seven = await claim('7', 'live', until.toISOString())
    await claim('test-7', 'test'); await claim('8', 'live')
    const nine = await claim('test-9', 'test')
    const [real, trial] = [await lockedPieces('live'), await lockedPieces('test')]
    expect([[...real.keys()].sort(), [...trial.keys()].sort()]).toEqual([[7, 8], [7, 8, 9]])
    expect([real.get(7), trial.get(7)]).toEqual(Array(2).fill({ order: seven, state: 'held', until, byTransfer: false, attempt: null }))
    expect(trial.get(9)).toMatchObject({ order: nine, state: 'sold', until: null })
  })
})

it('what sentences need to know comes with the boutiques of the site in their order, and with the time that was given', async () => {
  const at = new Date('2027-01-02T03:04:05.000Z')
  await payload.create({ collection: 'boutiques', data: { name: 'Not open yet', _status: 'draft' } as never, draft: true })
  expect(await siteNow(payload, at)).toMatchObject({ now: at, url: expect.stringMatching(/^https?:\/\/[^/]+$/), s: { legalName: 'Test House' }, house: { complaints: { name: 'Somebody' } }, facts: { gstPercent: 3 }, boutiques: [{ locality: 'Kochi' }] })
})
