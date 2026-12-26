import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { each } from '@/lib/orders/clock'
import type { Actor, Order } from '@/lib/orders/contract'
import { step } from '@/lib/orders/steps'
import { tidy } from '@/lib/orders/tidy'
import { pauseShop, resumeShop } from '@/lib/selling'
import config from '@/payload.config'
import { DAY, HOUR, MINUTE, shopOpen, TRIAL, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** What becomes true although nobody does anything (12.4, 14.1): the alarms that depend on the time, and three mails. The clock stands at noon on Saturday, 26 December; both boutiques are open from Monday to Saturday, 10:00 to 19:00. */
let payload: Payload, w: World, MEERA: Actor
beforeAll(async () => {
  payload = await getPayload({ config: await config }); w = await shopOpen(payload)
  const { id } = await payload.create({ collection: 'users', data: { email: 'meera@clock.invalid', password: 'a-long-phrase-of-tests-1', name: 'Meera' } as never })
  MEERA = { kind: 'staff', id: id as number, name: 'Meera', role: 'editor' }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

const LONG = 300_000, FULL = 24610000
const run = async () => { const did = await tidy(w.deps); await w.quiet(); return did }
/** The alarms and the mails of an order that the clock has written, at this moment of India. */
const at = async (o: Pick<Order, 'id'>, when: string) => { w.clock.set(`${when}:00+05:30`); await run(); return (await w.trail(o.id, 'alarm', 'mail')).filter((l) => !['mail paid', 'mail house-order'].includes(l)) }
const RUNG = (code: string) => [`alarm ${code}`, 'mail house-alarm']
const bought = async (since: Partial<Order> = {}, x: Partial<Order> = {}) => w.bought(await w.piece(), x, since)
const house = async () => (await w.houseAlarms()).map((e) => e.what)

describe('a piece is sold, and nobody takes it out of the showcase', () => {
  it('while its boutique is open: two hours later, and once', async () => {
    const o = await bought()
    expect(await at(o, '2026-12-26T13:59')).toEqual([])
    expect(await at(o, '2026-12-26T14:00')).toEqual(RUNG('not-taken'))
    expect(await at(o, '2026-12-26T18:30')).toEqual(RUNG('not-taken'))
    expect(await at(o, '2026-12-28T17:00')).toEqual(RUNG('not-taken'))
  }, LONG)
  it('in the evening: when it opens on Monday, and once more two hours later', async () => {
    w.clock.set('2026-12-26T20:00:00+05:30')
    const o = await bought()
    expect(await at(o, '2026-12-27T14:00')).toEqual([])
    expect(await at(o, '2026-12-28T09:59')).toEqual([])
    expect(await at(o, '2026-12-28T10:04')).toEqual(RUNG('not-taken'))
    expect(await at(o, '2026-12-28T12:03')).toEqual(RUNG('not-taken'))
    expect(await at(o, '2026-12-28T12:04')).toEqual([...RUNG('not-taken'), 'mail house-alarm'])
    expect(await at(o, '2026-12-29T12:00')).toEqual([...RUNG('not-taken'), 'mail house-alarm'])
  }, LONG)
  it('half an hour before closing time: the rest of the two hours counts on Monday', async () => {
    w.clock.set('2026-12-26T18:30:00+05:30')
    const o = await bought()
    expect(await at(o, '2026-12-28T11:29')).toEqual([])
    expect(await at(o, '2026-12-28T11:30')).toEqual(RUNG('not-taken'))
    expect(await at(o, '2026-12-28T18:00')).toEqual(RUNG('not-taken'))
  }, LONG)
  it('the timer was dead in the morning: the first one comes late, and the second again two hours after it', async () => {
    w.clock.set('2026-12-26T20:00:00+05:30')
    const o = await bought()
    expect(await at(o, '2026-12-28T15:00')).toEqual(RUNG('not-taken'))
    expect(await at(o, '2026-12-28T16:59')).toEqual(RUNG('not-taken'))
    expect(await at(o, '2026-12-28T17:00')).toEqual([...RUNG('not-taken'), 'mail house-alarm'])
  }, LONG)
  it('the hours are those of the boutique in which it lies', async () => {
    const [kochi, calicut] = w.boutiques, change = (exceptions: object[]) => payload.update({ collection: 'boutiques', id: kochi.id, data: { exceptions } as never })
    await change([{ date: '2026-12-28T12:00:00.000Z', closed: true, note: 'Test' }])
    try {
      w.clock.set('2026-12-26T20:00:00+05:30')
      const here = await bought(), there = await bought()
      await w.write(there.id, { pieceCopy: { ...there.pieceCopy!, liesAt: calicut.id } })
      expect([await at(here, '2026-12-28T10:00'), await at(there, '2026-12-28T10:00')]).toEqual([[], RUNG('not-taken')])
      expect(await at(here, '2026-12-29T10:00')).toEqual(RUNG('not-taken'))
    } finally { await change([]) }
  }, LONG)
  it('not when somebody has taken it, or packs it, nor when it is made to order', async () => {
    const [taken, packed, made] = [await bought(), await bought({ packingAt: w.at(0) }), await w.bought(await w.piece({ availability: 'made-to-order' }), { madeToOrder: true })]
    await step(w.deps, taken.id, 'take', { boutique: String(w.boutiques[0].id) }, MEERA)
    for (const o of [taken, packed, made]) expect((await at(o, '2026-12-28T15:00')).filter((l) => l !== 'mail hello')).toEqual([])
  }, LONG)
  it('whoever takes it in between is not told again', async () => {
    w.clock.set('2026-12-26T20:00:00+05:30')
    const o = await bought()
    await at(o, '2026-12-28T10:00')
    await step(w.deps, o.id, 'take', { boutique: String(w.boutiques[0].id) }, MEERA)
    expect(await at(o, '2026-12-28T12:30')).toEqual(['alarm not-taken, ended', 'mail house-alarm', 'mail hello'])
  }, LONG)
})

describe('money that is owed, and nobody has begun to refund it', () => {
  const owed = (x: Partial<Order> = {}) => ({ state: 'cancelled' as const, closedAt: w.at(0), refundDue: FULL, refundBy: '2026-12-29T18:29:59.999Z', pieceHereAt: w.at(0), ...x })
  it('one working day after the end of the order, when the piece is here', async () => {
    const o = await bought(owed())
    expect(await at(o, '2026-12-28T23:59')).toEqual([])
    expect(await at(o, '2026-12-29T00:05')).toEqual(RUNG('refund-late'))
    expect(await at(o, '2026-12-30T12:00')).toEqual(RUNG('refund-late'))
  }, LONG)
  it('while the piece has not come back nobody has to refund it; the day counts from its return', async () => {
    const o = await bought(owed({ pieceHereAt: null }))
    expect(await at(o, '2026-12-30T12:00')).toEqual([])
    await step(w.deps, o.id, 'here', {}, MEERA)
    expect(await at(o, '2026-12-31T23:59')).toEqual([])
    expect(await at(o, '2027-01-01T00:05')).toEqual(RUNG('refund-late'))
  }, LONG)
  it('a parcel that got lost does not come back, and work that was not begun has made no piece', async () => {
    const lost = await bought(owed({ state: 'returned', returnWhy: 'lost', pieceHereAt: null })), made = await w.bought(await w.piece({ availability: 'made-to-order' }), { madeToOrder: true }, owed({ pieceHereAt: null }))
    for (const o of [lost, made]) expect(await at(o, '2026-12-29T00:05')).toEqual(RUNG('refund-late'))
  }, LONG)
  it('it ends as soon as Razorpay says that it was begun, also when no message came of it', async () => {
    const o = await bought(owed())
    await at(o, '2026-12-29T00:05')
    w.rzp.refund(o.paymentId!, FULL, 'pending')
    expect(await at(o, '2026-12-29T12:00')).toEqual(['alarm refund-late, ended', 'mail house-alarm'])
    expect(await w.row(o.id)).toMatchObject({ refundStartedAt: w.at(0), refundSeen: FULL, refunded: 0, refundedAt: null })
  }, LONG)
  it('not while a bank questions the payment: then nobody may refund it', async () => {
    const [open, lost] = [await bought(owed({ dispute: 'open' })), await bought(owed({ dispute: 'lost' }))]
    for (const o of [open, lost]) expect(await at(o, '2027-01-02T12:00')).toEqual([])
  }, LONG)
  it('a transfer has to be paid back by hand, and that is said as well', async () => {
    const o = await w.order(await w.piece(), owed({ byTransfer: true, paymentId: 'N123456789', paidAt: w.at(0), knownAt: w.at(0), paidAmount: FULL, number: 'TEST2627-0001' }))
    expect(await at(o, '2026-12-29T00:05')).toEqual(RUNG('refund-late'))
  }, LONG)
  it('late money that could not be used counts from the day on which it came, not from the end of the order', async () => {
    const o = await bought(owed({ number: null, closedAt: w.at(-5 * DAY), pieceHereAt: null }))
    expect(await at(o, '2026-12-28T23:59')).toEqual([])
    expect(await at(o, '2026-12-29T00:05')).toEqual(RUNG('refund-late'))
  }, LONG)
})

describe('a parcel', () => {
  const sent = (day: string, x: Partial<Order> = {}) => bought({ state: 'sent', sentAt: `2026-12-${day}T10:00:00.000Z`, ...x })
  it('that was sent seven days ago and has not arrived is missing', async () => {
    const [seven, six, here, collected] = [await sent('19'), await sent('20'), await sent('10', { state: 'delivered', deliveredAt: '2026-12-12T10:00:00.000Z' }), await sent('10', { delivery: 'collect', collectAt: w.boutiques[0].id })]
    expect([await at(seven, '2026-12-26T00:05'), await at(six, '2026-12-26T23:59')]).toEqual([RUNG('parcel-missing'), []])
    expect(await at(six, '2026-12-27T00:05')).toEqual(RUNG('parcel-missing'))
    for (const o of [here, collected]) expect(await at(o, '2026-12-27T10:00')).toEqual([])
  }, LONG)
  it('that is sent once more can get lost once more', async () => {
    const o = await sent('19')
    await at(o, '2026-12-26T12:00')
    await step(w.deps, o.id, 'came-back', {}, MEERA)
    await w.write(o.id, { state: 'sent', sentAt: '2026-12-27T10:00:00.000Z' })
    expect(await at(o, '2027-01-02T23:59')).toEqual(['alarm parcel-missing, ended', 'mail house-alarm'])
    expect(await at(o, '2027-01-03T00:05')).toEqual(['alarm parcel-missing, ended', 'mail house-alarm', ...RUNG('parcel-missing')])
  }, LONG)
  it('the days are those of the settings', async () => {
    await payload.updateGlobal({ slug: 'selling', data: { courierMissing: 3 }, context: { internal: true } })
    try { expect(await at(await sent('23'), '2026-12-26T12:00')).toEqual(RUNG('parcel-missing')) } finally { await payload.updateGlobal({ slug: 'selling', data: { courierMissing: 7 }, context: { internal: true } }) }
  }, LONG)
  it('ten days after sending the buyer is asked whether it has arrived, once', async () => {
    const [ten, nine] = [await sent('16'), await sent('17')]
    const asked = async (o: Order, when: string) => (await at(o, when)).filter((l) => l === 'mail arrived-ask').length
    expect([await asked(ten, '2026-12-26T00:05'), await asked(nine, '2026-12-26T23:59'), await asked(ten, '2026-12-30T12:00'), await asked(nine, '2026-12-30T12:00')]).toEqual([1, 0, 1, 1])
  }, LONG)
})

describe('a promised day that has passed', () => {
  it('is told to the buyer on the next day, and once', async () => {
    const o = await bought({ promisedFirst: '2026-12-27T06:30:00.000Z', promisedBy: '2026-12-27T06:30:00.000Z', handler: MEERA.kind === 'staff' ? MEERA.id : null })
    expect(await at(o, '2026-12-27T23:59')).toEqual([])
    expect(await at(o, '2026-12-28T00:05')).toEqual(['mail late'])
    expect(await at(o, '2026-12-30T12:00')).toEqual(['mail late'])
  }, LONG)
  it('counts from the first promise, also when another day was agreed', async () => {
    const o = await bought({ promisedFirst: '2026-12-27T06:30:00.000Z', promisedBy: '2027-01-20T06:30:00.000Z', packingAt: w.at(0) })
    expect(await at(o, '2026-12-28T00:05')).toEqual(['mail late'])
  }, LONG)
  it('not when it waits at the boutique since before that day', async () => {
    const o = await bought({ state: 'sent', delivery: 'collect', collectAt: w.boutiques[0].id, sentAt: w.at(0), promisedFirst: '2026-12-27T06:30:00.000Z' })
    expect(await at(o, '2026-12-30T12:00')).toEqual([])
  }, LONG)
})

describe('the shop', () => {
  it('more than five pieces are held by unpaid orders: once a day, and yesterday’s is over then', async () => {
    const orders = [] as Order[], more = async (x: Partial<Order> = {}) => { orders.push(await w.linked(await w.piece(), x)) }
    for (let i = 0; i < 5; i++) await more()
    await more({ byTransfer: true }); await run()
    expect(await house()).toEqual([])
    await more(); await run(); await run()
    expect((await w.houseAlarms()).map((e) => [e.what, e.ids])).toEqual([['many-holds', { count: 6 }]])
    for (const o of orders) await w.write(o.id, { payBy: w.at(3 * DAY), holdUntil: w.at(3 * DAY) })
    w.clock.pass(DAY); await run()
    expect((await w.houseAlarms()).filter((e) => e.what === 'many-holds').map((e) => e.at)).toEqual([w.at(0)])
  }, LONG)
  it('the open shop has closed itself: once a day, with what is missing, until it is open again or somebody has closed it', async () => {
    const live = { VERCEL_ENV: 'production', RAZORPAY_KEY_ID: 'rzp_live_made_up' }
    for (const [k, v] of Object.entries(live)) vi.stubEnv(k, v)
    try {
      await run(); await run()
      const [e, ...more] = await w.houseAlarms()
      expect([e.what, more, e.ids?.missing]).toEqual(['closed-itself', [], expect.arrayContaining(['The timer is not set (CRON_SECRET).'])])
      w.clock.pass(DAY); await run()
      expect((await w.houseAlarms()).map((x) => [x.what, x.at])).toEqual([['closed-itself', w.at(0)]])
      await payload.updateGlobal({ slug: 'selling', data: { on: false }, context: { internal: true } })
      await run()
      expect(await house()).toEqual([])
    } finally { for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v); await payload.updateGlobal({ slug: 'selling', data: { on: true }, context: { internal: true } }) }
  }, LONG)
  it('in a trial what is missing closes nothing; a pause does', async () => {
    await run()
    expect(await house()).toEqual([])
    await pauseShop(payload, 'Live mode is disabled.')
    await run()
    expect((await w.houseAlarms()).map((e) => [e.what, e.ids?.missing])).toEqual([['closed-itself', ['Razorpay refused to make payment links: Live mode is disabled.']]])
    await resumeShop(payload); await run()
    expect(await house()).toEqual([])
  }, LONG)
  it('two orders in a row became paid through the timer: the messages may be switched off', async () => {
    const paid = async (settledBy: Order['settledBy'], x: Partial<Order> = {}) => { w.clock.pass(MINUTE); return bought({ settledBy, handler: MEERA.kind === 'staff' ? MEERA.id : null, ...x }) }
    await paid('timer'); await run()
    expect(await house(), 'one alone').toEqual([])
    await paid('timer'); w.clock.pass(DAY); await run()
    expect(await house(), 'two, but a day ago').toEqual([])
    await paid('timer'); await paid('message'); await paid('timer'); await run()
    expect(await house()).toEqual([])
    // A transfer, and money that came late, say nothing about messages.
    await paid('staff', { byTransfer: true, paymentId: 'N1' }); await paid('timer', { paidLate: true }); await run()
    expect(await house()).toEqual([])
    await paid('timer'); await run(); await run()
    expect(await house()).toEqual(['messages-off'])
    const { docs: [e] } = await payload.find({ collection: 'order-events', where: { what: { equals: 'messages-off' } } })
    await payload.db.updateOne({ collection: 'order-events', id: e.id, data: { doneAt: w.at(0) } } as never)
    // Nothing new has happened since, so nobody is told a second time.
    w.clock.pass(3 * HOUR); await run(); w.clock.pass(DAY); await run()
    expect(await house()).toEqual([])
  }, LONG)
  it('in the morning the house reads what is open: at half past nine, on days on which it works', async () => {
    const daily = async (when: string) => { w.clock.set(`${when}:00+05:30`); await run(); return (await payload.find({ collection: 'order-events', where: { what: { equals: 'house-daily' } }, sort: 'id' })).docs.map((e) => [e.to, e.at]) }
    expect(await daily('2026-12-26T12:00')).toEqual([])
    await bought({ handler: MEERA.kind === 'staff' ? MEERA.id : null })
    expect(await daily('2026-12-26T12:10')).toEqual([['house', '2026-12-26T06:40:00.000Z']])
    expect(await daily('2026-12-27T12:00')).toHaveLength(1) // Sunday
    expect(await daily('2026-12-28T09:29')).toHaveLength(1)
    expect(await daily('2026-12-28T09:30')).toEqual([['house', '2026-12-26T06:40:00.000Z'], ['house', '2026-12-28T04:00:00.000Z']])
    expect(await daily('2026-12-28T18:00')).toHaveLength(2)
  }, LONG)
  it('what belongs to the other kind of shop is left alone: a trial writes to no real buyer', async () => {
    const o = await w.order(await w.piece(), { mode: 'live', state: 'paid', promisedFirst: '2026-12-20T06:30:00.000Z' })
    expect(await at(o, '2026-12-28T15:00')).toEqual([])
    // Nor does the house read about it in the morning, as if it stood in this shop.
    expect((await payload.count({ collection: 'order-events', where: { what: { equals: 'house-daily' } } })).totalDocs).toBe(0)
  }, LONG)
  it('one that fails holds up none after it, at most fifty come at a time, and in the end the failure is told', async () => {
    const been: number[] = [], rows = Array.from({ length: 60 }, (_, n) => ({ id: n })), one = (failing: number[]) => async ({ id }: { id: number }) => { if (failing.includes(id)) throw new Error(`No ${id}`); been.push(id); return id % 2 === 0 }
    await expect(each(w.deps, rows.slice(0, 5), one([0, 3]))).rejects.toThrow('No 0')
    expect(been).toEqual([1, 2, 4])
    // Only those count for which there was something to do.
    expect([await each(w.deps, rows, one([]), 20), been.length]).toEqual([20, 3 + 39])
    expect(await each(w.deps, rows, async () => true)).toBe(50)
  })
})
