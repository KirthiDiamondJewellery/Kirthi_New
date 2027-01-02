import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { books } from '@/lib/orders/books'
import { claim } from '@/lib/orders/claim'
import type { Actor, Kept, Order } from '@/lib/orders/contract'
import { step } from '@/lib/orders/steps'
import { tidy } from '@/lib/orders/tidy'
import { KV } from '@/lib/selling'
import config from '@/payload.config'
import { DAY, HOUR, shopOpen, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** Razorpay's lists beside ours (test 23): what no message has told is found, put right or rung. Nothing here ever posts a message. */
let payload: Payload, w: World, MEERA: Actor
beforeAll(async () => {
  payload = await getPayload({ config: await config }); w = await shopOpen(payload)
  const { id } = await payload.create({ collection: 'users', data: { email: 'meera@books.invalid', password: 'a-long-phrase-of-tests-1', name: 'Meera' } as never })
  MEERA = { kind: 'staff', id: id as number, name: 'Meera', role: 'editor' }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

const LONG = 300_000, FULL = 24610000, SUM = '₹2,46,100'
const compare = async (days = 7) => { const said = await books(w.deps, days); await w.quiet(); return said }
const linked = async (x: Partial<Order> = {}) => w.linked(await w.piece(), x)
const alarms = async () => (await payload.find({ collection: 'order-events', where: { kind: { equals: 'alarm' } }, sort: 'id', pagination: false, depth: 0 })).docs.map((e) => `${e.what}${e.order ? '' : ' of nobody'}${e.doneAt ? ', ended' : ''}`)

describe('payments', () => {
  it('that stand where they belong are known: on an order, on a sale in the boutique, in an alarm', async () => {
    const [, sold, piece] = [await w.bought(await w.piece()), await linked(), await w.piece()]
    // A link that somebody has made by hand: the site knows its payment from the boutique only.
    const byHand = w.rzp.pay(sold.linkId!, 'captured')
    await payload.db.deleteOne({ collection: 'orders', where: { id: { equals: sold.id } } } as never)
    expect(await claim(w.deps, piece.id, 'sold', { note: 'Paid by link.', payment: byHand.id }, MEERA)).toMatchObject({ ok: true })
    // One that failed, and one of which the bank says nothing, are no money.
    const open = await linked(); w.rzp.pay(open.linkId!, 'failed'); w.rzp.pay(open.linkId!, 'silent-bank')
    expect(await compare()).toEqual({ seen: 2, odd: [] })
    expect([await alarms(), (await w.row(open.id)).state]).toEqual([[], 'awaiting'])
  }, LONG)
  it('of which no message came make their orders paid', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
    expect(await compare()).toEqual({ seen: 1, odd: [`${SUM} (${p.id}) was not known here. It belongs to order TEST2627-0001, and that is put right now.`] })
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', paymentId: p.id, settledBy: 'timer' })
    expect(await compare()).toEqual({ seen: 1, odd: [] })
  }, LONG)
  it('find their order also when a restored backup has forgotten its link', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
    await w.write(o.id, { linkId: null, linkUrl: null, rzpOrderId: null })
    expect((await compare()).odd).toHaveLength(1)
    expect(await w.row(o.id)).toMatchObject({ state: 'paid', paymentId: p.id, linkId: o.linkId })
  }, LONG)
  it('that fit nothing ring, and once', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
    await payload.db.deleteOne({ collection: 'orders', where: { id: { equals: o.id } } } as never)
    expect(await compare()).toEqual({ seen: 1, odd: [`${SUM} (${p.id}) fits no order.`] })
    expect((await w.houseAlarms()).map((e) => [e.what, e.ids])).toEqual([['unknown-money', { payment: p.id, amount: FULL, currency: 'INR' }]])
    expect(await compare()).toEqual({ seen: 1, odd: [] })
    // Somebody has looked into it and pressed "Done". It is not rung again.
    await payload.db.updateOne({ collection: 'order-events', where: { what: { equals: 'unknown-money' } }, data: { doneAt: w.at(0) }, options: { atomic: true } } as never)
    expect([await compare(), await alarms()]).toEqual([{ seen: 1, odd: [] }, ['unknown-money of nobody, ended']])
  }, LONG)
  it('a second one rings, and does not disturb the order', async () => {
    const o = await w.bought(await w.piece()), other = await linked(), second = w.rzp.pay(other.linkId!, 'twice')
    // The first look at the order finds both of them.
    expect((await compare()).odd).toHaveLength(1)
    const row = await w.row(other.id)
    expect([row.state, [row.paymentId, (await w.events(other.id)).find((e) => e.what === 'two-payments')?.ids?.payment].includes(second.id), await alarms(), (await w.row(o.id)).state]).toEqual(['paid', true, ['two-payments'], 'paid'])
    expect(await compare()).toEqual({ seen: 3, odd: [] })
  }, LONG)
  it('a second one that somebody has sent back before the site had heard of it is noted on its order and rings nowhere, as long as the money really goes back', async () => {
    const mails = async () => (await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'mail' } }, { what: { equals: 'house-alarm' } }] }, pagination: false, depth: 0 })).docs.map((e) => e.ids?.alarm)
    for (const [how, open] of [['processed', []], ['pending', ['two-payments']]] as const) {
      await w.forget()
      const o = await linked(), p = w.rzp.pay(o.linkId!, 'twice'); w.rzp.refund(p.id, FULL, how)
      // The first look at the order finds both of them.
      expect((await compare()).odd).toHaveLength(1)
      expect([(await w.row(o.id)).state, await w.houseAlarms(), await mails(), (await w.events(o.id)).filter((e) => e.kind === 'alarm' && !e.doneAt).map((e) => e.what)]).toEqual(['paid', [], [], open])
      expect((await w.events(o.id)).find((e) => e.what === 'two-payments')?.ids).toEqual({ payment: p.id, amount: FULL, currency: 'INR', started: FULL })
      expect(await compare()).toEqual({ seen: 2, odd: [] })
      if (how === 'processed') continue
      // It does not go through. The money is still here, and now the house hears of it.
      w.rzp.refund(p.id, FULL, 'failed'); w.clock.pass(HOUR); await tidy(w.deps); await w.quiet()
      expect([await alarms(), await mails()]).toEqual([['two-payments', 'refund-failed'], ['refund-failed']])
      expect((await w.events(o.id)).find((e) => e.what === 'two-payments')?.ids).toMatchObject({ started: 0 })
    }
  }, LONG)
  it('of an attempt that failed, and that a bank has taken after all when the buyer was to pay by transfer: before his transfer it pays the order, after it he has paid twice', async () => {
    const agreed = async () => { const o = await linked(), p = w.rzp.pay(o.linkId!, 'failed'); expect(await step(w.deps, o.id, 'by-transfer', {}, MEERA)).toMatchObject({ ok: true }); return { o, p } }
    const before = await agreed(), after = await agreed()
    expect(await step(w.deps, after.o.id, 'paid-by-transfer', { bankRef: 'UTR 0077', seen: 'on' }, MEERA)).toMatchObject({ ok: true })
    for (const { o, p } of [before, after]) w.rzp.pay(o.linkId!, 'captured', p.id)
    // The timer asks Razorpay about neither of them: nothing is expected there any more.
    await tidy(w.deps); await w.quiet()
    expect(await w.row(before.o.id)).toMatchObject({ state: 'paid', paymentId: before.p.id, byTransfer: false })
    expect(await w.row(after.o.id)).toMatchObject({ state: 'paid', paymentId: 'bank:UTR0077', byTransfer: true })
    expect((await w.events(after.o.id)).filter((e) => e.kind === 'alarm').map((e) => [e.what, e.ids?.payment, e.doneAt])).toEqual([['two-payments', after.p.id, null]])
    expect(await compare()).toEqual({ seen: 2, odd: [] })
  }, LONG)
  it('the button goes back as far as it is told', async () => {
    const o = await linked(); w.rzp.pay(o.linkId!, 'captured')
    w.clock.pass(10 * DAY)
    expect(await compare()).toEqual({ seen: 0, odd: [] })
    expect((await compare(60)).seen).toBe(1)
    expect((await w.row(o.id)).state).toBe('paid')
  }, LONG)
})

describe('refunds', () => {
  it('that nobody has announced are written down, and ring when nobody has cancelled the order', async () => {
    const o = await w.bought(await w.piece()); w.rzp.refund(o.paymentId!, 100000, 'processed')
    expect(await compare()).toEqual({ seen: 1, odd: [`₹1,000 of ${SUM} (${o.paymentId}) has gone back, and that was not known here. See order ${o.number}.`] })
    expect(await w.row(o.id)).toMatchObject({ refundSeen: 100000, refunded: 100000 })
    expect([await alarms(), await compare()]).toEqual([['money-back'], { seen: 1, odd: [] }])
  }, LONG)
  it('are not hidden by what a bank has taken back before', async () => {
    const o = await w.bought(await w.piece()); w.rzp.dispute(o.paymentId!, { status: 'lost', deducted: 50000 })
    await compare()
    expect(await w.row(o.id)).toMatchObject({ dispute: 'lost', refundSeen: 50000, refunded: 50000 })
    w.rzp.refund(o.paymentId!, 40000, 'processed')
    expect((await compare()).odd).toHaveLength(1)
    expect(await w.row(o.id)).toMatchObject({ refundSeen: 90000, refunded: 90000 })
    expect((await compare()).odd).toEqual([])
  }, LONG)
})

describe('disputes', () => {
  const open = { status: 'open', respondBy: 1798800000 }
  it('of which no message came ring, and stop the piece', async () => {
    const o = await w.bought(await w.piece()); w.rzp.dispute(o.paymentId!, open)
    expect((await compare()).odd).toEqual([expect.stringMatching(new RegExp(`^The dispute disp_\\w+ about ${o.paymentId} is open, and that was not known here\\.$`))])
    expect(await w.row(o.id)).toMatchObject({ dispute: 'open', disputeBy: new Date(1798800000_000).toISOString() })
    expect([await alarms(), await compare()]).toEqual([['dispute'], { seen: 1, odd: [] }])
    w.rzp.dispute(o.paymentId!, { status: 'under_review' })
    expect((await compare()).odd).toEqual([expect.stringContaining('is under review')])
  }, LONG)
  it('that have ended in these days are over here too, however long ago they began', async () => {
    const o = await w.bought(await w.piece()); w.rzp.dispute(o.paymentId!, open); await compare()
    w.clock.pass(20 * DAY); w.rzp.dispute(o.paymentId!, { status: 'won' })
    expect(await compare()).toEqual({ seen: 0, odd: [expect.stringContaining('is won')] })
    expect([(await w.row(o.id)).dispute, await alarms()]).toEqual(['over', ['dispute, ended']])
  }, LONG)
  it('about a payment that fits no order ring too, and find the order once it is there', async () => {
    const o = await w.bought(await w.piece()); w.rzp.dispute(o.paymentId!, open)
    await payload.db.updateOne({ collection: 'orders', id: o.id, data: { paymentId: 'pay_SomethingElse00', reference: 'ZZZZZZZZZZ', rzpOrderId: null } } as never)
    await compare()
    expect(await alarms()).toEqual(['unknown-money of nobody', 'dispute of nobody'])
    await w.write(o.id, { paymentId: o.paymentId, reference: o.reference, rzpOrderId: o.rzpOrderId })
    expect((await compare()).odd).toHaveLength(1)
    expect([(await w.row(o.id)).dispute, await alarms()]).toEqual(['open', ['unknown-money of nobody', 'dispute']])
  }, LONG)
})

describe('nobody answers', () => {
  it('is said, and nothing is changed', async () => {
    const o = await linked(); w.rzp.pay(o.linkId!, 'captured')
    for (const mood of ['silent', 'busy', 'html-200', 'wrong-key'] as const) {
      w.rzp.mood = mood
      expect(await compare(), mood).toEqual({ seen: 0, odd: ['Razorpay has not answered, so nothing was compared. Please try again later.'] })
    }
    expect(await books({ ...w.deps, keys: null }, 7)).toEqual({ seen: 0, odd: ['Razorpay’s keys are not set, so nothing was compared.'] })
    expect((await w.row(o.id)).state).toBe('awaiting')
  }, LONG)
  it('once the lists are there: a payment about whose order nothing more is heard is no unknown money', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured'), real = w.deps.fetcher
    const deps = { ...w.deps, fetcher: (async (url, init) => { const got = await real(url, init); if (String(url).includes('/disputes?')) w.rzp.mood = 'silent'; return got }) as typeof fetch }
    expect((await tidy(deps)).left).toEqual(['Daily comparison: 1 left, because Razorpay does not answer.'])
    expect([(await payload.kv.get<Kept['tidy']>(KV.tidy))?.booksOn, (await w.row(o.id)).state, await alarms()]).toEqual([undefined, 'awaiting', []])
    w.rzp.mood = 'well'
    expect((await books(deps, 7)).odd).toEqual([`${SUM} (${p.id}) was not known here. It belongs to order ${o.reference}, but Razorpay has not told more about it yet.`])
    w.rzp.mood = 'well'; await tidy(w.deps); await w.quiet()
    expect([(await w.row(o.id)).paymentId, await alarms()]).toEqual([p.id, []])
  }, LONG)
  it('in the middle of it: the timer comes back to it', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured'), kept = async () => (await payload.kv.get<Kept['tidy']>(KV.tidy))?.booksOn
    // The list still comes, and after it nothing.
    const real = w.deps.fetcher, deps = { ...w.deps, fetcher: (async (url, init) => { if (String(url).includes('/disputes?')) w.rzp.mood = 'silent'; return real(url, init) }) as typeof fetch }
    w.rzp.mood = 'well'
    expect((await tidy(deps)).left).toEqual(['Daily comparison: 1 left, because Razorpay does not answer.'])
    expect([await kept(), (await w.row(o.id)).state]).toEqual([undefined, 'awaiting'])
    w.rzp.mood = 'well'; await tidy(w.deps); await w.quiet()
    expect([await kept(), (await w.row(o.id)).paymentId]).toEqual(['2026-12-26', p.id])
  }, LONG)
})

it('the timer compares once a day: with the first run after midnight in India', async () => {
  const asked = () => w.rzp.seen.splice(0).filter((r) => r.path.startsWith('/v1/disputes?')).length, run = async (iso: string) => { w.clock.set(iso); await tidy(w.deps); await w.quiet(); return asked() }
  expect([await run('2026-12-26T12:00:00+05:30'), await run('2026-12-26T23:50:00+05:30'), await run('2026-12-27T00:00:00+05:30'), await run('2026-12-27T00:10:00+05:30')]).toEqual([1, 0, 1, 0])
  w.clock.pass(HOUR)
}, LONG)
