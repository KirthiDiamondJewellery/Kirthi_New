import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Deps, Order, Piece } from '@/lib/orders/contract'
import { ensureLink } from '@/lib/orders/link'
import { lockKey, moveOrder, orderNow, together } from '@/lib/orders/rules'
import { settle, settling } from '@/lib/orders/settle'
import { KV } from '@/lib/selling'
import config from '@/payload.config'
import type { Mood } from '../razorpay/standIn'
import { DAY, HOUR, MINUTE, shopOpen, TRIAL, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** What becomes of an order when somebody pays, does not pay, or nobody knows (tests 12, 13 and 15 to 17, and the parts of 14 and 20 that settling decides). */
let payload: Payload, w: World
beforeAll(async () => { payload = await getPayload({ config: await config }); w = await shopOpen(payload) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

const LONG = 300_000
const STRANGER = { buyerName: 'Somebody Else', buyerEmail: 'other@test.invalid', buyerPhone: '+91 98000 00001', phoneClean: '919800000001' }
const linked = async (x: Partial<Order> = {}, piece: Partial<Piece> = {}) => w.linked(await w.piece(piece), x)
const settled = async (o: Pick<Order, 'id'>, by: Parameters<typeof settle>[2] = 'timer', x?: Parameters<typeof settle>[3]) => { const row = await settle(w.deps, o.id, by, x); await w.quiet(); return row }
/** An order whose time has run out after the bank had said no. `late` lets the money arrive after all. */
const ranOut = async (piece: Piece, x: Partial<Order> = {}) => {
  const o = await w.linked(piece, x), first = w.rzp.pay(o.linkId!, 'failed')
  w.clock.pass(46 * MINUTE)
  const ended = await settled(o)
  expect(ended).toMatchObject({ state: 'expired', holdsPiece: null, closedAt: w.at(0) })
  return { o: ended, late: () => w.rzp.pay(o.linkId!, 'captured', first.id) }
}
/** Razorpay with a list of payments that lags behind: it lacks this one, or has it as it was. */
const lagging = (id: string, status?: string): Deps => ({ ...w.deps, fetcher: async (...x) => {
  const got = await w.rzp.fetch(...x)
  if (!/\/orders\/order_\w+\/payments/.test(String(x[0]))) return got
  const list = (await got.json()) as { items: { id: string }[] }
  return Response.json({ ...list, items: list.items.flatMap((p) => (p.id !== id ? [p] : status ? [{ ...p, status }] : [])) })
} })
/** Something happens after the last look and just before this is written. */
const justBefore = async <R,>(writes: (data: Partial<Order>) => boolean, happens: () => Promise<unknown>, work: () => Promise<R>): Promise<R> => {
  const write = payload.db.updateOne.bind(payload.db); let done = false
  const spy = vi.spyOn(payload.db, 'updateOne').mockImplementation(async (x) => { if (!done && writes(x.data as Partial<Order>)) { done = true; await happens() } return write(x) })
  try { return await work() } finally { spy.mockRestore(); expect(done).toBe(true) }
}
/** What somebody does in Razorpay's own dashboard. */
const dashboard = (path: string) => w.rzp.fetch(`https://api.razorpay.com/v1/${path}`, { method: 'POST', headers: { authorization: `Basic ${Buffer.from(`${TRIAL.RAZORPAY_KEY_ID}:${TRIAL.RAZORPAY_KEY_SECRET}`).toString('base64')}` } })
const asked = async (path: string) => (await w.rzp.fetch(`https://api.razorpay.com/v1/${path}`, { headers: { authorization: `Basic ${Buffer.from(`${TRIAL.RAZORPAY_KEY_ID}:${TRIAL.RAZORPAY_KEY_SECRET}`).toString('base64')}` } })).json()
/** What was paid on the link of this order, the first payment first. */
const paymentsOf = async (o: Order) => ((await asked(`payment_links/${o.linkId}`)) as { payments: { payment_id: string }[] }).payments.map((p) => p.payment_id)
const linkSays = async (id: string) => ((await asked(`payment_links/${id}`)) as { status: string }).status
/** What became of every link that was ever made for this order. */
const linksOf = async (o: Order) => ((await asked(`payment_links/?reference_id=${o.reference}`)) as { payment_links: { status: string }[] }).payment_links.map((l) => l.status)
const PAID = ['step pay', 'mail paid', 'mail house-order']

describe('somebody pays', () => {
  it('the order is paid, has a number and a promised day, keeps the piece, and both sides hear of it', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
    w.clock.pass(2 * MINUTE)
    expect(await settled(o, 'return')).toMatchObject({
      state: 'paid', number: 'TEST2627-0001', title: `TEST2627-0001, ${o.pieceCopy!.name}`, paymentId: p.id, paymentMethod: 'upi', paidAmount: o.amount, rzpOrderId: p.orderId, paidAt: w.at(-2 * MINUTE), knownAt: w.at(0), settledBy: 'return', moneyLookedAt: w.at(0),
      promisedFirst: '2027-01-09T06:30:00.000Z', promisedBy: '2027-01-09T06:30:00.000Z', holdsPiece: o.holdsPiece, holdUntil: null, payBy: null, attempt: null, nextAskAt: null, askedAt: w.at(0),
    })
    expect(await w.trail(o.id)).toEqual(PAID)
    expect([(await w.events(o.id))[0], w.refreshed]).toMatchObject([{ byWhom: 'Site', ids: { payment: p.id, amount: o.amount }, at: w.at(0) }, expect.arrayContaining(['site'])])
    // Everybody who asks again finds it done, and nothing is written twice.
    for (const by of ['message', 'timer', 'look'] as const) await settled(o, by, { payment: p.id })
    expect([await w.trail(o.id), (await w.row(o.id)).settledBy]).toEqual([PAID, 'return'])
  })
  it('what the buyer wrote about a ready piece has to be answered before it is sent. About a piece that is made for him the house calls him anyway', async () => {
    const ready = await linked({ wishes: 'A little larger, please.' }), made = await linked({ wishes: 'In rose gold.', madeToOrder: true }, { availability: 'made-to-order' })
    for (const o of [ready, made]) { w.rzp.pay(o.linkId!, 'captured'); expect((await settled(o)).state).toBe('paid') }
    expect([await w.trail(ready.id), await w.trail(made.id), (await w.row(made.id)).holdsPiece ?? null]).toEqual([[...PAID, 'alarm wish'], PAID, null])
  })
  it('a first attempt that failed leaves everything as it was, and the second one pays', async () => {
    const o = await linked(), first = w.rzp.pay(o.linkId!, 'failed')
    expect(await settled(o, 'message', { payment: first.id })).toMatchObject({ state: 'awaiting', attempt: 'failed', holdsPiece: o.holdsPiece, paymentId: null, rzpOrderId: first.orderId })
    w.rzp.pay(o.linkId!, 'captured')
    expect(await settled(o, 'message')).toMatchObject({ state: 'paid', attempt: null })
  })
  it('the money alone is enough: also for an order that knows of no link, because the answer to making it was lost', async () => {
    const o = await linked()
    w.rzp.pay(o.linkId!, 'captured')
    await moveOrder(payload, { id: o.id, state: 'awaiting' }, { linkId: null, linkUrl: null })
    expect((await settled(o)).state).toBe('paid')
  })
  it('is found by the number of the payment in a message while the list of the order lags behind', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
    w.rzp.mood = 'paid-but-list-empty'
    expect(await settled(o)).toMatchObject({ state: 'awaiting', attempt: 'unknown' })
    expect(await settled(o, 'message', { payment: p.id, rzpOrder: p.orderId! })).toMatchObject({ state: 'paid', paymentId: p.id })
  })
  it('a look that a buyer asks for goes to Razorpay once in five seconds', async () => {
    const o = await linked()
    await settled(o, 'look')
    const asked = w.rzp.seen.length
    w.clock.pass(4900)
    w.rzp.pay(o.linkId!, 'captured')
    expect([(await settled(o, 'look')).state, w.rzp.seen.length]).toEqual(['awaiting', asked])
    w.clock.pass(100)
    expect((await settled(o, 'look')).state).toBe('paid')
  })
  it('an order of the real shop is left alone by a trial, and the other way round', async () => {
    const o = await w.order(await w.piece(), { mode: 'live', linkId: 'plink_real1' })
    w.clock.pass(DAY)
    expect([await settled(o), w.rzp.seen]).toMatchObject([{ state: 'awaiting', attempt: null }, []])
  })
})

describe('several of us notice it at the same moment', () => {
  it('message, return and timer, fifty times: paid once, one number, one mail to the buyer and one to the house', async () => {
    const numbers: string[] = []
    for (let i = 0; i < 50; i++) {
      const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
      const rows = await Promise.all([settle(w.deps, o.id, 'message', { payment: p.id, rzpOrder: p.orderId! }), settle(w.deps, o.id, 'return', { payment: p.id }), settle(w.deps, o.id, 'timer'), settle(w.deps, o.id, 'message', { payment: p.id })])
      await w.quiet()
      expect([rows.map((r) => r.state), await w.trail(o.id)]).toEqual([['paid', 'paid', 'paid', 'paid'], PAID])
      numbers.push((await w.row(o.id)).number!)
    }
    expect(numbers).toEqual(Array.from({ length: 50 }, (_, i) => `TEST2627-${String(i + 1).padStart(4, '0')}`))
  }, LONG)
  it('the money and the end of the time, thirty times: the money is never dropped, and the piece never free while it is there', async () => {
    const ends: string[] = []
    for (let i = 0; i < 30; i++) {
      const o = await linked(), first = w.rzp.pay(o.linkId!, 'failed')
      w.clock.pass(46 * MINUTE)
      // The bank thinks better of it at any moment while the timer ends the order.
      const comes = async () => { await new Promise((go) => setTimeout(go, Math.random() * 60)); const p = w.rzp.pay(o.linkId!, 'captured', first.id); await settle(w.deps, o.id, 'message', { payment: p.id }) }
      await Promise.all([settle(w.deps, o.id, 'timer'), comes(), settle(w.deps, o.id, 'look')])
      await w.quiet()
      const row = await w.row(o.id)
      expect(row).toMatchObject({ state: 'paid', paymentId: first.id, holdsPiece: o.holdsPiece })
      expect((await w.trail(o.id)).filter((e) => PAID.includes(e))).toEqual(PAID)
      ends.push(row.paidLate ? 'late' : 'in time')
    }
    // Otherwise this has tried one of the two ways only.
    expect(new Set(ends)).toEqual(new Set(['late', 'in time']))
  }, LONG)
  it('the buyer pays while he cancels in another window, thirty times: paid, or cancelled without a payment', async () => {
    for (let i = 0; i < 30; i++) {
      const o = await linked()
      let paid = false
      const pays = async () => { await new Promise((go) => setTimeout(go, Math.random() * 60)); try { w.rzp.pay(o.linkId!, 'captured'); paid = true } catch { /* The page of the link is closed. */ } await settle(w.deps, o.id, 'message') }
      await Promise.all([settle(w.deps, o.id, 'staff', { end: 'cancelled' }), pays()])
      await w.quiet()
      expect(await w.row(o.id)).toMatchObject(paid ? { state: 'paid', holdsPiece: o.holdsPiece } : { state: 'cancelled', holdsPiece: null, paymentId: null })
    }
  }, LONG)
})

describe('the number of an order', () => {
  const payAll = async (all: Order[]) => { for (const o of all) w.rzp.pay(o.linkId!, 'captured'); await Promise.all(all.map((o) => settle(w.deps, o.id, 'message'))); await w.quiet(); return (await Promise.all(all.map((o) => w.row(o.id)))).map((o) => o.number).sort() }
  it('twenty-five orders are paid at once: twenty-five numbers without a gap', async () => {
    const all: Order[] = []
    for (let i = 0; i < 25; i++) all.push(await linked())
    expect(await payAll(all)).toEqual(Array.from({ length: 25 }, (_, i) => `TEST2627-${String(i + 1).padStart(4, '0')}`))
  }, LONG)
  it('begins anew on the first of April, in India, and follows the day on which the house knew of the money', async () => {
    expect(await payAll([await linked()])).toEqual(['TEST2627-0001'])
    w.clock.set('2027-03-31T18:00:00.000Z') // half past eleven at night
    const before = await linked(), after = await linked()
    expect(await payAll([before])).toEqual(['TEST2627-0002'])
    w.rzp.pay(after.linkId!, 'captured')
    w.clock.set('2027-03-31T18:31:00.000Z')
    expect((await settled(after, 'message')).number).toBe('TEST2728-0001')
  })
  it('goes on from the one that somebody typed after a backup was restored, in its own year only', async () => {
    await payload.kv.set(KV.number, 'TEST2627-0042')
    expect(await payAll([await linked(), await linked()])).toEqual(['TEST2627-0043', 'TEST2627-0044'])
    await payload.kv.set(KV.number, 'TEST2526-0900')
    expect(await payAll([await linked()])).toEqual(['TEST2627-0045'])
  })
})

describe('money that is not the money of this order', () => {
  it.each([['one paisa too little', { amount: 24609999 }], ['dollars', { currency: 'USD' }]] as const)('%s: never paid. The piece stays, and the house is told at once', async (_, how) => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, how)
    expect(await settled(o, 'message')).toMatchObject({ state: 'awaiting', attempt: 'wrong', paymentId: p.id, paidAmount: p.amount, number: null, holdsPiece: o.holdsPiece })
    expect([await w.trail(o.id), (await w.events(o.id))[0].ids]).toEqual([['alarm wrong-amount', 'mail house-alarm'], { payment: p.id, amount: p.amount, currency: p.currency }])
    // No clock frees it, and nobody is alarmed twice.
    w.clock.pass(3 * DAY)
    expect([await settled(o), await w.trail(o.id)]).toMatchObject([{ state: 'awaiting', attempt: 'wrong', holdsPiece: o.holdsPiece }, ['alarm wrong-amount', 'mail house-alarm']])
  })
  it('a payment for another order that a message names does not count here', async () => {
    const [a, b] = [await linked(), await linked()], p = w.rzp.pay(b.linkId!, 'captured')
    expect(await settled(a, 'message', { payment: p.id })).toMatchObject({ state: 'awaiting', attempt: null, paymentId: null })
    expect(await settled(a, 'message', { payment: p.id, rzpOrder: p.orderId! })).toMatchObject({ state: 'awaiting', attempt: null, paymentId: null })
    expect((await settled(b)).state).toBe('paid')
  })
  it('a payment that already stands on another order pays nothing a second time', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
    // Somebody has written its number on a sale in the boutique.
    await w.order(await w.piece(), { state: 'sold', paymentId: p.id })
    expect(await settled(o, 'message', { payment: p.id })).toMatchObject({ state: 'awaiting', paymentId: null, number: null, holdsPiece: o.holdsPiece })
    // It does not stand in the way of the one that is his either, whichever of the two Razorpay names first.
    for (const other of [0, 1]) {
      const both = await linked(); w.rzp.pay(both.linkId!, 'twice')
      const two = await paymentsOf(both); expect(two).toHaveLength(2)
      await w.order(await w.piece(), { state: 'sold', paymentId: two[other] })
      expect(await settled(both, 'message')).toMatchObject({ state: 'paid', paymentId: two[1 - other] })
    }
  })
  it('a second payment for one order: an alarm for the house, once, and the order stays as it is', async () => {
    const o = await linked(), either = w.rzp.pay(o.linkId!, 'twice'), row = await settled(o, 'message')
    expect(row).toMatchObject({ state: 'paid' })
    await settled(o, 'timer')
    expect(await w.trail(o.id)).toEqual([...PAID, 'alarm two-payments', 'mail house-alarm'])
    // Both came in the same second. One of them stands on the order, and the alarm is about the other one.
    const alarm = (await w.events(o.id)).find((e) => e.kind === 'alarm')!
    expect(alarm).toMatchObject({ ids: { payment: expect.stringMatching(/^pay_/), amount: o.amount }, doneAt: null })
    expect([alarm.ids!.payment !== row.paymentId, [alarm.ids!.payment, row.paymentId].includes(either.id)]).toEqual([true, true])
  })
  it('a second one that is only taken goes back by itself: one line, and nobody is alarmed', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'authorized')
    w.rzp.pay(o.linkId!, 'captured')
    await settled(o); await settled(o)
    expect([await w.trail(o.id), (await w.events(o.id)).at(-1)]).toMatchObject([[...PAID, 'step second'], { key: `second:${p.id}`, ids: { payment: p.id, amount: o.amount } }])
  })
})

describe('late money', () => {
  it('is accepted at the old price while the piece is still there, and the lock comes back', async () => {
    const piece = await w.piece(), { o, late } = await ranOut(piece)
    await payload.update({ collection: 'pieces', id: piece.id, data: { price: 300000, priceAgain: 300000 } as never })
    w.clock.pass(DAY)
    const p = late()
    expect(await settled(o, 'message')).toMatchObject({ state: 'paid', paidLate: true, amount: o.amount, paymentId: p.id, holdsPiece: lockKey('test', piece.id), closedAt: null, number: 'TEST2627-0001' })
    expect(await w.trail(o.id)).toEqual(['step expire', 'mail time-over', ...PAID])
  })
  it('above the limit of the PAN it is asked for again, because it was deleted when the time ran out. A proof from the boutique stays good', async () => {
    const PAN = { needsPan: true, panSealed: 'v1.sealed', dobSealed: 'v1.sealed', panTail: '1234', panName: 'Test Buyer' }
    const a = await ranOut(await w.piece(), PAN), b = await ranOut(await w.piece(), { needsPan: true, panProof: 'form97', panProofAt: w.at(0) })
    expect(await w.row(a.o.id)).toMatchObject({ panSealed: null, dobSealed: null, panTail: null, panName: null, needsPan: true })
    a.late(); b.late()
    expect([await settled(a.o), await settled(b.o)]).toMatchObject([{ state: 'paid', panWanted: true }, { state: 'paid', panProof: 'form97' }])
    expect((await w.row(b.o.id)).panWanted).toBeFalsy()
    // Paid in time it still has its PAN, and nobody asks again.
    const c = await linked(PAN)
    w.rzp.pay(c.linkId!, 'captured')
    expect(await settled(c)).toMatchObject({ state: 'paid', panSealed: 'v1.sealed', panWanted: null })
  })
  describe('while a stranger can still pay for the piece', () => {
    const both = async () => { const piece = await w.piece(), first = await ranOut(piece), second = await w.linked(piece, STRANGER); first.late(); return { piece, a: first.o, b: second } }
    it('it waits until his time is over, and is accepted at once when he does not pay', async () => {
      const { a, b, piece } = await both()
      expect(await settled(a, 'message')).toMatchObject({ state: 'expired', refundDue: null, number: null, paidAmount: a.amount, nextAskAt: new Date(Date.parse(b.holdUntil!) + MINUTE).toISOString() })
      await settled(a)
      expect([await w.trail(a.id), await w.holder(piece)]).toEqual([['step expire', 'mail time-over', 'step money-waits', 'mail money-waits'], [b.id]])
      w.clock.pass(46 * MINUTE)
      // The timer ends the other order, and that alone is enough.
      expect(await settled(b)).toMatchObject({ state: 'expired' })
      expect([await w.row(a.id), await w.holder(piece)]).toMatchObject([{ state: 'paid', paidLate: true, holdsPiece: lockKey('test', piece.id) }, [a.id]])
    })
    it('it goes back when he pays', async () => {
      const { a, b, piece } = await both()
      await settled(a, 'message')
      w.rzp.pay(b.linkId!, 'captured')
      expect((await settled(b, 'message')).state).toBe('paid')
      expect([await w.row(a.id), await w.holder(piece)]).toMatchObject([{ state: 'expired', refundDue: a.amount, number: null }, [b.id]])
      expect((await w.trail(a.id)).slice(-3)).toEqual(['step late', 'mail too-late', 'mail house-refund'])
    })
    it('it finds out by itself that his time is over, also when nobody has cleared his order yet', async () => {
      const { a, b } = await both()
      await settled(a, 'message')
      w.clock.pass(47 * MINUTE)
      expect([await settled(a), await w.row(b.id)]).toMatchObject([{ state: 'paid' }, { state: 'expired' }])
    })
    it('and when he has paid twice, the second payment is an alarm and does not hide the first', async () => {
      const piece = await w.piece(), a = await w.linked(piece), tries = [w.rzp.pay(a.linkId!, 'failed'), w.rzp.pay(a.linkId!, 'failed')]
      w.clock.pass(46 * MINUTE)
      await settled(a)
      const b = await w.linked(piece, STRANGER)
      for (const t of tries) { w.rzp.pay(a.linkId!, 'captured', t.id); await settled(a, 'message') }
      expect([await w.row(a.id), await w.trail(a.id, 'alarm')]).toMatchObject([{ state: 'expired', paymentId: tries[0].id, refundDue: null }, ['alarm two-payments']])
      w.clock.pass(46 * MINUTE)
      await settled(b)
      expect(await w.row(a.id)).toMatchObject({ state: 'paid', paymentId: tries[0].id })
    })
    it('two who wait: the first one gets the piece, the money of the other goes back', async () => {
      const piece = await w.piece(), one = await ranOut(piece), two = await ranOut(piece, STRANGER), third = await w.linked(piece, { buyerEmail: 'third@test.invalid', phoneClean: '919800000003' })
      w.clock.pass(MINUTE); one.late(); w.clock.pass(MINUTE); two.late()
      await settled(two.o); await settled(one.o)
      w.clock.pass(46 * MINUTE)
      await settled(third)
      expect([await w.row(one.o.id), await w.row(two.o.id)]).toMatchObject([{ state: 'paid' }, { state: 'expired', refundDue: two.o.amount }])
    })
  })
  describe('while the piece is held for the same buyer', () => {
    it('by his own second order: they change places, and nobody can pay the second one any more', async () => {
      const piece = await w.piece(), { o, late } = await ranOut(piece), second = await w.linked(piece)
      late()
      expect(await settled(o, 'message')).toMatchObject({ state: 'paid', paidLate: true, holdsPiece: lockKey('test', piece.id) })
      expect([await w.row(second.id), await linkSays(second.linkId!), await w.trail(second.id)]).toMatchObject([{ state: 'cancelled', holdsPiece: null, closedAt: w.at(0) }, 'cancelled', ['step replaced']])
      // The house reads of one order, not of a cancelled one beside it.
      w.clock.pass(HOUR)
      expect([await settled(second), await w.trail(second.id)]).toMatchObject([{ state: 'cancelled', refundDue: null }, ['step replaced']])
    })
    it('and the second one was paid just now: then that one counts, and the late money goes back', async () => {
      const piece = await w.piece(), { o, late } = await ranOut(piece), second = await w.linked(piece)
      w.rzp.pay(second.linkId!, 'captured'); late()
      expect(await settled(o, 'message')).toMatchObject({ state: 'expired', refundDue: o.amount })
      expect(await w.row(second.id)).toMatchObject({ state: 'paid', holdsPiece: lockKey('test', piece.id) })
    })
    it('and nobody knows what became of the second one: the money is written down, and it is tried again later', async () => {
      const piece = await w.piece(), { o, late } = await ranOut(piece), second = await w.linked(piece)
      late()
      const real = w.deps.fetcher, deaf = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { if (String(x[0]).includes(second.linkId!)) throw new TypeError('fetch failed'); return real(...x) }) as typeof fetch }
      expect(await settle(deaf, o.id, 'message')).toMatchObject({ state: 'expired', paidAmount: o.amount, refundDue: null, nextAskAt: w.at(10 * MINUTE) })
      expect([(await w.row(second.id)).state, await w.trail(o.id)]).toEqual(['awaiting', ['step expire', 'mail time-over']])
      w.clock.pass(10 * MINUTE)
      expect([await settled(o), await w.row(second.id)]).toMatchObject([{ state: 'paid' }, { state: 'cancelled' }])
    })
    it('and a bank approves a payment on the second one at the very last: that one is not put aside', async () => {
      const piece = await w.piece(), { o, late } = await ranOut(piece), second = await w.linked(piece), p = w.rzp.pay(second.linkId!, 'failed'), approved = () => { w.rzp.pay(second.linkId!, 'authorized', p.id); return settle(w.deps, second.id, 'message', { payment: p.id }) }
      late()
      expect(await justBefore((data) => data.state === 'cancelled', approved, () => settled(o, 'message'))).toMatchObject({ state: 'expired', paidAmount: o.amount, refundDue: null })
      expect(await w.row(second.id)).toMatchObject({ state: 'awaiting', attempt: 'taken', holdsPiece: lockKey('test', piece.id) })
    })
    it('and the second one gets its link at the very last: that link is closed as well', async () => {
      const piece = await w.piece(), { o, late } = await ranOut(piece), second = await w.order(piece)
      late()
      expect(await justBefore((data) => data.state === 'cancelled', () => ensureLink(w.deps, second), () => settled(o, 'message'))).toMatchObject({ state: 'paid', holdsPiece: lockKey('test', piece.id) })
      expect([(await w.row(second.id)).state, await linksOf(second)]).toEqual(['cancelled', ['cancelled']])
    })
    it('and a payment was under way on the second one, which the list does not show at the moment: that one is not put aside', async () => {
      const piece = await w.piece(), { o, late } = await ranOut(piece), second = await w.linked(piece), p = w.rzp.pay(second.linkId!, 'silent-bank')
      expect((await settled(second)).attempt).toBe('pending')
      late()
      expect(await settle(lagging(p.id), o.id, 'message')).toMatchObject({ state: 'expired', paidAmount: o.amount, refundDue: null })
      expect(await w.row(second.id)).toMatchObject({ state: 'awaiting', holdsPiece: lockKey('test', piece.id) })
    })
    it('by the house: the hold has done its work', async () => {
      const piece = await w.piece(), hold = await w.order(piece, { state: 'released', holdUntil: w.at(3 * DAY) }), { o, late } = await ranOut(piece, { cameFrom: hold.id })
      // The order ended, and its hold has the piece again.
      expect(await w.row(hold.id)).toMatchObject({ state: 'held', holdsPiece: lockKey('test', piece.id) })
      late()
      expect(await settled(o, 'message')).toMatchObject({ state: 'paid', holdsPiece: lockKey('test', piece.id) })
      expect([await w.row(hold.id), await w.trail(hold.id)]).toMatchObject([{ state: 'released', holdsPiece: null, closedAt: w.at(0) }, ['step replaced']])
    })
  })
  it.each([
    ['sold in the boutique meanwhile', 'sold', async (piece: Piece) => { await w.order(piece, { state: 'sold', ...STRANGER }) }],
    ['held for a client meanwhile', 'let-go', async (piece: Piece) => { await w.order(piece, { state: 'held', ...STRANGER }) }],
    ['taken off the site', 'off', async (piece: Piece) => { await payload.db.updateOne({ collection: 'pieces', id: piece.id, data: { _status: 'draft' } }) }],
    ['only by enquiry now', 'off', async (piece: Piece) => { await payload.db.updateOne({ collection: 'pieces', id: piece.id, data: { sellingMode: 'enquire' } }) }],
  ] as const)('goes back when the piece was %s', async (_, why, meanwhile) => {
    const piece = await w.piece(), { o, late } = await ranOut(piece)
    await meanwhile(piece)
    const p = late()
    // Saturday: two working days later is Tuesday.
    expect(await settled(o, 'message')).toMatchObject({ state: 'expired', paymentId: p.id, paidAmount: o.amount, refundDue: o.amount, refundBy: '2026-12-29T18:29:59.999Z', number: null })
    const events = await w.events(o.id)
    expect(events.slice(-3)).toMatchObject([{ kind: 'step', what: 'late', byWhom: 'Site', ids: { why, payment: p.id } }, { kind: 'mail', what: 'too-late', to: 'buyer', ids: { why } }, { kind: 'mail', what: 'house-refund', to: 'house' }])
    expect([await settled(o), (await w.events(o.id)).length]).toMatchObject([{ state: 'expired' }, events.length])
  })
  it('goes back when the buyer had cancelled, although the piece is free', async () => {
    const o = await linked(), first = w.rzp.pay(o.linkId!, 'failed')
    expect((await settled(o, 'staff', { end: 'cancelled' })).state).toBe('cancelled')
    w.rzp.pay(o.linkId!, 'captured', first.id)
    expect([await settled(o, 'message'), (await w.events(o.id)).find((e) => e.what === 'late')?.ids]).toMatchObject([{ state: 'cancelled', refundDue: o.amount }, { why: 'let-go' }])
  })
  it('is always accepted for a piece that is made to order', async () => {
    const piece = await w.piece({ availability: 'made-to-order' }), { o, late } = await ranOut(piece, { madeToOrder: true })
    await w.linked(piece, { ...STRANGER, madeToOrder: true })
    late()
    expect(await settled(o, 'message')).toMatchObject({ state: 'paid', paidLate: true, holdsPiece: null })
  })
  it('is looked for during six days, less and less often, also when nobody sends a message', async () => {
    const { o, late } = await ranOut(await w.piece()), asked: number[] = [], ended = w.clock.now.getTime()
    for (let next = (await w.row(o.id)).nextAskAt; next; next = (await w.row(o.id)).nextAskAt) { w.clock.set(next); asked.push(w.clock.now.getTime() - ended); await settled(o) }
    expect([asked[0], asked.at(-1), asked.length]).toEqual([10 * MINUTE, 6 * DAY, expect.toSatisfy((n: number) => n > 20 && n < 50)])
    // On the last day.
    const again = await ranOut(await w.piece())
    w.clock.pass(5.9 * DAY)
    again.late()
    expect((await settled(again.o)).state).toBe('paid')
    late()
    expect((await settled(o, 'message')).state).toBe('paid') // A message is always listened to.
  })
  it('that has already gone back is written down as gone back, and nobody waits for it', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'captured')
    w.rzp.refund(p.id, o.amount!, 'processed')
    expect(await settled(o)).toMatchObject({ state: 'cancelled', holdsPiece: null, paymentId: p.id, refundDue: o.amount, refunded: o.amount, refundedAt: w.at(0) })
  })
})

describe('nobody knows whether somebody has paid', () => {
  /** The time is over, and only the answer is missing. */
  const over = async (mood: Mood) => { const o = await linked({ panSealed: 'v1.sealed', needsPan: true }); if (mood === 'paid-but-list-empty') w.rzp.pay(o.linkId!, 'captured'); w.clock.pass(46 * MINUTE); w.rzp.mood = mood; return o }
  it.each<Mood>(['silent', 'busy', 'unknown-error', 'html-200', 'wrong-key', 'other-account', 'paid-but-list-empty'])('%s: the hold stays although its time is over, and no order ends, whoever asks', async (mood) => {
    const o = await over(mood)
    for (const x of [undefined, { end: 'expired' }, { end: 'cancelled' }] as const) expect(await settled(o, 'timer', x)).toMatchObject({ state: 'awaiting', attempt: 'unknown', holdsPiece: o.holdsPiece, panSealed: 'v1.sealed', closedAt: null })
    expect(await w.trail(o.id)).toEqual([])
    // Whoever asks for the piece now does not get it either.
    expect((await orderNow(payload, { id: o.id }))!.lock).toMatchObject({ order: o.id, attempt: 'unknown' })
  })
  it('only the list of the payments is missing: the link alone says nothing about money', async () => {
    const o = await linked(), real = w.deps.fetcher, deaf = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { if (/\/orders\/order_\w+\/payments/.test(String(x[0]))) throw new TypeError('fetch failed'); return real(...x) }) as typeof fetch }
    w.rzp.pay(o.linkId!, 'silent-bank')
    w.clock.pass(46 * MINUTE)
    for (const x of [undefined, { end: 'cancelled' }] as const) expect(await settle(deaf, o.id, 'timer', x)).toMatchObject({ state: 'awaiting', attempt: 'unknown', holdsPiece: o.holdsPiece })
    expect(await settle(w.deps, o.id, 'timer')).toMatchObject({ state: 'awaiting', attempt: 'pending', holdsPiece: o.holdsPiece })
  })
  it.each([['silent-bank', 'pending'], ['authorized', 'taken']] as const)('a payment was under way (%s) and has gone from the list, which is empty now: that is no answer', async (how, is) => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, how)
    expect((await settled(o)).attempt).toBe(is)
    w.clock.pass(46 * MINUTE)
    w.rzp.mood = 'paid-but-list-empty'
    for (const x of [undefined, { end: 'expired' }, { end: 'cancelled' }] as const) expect(await settled(o, 'timer', x)).toMatchObject({ state: 'awaiting', attempt: is, holdsPiece: o.holdsPiece, closedAt: null })
    w.rzp.mood = 'well'
    w.rzp.pay(o.linkId!, 'captured', p.id)
    expect((await settled(o)).state).toBe('paid')
  })
  it('a message has told of a payment, and the list shows an older one only: it is asked about by its number', async () => {
    const o = await linked(); w.rzp.pay(o.linkId!, 'failed')
    const p = w.rzp.pay(o.linkId!, 'authorized')
    await together(payload, (t) => t.write({ order: o.id, kind: 'message', what: 'payment.authorized', ids: { payment: p.id }, at: w.at(0) }))
    expect(await settle(lagging(p.id), o.id, 'timer', { end: 'cancelled' })).toMatchObject({ state: 'awaiting', attempt: 'taken', holdsPiece: o.holdsPiece })
  })
  it.each([
    ['a message says so', async (o: Order, p: { id: string }) => { expect((await settle(w.deps, o.id, 'message', { payment: p.id })).attempt).toBe('taken') }],
    ['a message has come that could not ask yet', (o: Order, p: { id: string }) => together(payload, (t) => t.write({ order: o.id, kind: 'message', what: 'payment.authorized', ids: { payment: p.id }, at: w.at(0) }))],
  ])('he pays while the link is being closed, %s, and the list lags behind: the order does not end', async (_, told) => {
    const o = await linked(); let late: Deps | null = null
    const row = await settle({ ...w.deps, fetcher: async (...x) => {
      if (late) return late.fetcher!(...x)
      if (String(x[0]).endsWith('/cancel')) { const p = w.rzp.pay(o.linkId!, 'authorized'); await told(o, p); late = lagging(p.id) }
      return w.rzp.fetch(...x)
    } }, o.id, 'staff', { end: 'cancelled' })
    expect([Boolean(late), row]).toMatchObject([true, { state: 'awaiting', attempt: 'taken', holdsPiece: o.holdsPiece }])
  })
  it('a bank approves at the very last what had failed, after the last look and before the end is written: it does not end either, although the list still calls it failed', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'failed'), approved = () => { w.rzp.pay(o.linkId!, 'authorized', p.id); return settle(w.deps, o.id, 'message', { payment: p.id }) }
    expect(await justBefore((data) => data.state === 'cancelled', approved, () => settle(lagging(p.id, 'failed'), o.id, 'staff', { end: 'cancelled' }))).toMatchObject({ state: 'awaiting', attempt: 'taken', holdsPiece: o.holdsPiece })
  })
  it('whoever has seen nothing, or has had no answer, does not write that over what a message has told meanwhile', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'failed'), approved = () => { w.rzp.mood = 'well'; w.rzp.pay(o.linkId!, 'authorized', p.id); return settle(w.deps, o.id, 'message', { payment: p.id }) }
    expect(await justBefore((data) => data.attempt === 'failed', approved, () => settle(lagging(p.id, 'failed'), o.id, 'timer'))).toMatchObject({ state: 'awaiting', attempt: 'taken' })
    const other = await linked(), q = w.rzp.pay(other.linkId!, 'failed'), taken = () => { w.rzp.mood = 'well'; w.rzp.pay(other.linkId!, 'authorized', q.id); return settle(w.deps, other.id, 'message', { payment: q.id }) }
    w.rzp.mood = 'silent'
    expect(await justBefore((data) => data.attempt === 'unknown', taken, () => settle(w.deps, other.id, 'timer'))).toMatchObject({ state: 'awaiting', attempt: 'taken' })
  })
  it('a message says that a payment has come, and the list still calls it failed: it is paid at once', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'failed-then-good')
    expect(await settle(lagging(p.id, 'failed'), o.id, 'message', { payment: p.id })).toMatchObject({ state: 'paid', paymentId: p.id })
  })
  it('the list calls failed what a bank had approved: the payment itself is asked, and only if it says the same the order ends', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'authorized')
    expect((await settled(o)).attempt).toBe('taken')
    expect(await settle(lagging(p.id, 'failed'), o.id, 'staff', { end: 'cancelled' })).toMatchObject({ state: 'awaiting', attempt: 'taken', holdsPiece: o.holdsPiece })
    w.rzp.pay(o.linkId!, 'failed', p.id)
    expect(await settled(o, 'staff', { end: 'cancelled' })).toMatchObject({ state: 'cancelled', attempt: 'failed', holdsPiece: null })
  })
  it('without keys nobody can be asked, and that is no answer either', async () => {
    const o = await over('well'), row = await settle({ ...w.deps, keys: null }, o.id, 'timer')
    expect(row).toMatchObject({ state: 'awaiting', attempt: 'unknown', holdsPiece: o.holdsPiece })
  })
  it('a link that Razorpay is just changing cannot be closed for certain, so the order does not end', async () => {
    const o = await linked()
    w.rzp.mood = 'change-in-progress'
    expect(await settled(o, 'staff', { end: 'cancelled' })).toMatchObject({ state: 'awaiting', holdsPiece: o.holdsPiece })
  })
  it('after an hour of silence the house hears it, once a day, and when Razorpay answers again it is over', async () => {
    const o = await over('silent')
    await settled(o)
    w.clock.pass(59 * MINUTE); await settled(o)
    expect(await w.houseAlarms()).toEqual([])
    w.clock.pass(MINUTE); await settled(o); await settled(o)
    expect((await w.houseAlarms()).map((e) => e.what)).toEqual(['no-answer'])
    w.rzp.mood = 'well'
    expect([await settled(o), await w.houseAlarms()]).toMatchObject([{ state: 'expired', holdsPiece: null }, []])
  })
  it('a key that is not accepted is told at once', async () => {
    await settled(await over('wrong-key'))
    expect((await w.houseAlarms()).map((e) => e.what)).toEqual(['key-refused'])
  })
  it('the bank has not answered: the piece stays held, also after its time, and after two hours the house is told', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'silent-bank')
    w.clock.pass(HOUR)
    expect(await settled(o)).toMatchObject({ state: 'awaiting', attempt: 'pending', holdsPiece: o.holdsPiece })
    expect(await settled(o, 'staff', { end: 'cancelled' })).toMatchObject({ state: 'awaiting', attempt: 'pending' })
    expect(await w.trail(o.id)).toEqual([])
    w.clock.pass(HOUR); await settled(o); await settled(o)
    expect((await w.events(o.id)).map((e) => [e.kind, e.what, e.ids])).toEqual([['alarm', 'bank-waiting', { payment: p.id, amount: o.amount }], ['mail', 'house-alarm', { payment: p.id, amount: o.amount, alarm: 'bank-waiting' }]])
    // Then it says no.
    w.rzp.pay(o.linkId!, 'failed', p.id)
    expect([await settled(o), await w.trail(o.id, 'alarm')]).toMatchObject([{ state: 'expired', holdsPiece: null }, ['alarm bank-waiting, ended']])
  })
  it('a payment that is only taken: after a quarter of an hour the house is told, and it is over when the money is collected', async () => {
    const o = await linked(), p = w.rzp.pay(o.linkId!, 'authorized')
    w.clock.pass(14 * MINUTE)
    expect(await settled(o)).toMatchObject({ state: 'awaiting', attempt: 'taken', holdsPiece: o.holdsPiece })
    expect(await w.trail(o.id)).toEqual([])
    w.clock.pass(HOUR)
    expect([await settled(o), await w.trail(o.id)]).toMatchObject([{ state: 'awaiting', attempt: 'taken', holdsPiece: o.holdsPiece }, ['alarm not-collected', 'mail house-alarm']])
    w.rzp.pay(o.linkId!, 'captured', p.id)
    expect([await settled(o), await w.trail(o.id, 'alarm')]).toMatchObject([{ state: 'paid', paidLate: null }, ['alarm not-collected, ended']])
  })
})

describe('an order ends', () => {
  it('when its time is over and nobody has paid: the piece is free, what was personal in it goes, and nobody gets a mail', async () => {
    const o = await linked({ panSealed: 'v1.sealed', dobSealed: 'v1.sealed', panTail: '1234', panName: 'Test Buyer', needsPan: true })
    w.clock.pass(44 * MINUTE)
    expect((await settled(o)).state).toBe('awaiting') // The buyer cannot pay any more, but the bank may still answer.
    w.clock.pass(MINUTE)
    expect(await settled(o)).toMatchObject({ state: 'expired', holdsPiece: null, closedAt: w.at(0), panSealed: null, dobSealed: null, panTail: null, panName: null, attempt: null, nextAskAt: w.at(10 * MINUTE) })
    expect([await w.trail(o.id), w.refreshed]).toEqual([['step expire'], [(await payload.findByID({ collection: 'pieces', id: o.piece as number })).slug]])
  })
  it('when somebody cancels its link in the dashboard', async () => {
    const o = await linked()
    await dashboard(`payment_links/${o.linkId}/cancel`)
    expect([await settled(o, 'message'), (await w.events(o.id)).map((e) => [e.what, e.byWhom])]).toMatchObject([{ state: 'cancelled', holdsPiece: null }, [['end', 'Site']]])
  })
  it('with the lines of whoever ends it, also when the message about the cancelled link is faster than he is', async () => {
    const lines = [{ kind: 'step' as const, what: 'end', byWhom: 'Meera', text: 'The stone has a flaw.' }, { kind: 'mail' as const, what: 'ended', to: 'buyer' as const, text: 'The stone has a flaw.', dueAt: w.at(0) }]
    for (let i = 0; i < 15; i++) {
      const o = await linked(), real = w.deps.fetcher
      let heard: Promise<unknown> = Promise.resolve()
      // Razorpay sends its message while our own question is still on its way back.
      const deps = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { const r = await real(...x); if (String(x[0]).endsWith('/cancel')) { heard = settle(w.deps, o.id, 'message'); if (i % 2) await heard } return r }) as typeof fetch }
      const row = await settle(deps, o.id, 'staff', { end: 'cancelled', lines })
      await heard; await w.quiet()
      expect([row.state, (await w.trail(o.id)).filter((l) => l !== 'step end').join(), (await w.events(o.id)).filter((e) => e.what === 'end').at(-1)]).toMatchObject(['cancelled', 'mail ended', { byWhom: 'Meera', text: 'The stone has a flaw.' }])
    }
  }, LONG)
  it('with its link closed, also when it gets one in this very moment, whichever moment that is', async () => {
    // Razorpay is asked three times about an order without a link: is there one, is there one to close, and is there one now?
    for (const nth of [1, 2, 3]) {
      const o = await w.order(await w.piece()), real = w.deps.fetcher; let n = 0
      const meanwhile = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { const said = await real(...x); if (++n === nth) await ensureLink(w.deps, o); return said }) as typeof fetch }
      expect([nth, (await settle(meanwhile, o.id, 'staff', { end: 'cancelled' })).state, await linksOf(o)]).toEqual([nth, 'cancelled', ['cancelled']])
    }
    // And at the very last: after the last question, and before its end is written.
    const o = await w.order(await w.piece())
    expect([(await justBefore((data) => data.state === 'cancelled', () => ensureLink(w.deps, o), () => settle(w.deps, o.id, 'staff', { end: 'cancelled' }))).state, await linksOf(o)]).toEqual(['cancelled', ['cancelled']])
  })
  it('and gives the piece back to the hold from which it came, with the time that hold had', async () => {
    const piece = await w.piece(), until = w.at(2 * DAY), hold = await w.order(piece, { state: 'released', holdUntil: until }), o = await w.linked(piece, { cameFrom: hold.id })
    w.clock.pass(46 * MINUTE)
    await settled(o)
    expect([await w.row(hold.id), await w.holder(piece)]).toMatchObject([{ state: 'held', holdUntil: until, closedAt: null }, [hold.id]])
    // Another order from the same hold, and this one is paid.
    await moveOrder(payload, { id: hold.id, state: 'held' }, { state: 'released', holdsPiece: null })
    const second = await w.linked(piece, { cameFrom: hold.id })
    w.rzp.pay(second.linkId!, 'captured')
    await settled(second)
    expect([await w.row(hold.id), await w.holder(piece)]).toMatchObject([{ state: 'released', closedAt: w.at(0) }, [second.id]])
  })
  it('by transfer: the clock does not end it, and Razorpay is not asked', async () => {
    const o = await w.order(await w.piece(), { byTransfer: true })
    w.clock.pass(9 * DAY)
    expect([await settled(o), w.rzp.seen]).toMatchObject([{ state: 'awaiting', holdsPiece: o.holdsPiece, attempt: null }, []])
  })
  it('by transfer: it ends when somebody ends it, but not while a payment is under way on the link it had', async () => {
    const o = await w.linked(await w.piece()), p = w.rzp.pay(o.linkId!, 'silent-bank')
    await moveOrder(payload, { id: o.id, state: 'awaiting' }, { byTransfer: true })
    expect(await settling(w.deps, o.id, 'staff', { end: 'cancelled' })).toMatchObject({ heard: false, order: { state: 'awaiting', holdsPiece: o.holdsPiece, attempt: null, nextAskAt: null } })
    w.rzp.pay(o.linkId!, 'failed', p.id)
    expect(await settling(w.deps, o.id, 'staff', { end: 'cancelled' })).toMatchObject({ heard: true, order: { state: 'cancelled', holdsPiece: null } })
  })
  it('by transfer, and then the bank has taken an earlier attempt after all: it is paid through Razorpay, and its money goes back there', async () => {
    const agreed = async () => { const o = await w.linked(await w.piece()), p = w.rzp.pay(o.linkId!, 'failed'); await moveOrder(payload, { id: o.id, state: 'awaiting' }, { byTransfer: true }); w.rzp.pay(o.linkId!, 'captured', p.id); return { o, p } }
    const { o, p } = await agreed()
    expect(await settled(o)).toMatchObject({ state: 'paid', paymentId: p.id, byTransfer: false })
    // The same when somebody ends it in this moment. And when the link was made, but the answer got lost: nobody here knows that there is one.
    const ends = await agreed(), lost = await agreed()
    await moveOrder(payload, { id: lost.o.id, state: 'awaiting' }, { linkId: null, linkUrl: null })
    for (const x of [ends, lost]) expect((await settling(w.deps, x.o.id, 'staff', { end: 'cancelled' })).order).toMatchObject({ state: 'paid', paymentId: x.p.id, byTransfer: false })
  })
  it('not when a colleague has agreed on a transfer in this moment, whoever wanted to end it', async () => {
    for (const end of [undefined, 'cancelled'] as const) {
      const o = await w.linked(await w.piece()), real = w.deps.fetcher
      w.clock.pass(46 * MINUTE)
      // Razorpay is asked about the link once to see what was paid, and a second time to close it.
      let looks = 0
      const until = w.at(2 * DAY), meanwhile = { ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { if (String(x[0]).includes(o.linkId!) && ++looks === 2) await moveOrder(payload, { id: o.id, state: 'awaiting' }, { byTransfer: true, payBy: until, holdUntil: until }); return real(...x) }) as typeof fetch }
      expect((await settling(meanwhile, o.id, end ? 'staff' : 'timer', { end })).order).toMatchObject({ state: 'awaiting', byTransfer: true, holdUntil: until, holdsPiece: o.holdsPiece })
    }
    // And at the very last: after the last look at the order, and before its end is written.
    const o = await w.linked(await w.piece())
    w.clock.pass(46 * MINUTE)
    expect(await justBefore((data) => data.state === 'expired', () => moveOrder(payload, { id: o.id, state: 'awaiting' }, { byTransfer: true }), () => settle(w.deps, o.id, 'timer'))).toMatchObject({ state: 'awaiting', byTransfer: true, holdsPiece: o.holdsPiece })
  })
  it('a hold of the house and a sale in the boutique are nobody’s payment', async () => {
    for (const state of ['held', 'sold', 'released'] as const) { const o = await w.order(await w.piece(), { state }); expect((await settled(o)).state).toBe(state) }
    expect(w.rzp.seen).toEqual([])
  })
})
