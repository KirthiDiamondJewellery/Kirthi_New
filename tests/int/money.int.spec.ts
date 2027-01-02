import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Deps, Dispute, NewEvent, Order } from '@/lib/orders/contract'
import { disputed, lookAtMoney, moneyIsHere, readRefunds } from '@/lib/orders/money'
import { lockKey, together } from '@/lib/orders/rules'
import config from '@/payload.config'
import type { Mood } from '../razorpay/standIn'
import { DAY, HOUR, MINUTE, shopOpen, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** Whether the money of an order is still here (11.4, test 22). What the steps make of the answer stands in steps.int.spec.ts; here is what the answer is, and what is written down. */
let payload: Payload, w: World
beforeAll(async () => { payload = await getPayload({ config: await config }); w = await shopOpen(payload) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

const LONG = 300_000, FULL = 24610000
const bought = async (since: Partial<Order> = {}, x: Partial<Order> = {}) => w.bought(await w.piece(), x, since)
const cancelled = (): Partial<Order> => ({ state: 'cancelled', closedAt: w.at(0), refundDue: FULL, refundBy: w.at(5 * DAY) })
const here = async (o: Pick<Order, 'id'>, deps: Deps = w.deps) => moneyIsHere(deps, await w.row(o.id))
const look = async (o: Order) => { const row = await readRefunds(w.deps, o); await w.quiet(); return row }
const write = (e: NewEvent) => together(payload, (t) => t.write({ at: w.at(0), ...e }))
/** The lines of one kind with what they say, the oldest first. */
const amounts = async (o: Pick<Order, 'id'>, what: string) => (await w.events(o.id)).filter((e) => e.what === what).map((e) => `${e.kind}${e.kind === 'alarm' && e.doneAt ? ', ended' : ''} ${e.ids?.amount}`)
/** Razorpay with one answer that is different, or does not come at all. */
const but = (path: RegExp, other: ((body: Record<string, unknown>) => unknown) | null): Deps => ({ ...w.deps, fetcher: (async (url, init) => {
  if (!path.test(String(url))) return w.rzp.fetch(url, init)
  if (!other) throw new TypeError('fetch failed')
  return Response.json(other(await (await w.rzp.fetch(url, init)).json()))
}) as typeof fetch })

describe('before a piece leaves the house', () => {
  it('Razorpay says that the money was collected and nothing has gone back: only that is a yes, and it is written down', async () => {
    const o = await bought({ moneyLookedAt: null })
    w.rzp.seen.length = 0
    expect(await here(o)).toBe(true)
    expect([w.rzp.seen.map((r) => r.path.replace(/\?.*/, '')), (await w.row(o.id)).moneyLookedAt]).toEqual([[`/v1/payments/${o.paymentId}`, `/v1/payments/${o.paymentId}/refunds`], w.at(0)])
    // Begun is gone. One that did not go through is still here.
    w.rzp.refund(o.paymentId!, 100, 'pending'); expect(await here(o)).toBe('money-gone')
    w.rzp.refund(o.paymentId!, 100, 'failed'); expect(await here(o)).toBe(true)
    w.rzp.refund(o.paymentId!, FULL, 'processed'); expect(await here(o)).toBe('money-gone')
  }, LONG)
  it('a part that staff know of may be gone, and not one paisa more', async () => {
    const o = await bought({ refundOk: 100_000 })
    w.rzp.refund(o.paymentId!, 100_000, 'processed'); expect(await here(o)).toBe(true)
    expect(await w.trail(o.id, 'alarm')).toEqual([])
    w.rzp.refund(o.paymentId!, 1, 'pending'); expect(await here(o)).toBe('money-gone')
    expect(await amounts(o, 'money-back')).toEqual(['alarm 1'])
  }, LONG)
  it('the payment says more than the list of its refunds, or something else than "collected": that is no yes', async () => {
    const o = await bought(), one = new RegExp(`/payments/${o.paymentId}$`)
    expect(await here(o, but(one, (p) => ({ ...p, status: 'authorized' })))).toBe('money-gone')
    expect(await here(o, but(one, (p) => ({ ...p, amount: FULL - 1 })))).toBe('money-gone')
    expect(await here(o)).toBe(true)
    w.rzp.refund(o.paymentId!, 5000, 'processed')
    expect(await here(o, but(/\/refunds/, () => ({ entity: 'collection', count: 0, items: [] })))).toBe('money-gone')
    expect(await w.row(o.id)).toMatchObject({ refundSeen: 5000 })
    // And the other way round: a refund that has only begun stands in the list, and the payment does not say it yet.
    const begun = await bought(); w.rzp.refund(begun.paymentId!, 5000, 'pending')
    expect(await here(begun, but(new RegExp(`/payments/${begun.paymentId}$`), (p) => ({ ...p, amount_refunded: 0 })))).toBe('money-gone')
  }, LONG)
  it('while a bank questions the payment, and after it has taken the money, Razorpay still calls it collected', async () => {
    const [open, lost, over] = [await bought({ dispute: 'open' }), await bought({ dispute: 'lost' }), await bought({ dispute: 'over' })]
    expect([await here(open), await here(lost), await here(over)]).toEqual(['money-gone', 'money-gone', true])
  }, LONG)
  it.each<Mood>(['silent', 'busy', 'unknown-error', 'html-200', 'wrong-key', 'other-account'])('Razorpay answers like this: %s. A good look counts for a day, and what was gone by then is gone', async (mood) => {
    const [young, old, never, gone] = [await bought({ moneyLookedAt: w.at(-DAY + MINUTE) }), await bought({ moneyLookedAt: w.at(-DAY) }), await bought({ moneyLookedAt: null }), await bought({ moneyLookedAt: w.at(0), refundSeen: 100 })]
    w.rzp.mood = mood
    expect([await here(young), await here(old), await here(never), await here(gone)]).toEqual([true, 'no-answer', 'no-answer', 'money-gone'])
    // Nothing was heard, so nothing is written, and least of all that somebody has looked.
    expect(await w.row(young.id)).toMatchObject({ moneyLookedAt: w.at(-DAY + MINUTE), refundSeen: 0, refunded: 0 })
  }, LONG)
  it('half an answer is none', async () => {
    const o = await bought({ moneyLookedAt: null })
    expect(await here(o, but(/\/refunds/, null))).toBe('no-answer')
    expect((await lookAtMoney(but(/\/refunds/, null), o.id)).heard).toBe(false)
    expect((await w.row(o.id)).moneyLookedAt).toBeNull()
  }, LONG)
  it('nobody can be asked without keys, or about an order of the other kind', async () => {
    const [o, real] = [await bought({ moneyLookedAt: null }), await bought({ moneyLookedAt: null })]
    await w.write(real.id, { mode: 'live', holdsPiece: lockKey('live', real.piece as number), number: 'KD2627-0001' })
    expect([await here(o, { ...w.deps, keys: null }), await here(real)]).toEqual(['no-answer', 'no-answer'])
  }, LONG)
  it('of a bank transfer Razorpay knows nothing. What stands here counts, and nobody is asked', async () => {
    const o = await w.order(await w.piece(), { state: 'paid', byTransfer: true, paymentId: 'N123456789', paidAt: w.at(0), knownAt: w.at(0), paidAmount: FULL, number: 'TEST2627-0001' })
    expect(await here(o)).toBe(true)
    await w.write(o.id, { refundSeen: FULL, refunded: FULL }); expect(await here(o)).toBe('money-gone')
    expect(w.rzp.seen).toEqual([])
  }, LONG)
})

describe('money that goes back', () => {
  it('whole: the day, one line and one word to the buyer. Whoever looks again writes nothing', async () => {
    const o = await bought(cancelled()); await write({ order: o.id, kind: 'alarm', what: 'refund-late' })
    w.clock.pass(HOUR); w.rzp.refund(o.paymentId!, FULL, 'processed')
    expect(await look(o)).toMatchObject({ refundSeen: FULL, refunded: FULL, refundStartedAt: w.at(0), refundedAt: w.at(0), moneyLookedAt: w.at(0) })
    expect([await amounts(o, 'refunded'), await w.trail(o.id, 'alarm')]).toEqual([[`step ${FULL}`, `mail ${FULL}`], ['alarm refund-late, ended']])
    w.clock.pass(HOUR); expect(await look(o)).toMatchObject({ refundedAt: w.at(-HOUR), moneyLookedAt: w.at(0) })
    expect(await amounts(o, 'refunded')).toHaveLength(2)
  }, LONG)
  it('in parts: the buyer hears of each, and it is over when all of it is back', async () => {
    const o = await bought(cancelled())
    w.rzp.refund(o.paymentId!, 100_000, 'processed'); expect(await look(o)).toMatchObject({ refunded: 100_000, refundedAt: null })
    w.rzp.refund(o.paymentId!, FULL - 100_000, 'pending'); expect(await look(o)).toMatchObject({ refunded: 100_000, refundSeen: FULL, refundedAt: null })
    w.rzp.refund(o.paymentId!, FULL - 100_000, 'processed'); expect(await look(o)).toMatchObject({ refunded: FULL, refundedAt: w.at(0) })
    expect((await amounts(o, 'refunded')).filter((l) => l.startsWith('mail'))).toEqual(['mail 100000', `mail ${FULL - 100_000}`])
    expect(await w.trail(o.id, 'alarm')).toEqual([])
  }, LONG)
  it('in more parts than Razorpay names at once', async () => {
    const o = await bought(cancelled())
    for (let i = 0; i < 12; i++) w.rzp.refund(o.paymentId!, 1000 + i, 'processed')
    expect(await look(o)).toMatchObject({ refunded: 12_066 })
  }, LONG)
  it('begun: nobody is told that it is on its way, but nobody is reminded to begin either', async () => {
    const o = await bought(cancelled()); await write({ order: o.id, kind: 'alarm', what: 'refund-late' })
    w.rzp.refund(o.paymentId!, FULL, 'pending')
    expect(await look(o)).toMatchObject({ refundSeen: FULL, refunded: 0, refundStartedAt: w.at(0), refundedAt: null })
    expect(await w.trail(o.id, 'alarm', 'mail')).toEqual(['mail paid', 'mail house-order', 'alarm refund-late, ended'])
  }, LONG)
  it('one that did not go through rings, once, and what has gone back before still has', async () => {
    const o = await bought(cancelled())
    w.rzp.refund(o.paymentId!, 100_000, 'processed'); w.rzp.refund(o.paymentId!, 200_000, 'pending'); await look(o)
    w.rzp.refund(o.paymentId!, 200_000, 'failed'); await look(o); await look(o)
    expect(await w.row(o.id)).toMatchObject({ refundSeen: 100_000, refunded: 100_000, refundedAt: null })
    expect(await amounts(o, 'refund-failed')).toEqual(['alarm 200000'])
    // Razorpay's word is not taken back once the buyer has it.
    expect(await readRefunds(but(/\/refunds/, (b) => ({ ...b, items: [], count: 0 })), o)).toMatchObject({ refunded: 100_000 })
  }, LONG)
  it('although nobody has cancelled: the house hears of each new sum, once', async () => {
    const o = await bought()
    w.rzp.refund(o.paymentId!, 100_000, 'processed'); await look(o); await look(o)
    expect(await amounts(o, 'money-back')).toEqual(['alarm 100000'])
    w.rzp.refund(o.paymentId!, 50_000, 'pending'); await look(o)
    expect(await amounts(o, 'money-back')).toEqual(['alarm 100000', 'alarm 150000'])
  }, LONG)
  it('is written once, however many look at the same moment. Ten times', async () => {
    for (let i = 0; i < 10; i++) {
      const o = await bought(cancelled()); w.rzp.refund(o.paymentId!, FULL, 'processed')
      await Promise.all([look(o), look(o), lookAtMoney(w.deps, o.id), here(o)])
      expect(await amounts(o, 'refunded'), `round ${i}`).toEqual([`step ${FULL}`, `mail ${FULL}`])
    }
  }, LONG)
  it('at Razorpay after the house has paid it back itself: that is rung, once, and nothing here is counted twice', async () => {
    const o = await bought({ ...cancelled(), refundSeen: FULL, refunded: FULL, refundedAt: w.at(0) }); await write({ order: o.id, kind: 'step', what: 'refunded-otherwise' })
    await look(o); expect(await w.trail(o.id, 'alarm')).toEqual([])
    w.rzp.refund(o.paymentId!, 100_000, 'pending'); await look(o); await look(o)
    expect([await amounts(o, 'paid-back-twice'), await amounts(o, 'refunded'), await w.row(o.id)]).toMatchObject([['alarm 100000'], [], { refundSeen: FULL, refunded: FULL }])
  }, LONG)
})

describe('a second payment', () => {
  const twice = async () => { const o = await w.linked(await w.piece()); w.rzp.pay(o.linkId!, 'twice'); const { settle } = await import('@/lib/orders/settle'); await settle(w.deps, o.id, 'message'); await w.quiet(); const second = (await w.events(o.id)).find((e) => e.what === 'two-payments')!; return { o: await w.row(o.id), second: second.ids!.payment! } }
  const alarm = async (o: Order) => (await w.trail(o.id, 'alarm'))
  it('is over when all of it has gone back, and never counts against the order', async () => {
    const { o, second } = await twice()
    w.rzp.refund(second, 100_000, 'processed'); await look(o); expect(await alarm(o)).toEqual(['alarm two-payments'])
    w.rzp.refund(second, FULL - 100_000, 'pending'); await look(o); expect(await alarm(o)).toEqual(['alarm two-payments'])
    w.rzp.refund(second, FULL - 100_000, 'processed'); await look(o); expect(await alarm(o)).toEqual(['alarm two-payments, ended'])
    expect([await amounts(o, 'refunded'), (await w.row(o.id)).refundSeen, await here(o)]).toEqual([[], 0, true])
  }, LONG)
  it('whose refund fails rings, and one about which Razorpay says nothing stays open and holds up nothing', async () => {
    const { o, second } = await twice(), silent = but(new RegExp(`${second}/refunds`), null)
    w.rzp.refund(second, FULL, 'processed')
    expect([(await lookAtMoney(silent, o.id)).heard, await alarm(o), await here(o, silent)]).toEqual([false, ['alarm two-payments'], true])
    const other = await twice(); w.rzp.refund(other.second, FULL, 'failed'); await look(other.o)
    expect(await alarm(other.o)).toEqual(['alarm two-payments', 'alarm refund-failed'])
  }, LONG)
  it('beside a payment by transfer is looked after as well', async () => {
    const { o, second } = await twice()
    await w.write(o.id, { paymentId: 'N123456789', byTransfer: true }); w.rzp.refund(second, FULL, 'processed')
    expect([(await lookAtMoney(w.deps, o.id)).heard, await alarm(o)]).toEqual([true, ['alarm two-payments, ended']])
  }, LONG)
})

describe('a bank questions the payment', () => {
  const by = (days: number) => new Date(w.clock.now.getTime() + days * DAY)
  const about = (o: Order, x: Partial<Dispute> = {}): Dispute => ({ id: 'disp_MadeUp00000001', paymentId: o.paymentId!, amount: FULL, deducted: 0, status: 'open', phase: 'chargeback', respondBy: by(3).getTime(), ...x }) as Dispute
  const tell = async (o: Order, x: Partial<Dispute> = {}, order: number | null = o.id) => { await disputed(w.deps, about(o, x), order); await w.quiet(); return w.row(o.id) }
  it('the piece stays here, and the house reads until when the papers have to be there: the first of all dates', async () => {
    const o = await bought()
    expect(await tell(o)).toMatchObject({ dispute: 'open', disputeBy: by(3).toISOString() })
    expect(await tell(o, { id: 'disp_MadeUp00000002', respondBy: by(2).getTime() })).toMatchObject({ dispute: 'open', disputeBy: by(2).toISOString() })
    expect(await tell(o, { id: 'disp_MadeUp00000003', respondBy: null, phase: 'fraud' })).toMatchObject({ disputeBy: by(2).toISOString() })
    expect([await w.trail(o.id, 'alarm'), (await w.trail(o.id, 'mail')).filter((l) => l.endsWith('house-alarm')).length, await here(o)]).toEqual([['alarm dispute', 'alarm dispute', 'alarm dispute'], 3, 'money-gone'])
    // The same said again rings no more. What has changed in it stands in the alarm.
    await tell(o, { respondBy: by(1).getTime(), phase: 'arbitration', status: 'under_review' })
    expect([(await w.trail(o.id, 'alarm')).length, (await w.events(o.id)).find((e) => e.ids?.dispute === 'disp_MadeUp00000001')!.ids]).toMatchObject([3, { phase: 'arbitration', status: 'under_review', respondBy: by(1).getTime() }])
  }, LONG)
  it.each(['won', 'closed'] as const)('%s: over, and the piece may go', async (status) => {
    const o = await bought(); await tell(o)
    expect(await tell(o, { status })).toMatchObject({ dispute: 'over', disputeBy: null })
    expect([await w.trail(o.id, 'alarm'), await here(o)]).toEqual([['alarm dispute, ended'], true])
  }, LONG)
  it('lost: what the bank has taken is gone. It stands here once, and the piece does not leave any more', async () => {
    const o = await bought(); await tell(o)
    expect(await tell(o, { status: 'lost', deducted: 24000000 })).toMatchObject({ dispute: 'lost', disputeBy: null, refundSeen: 24000000, refunded: 24000000 })
    await tell(o, { status: 'lost', deducted: 24000000 }); await look(o)
    expect([await amounts(o, 'dispute-lost'), await amounts(o, 'refunded'), await amounts(o, 'dispute')]).toEqual([['step 24000000'], ['step 24000000', 'mail 24000000'], ['alarm, ended 24000000']])
    // Not even with a yes to a part of it, and another one that is won does not change it.
    await w.write(o.id, { refundOk: FULL })
    expect(await tell(o, { id: 'disp_MadeUp00000002' })).toMatchObject({ dispute: 'lost' }); await tell(o, { id: 'disp_MadeUp00000002', status: 'won' })
    expect([(await w.row(o.id)).dispute, await here(o)]).toEqual(['lost', 'money-gone'])
  }, LONG)
  it('lost, and Razorpay does not say how much: all that was questioned', async () => {
    const o = await bought()
    expect(await tell(o, { status: 'lost' })).toMatchObject({ refundSeen: FULL })
  }, LONG)
  it('lost although the order was cancelled: then the buyer has his money, and nobody pays it a second time', async () => {
    const o = await bought(cancelled())
    expect(await tell(o, { status: 'lost', deducted: FULL })).toMatchObject({ refunded: FULL, refundedAt: w.at(0) })
    expect(await w.trail(o.id, 'alarm')).toEqual(['alarm dispute, ended'])
  }, LONG)
  it('over before anybody here has heard of it: nobody is alarmed, but what it has taken counts', async () => {
    const o = await bought()
    expect(await tell(o, { status: 'lost', deducted: 5000 })).toMatchObject({ dispute: 'lost', refunded: 5000 })
    expect([(await w.trail(o.id, 'alarm')).filter((l) => l.startsWith('alarm dispute')), (await w.trail(o.id, 'mail')).filter((l) => l.endsWith('house-alarm')).length]).toEqual([['alarm dispute, ended'], 1])
  }, LONG)
  it('lost, and Razorpay is silent just then: the piece stays here at once, and the sum follows with the next look', async () => {
    const o = await bought(); w.rzp.mood = 'silent'
    expect(await tell(o, { status: 'lost', deducted: 5000 })).toMatchObject({ dispute: 'lost', refundSeen: 0 })
    w.rzp.mood = 'well'; expect(await look(o)).toMatchObject({ refundSeen: 5000, refunded: 5000 })
  }, LONG)
  it('and its order is found later: the alarm goes to it', async () => {
    const o = await bought(); await tell(o, {}, null)
    expect([(await w.houseAlarms()).map((e) => e.what), (await w.row(o.id)).dispute]).toEqual([['dispute'], null])
    expect((await tell(o)).dispute).toBe('open')
    expect([await w.houseAlarms(), await w.trail(o.id, 'alarm')]).toEqual([[], ['alarm dispute']])
  }, LONG)
  it('said by three at once: one alarm, one mail, one line', async () => {
    const o = await bought()
    await Promise.all([tell(o), tell(o), tell(o)]); await Promise.all([1, 2, 3].map(() => tell(o, { status: 'lost', deducted: FULL })))
    expect([await w.trail(o.id, 'alarm'), await amounts(o, 'dispute-lost'), await amounts(o, 'refunded')]).toEqual([['alarm dispute, ended', 'alarm money-back'], [`step ${FULL}`], [`step ${FULL}`, `mail ${FULL}`]])
  }, LONG)
})
