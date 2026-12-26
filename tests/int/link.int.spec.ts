import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeLink, ensureLink, moreTime } from '@/lib/orders/link'
import { moveOrder } from '@/lib/orders/rules'
import { KV, resumeShop, shopNow } from '@/lib/selling'
import config from '@/payload.config'
import type { Mood } from '../razorpay/standIn'
import { DAY, HOUR, MINUTE, shopOpen, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** The payment link of an order: made once whatever Razorpay answers (test 18), given more time (test 19), and closed for certain or not at all (10.3). */
let payload: Payload, w: World
beforeAll(async () => { payload = await getPayload({ config: await config }); w = await shopOpen(payload) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

const waiting = async (x: object = {}) => w.order(await w.piece(), x)
/** What Razorpay was asked to do, without what it was only asked to tell. */
const done = () => w.rzp.seen.filter((s) => s.method !== 'GET').map((s) => `${s.method} ${s.path.replace(/plink_\w+/, 'plink_…')}`)
const POST = 'POST /v1/payment_links/', CANCEL = 'POST /v1/payment_links/plink_…/cancel'
const alarms = async () => (await w.houseAlarms()).map((e) => [e.what, e.ids?.count, e.ids?.text])
/** What Razorpay writes when an account may not make links. */
const REFUSED = 'Invalid access: Cannot create a payment link in live mode, as live mode is disabled for merchant.'

describe('a new link', () => {
  it('stands on the order, and a second press asks nobody', async () => {
    const o = await ensureLink(w.deps, await waiting())
    expect(o).toMatchObject({ state: 'awaiting', linkId: expect.stringMatching(/^plink_/), linkUrl: `https://pages.invalid/l/${o.linkId}`, payBy: w.at(30 * MINUTE), holdUntil: w.at(45 * MINUTE) })
    expect(await w.row(o.id)).toMatchObject({ linkId: o.linkId, linkUrl: o.linkUrl })
    expect([(await ensureLink(w.deps, o)).linkId, done()]).toEqual([o.linkId, [POST]])
    // Bookkeeping without a person writes no line.
    expect(await w.trail(o.id)).toEqual([])
  })
  it.each<Mood>(['silent', 'busy', 'unknown-error', 'html-200'])('is not made while Razorpay is: %s. The order waits, and nobody is alarmed', async (mood) => {
    const o = await waiting()
    w.rzp.mood = mood
    expect(await ensureLink(w.deps, o)).toMatchObject({ state: 'awaiting', linkId: null })
    expect([await alarms(), await payload.kv.get(KV.refusals), (await w.row(o.id)).holdsPiece]).toEqual([[], null, o.holdsPiece])
    w.rzp.mood = 'well'
    expect((await ensureLink(w.deps, o)).linkId).toMatch(/^plink_/)
  })
  it('that was made although the answer was lost is found, and there is no second one', async () => {
    const o = await waiting()
    w.rzp.mood = 'answer-lost'
    const linked = await ensureLink(w.deps, o)
    expect([linked.linkId, done()]).toEqual([expect.stringMatching(/^plink_/), [POST]])
    // Lost, and then nothing at all for a while.
    const p = await waiting(), real = w.deps.fetcher
    let turn = 0
    const lost = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { if (turn++) throw new TypeError('fetch failed'); await real(...x); throw new TypeError('fetch failed') }) as typeof fetch }
    expect((await ensureLink(lost, p)).linkId).toBeNull()
    w.rzp.mood = 'well'
    const again = await ensureLink(w.deps, p), { payment_links: all } = (await (await w.rzp.fetch(`https://api.razorpay.com/v1/payment_links/?reference_id=${p.reference}`, { headers: { authorization: `Basic ${Buffer.from('rzp_test_made_up:made-up-secret').toString('base64')}` } })).json()) as { payment_links: { id: string }[] }
    expect([all.length, all[0].id]).toEqual([1, again.linkId])
    expect(await alarms()).toEqual([])
  })
  it('is one, also when the page and the form ask for it at the same moment', async () => {
    const o = await waiting(), all = await Promise.all([1, 2, 3].map(() => ensureLink(w.deps, o)))
    expect(new Set(all.map((x) => x.linkId)).size).toBe(1)
    expect(all[0].linkId).toMatch(/^plink_/)
    // Whoever came second has not cancelled the link of the first.
    expect([done(), await closeLink(w.deps, all[0]), done().at(-1)]).toEqual([expect.not.arrayContaining([CANCEL]), 'closed', CANCEL])
  })
  it('of an order that has ended meanwhile is cancelled again', async () => {
    const o = await waiting()
    await moveOrder(payload, { id: o.id, state: 'awaiting' }, { state: 'cancelled', holdsPiece: null })
    expect(await ensureLink(w.deps, o)).toMatchObject({ state: 'cancelled', linkId: null })
    expect(done()).toEqual([POST, CANCEL])
    // Also when Razorpay is at something else with it just then: it is looked at afterwards, and tried once more.
    const p = await waiting(), real = w.deps.fetcher, busy = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { const said = await real(...x); w.rzp.mood = /cancel$/.test(String(x[0])) ? 'well' : x[1]?.method === 'POST' ? 'change-in-progress' : w.rzp.mood; return said }) as typeof fetch }
    await moveOrder(payload, { id: p.id, state: 'awaiting' }, { state: 'cancelled', holdsPiece: null })
    await ensureLink(busy, p)
    expect([done().slice(2), await closeLink(w.deps, p), done().length]).toEqual([[POST, CANCEL, CANCEL], 'closed', 5])
  })
  it('made later gives the whole time from that moment, and Razorpay the same end', async () => {
    const o = await waiting()
    w.clock.pass(20 * MINUTE)
    const linked = await ensureLink(w.deps, o)
    expect([linked.payBy, linked.holdUntil]).toEqual([w.at(30 * MINUTE), w.at(45 * MINUTE)])
    expect((w.rzp.seen[0].body as { expire_by: number }).expire_by).toBe(Date.parse(linked.payBy!) / 1000)
    // With the shortest time that the owner can set, a minute that went by would be too much: Razorpay wants a quarter of an hour at least.
    await payload.updateGlobal({ slug: 'selling', data: { payMinutes: 16 } as never, context: { internal: true } })
    const short = await waiting({ payBy: w.at(16 * MINUTE - 30_000), holdUntil: w.at(31 * MINUTE - 30_000) })
    expect(await ensureLink(w.deps, short)).toMatchObject({ linkId: expect.stringMatching(/^plink_/), payBy: w.at(16 * MINUTE), holdUntil: w.at(31 * MINUTE) })
    await payload.updateGlobal({ slug: 'selling', data: { payMinutes: 30 } as never, context: { internal: true } })
  })
  it('is never made for a transfer, for an order that has ended, without keys, or for an order of the other kind', async () => {
    const all = [await waiting({ byTransfer: true }), await waiting({ state: 'expired' }), await waiting({ mode: 'live' })]
    for (const o of all) expect((await ensureLink(w.deps, o)).linkId ?? null).toBeNull()
    expect((await ensureLink({ ...w.deps, keys: null }, await waiting())).linkId).toBeNull()
    expect(w.rzp.seen).toEqual([])
  })
})

describe('when Razorpay refuses to make a link', () => {
  it('the house hears it at once, at the second time in a row the shop closes itself, and “Try again” opens it', async () => {
    w.rzp.mood = 'refuses-links'
    const [a, b] = [await waiting(), await waiting()]
    expect((await ensureLink(w.deps, a)).linkId).toBeNull()
    expect([await alarms(), (await shopNow(payload)).state]).toEqual([[['no-links', 1, REFUSED]], 'test'])
    expect((await ensureLink(w.deps, b)).linkId).toBeNull()
    // The first line has said less than what is true now, so the second stands in its place.
    expect([await alarms(), await shopNow(payload)]).toMatchObject([[['no-links', 2, REFUSED]], { state: 'closed', pause: { text: REFUSED } }])
    await ensureLink(w.deps, b)
    expect((await alarms()).length).toBe(1)

    await resumeShop(payload)
    w.rzp.mood = 'well'
    expect([(await ensureLink(w.deps, b)).linkId, (await shopNow(payload)).state]).toEqual([expect.stringMatching(/^plink_/), 'test'])
  })
  it('a link that is made in between starts the count anew', async () => {
    const [a, b, c] = [await waiting(), await waiting(), await waiting()]
    w.rzp.mood = 'refuses-links'; await ensureLink(w.deps, a)
    w.rzp.mood = 'well'; await ensureLink(w.deps, b)
    w.rzp.mood = 'refuses-links'; await ensureLink(w.deps, c)
    expect((await shopNow(payload)).state).toBe('test')
  })
  it.each<Mood>(['wrong-key'])('a key that is not accepted (%s) counts as well, with its own alarm', async (mood) => {
    w.rzp.mood = mood
    await ensureLink(w.deps, await waiting()); await ensureLink(w.deps, await waiting())
    expect([(await alarms()).map(([what]) => what), (await shopNow(payload)).state]).toEqual([['key-refused'], 'closed'])
  })
})

describe('more time', () => {
  const linked = async () => w.linked(await w.piece())
  it('Razorpay gives it first, then the order: half an hour more to pay, and the piece as much longer', async () => {
    const o = await linked()
    w.clock.pass(10 * MINUTE)
    expect(await moreTime(w.deps, o)).toMatchObject({ payBy: w.at(50 * MINUTE), holdUntil: w.at(65 * MINUTE), moreTime: 1 })
    expect((w.rzp.seen.at(-1)!.body as { expire_by: number }).expire_by).toBe(Date.parse(w.at(50 * MINUTE)) / 1000)
    expect(await moreTime(w.deps, await w.row(o.id))).toMatchObject({ payBy: w.at(80 * MINUTE), moreTime: 2 })
  })
  it.each<Mood>(['silent', 'busy', 'unknown-error', 'html-200', 'wrong-key', 'other-account', 'change-in-progress'])('is not given when Razorpay answers like this: %s, and the order keeps its time', async (mood) => {
    const o = await linked()
    w.rzp.mood = mood
    expect([await moreTime(w.deps, o), await w.row(o.id)]).toMatchObject([null, { payBy: o.payBy, holdUntil: o.holdUntil, moreTime: 0 }])
  })
  it('is given once when it is pressed twice at the same moment', async () => {
    const o = await linked(), both = await Promise.all([moreTime(w.deps, o), moreTime(w.deps, o)])
    expect(both.map((x) => [x?.moreTime, x?.payBy])).toEqual([[1, w.at(HOUR)], [1, w.at(HOUR)]])
  })
  it('that somebody has given meanwhile is not taken back by a press that comes late', async () => {
    const o = await linked(), first = (await moreTime(w.deps, o))!, second = (await moreTime(w.deps, first))!
    expect(await moreTime(w.deps, o)).toMatchObject({ payBy: second.payBy, moreTime: 2 })
    expect([(await w.row(o.id)).payBy, (w.rzp.seen.at(-1)!.body as { expire_by: number }).expire_by * 1000]).toEqual([second.payBy, Date.parse(second.payBy!)])
  })
  it('is not written over the time of a transfer that a colleague has agreed on in this moment', async () => {
    const o = await linked(), until = w.at(2 * DAY), agreed = { byTransfer: true, payBy: until, holdUntil: until }, meanwhile = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { const said = await w.rzp.fetch(...x); await moveOrder(payload, { id: o.id, state: 'awaiting' }, agreed); return said }) as typeof fetch }
    expect([await moreTime(meanwhile, o), await w.row(o.id)]).toMatchObject([null, agreed])
  })
  it('is not given for a link that has just been paid', async () => {
    const o = await linked()
    w.rzp.pay(o.linkId!, 'captured')
    expect([await moreTime(w.deps, o), (await w.row(o.id)).payBy]).toEqual([null, o.payBy])
  })
  it('an order without a link gets its link', async () => {
    const o = await waiting()
    w.clock.pass(20 * MINUTE)
    expect(await moreTime(w.deps, o)).toMatchObject({ linkId: expect.stringMatching(/^plink_/), payBy: w.at(30 * MINUTE), moreTime: 0 })
    w.rzp.mood = 'silent'
    expect(await moreTime(w.deps, await waiting())).toBeNull()
  })
})

describe('a link is closed', () => {
  const linked = async () => w.linked(await w.piece())
  it('when Razorpay says so afterwards', async () => {
    const o = await linked()
    w.rzp.seen.length = 0
    expect([await closeLink(w.deps, o), w.rzp.seen.map((s) => s.method)]).toEqual(['closed', ['GET', 'POST', 'GET']])
    // By the clock, or cancelled by somebody: nothing is left to do.
    expect([await closeLink(w.deps, o), done()]).toEqual(['closed', [CANCEL]])
    const late = await linked()
    w.clock.pass(DAY)
    w.rzp.seen.length = 0
    expect([await closeLink(w.deps, late), done()]).toEqual(['closed', []])
  })
  it('also when the answer to the cancelling was lost', async () => {
    const o = await linked()
    w.rzp.mood = 'answer-lost'
    expect(await closeLink(w.deps, o)).toBe('closed')
  })
  it('never when somebody has paid', async () => {
    const o = await linked()
    w.rzp.pay(o.linkId!, 'captured')
    expect([await closeLink(w.deps, o), done()]).toEqual(['paid', [POST]])
  })
  it('that nobody has made, if Razorpay knows none under this number', async () => {
    const o = await waiting()
    expect(await closeLink(w.deps, o)).toBe('closed')
    // One that was made, and of which the order does not know, is found and closed as well.
    const known = await linked()
    expect([await closeLink(w.deps, { ...known, linkId: null }), done().at(-1)]).toEqual(['closed', CANCEL])
  })
  it.each<Mood>(['silent', 'busy', 'unknown-error', 'html-200', 'wrong-key', 'other-account', 'change-in-progress'])('nobody knows while Razorpay answers like this: %s', async (mood) => {
    const o = await linked(), bare = await waiting()
    w.rzp.mood = mood
    // With a key of somebody else the search finds no link, as if none was made. Then no buyer has ever seen one either.
    const others = mood === 'change-in-progress' || mood === 'other-account' ? [] : [closeLink(w.deps, bare)]
    expect(new Set(await Promise.all([closeLink(w.deps, o), ...others]))).toEqual(new Set(['unknown']))
  })
  it('nobody knows when only the answer after the cancelling is missing', async () => {
    const o = await linked(), real = w.deps.fetcher
    let cancelled = false
    const then = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { if (cancelled) throw new TypeError('fetch failed'); cancelled = x[1]?.method === 'POST'; return real(...x) }) as typeof fetch }
    expect([await closeLink(then, o), await closeLink(w.deps, o)]).toEqual(['unknown', 'closed'])
  })
  it('three seconds later, when Razorpay is just changing it', async () => {
    const o = await linked(), real = w.deps.fetcher
    w.rzp.mood = 'change-in-progress'
    const soon = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { const r = await real(...x); if (x[1]?.method === 'POST') w.rzp.mood = 'well'; return r }) as typeof fetch }
    expect(await closeLink(soon, o)).toBe('closed')
  })
  it('nobody knows without keys, or for an order of the other kind', async () => {
    const o = await linked()
    expect([await closeLink({ ...w.deps, keys: null }, o), await closeLink(w.deps, { ...o, mode: 'live' })]).toEqual(['unknown', 'unknown'])
  })
})
