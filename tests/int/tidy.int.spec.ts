import { sql } from '@payloadcms/db-postgres/drizzle'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Kept, MailContext, MailKind, NewEvent, Order } from '@/lib/orders/contract'
import { ring } from '@/lib/orders/events'
import { store } from '@/lib/orders/messages'
import { together } from '@/lib/orders/rules'
import { settle } from '@/lib/orders/settle'
import { tidy } from '@/lib/orders/tidy'
import { KV } from '@/lib/selling'
import { mailSink } from '../mail/sink'
import { DAY, HOUR, MINUTE, shopOpen, TRIAL, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/orders/mails', () => ({ mailFor: (kind: MailKind, c: MailContext) => ({ subject: `${kind} ${c.order?.reference ?? ''}`.trim(), text: 'Words.' }), toHouse: () => ['house@house.invalid'] }))

/** The timer (test 23): what it does every ten minutes, in which order, and what it leaves when Razorpay is silent. */
let payload: Payload, w: World, sink: Awaited<ReturnType<typeof mailSink>>
const logged: unknown[] = []
beforeAll(async () => {
  sink = await mailSink()
  for (const [k, v] of Object.entries({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(sink.port), SMTP_USER: 'house', SMTP_PASS: 'made-up', SMTP_FROM: 'website@house.invalid' })) vi.stubEnv(k, v)
  payload = await getPayload({ config: await (await import('@/payload.config')).default })
  vi.spyOn(payload.logger, 'error').mockImplementation(((...what: unknown[]) => { logged.push(what) }) as never)
  w = await shopOpen(payload)
}, 120_000)
afterAll(async () => { await payload.db.destroy?.(); await sink.close() })
beforeEach(async () => { await w.forget(); sink.mails.length = 0; logged.length = 0 })

const LONG = 300_000, FULL = 24610000
const run = async (x?: Parameters<typeof tidy>[1], deps = w.deps) => { const did = await tidy(deps, x); await w.quiet(); return did }
const kept = () => payload.kv.get<Kept['tidy']>(KV.tidy)
/** What Razorpay was asked since the last time somebody wanted to know. */
const asked = () => w.rzp.seen.splice(0).map((r) => `${r.method} ${r.path}`)
const askedAbout = (id: string) => asked().filter((r) => r.includes(id)).length
/** The books are read once a day. Most tests are not about them. */
const booksDone = async (x: Partial<Kept['tidy']> = {}) => payload.kv.set(KV.tidy, { startedAt: w.at(-10 * MINUTE), finishedAt: w.at(-10 * MINUTE), wholeAt: w.at(-10 * MINUTE), pagesAt: w.at(-10 * MINUTE), booksOn: new Date(w.clock.now.getTime() + 5.5 * HOUR).toISOString().slice(0, 10), ...x })
const linked = async (x: Partial<Order> = {}) => w.linked(await w.piece(), x)
const bought = async (since: Partial<Order> = {}) => w.bought(await w.piece(), {}, { handler: null, packingAt: w.at(0), ...since })
const lines = async (id: number, what: string) => (await w.events(id)).filter((e) => e.what === what)

describe('one run', () => {
  it('with nothing to do says when it began, and that it is through', async () => {
    expect(await run()).toEqual({ done: { 'Daily comparison': 1 }, left: [] })
    expect(await kept()).toEqual({ startedAt: w.at(0), finishedAt: w.at(0), left: [], wholeAt: w.at(0), pagesAt: w.at(0), booksOn: '2026-12-26' })
  })
  it('notes its beginning before it asks anybody: a run that the host cuts off has come all the same', async () => {
    const seen: (Kept['tidy'] | null)[] = [], was = w.at(-10 * MINUTE)
    await booksDone({ booksOn: '2026-12-25' }); await run(undefined, { ...w.deps, fetcher: (async (url, init) => { seen.push(await kept()); return w.rzp.fetch(url, init) }) as typeof fetch })
    expect(seen[0]).toMatchObject({ startedAt: w.at(0), finishedAt: was, wholeAt: was })
  }, LONG)
  it('sends the mails that wait, also those that it has written itself', async () => {
    const o = await bought({ promisedFirst: '2026-12-20T06:30:00.000Z' })
    await together(payload, (t) => t.write({ order: o.id, kind: 'mail', what: 'hello', to: 'buyer', at: w.at(0), dueAt: w.at(0) }))
    sink.mails.length = 0
    expect((await tidy(w.deps)).done).toMatchObject({ 'Mails about a late date': 1, 'Mails sent': 3 })
    expect(sink.mails.map((m) => m.subject.split(' ')[0]).sort()).toEqual(['hello', 'house-daily', 'late'])
  }, LONG)
  it('two at the same moment do everything once', async () => {
    const [paid, over, sent, owed] = [await linked(), await linked(), await bought({ state: 'sent', sentAt: '2026-12-10T10:00:00.000Z' }), await bought({ state: 'cancelled', closedAt: w.at(0), refundDue: FULL, refundBy: w.at(DAY), pieceHereAt: w.at(0) })]
    w.rzp.pay(paid.linkId!, 'captured'); w.rzp.refund(owed.paymentId!, FULL, 'processed')
    w.clock.pass(7 * HOUR); sink.mails.length = 0
    const both = await Promise.all([tidy(w.deps), tidy(w.deps), tidy(w.deps)]); await w.quiet()
    for (const { left } of both) expect(left).toEqual([])
    expect(await w.trail(paid.id)).toEqual(['step pay', 'mail paid', 'mail house-order'])
    expect(await w.trail(over.id)).toEqual(['step expire'])
    expect((await w.trail(sent.id)).slice(3).sort()).toEqual(['alarm parcel-missing', 'mail arrived-ask', 'mail house-alarm'])
    expect((await w.trail(owed.id)).slice(3)).toEqual(['step refunded', 'mail refunded'])
    expect(await w.row(owed.id)).toMatchObject({ refunded: FULL, refundedAt: w.at(0) })
    expect(sink.mails.map((m) => m.subject).sort()).toEqual([`arrived-ask ${sent.reference}`, 'house-daily', `house-alarm ${sent.reference}`, `house-order ${paid.reference}`, `paid ${paid.reference}`, `refunded ${owed.reference}`].sort())
  }, LONG)
  it('a job that fails is named, and the others run; the log says what kind of fault it was and nothing else', async () => {
    const db = (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } }).drizzle, o = await linked()
    w.rzp.pay(o.linkId!, 'captured'); w.clock.pass(HOUR); await booksDone()
    await db.execute(sql`alter table enquiries rename to enquiries_away`)
    try {
      const { left } = await run()
      expect(left).toEqual(['Enquiries deleted: a fault of the site.'])
    } finally { await db.execute(sql`alter table enquiries_away rename to enquiries`) }
    expect((await w.row(o.id)).state).toBe('paid')
    expect(await kept()).toMatchObject({ startedAt: w.at(0), finishedAt: w.at(0), left: ['Enquiries deleted: a fault of the site.'], wholeAt: w.at(-10 * MINUTE) })
    expect(JSON.stringify(logged)).toMatch(/42P01/)
    expect(JSON.stringify(logged)).not.toMatch(/buyer@|Test Buyer|98000|select|from "/)
  }, LONG)
  it('an order that cannot be worked on holds up none of the others', async () => {
    const [broken, fine] = [await linked(), await linked()]
    await w.write(broken.id, { pieceCopy: null }); w.clock.pass(HOUR); await booksDone()
    const { left } = await run()
    expect(left).toEqual(['Orders waiting for payment: 1 without a useful answer.'])
    expect((await w.row(fine.id)).state).toBe('expired')
    expect(JSON.stringify(logged)).not.toMatch(/buyer@|Test Buyer|98000/)
  }, LONG)
})

describe('orders about which no message came (test 14)', () => {
  it('become paid as soon as they are a quarter of an hour old', async () => {
    const o = await linked()
    w.rzp.pay(o.linkId!, 'captured'); await booksDone()
    w.clock.pass(14 * MINUTE); await run()
    expect((await w.row(o.id)).state).toBe('awaiting')
    w.clock.pass(MINUTE)
    expect((await run()).done).toMatchObject({ 'Orders waiting for payment': 1 })
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', settledBy: 'timer' })
  }, LONG)
  it('end when their time is over: the link is closed, the piece is free, and its page is made new', async () => {
    const piece = await w.piece(), o = await w.linked(piece)
    w.clock.pass(44 * MINUTE); await run()
    expect([(await w.row(o.id)).state, await w.holder(piece)]).toEqual(['awaiting', [o.id]])
    w.clock.pass(MINUTE); w.refreshed.length = 0; await run()
    expect([(await w.row(o.id)).state, await w.holder(piece)]).toEqual(['expired', []])
    expect(w.refreshed).toContain(piece.slug)
    expect(() => w.rzp.pay(o.linkId!, 'captured')).toThrow(/cannot be opened/)
  }, LONG)
  it('of a transfer Razorpay is not asked, and no clock ends it', async () => {
    const piece = await w.piece(), o = await w.order(piece, { byTransfer: true }), before = await linked()
    // The other one had a link first, and a colleague has agreed on a transfer since.
    await w.write(before.id, { byTransfer: true }); asked()
    w.clock.pass(9 * DAY); await booksDone(); await run()
    expect([(await w.row(o.id)).state, (await w.row(before.id)).state, await w.holder(piece), asked()]).toEqual(['awaiting', 'awaiting', [o.id], []])
  }, LONG)
  it('that have ended are asked about again when their time comes: a payment that failed can become good', async () => {
    const o = await linked(), first = w.rzp.pay(o.linkId!, 'failed')
    w.clock.pass(HOUR); await booksDone(); await run()
    expect(await w.row(o.id)).toMatchObject({ state: 'expired', nextAskAt: w.at(10 * MINUTE) })
    w.rzp.pay(o.linkId!, 'captured', first.id); asked()
    w.clock.pass(9 * MINUTE); await run()
    expect([askedAbout(o.linkId!), (await w.row(o.id)).state]).toEqual([0, 'expired'])
    w.clock.pass(MINUTE); await run()
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', paidLate: true, settledBy: 'timer' })
  }, LONG)
  it('come one after the other when there are more than twenty: who was asked longest ago is first', async () => {
    const orders: Order[] = []
    for (let i = 0; i < 23; i++) orders.push(await linked())
    for (const [i, o] of orders.entries()) await w.write(o.id, { askedAt: i < 21 ? w.at(-(i + 1) * MINUTE) : null, payBy: w.at(DAY), holdUntil: w.at(DAY) })
    w.clock.pass(15 * MINUTE); await booksDone(); asked(); await run()
    const paths = asked().join(' '), then = orders.map((o) => paths.includes(o.linkId!))
    // The two that nobody has ever asked about, and the eighteen from the oldest on.
    expect([then.filter(Boolean).length, then.slice(0, 3), then[21], then[22]]).toEqual([20, [false, false, false], true, true])
    await run()
    expect(asked().join(' ')).toContain(orders[0].linkId!)
  }, LONG)
})

describe('money that is on its way back, or may go back', () => {
  const owed = (x: Partial<Order> = {}) => bought({ state: 'cancelled', closedAt: w.at(0), refundDue: FULL, refundBy: w.at(2 * DAY), pieceHereAt: w.at(0), ...x })
  it('that is owed is looked for every six hours, until it is all back', async () => {
    const o = await owed()
    await booksDone(); asked()
    w.clock.pass(6 * HOUR - MINUTE); await run()
    expect(askedAbout(o.paymentId!)).toBe(0)
    w.clock.pass(MINUTE); await run()
    expect(askedAbout(o.paymentId!)).toBeGreaterThan(0)
    w.rzp.refund(o.paymentId!, FULL, 'processed')
    w.clock.pass(10 * MINUTE); await run()
    expect(askedAbout(o.paymentId!)).toBe(0)
    w.clock.pass(6 * HOUR); await booksDone(); await run()
    expect(await w.row(o.id)).toMatchObject({ refunded: FULL, refundedAt: w.at(0) })
    expect(await lines(o.id, 'refunded')).toHaveLength(2)
    asked(); w.clock.pass(7 * HOUR); await booksDone(); await run()
    expect(askedAbout(o.paymentId!)).toBe(0)
  }, LONG)
  it('forty days long', async () => {
    const o = await owed({ refundBy: w.at(-40 * DAY + HOUR), moneyLookedAt: w.at(-DAY) })
    await booksDone(); asked(); await run()
    expect(askedAbout(o.paymentId!)).toBeGreaterThan(0)
    await w.write(o.id, { moneyLookedAt: w.at(-DAY) })
    w.clock.pass(2 * HOUR); await run()
    expect(askedAbout(o.paymentId!)).toBe(0)
  }, LONG)
  it('a second payment: the alarm is over once it has gone back whole', async () => {
    const o = await linked(), second = w.rzp.pay(o.linkId!, 'twice')
    w.clock.pass(15 * MINUTE); await run()
    expect(await w.trail(o.id, 'alarm')).toEqual(['alarm two-payments'])
    const row = await w.row(o.id), other = (await lines(o.id, 'two-payments'))[0].ids!.payment!
    expect([row.paymentId, other]).toContain(second.id)
    w.rzp.refund(other, FULL - 100, 'processed'); w.clock.pass(10 * MINUTE); await run()
    expect(await w.trail(o.id, 'alarm')).toEqual(['alarm two-payments'])
    w.rzp.refund(other, 100, 'processed'); w.clock.pass(10 * MINUTE); await run()
    expect(await w.trail(o.id, 'alarm')).toEqual(['alarm two-payments, ended'])
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', refundSeen: 0 })
  }, LONG)
  it('is asked about once in a run, also when an order owes some and has a second payment on top', async () => {
    const o = await linked(); w.rzp.pay(o.linkId!, 'twice'); w.clock.pass(15 * MINUTE); await run()
    await w.write(o.id, { state: 'cancelled', closedAt: w.at(0), refundDue: FULL, refundBy: w.at(2 * DAY), moneyLookedAt: w.at(-DAY) })
    await booksDone(); asked(); await run()
    const all = asked()
    expect([await w.trail(o.id, 'alarm'), all.length > 1, all.filter((r, i) => all.indexOf(r) !== i)]).toEqual([['alarm two-payments'], true, []])
  }, LONG)
  it('of an order that is not delivered yet is looked at once a day, before the last look is too old to send a piece', async () => {
    const o = await bought()
    await booksDone(); asked()
    w.clock.pass(19 * HOUR); await booksDone(); await run()
    expect(askedAbout(o.paymentId!)).toBe(0)
    w.rzp.refund(o.paymentId!, 100000, 'processed')
    w.clock.pass(HOUR); await booksDone(); await run()
    expect(await w.trail(o.id, 'alarm')).toEqual(['alarm money-back'])
    asked(); w.clock.pass(HOUR); await run()
    expect(askedAbout(o.paymentId!)).toBe(0)
    await w.write(o.id, { state: 'delivered', deliveredAt: w.at(0) }); w.clock.pass(3 * DAY); await booksDone(); await run()
    expect(askedAbout(o.paymentId!)).toBe(0)
  }, LONG)
})

describe('messages from Razorpay', () => {
  it('that were stored and then forgotten are worked on', async () => {
    const o = await linked(); w.rzp.pay(o.linkId!, 'captured')
    const posts: string[] = []
    await w.rzp.deliver(async (m) => { posts.push(m.body); return new Response('') }, 'normal')
    for (const [i, body] of posts.entries()) await store(w.deps, body, `evt_${i}`)
    await run()
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', settledBy: 'message' })
    expect(await w.trail(o.id, 'message')).toHaveLength(posts.length)
  }, LONG)
  it('about money that fitted nothing: the alarm is over as soon as the payment stands on an order', async () => {
    const piece = await w.piece(), o = await w.linked(piece), p = w.rzp.pay(o.linkId!, 'captured')
    await together(payload, (t) => t.write({ kind: 'alarm', what: 'unknown-money', key: `alarm:unknown-money:${p.id}`, ids: { payment: p.id, amount: p.amount, currency: 'INR' }, at: w.at(0) }))
    await booksDone(); await run()
    expect((await w.houseAlarms()).map((e) => e.what)).toEqual(['unknown-money'])
    await settle(w.deps, o.id, 'look'); await run()
    expect(await w.houseAlarms()).toEqual([])
  }, LONG)
})

describe('pages', () => {
  const step = (order: number, what: string): NewEvent => ({ order, kind: 'step', what, byWhom: 'Site', at: w.at(0) })
  it('of pieces whose order has changed since the last run, or whose time ran out', async () => {
    const [changed, over, still, old] = [await w.piece(), await w.piece(), await w.piece(), await w.piece()]
    const [a, b, , d] = [await w.linked(changed), await w.linked(over, { byTransfer: true }), await w.linked(still), await w.linked(old)]
    await booksDone({ pagesAt: w.at(0) })
    await w.write(b.id, { holdUntil: w.at(5 * MINUTE) }); await together(payload, (t) => t.write({ ...step(d.id, 'change'), at: w.at(-HOUR) }))
    w.clock.pass(3 * MINUTE); await together(payload, (t) => t.write(step(a.id, 'more-time')))
    w.clock.pass(7 * MINUTE); w.refreshed.length = 0
    expect((await run()).done).toMatchObject({ 'Pages made new': 2 })
    expect(w.refreshed.sort()).toEqual([changed.slug, over.slug].sort())
    w.refreshed.length = 0; w.clock.pass(2 * MINUTE); await run()
    expect(w.refreshed).toEqual([])
  }, LONG)
  it('the whole site after a sale, or when it would be more than fifty', async () => {
    const o = await linked()
    await booksDone()
    // Each run looks one minute further back than the last one came.
    await together(payload, (t) => t.write(step(o.id, 'sold'))); w.clock.pass(2 * MINUTE); w.refreshed.length = 0; await run()
    expect(w.refreshed).toEqual(['site'])
    const end = async () => { const { id } = await w.order(await w.piece(), { state: 'cancelled', holdsPiece: null }); await together(payload, (t) => t.write(step(id, 'end'))) }
    w.clock.pass(10 * MINUTE); for (let i = 0; i < 50; i++) await end()
    w.refreshed.length = 0; await run()
    expect([w.refreshed.length, w.refreshed.includes('site')]).toEqual([50, false])
    await end(); w.refreshed.length = 0; await run()
    expect(w.refreshed).toEqual(['site'])
  }, LONG)
  it('at the address that the piece has now', async () => {
    const piece = await w.piece(), o = await w.linked(piece)
    await payload.update({ collection: 'pieces', id: piece.id, data: { slug: `${piece.slug}-renamed` } })
    await together(payload, (t) => t.write(step(o.id, 'more-time'))); await booksDone(); w.refreshed.length = 0; await run()
    expect(w.refreshed).toEqual([`${piece.slug}-renamed`])
  }, LONG)
})

describe('Razorpay is silent', () => {
  it('with five open orders: mails and alarms go out all the same, and what was left is said', async () => {
    const open: Order[] = []
    for (let i = 0; i < 5; i++) open.push(await linked())
    const sold = await w.bought(await w.piece())
    await together(payload, (t) => t.write({ order: open[0].id, kind: 'mail', what: 'waiting', to: 'buyer', at: w.at(0), dueAt: w.at(0) }))
    await run(); const whole = (await kept())!.wholeAt
    w.rzp.mood = 'silent'; w.clock.pass(2 * HOUR); sink.mails.length = 0; asked()
    const { done, left } = await run()
    expect(done).toMatchObject({ 'Pieces sold and not taken': 1 })
    expect(sink.mails.map((m) => m.subject)).toEqual([`house-alarm ${sold.reference}`])
    expect(left).toEqual(['Orders waiting for payment: 5 left, because Razorpay does not answer.'])
    // One question and its repetition. Nobody asks four more times what is known by then.
    expect(asked()).toHaveLength(2)
    for (const o of open) expect(await w.row(o.id)).toMatchObject({ state: 'awaiting', holdsPiece: expect.any(String) })
    expect(await kept()).toMatchObject({ startedAt: w.at(0), finishedAt: w.at(0), left, wholeAt: whole })
  }, LONG)
  it('what comes after the silence is left too, and named', async () => {
    const [o, late] = [await linked(), await bought({ moneyLookedAt: w.at(-2 * DAY) })]
    await booksDone({ booksOn: '2026-12-25' }); w.rzp.mood = 'busy'; w.clock.pass(20 * MINUTE)
    expect((await run()).left).toEqual(['Orders waiting for payment: 1 left, because Razorpay does not answer.', 'Paid orders: 1 left, because Razorpay does not answer.', 'Daily comparison: 1 left, because Razorpay does not answer.'])
    w.rzp.mood = 'well'; w.clock.pass(10 * MINUTE)
    expect((await run()).left).toEqual([])
    expect([(await w.row(o.id)).attempt, (await w.row(late.id)).moneyLookedAt, (await kept())!.booksOn]).toEqual([null, w.at(0), '2026-12-26'])
  }, LONG)
  it('for an hour: the house hears of it once a day, and it is over with the first answer', async () => {
    const o = await linked()
    w.rzp.mood = 'silent'; w.clock.pass(20 * MINUTE); await run()
    expect([(await w.row(o.id)).attempt, await w.houseAlarms()]).toEqual(['unknown', []])
    w.clock.pass(50 * MINUTE); await run()
    expect(await w.houseAlarms()).toEqual([])
    w.clock.pass(10 * MINUTE); await run(); w.clock.pass(10 * MINUTE); await run()
    expect((await w.houseAlarms()).map((e) => e.what)).toEqual(['no-answer'])
    w.rzp.mood = 'well'; w.clock.pass(10 * MINUTE); await run()
    expect([await w.houseAlarms(), (await w.row(o.id)).state]).toEqual([[], 'expired'])
  }, LONG)
  it('and answers again: that is over with any answer, also when nobody waits any more; without a question nobody knows', async () => {
    await ring(w.deps, 'no-answer', { fact: '2026-12-26' }); await booksDone(); await run()
    expect((await w.houseAlarms()).map((e) => e.what)).toEqual(['no-answer'])
    await booksDone({ booksOn: '2026-12-25' }); await run()
    expect(await w.houseAlarms()).toEqual([])
  }, LONG)
  it('for longer than an hour: the service that looks at /health hears of it, once people can buy for real', async () => {
    // It brings the configuration along, and that must not be read before the mail server is named above.
    const { forget, health } = await import('@/lib/health')
    const real = Date.now(), before = async (minutes: number) => { w.clock.now = new Date(real - minutes * MINUTE); await run() }, says = async () => { forget(); return (await health()).orders }
    await before(70); await linked()
    w.rzp.mood = 'silent'
    for (const minutes of [50, 40, 30, 20]) await before(minutes)
    vi.stubEnv('VERCEL_ENV', 'production'); vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_live_made_up')
    try {
      // The timer has come and could not ask. Its last run without a loss is 70 minutes old.
      expect(await says()).toBe('could not finish')
    } finally { for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v) }
    expect(await says()).toBeUndefined()
    w.rzp.mood = 'well'; await before(10)
    expect((await kept())!.wholeAt).toBe(new Date(real - 10 * MINUTE).toISOString())
  }, LONG)
  it('an hour for one order and well for the others is no silence of Razorpay', async () => {
    const [odd, fine] = [await linked(), await linked()]
    await w.write(odd.id, { linkId: 'plink_nobody', holdUntil: w.at(3 * DAY), payBy: w.at(3 * DAY) }); await booksDone()
    w.clock.pass(20 * MINUTE)
    expect((await run()).left).toEqual(['Orders waiting for payment: 1 without a useful answer.'])
    expect((await w.row(fine.id)).attempt).toBeNull()
    expect(await kept()).toMatchObject({ wholeAt: w.at(0) })
  }, LONG)
  it('our key is refused: the first refusal is enough, and the alarm about it rings', async () => {
    for (let i = 0; i < 3; i++) await linked()
    await booksDone(); w.rzp.mood = 'wrong-key'; w.clock.pass(20 * MINUTE); asked()
    expect((await run()).left).toEqual(['Orders waiting for payment: 3 left, because Razorpay does not accept our key.'])
    expect([asked().length, (await w.houseAlarms()).map((e) => e.what)]).toEqual([1, ['key-refused']])
  }, LONG)
  it('it is slow: nothing new is asked when the time is nearly over, and orders that were not asked about stay as they were', async () => {
    const orders: Order[] = []
    for (let i = 0; i < 8; i++) orders.push(await linked())
    await booksDone(); w.clock.pass(20 * MINUTE)
    const slow = { ...w.deps, fetcher: (async (url, init) => { await new Promise<void>((go, no) => { const t = setTimeout(go, 500); init?.signal?.addEventListener('abort', () => { clearTimeout(t); no(new Error('aborted')) }) }); return w.rzp.fetch(url, init) }) as typeof fetch }
    const { left } = await run({ longest: 3600 }, slow)
    expect(left).toEqual([expect.stringMatching(/^Orders waiting for payment: [1-7] left, because the time was over\.$/)])
    const rows = await Promise.all(orders.map((o) => w.row(o.id)))
    expect(rows.filter((o) => o.attempt)).toEqual([])
    expect(rows.filter((o) => o.askedAt === w.at(0)).length).toBe(8 - Number(/\d/.exec(left[0])![0]))
  }, LONG)
  it('without keys nobody can be asked: that is said only when somebody waits for it', async () => {
    const none = { ...w.deps, keys: null }
    expect((await run({}, none)).left).toEqual([])
    await linked(); w.clock.pass(20 * MINUTE)
    expect((await run({}, none)).left).toEqual(['Orders waiting for payment: 1 left, because Razorpay’s keys are not set.'])
    expect(asked().filter((r) => !r.startsWith('POST'))).toEqual([])
  }, LONG)
})
