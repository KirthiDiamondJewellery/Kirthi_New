import { createHmac } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Deps, Keys, OrderEvent } from '@/lib/orders/contract'
import { dueMessages, work } from '@/lib/orders/messages'
import { newReference } from '@/lib/orders/rules'
import { settle } from '@/lib/orders/settle'
import { razorpay } from '@/lib/razorpay'
import config from '@/payload.config'
import type { Message } from '../razorpay/standIn'
import { DAY, HOUR, MINUTE, shopOpen, TRIAL, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
/** The site as it is, only with the clock and the Razorpay of the test. */
const real = vi.hoisted(() => ({ deps: null as unknown }))
vi.mock('@/lib/orders/deps', () => ({ depsNow: () => real.deps as Deps }))
const { POST } = await import('@/app/api/razorpay/webhook/route')
const { GET } = await import('@/app/(frontend)/order/return/route')

/** What Razorpay sends to the site, and what a buyer brings back from it (test 14, and what of 12, 15 and 25 comes in at these two doors). */
let payload: Payload, w: World
const logged: unknown[][] = []
beforeAll(async () => {
  payload = await getPayload({ config: await config }); w = await shopOpen(payload); real.deps = w.deps
  for (const how of ['error', 'warn', 'info'] as const) vi.spyOn(payload.logger, how).mockImplementation(((...x: unknown[]) => { logged.push(x) }) as never)
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(async () => { await w.forget(); logged.length = 0 })

const LONG = 300_000, FULL = 24610000, NOWHERE = 'It fits no order.'
const ADDRESS = 'http://localhost/api/razorpay/webhook'
const post = ({ body, headers }: Message) => POST(new Request(ADDRESS, { method: 'POST', body, headers }))
const signed = (x: object | string, headers: Record<string, string> = {}): Message => { const body = typeof x === 'string' ? x : JSON.stringify(x); return { body, headers: { 'x-razorpay-signature': createHmac('sha256', TRIAL.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex'), ...headers } } }
const event = (name: string, parts: Record<string, object>) => ({ entity: 'event', event: name, payload: Object.fromEntries(Object.entries(parts).map(([k, entity]) => [k, { entity }])) })
const deliver = async (plan: Parameters<World['rzp']['deliver']>[1] = 'normal') => { const got = (await w.rzp.deliver(post, plan)).map((r) => r.status); await w.quiet(); return got }
/** Everything that has been stored of messages, the oldest first. */
const stored = async () => (await payload.find({ collection: 'order-events', where: { kind: { equals: 'message' } }, sort: 'id', pagination: false, depth: 0 })).docs as OrderEvent[]
/** One run of what the timer does with messages. Says how many it has had, and whether Razorpay has answered to all of them. */
const timer = async () => { const due = await dueMessages(w.deps); const heard = []; for (const e of due) heard.push(await work(w.deps, e)); await w.quiet(); return heard }
const waiting = async () => w.linked(await w.piece())
/** Somebody has made a link in Razorpay's own dashboard. No order of ours knows of it. */
const byHand = async (reference = 'A ring for Meera Nair') => {
  const made = await razorpay(w.rzp.fetch, w.deps.keys as Keys).makeLink({ reference, amount: 500_000, mode: 'test', payBy: w.at(HOUR), pieceCopy: null } as never, 'https://test.invalid')
  if (!made.ok) throw new Error('No link.')
  return made.value
}

describe('the messages of one payment', () => {
  it.each(['normal', 'doubled', 'shuffled'] as const)('make the order paid once, however they come: %s', async (plan) => {
    const o = await waiting(), p = w.rzp.pay(o.linkId!, 'captured')
    const answers = await deliver(plan)
    expect([answers.length, new Set(answers)]).toEqual([plan === 'doubled' ? 8 : 4, new Set([200])])
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', settledBy: 'message', paymentId: p.id, paidAmount: FULL })
    expect(await w.trail(o.id, 'step', 'mail', 'alarm')).toEqual(['step pay', 'mail paid', 'mail house-order'])
    const messages = await stored()
    expect(messages.map((e) => e.what).sort()).toEqual(['order.paid', 'payment.authorized', 'payment.captured', 'payment_link.paid'])
    for (const e of messages) expect(e).toMatchObject({ order: o.id, doneAt: w.at(0), dueAt: null, problem: null, tries: 1 })
  }, LONG)
  it('come a day late, when the time of the order is long over: the money is not lost', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    expect(await deliver('late')).toEqual([])
    w.clock.pass(DAY)
    expect(new Set(await deliver())).toEqual(new Set([200]))
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', settledBy: 'message' })
  }, LONG)
  it('a failed attempt that is reported after the good one changes nothing', async () => {
    const o = await waiting(), said: Message[] = []
    w.rzp.pay(o.linkId!, 'failed-then-good')
    await w.rzp.deliver(async (m) => { said.push(m); return new Response() }, 'normal')
    for (const m of [...said.filter((m) => !m.body.includes('payment.failed')), ...said.filter((m) => m.body.includes('payment.failed'))]) { expect((await post(m)).status).toBe(200); await w.quiet() }
    expect((await stored()).at(-1)!.what).toBe('payment.failed')
    expect([await w.row(o.id), await w.trail(o.id, 'step', 'mail')]).toMatchObject([{ state: 'paid', attempt: null }, ['step pay', 'mail paid', 'mail house-order']])
  }, LONG)
  it('an attempt that has failed is shown, and the order goes on waiting', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'failed')
    await deliver()
    expect(await w.row(o.id)).toMatchObject({ state: 'awaiting', attempt: 'failed' })
  })
  it('a second payment for the same order: an alarm until it has gone back, which a message says as well', async () => {
    const o = await waiting(), second = w.rzp.pay(o.linkId!, 'twice')
    await deliver('shuffled')
    const row = await w.row(o.id), other = row.paymentId === second.id ? (await w.events(o.id)).find((e) => e.what === 'two-payments')!.ids!.payment as string : second.id
    expect([row.state, await w.trail(o.id, 'alarm')]).toEqual(['paid', ['alarm two-payments']])
    w.rzp.refund(other, FULL, 'pending'); await deliver()
    expect(await w.trail(o.id, 'alarm')).toEqual(['alarm two-payments'])
    w.rzp.refund(other, FULL, 'processed'); await deliver()
    expect([await w.trail(o.id, 'alarm'), (await w.row(o.id)).refunded]).toEqual([['alarm two-payments, ended'], 0])
  }, LONG)
  it('a second one that the bank has only promised: a line and no alarm', async () => {
    const o = await waiting(), slow = w.rzp.pay(o.linkId!, 'silent-bank')
    w.rzp.pay(o.linkId!, 'captured'); w.rzp.pay(o.linkId!, 'authorized', slow.id)
    await deliver()
    expect(await w.trail(o.id, 'step', 'alarm')).toEqual(['step pay', 'step second'])
  }, LONG)
  it('the end of a link ends its order', async () => {
    const o = await waiting(), rzp = razorpay(w.rzp.fetch, w.deps.keys as Keys)
    await rzp.cancelLink(o.linkId!); await deliver()
    expect(await w.row(o.id)).toMatchObject({ state: 'cancelled', holdsPiece: null })
  })
})

describe('whose order a message is about', () => {
  const PLACES: [string, (o: { linkId?: string | null; reference: string }) => Record<string, object>][] = [
    ['the number of the link', (o) => ({ payment_link: { id: o.linkId } })],
    ['our number on the link', (o) => ({ payment_link: { reference_id: o.reference } })],
    ['our number on the order', (o) => ({ order: { receipt: o.reference } })],
    ['the notes of the order', (o) => ({ order: { notes: { order: o.reference } } })],
    ['the notes of the payment', (o) => ({ payment: { notes: { order: o.reference } } })],
    // Notes are not always there. A payment on a link names it in its description.
    ['the description of the payment', (o) => ({ payment: { notes: [], description: `#${o.linkId!.slice('plink_'.length)}` } })],
  ]
  it.each(PLACES)('is found by %s alone', async (_, parts) => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    expect((await post(signed(event('order.paid', parts(o as never))))).status).toBe(200); await w.quiet()
    expect([(await stored())[0].order, (await w.row(o.id)).state]).toEqual([o.id, 'paid'])
  })
  it('is found by a payment that we know, also by a second one', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'twice'); await deliver()
    const { paymentId } = await w.row(o.id), second = (await w.events(o.id)).find((e) => e.what === 'two-payments')!.ids!.payment
    for (const id of [paymentId, second]) expect((await post(signed(event('refund.created', { refund: { payment_id: id } })))).status).toBe(200)
    await w.quiet()
    expect((await stored()).slice(-2).map((e) => [e.what, e.order])).toEqual([['refund.created', o.id], ['refund.created', o.id]])
  }, LONG)
  it('is not guessed from the bare number of an order, which is Razorpay’s own', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    await post(signed(event('order.paid', { order: { id: 'HKEjGA0s8D' } }))); await w.quiet()
    expect(await stored()).toMatchObject([{ order: null, problem: NOWHERE }])
    expect((await w.row(o.id)).state).toBe('awaiting')
  })
})

describe('a message that fits no order', () => {
  it('is stored and looked for once more a day later; money that has come in rings at once, and once', async () => {
    const { id } = await byHand(), p = w.rzp.pay(id, 'captured')
    expect(new Set(await deliver())).toEqual(new Set([200]))
    expect((await w.houseAlarms()).map((e) => [e.what, e.ids])).toEqual([['unknown-money', { payment: p.id, amount: 500_000, currency: 'INR' }]])
    for (const e of await stored()) expect(e).toMatchObject({ order: null, problem: NOWHERE, doneAt: w.at(0), dueAt: w.at(DAY), tries: 1 })
    w.clock.pass(DAY - MINUTE)
    expect(await timer()).toEqual([])
    w.clock.pass(MINUTE)
    expect((await timer()).length).toBe(4)
    for (const e of await stored()) expect(e).toMatchObject({ problem: NOWHERE, dueAt: null, tries: 2 })
    w.clock.pass(30 * DAY)
    expect([await timer(), (await w.houseAlarms()).length]).toEqual([[], 1])
  }, LONG)
  it('of an order that is there a day later: it is settled, and nobody has to do anything any more', async () => {
    const reference = newReference(), { id } = await byHand(reference)
    w.rzp.pay(id, 'captured'); await deliver()
    expect((await w.houseAlarms()).map((e) => e.what)).toEqual(['unknown-money'])
    // A backup was put back, and the order came into it by hand.
    const o = await w.order(await w.piece({ price: 5000 }), { reference, amount: 500_000 })
    w.clock.pass(DAY); await timer()
    expect([(await w.row(o.id)).state, await w.houseAlarms(), new Set((await stored()).map((e) => e.order))]).toEqual(['paid', [], new Set([o.id])])
  }, LONG)
  it('what is only promised, or has failed, is not money', async () => {
    const { id } = await byHand()
    w.rzp.pay(id, 'failed'); w.rzp.pay(id, 'authorized'); await deliver()
    expect([(await stored()).map((e) => e.problem), await w.houseAlarms()]).toEqual([[NOWHERE, NOWHERE], []])
  })
  it('a payment for a piece that was sold in the boutique is known', async () => {
    const { id } = await byHand(), p = w.rzp.pay(id, 'captured'), piece = await w.piece({ price: 5000 })
    const o = await w.order(piece, { state: 'sold', paymentId: p.id, paidAmount: p.amount })
    await deliver()
    expect([await w.houseAlarms(), new Set((await stored()).map((e) => [e.order, e.problem].join()))]).toEqual([[], new Set([`${o.id},`])])
  })
  it('a dispute rings at once, also while Razorpay is silent', async () => {
    const { id } = await byHand(), p = w.rzp.pay(id, 'captured')
    await w.rzp.deliver(async () => new Response(), 'normal')
    w.rzp.dispute(p.id, { status: 'open', phase: 'fraud' }); w.rzp.mood = 'silent'
    await deliver()
    expect((await w.houseAlarms()).map((e) => [e.what, e.ids?.phase, e.ids?.amount])).toEqual([['dispute', 'fraud', 500_000]])
  })
})

describe('refunds and disputes', () => {
  const paid = async () => { const o = await waiting(), p = w.rzp.pay(o.linkId!, 'captured'); await deliver(); return { o, p } }
  it('a refund in two parts, and one that does not go through', async () => {
    const { o, p } = await paid()
    w.rzp.refund(p.id, 100_000, 'processed'); await deliver('doubled')
    expect(await w.row(o.id)).toMatchObject({ refunded: 100_000, refundSeen: 100_000 })
    w.rzp.refund(p.id, 200_000, 'pending'); await deliver()
    expect(await w.row(o.id)).toMatchObject({ refunded: 100_000, refundSeen: 300_000 })
    w.rzp.refund(p.id, 200_000, 'failed'); await deliver('shuffled')
    expect(await w.row(o.id)).toMatchObject({ refunded: 100_000, refundSeen: 100_000 })
    expect((await w.events(o.id)).filter((e) => e.kind === 'alarm').map((e) => [e.what, e.ids?.amount])).toEqual([['money-back', 100_000], ['money-back', 300_000], ['refund-failed', 200_000]])
    expect(await w.trail(o.id, 'mail')).toContain('mail refunded')
  }, LONG)
  it('a refund is the first that we hear of an order: what was paid is written down first', async () => {
    const o = await waiting(), p = w.rzp.pay(o.linkId!, 'captured')
    await deliver('missing')
    w.rzp.refund(p.id, FULL, 'processed'); await deliver()
    expect((await w.row(o.id)).paymentId).toBe(p.id)
    expect((await w.row(o.id)).refunded).toBe(FULL)
  }, LONG)
  it('a dispute from its beginning to its end, in whatever order the messages come', async () => {
    const { o, p } = await paid()
    w.rzp.dispute(p.id, { status: 'open', respondBy: Math.floor(w.clock.now.getTime() / 1000) + 3 * 86_400 }); await deliver()
    expect([await w.row(o.id), await w.trail(o.id, 'alarm')]).toMatchObject([{ dispute: 'open', disputeBy: w.at(3 * DAY) }, ['alarm dispute']])
    w.rzp.dispute(p.id, { status: 'under_review' }); w.rzp.dispute(p.id, { status: 'won' }); await deliver('shuffled')
    expect([(await w.row(o.id)).dispute, await w.trail(o.id, 'alarm')]).toEqual(['over', ['alarm dispute, ended']])
  }, LONG)
  it('while Razorpay is silent an open dispute is believed, because a piece must not leave; a later message does not open it again', async () => {
    const { o, p } = await paid()
    w.rzp.dispute(p.id, { status: 'open' }); w.rzp.mood = 'silent'; await deliver()
    expect([(await w.row(o.id)).dispute, (await stored()).at(-1)]).toMatchObject(['open', { doneAt: null, dueAt: w.at(10 * MINUTE), problem: 'Razorpay has not answered.' }])
    w.rzp.mood = 'well'; w.rzp.dispute(p.id, { status: 'won' }); await deliver()
    expect((await w.row(o.id)).dispute).toBe('over')
    // The first message is still due. It is asked about again, and Razorpay does not answer.
    w.rzp.mood = 'silent'; w.clock.pass(10 * MINUTE); expect(await timer()).toEqual([false])
    expect((await w.row(o.id)).dispute).toBe('over')
  }, LONG)
})

describe('what is refused at the door', () => {
  it('what Razorpay has not signed: nothing of it is stored, and the house hears of it once a day', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    expect(await deliver('forged')).toEqual([400, 400, 400, 400])
    expect([await stored(), (await w.houseAlarms()).map((e) => e.what), (await w.row(o.id)).state]).toEqual([[], ['signature'], 'awaiting'])
    w.clock.pass(DAY); await deliver('forged')
    expect((await w.houseAlarms()).map((e) => e.what)).toEqual(['signature', 'signature'])
    expect(new Set(await deliver())).toEqual(new Set([200]))
    expect((await w.row(o.id)).state).toBe('paid')
  }, LONG)
  it('a signature that is missing, or belongs to other words', async () => {
    const m = signed(event('order.paid', {}))
    for (const wrong of [{ ...m, headers: {} }, { ...m, body: `${m.body} ` }, { ...m, headers: { 'x-razorpay-signature': `${m.headers['x-razorpay-signature']}0` } }]) expect((await post(wrong)).status).toBe(400)
    await w.quiet(); expect(await stored()).toEqual([])
  })
  it('also while the database is gone', async () => {
    const down = vi.spyOn(payload, 'count').mockRejectedValue(new Error('connect ECONNREFUSED'))
    expect((await post({ body: '{}', headers: {} })).status).toBe(400)
    await expect(w.quiet()).rejects.toThrow() // `later` of the site catches it
    down.mockRestore()
  })
  it('without the keys it is not set up, and nothing is read', async () => {
    vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', '')
    try { expect((await post(signed(event('order.paid', {})))).status).toBe(503) } finally { vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', TRIAL.RAZORPAY_WEBHOOK_SECRET) }
    expect([await stored(), await w.houseAlarms()]).toEqual([[], []])
  })
  it('what is too long, whether it says so or not', async () => {
    const m = signed(`{"event":"order.paid","x":"${'x'.repeat(200_000)}"}`)
    expect((await post(m)).status).toBe(413)
    expect((await post(signed(event('order.paid', {}), { 'content-length': '200001' }))).status).toBe(413)
    expect((await post(signed(`{"event":"order.paid","x":"${'x'.repeat(150_000)}"}`))).status).toBe(200)
    await w.quiet(); expect((await stored()).length).toBe(1)
  })
})

describe('what is stored', () => {
  it('ids, amounts and states, and nothing that belongs to a person; the log stays empty too', async () => {
    const o = await waiting(), p = w.rzp.pay(o.linkId!, 'captured'); w.rzp.refund(p.id, 500, 'processed'); w.rzp.dispute(p.id, { status: 'open' })
    const sent: string[] = []
    await w.rzp.deliver(async (m) => { sent.push(m.body); return post(m) }, 'normal'); await w.quiet()
    expect(sent.join()).toMatch(/buyer@pages\.invalid.*\+919000000000/s)
    const messages = await stored()
    expect(messages.length).toBe(sent.length)
    expect(JSON.stringify([messages, logged])).not.toMatch(/buyer@|90000|upi/)
  }, LONG)
  it('a message once, by its number, or by what it says when it has none', async () => {
    const m = signed(event('invoice.paid', {}), { 'x-razorpay-event-id': 'EvtOne' }), bare = signed(event('invoice.paid', {})), other = signed(event('invoice.paid', { payment: { id: 'pay_1' } }))
    for (const x of [m, m, bare, bare, other]) expect((await post(x)).status).toBe(200)
    await w.quiet()
    expect((await stored()).map((e) => [e.what, e.key!.replace(/[0-9a-f]{64}/, 'hash')])).toEqual([['invoice.paid', 'msg:EvtOne'], ['invoice.paid', 'msg:hash'], ['invoice.paid', 'msg:hash']])
  })
  it('one that has nothing to do with an order is closed at once, and so is one that cannot be read', async () => {
    for (const x of [event('payment.downtime.started', {}), event('settlement.processed', {}), 'Good morning']) expect((await post(signed(x))).status).toBe(200)
    await w.quiet()
    expect((await stored()).map((e) => [e.what, Boolean(e.doneAt), e.dueAt, e.problem])).toEqual([['payment.downtime.started', true, null, null], ['settlement.processed', true, null, null], ['unreadable', true, null, null]])
  })
  it('one that cannot be stored is refused, so that Razorpay sends it again', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    const down = vi.spyOn(payload, 'count').mockRejectedValue(Object.assign(new Error('Failed query: insert … params: buyer@pages.invalid'), { cause: { code: '53100' } }))
    expect(new Set(await deliver())).toEqual(new Set([500]))
    down.mockRestore()
    expect([(await stored()).length, JSON.stringify(logged)]).toEqual([0, expect.not.stringContaining('buyer@')])
    expect(new Set(await deliver())).toEqual(new Set([200]))
    expect((await w.row(o.id)).state).toBe('paid')
  }, LONG)
})

describe('a message that has been answered and not worked on', () => {
  it('Razorpay is silent just then: it is asked again later and later, and the order says that nobody knows', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured'); w.rzp.mood = 'silent'
    let first = true // One of the four is enough here.
    await w.rzp.deliver(async (m) => { if (!first) return new Response(); first = false; return post(m) }, 'normal'); await w.quiet()
    expect(await w.row(o.id)).toMatchObject({ state: 'awaiting', attempt: 'unknown' })
    const waits: number[] = []
    for (;;) {
      const [e] = await stored()
      expect(e).toMatchObject({ doneAt: null, problem: 'Razorpay has not answered.', order: o.id })
      if (!e.dueAt || waits.length === 3) break
      waits.push((Date.parse(e.dueAt) - w.clock.now.getTime()) / MINUTE)
      w.clock.pass(Date.parse(e.dueAt) - w.clock.now.getTime() - 1000); expect(await timer()).toEqual([])
      w.clock.pass(1000); expect(await timer()).toEqual([false])
    }
    expect(waits).toEqual([10, 30, 120])
    w.rzp.mood = 'well'; w.clock.pass(6 * HOUR)
    expect(await timer()).toEqual([true])
    expect([(await w.row(o.id)).state, (await stored())[0]]).toMatchObject(['paid', { problem: null, dueAt: null, doneAt: w.at(0) }])
  }, LONG)
  it('the server has stopped just after the answer: the timer does it, and two timers at once do it once', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    const { later } = w.deps; w.deps.later = () => {}
    await w.rzp.deliver(post, 'normal'); w.deps.later = later
    expect([(await w.row(o.id)).state, (await stored()).filter((e) => !e.doneAt).length]).toEqual(['awaiting', 4])
    await Promise.all([timer(), timer(), timer()])
    expect(await w.trail(o.id, 'step', 'mail')).toEqual(['step pay', 'mail paid', 'mail house-order'])
    for (const e of await stored()) expect(e).toMatchObject({ tries: 1, doneAt: w.at(0) })
  }, LONG)
  it('two who have the same message in their hands: only one of them asks Razorpay', async () => {
    const asked = async (hands: number) => {
      const o = await waiting(), { later } = w.deps
      w.rzp.pay(o.linkId!, 'captured'); w.deps.later = () => {}
      await w.rzp.deliver(post, 'normal'); w.deps.later = later
      const [e] = await dueMessages(w.deps), before = w.rzp.seen.length
      await Promise.all(Array.from({ length: hands }, () => work(w.deps, e)))
      const n = w.rzp.seen.length - before
      await w.forget()
      return n
    }
    const one = await asked(1)
    expect([one > 0, await asked(2)]).toEqual([true, one])
  })
})

describe('the way back', () => {
  const back = (address: string) => GET(new Request(address.replace(/^https?:\/\/[^/]+/, 'http://localhost')))
  const to = (r: Response) => [r.status, r.headers.get('location'), r.headers.get('cache-control')]
  const UNKNOWN = [303, '/order/unknown', 'no-store']
  it('leads to the order, which is paid by then, and the signature does not stay in the address', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    const there = w.rzp.returnAddress(o.linkId!)
    expect(there).toMatch(/\/order\/return\?/)
    expect(to(await back(there))).toEqual([303, `/order/${o.token}`, 'no-store'])
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', settledBy: 'return' })
    expect(to(await back(there))).toEqual([303, `/order/${o.token}`, 'no-store'])
    expect(await w.trail(o.id, 'step', 'mail')).toEqual(['step pay', 'mail paid', 'mail house-order'])
  })
  it('a message, the way back and the timer at the same moment: one payment, one number, one mail', async () => {
    for (let round = 0; round < 10; round++) {
      const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
      const [r] = await Promise.all([back(w.rzp.returnAddress(o.linkId!)), w.rzp.deliver(post, 'doubled'), settle(w.deps, o.id, 'timer')]); await w.quiet()
      expect(to(r)[1]).toBe(`/order/${o.token}`)
      expect([(await w.row(o.id)).state, await w.trail(o.id, 'step', 'mail', 'alarm')]).toEqual(['paid', ['step pay', 'mail paid', 'mail house-order']])
    }
  }, LONG)
  it('Razorpay is silent: it leads to the order all the same, and there nobody is asked to pay again', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    const there = w.rzp.returnAddress(o.linkId!); w.rzp.mood = 'silent'
    expect(to(await back(there))).toEqual([303, `/order/${o.token}`, 'no-store'])
    expect(await w.row(o.id)).toMatchObject({ state: 'awaiting', attempt: 'unknown' })
  })
  it('with one sign changed, with nothing at all, or for an order that is not ours, it leads to no order', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    const there = w.rzp.returnAddress(o.linkId!), { id } = await byHand(); w.rzp.pay(id, 'captured')
    for (const wrong of [there.replace(/.$/, (c) => (c === '0' ? '1' : '0')), there.split('?')[0], there.replace(/payment_id=pay_./, 'payment_id=pay_!'), w.rzp.returnAddress(id)]) expect(to(await back(wrong)), wrong).toEqual(UNKNOWN)
    expect((await w.row(o.id)).state).toBe('awaiting')
    vi.stubEnv('RAZORPAY_KEY_SECRET', '')
    try { expect(to(await back(there))).toEqual(UNKNOWN) } finally { vi.stubEnv('RAZORPAY_KEY_SECRET', TRIAL.RAZORPAY_KEY_SECRET) }
  })
  it('the database is gone: it says so without it, gives the numbers, and the same address works a moment later', async () => {
    const o = await waiting(); w.rzp.pay(o.linkId!, 'captured')
    const there = w.rzp.returnAddress(o.linkId!), down = vi.spyOn(payload, 'find').mockRejectedValue(new Error('connect ECONNREFUSED'))
    vi.stubEnv('HOUSE_NUMBERS', JSON.stringify([{ place: 'Kochi', phone: '+91 98000 00001' }, { place: 'Calicut', phone: '+91 98000 00002' }]))
    const r = await back(there), page = await r.text()
    down.mockRestore()
    expect([r.status, r.headers.get('content-type'), r.headers.get('cache-control')]).toEqual([503, 'text/html; charset=utf-8', 'no-store'])
    expect(page).toContain('We cannot open your order just now.')
    expect(page.replace(/<style>.*<\/style>/s, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ')).toContain('The fault is ours. If you have paid, the payment reaches us all the same. Please do not pay a second time. Please try again in a moment, or call us: Kochi +91 98000 00001 , Calicut +91 98000 00002 . Try again')
    // Nothing of the address stands in the page: it could be anything.
    expect(page).not.toMatch(/plink_|pay_|razorpay/)
    expect(page).toContain('href="tel:+919800000001"')
    expect(to(await back(there))).toEqual([303, `/order/${o.token}`, 'no-store'])
    expect((await w.row(o.id)).state).toBe('paid')
  })
})
