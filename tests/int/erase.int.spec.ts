import { sql } from '@payloadcms/db-postgres/drizzle'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Complaint, Enquiry, NewEvent, Order } from '@/lib/orders/contract'
import { claim } from '@/lib/orders/claim'
import { holderOf, lockOf, together } from '@/lib/orders/rules'
import { tidy } from '@/lib/orders/tidy'
import config from '@/payload.config'
import { DAY, HOUR, MINUTE, shopOpen, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** What is deleted, and when (14.3), through the timer as the host calls it. */
let payload: Payload, w: World
const logged: unknown[] = []
beforeAll(async () => {
  payload = await getPayload({ config: await config }); w = await shopOpen(payload)
  vi.spyOn(payload.logger, 'error').mockImplementation(((...what: unknown[]) => { logged.push(what) }) as never)
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(async () => { for (const collection of ['complaints', 'enquiries', 'audit-log'] as const) await payload.db.deleteMany({ collection, where: {} }); await w.forget(); logged.length = 0 })

const LONG = 300_000, FULL = 24610000
const run = async (when?: string) => { if (when) w.clock.set(when); const did = await tidy(w.deps); await w.quiet(); return did }
const db = () => (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } }).drizzle
const there = async (collection: 'orders' | 'complaints' | 'enquiries', id: number) => (await payload.count({ collection, where: { id: { equals: id } } })).totalDocs === 1
const lines = async (id: number) => (await payload.count({ collection: 'order-events', where: { order: { equals: id } } })).totalDocs
/** What the record of changes, which is kept for ever, says about everything that was deleted. */
const record = async () => (await payload.find({ collection: 'audit-log', where: { action: { equals: 'deleted' } }, sort: 'id', pagination: false })).docs.map((d) => `${d.area} ${d.title ?? d.document}`)
const write = (e: NewEvent) => together(payload, (t) => t.write({ at: w.at(0), ...e }))
/** An order whose time ran out just now, and nobody has paid. */
const over = async (x: Partial<Order> = {}) => w.order(await w.piece(), { state: 'expired', holdsPiece: null, closedAt: w.at(0), ...x }, [{ kind: 'step', what: 'place' }, { kind: 'step', what: 'expire' }])
const bought = async (since: Partial<Order> = {}, x: Partial<Order> = {}) => w.bought(await w.piece(), x, { handler: null, packingAt: w.at(0), ...since })
const complaint = async (x: Partial<Complaint> = {}) => { const { id } = await payload.create({ collection: 'complaints', data: { name: 'Test Buyer', phone: '+91 98000 11111', text: 'The clasp is loose.', state: 'new' } as never }); await payload.db.updateOne({ collection: 'complaints', id, data: x } as never); return id as number }
const enquiry = async (updatedAt: string) => { const { id } = await payload.create({ collection: 'enquiries', data: { name: 'Test Visitor', phone: '+91 98000 22222', status: 'done' } as never }); await payload.db.updateOne({ collection: 'enquiries', id, data: { updatedAt } } as never); return id as number }

describe('the trace of a connection', () => {
  it('goes after a day, from orders and from complaints', async () => {
    const o = await bought({ sender: 'made-up-trace', createdAt: w.at(0) } as never), c = await complaint({ sender: 'made-up-trace', createdAt: w.at(0) })
    const kept = async () => [(await w.row(o.id)).sender, (await payload.findByID({ collection: 'complaints', id: c, showHiddenFields: true })).sender]
    w.clock.pass(DAY - MINUTE); await run()
    expect(await kept()).toEqual(['made-up-trace', 'made-up-trace'])
    w.clock.pass(MINUTE); expect((await run()).done).toMatchObject({ 'Traces of connections deleted': 2 })
    expect(await kept()).toEqual([null, null])
  }, LONG)
})

describe('PAN and date of birth', () => {
  const PAN = { needsPan: true, panSealed: 'v1.number', dobSealed: 'v1.birth', panTail: '234F', panName: 'Test Buyer' }, ALL = ['v1.number', 'v1.birth', '234F', 'Test Buyer'], NOTHING = [null, null, null, null]
  const pan = async (o: Pick<Order, 'id'>) => { const r = await w.row(o.id); return [r.panSealed, r.dobSealed, r.panTail, r.panName] }
  it('the date of birth goes as soon as the number is checked', async () => {
    const [open, checked] = [await bought(PAN), await bought({ ...PAN, panProof: 'pan', panProofAt: w.at(0) })]
    await run()
    expect([await pan(open), await pan(checked)]).toEqual([ALL, ['v1.number', null, '234F', 'Test Buyer']])
  }, LONG)
  it('the number goes thirty days after delivery, ninety days after sending whatever was pressed, and thirty days after a refund', async () => {
    const proof = { panProof: 'pan' as const, panProofAt: w.at(0) }, back = { state: 'cancelled' as const, closedAt: w.at(0), refundDue: FULL, refunded: FULL, refundSeen: FULL }
    const [delivered, sent, refunded, owed] = [await bought({ ...PAN, ...proof, state: 'delivered', sentAt: w.at(-2 * DAY), deliveredAt: w.at(0) }), await bought({ ...PAN, ...proof, state: 'sent', sentAt: w.at(-60 * DAY + HOUR) }), await bought({ ...PAN, ...back, refundedAt: w.at(0) }), await bought({ ...PAN, ...back, refunded: 0, refundSeen: 0 })]
    await w.write(delivered.id, { dobSealed: null }); await w.write(sent.id, { dobSealed: null })
    w.clock.pass(30 * DAY - MINUTE); await run()
    expect(await Promise.all([delivered, sent, refunded, owed].map(pan))).toEqual([['v1.number', null, '234F', 'Test Buyer'], ['v1.number', null, '234F', 'Test Buyer'], ALL, ALL])
    w.clock.pass(MINUTE); await run()
    expect(await Promise.all([delivered, sent, refunded, owed].map(pan))).toEqual([NOTHING, ['v1.number', null, '234F', 'Test Buyer'], NOTHING, ALL])
    // That it was checked, and when, stays: the bill was made with it.
    expect(await w.row(delivered.id)).toMatchObject({ panProof: 'pan', panProofAt: w.at(-30 * DAY) })
    w.clock.pass(HOUR); await run()
    expect(await pan(sent)).toEqual(NOTHING)
  }, LONG)
  it('a number that is typed in this moment is not the one that goes', async () => {
    const o = await bought({ ...PAN, panProof: 'pan', panProofAt: w.at(0) }), real = payload.db.updateOne.bind(payload.db)
    const spy = vi.spyOn(payload.db, 'updateOne').mockImplementation((async (args: { data: Partial<Order> }) => {
      if ('dobSealed' in args.data && args.data.dobSealed === null) { spy.mockRestore(); await w.write(o.id, { panSealed: 'v1.other', dobSealed: 'v1.otherbirth', panProof: null }) }
      return real(args as never)
    }) as never)
    try { await run() } finally { spy.mockRestore() }
    expect(await pan(o)).toEqual(['v1.other', 'v1.otherbirth', '234F', 'Test Buyer'])
  }, LONG)
})

describe('an order that was never paid', () => {
  it('goes with its lines after the days that its page names, and nobody writes that down', async () => {
    const o = await over()
    w.clock.pass(7 * DAY - MINUTE); await run()
    expect([await there('orders', o.id), await lines(o.id)]).toEqual([true, 2])
    w.clock.pass(MINUTE); expect((await run()).done).toMatchObject({ 'Orders deleted': 1 })
    expect([await there('orders', o.id), (await payload.count({ collection: 'order-events', where: { what: { in: ['place', 'expire'] } } })).totalDocs, await record()]).toEqual([false, 0, []])
  }, LONG)
  it('from 13 May 2027 after a year', async () => {
    w.clock.set('2027-05-10T12:00:00+05:30')
    const o = await over()
    await run('2028-05-09T11:59:00+05:30')
    expect(await there('orders', o.id)).toBe(true)
    await run('2028-05-09T12:00:00+05:30')
    expect(await there('orders', o.id)).toBe(false)
  }, LONG)
  it('stays while somebody has something to do with it: an open alarm, a question to Razorpay, a complaint, or money', async () => {
    const [alarm, asked, told, paid, plain] = [await over(), await over(), await over(), await over({ paymentId: 'N-1', paidAmount: FULL, paidAt: w.at(0), knownAt: w.at(0), refundDue: FULL, refundBy: w.at(DAY) }), await over()]
    await write({ order: alarm.id, kind: 'alarm', what: 'wrong-amount' })
    const c = await complaint({ order: told.id })
    w.clock.pass(8 * DAY); await w.write(asked.id, { nextAskAt: w.at(DAY) }); await run()
    expect(await Promise.all([alarm, asked, told, paid, plain].map((o) => there('orders', o.id)))).toEqual([true, true, true, true, false])
    expect([await there('complaints', c), await lines(told.id)]).toEqual([true, 2])
  }, LONG)
  it('that has just been paid after all stays, whole', async () => {
    const o = await over(), real = payload.db.updateOne.bind(payload.db)
    const spy = vi.spyOn(payload.db, 'updateOne').mockImplementation((async (args: { collection: string; data: Partial<Order> }) => {
      if (args.collection === 'orders' && 'createdAt' in args.data) { spy.mockRestore(); await w.write(o.id, { paymentId: 'pay_MadeUpInThisMoment', paidAt: w.at(0), knownAt: w.at(0) }) }
      return real(args as never)
    }) as never)
    w.clock.pass(8 * DAY)
    try { await run() } finally { spy.mockRestore() }
    expect([await there('orders', o.id), await lines(o.id)]).toEqual([true, 2])
  }, LONG)
  it('one that cannot go holds up none of the others, and loses nothing', async () => {
    const [stays, goes] = [await over(), await over()]
    await db().execute(sql.raw(`create or replace function stays() returns trigger as $$ begin if old.id = ${stays.id} then raise exception 'It stays: Test Buyer'; end if; return old; end $$ language plpgsql; create trigger stays before delete on orders for each row execute function stays()`))
    w.clock.pass(8 * DAY)
    try { expect((await run()).left).toEqual(['Orders deleted: a fault of the site.']) } finally { await db().execute(sql.raw('drop trigger stays on orders; drop function stays()')) }
    expect([await there('orders', stays.id), await lines(stays.id), await there('orders', goes.id)]).toEqual([true, 2, false])
    expect(JSON.stringify(logged)).toContain(`"id":${stays.id}`)
    expect(JSON.stringify(logged)).not.toContain('Test Buyer')
    expect((await run()).left).toEqual([])
    expect(await there('orders', stays.id)).toBe(false)
  }, LONG)
  it('nor when the site itself stumbles between its lines and the order', async () => {
    const o = await over(), stumbles = vi.spyOn(payload, 'delete').mockRejectedValueOnce(new Error('Halfway'))
    w.clock.pass(8 * DAY)
    try { expect((await run()).left).toEqual(['Orders deleted: a fault of the site.']) } finally { stumbles.mockRestore() }
    expect([await there('orders', o.id), await lines(o.id)]).toEqual([true, 2])
  }, LONG)
})

describe('an order that was paid', () => {
  it('goes after seven full tax years, and its number stays in the record of changes', async () => {
    const o = await bought({ state: 'delivered', deliveredAt: w.at(DAY), proofAt: w.at(DAY), madeToOrder: true, holdsPiece: null })
    await run('2034-03-31T23:59:00+05:30')
    expect(await there('orders', o.id)).toBe(true)
    await run('2034-04-01T00:00:00+05:30')
    expect([await there('orders', o.id), await record()]).toEqual([false, [`orders ${o.number}`]])
  }, LONG)
  it('its piece stays sold: a bare row keeps it, in which nobody is named', async () => {
    const piece = await w.piece(), o = await w.bought(piece, {}, { state: 'delivered', packingAt: w.at(0), deliveredAt: w.at(DAY), proofAt: w.at(DAY) })
    await run('2034-04-01T00:00:00+05:30')
    const now = (await holderOf(payload, piece.id, 'test'))!
    expect([await there('orders', o.id), lockOf(now).state]).toEqual([false, 'sold'])
    expect(JSON.stringify(now)).not.toMatch(new RegExp(['Test Buyer', 'buyer@', '98000', 'pay_', o.reference, o.token, o.number].join('|')))
    expect(Object.entries(now).filter(([k, v]) => v && /buyer|phone|address|town|pin|amount|paid|link|terms|price/i.test(k))).toEqual([])
    // And nobody can sell it a second time in the boutique either.
    expect(await claim(w.deps, piece.id, 'sold', { note: 'x' }, { kind: 'staff', id: 1, name: 'Meera', role: 'editor' })).toMatchObject({ ok: false, code: 'not-now' })
  }, LONG)
  it('a complaint goes with it once it was settled three years ago, and keeps it until then', async () => {
    const [settled, open] = [await bought({ state: 'delivered', deliveredAt: w.at(DAY), proofAt: w.at(DAY) }), await bought({ state: 'delivered', deliveredAt: w.at(DAY), proofAt: w.at(DAY) })]
    const [a, b] = [await complaint({ order: settled.id, state: 'settled', settledAt: '2030-01-01T06:30:00.000Z' }), await complaint({ order: open.id })]
    await write({ complaint: a, kind: 'mail', what: 'complaint', doneAt: w.at(0) })
    // Its three years are over, those of the order are not.
    await run('2033-06-01T12:00:00+05:30'); expect([await there('orders', settled.id), await there('complaints', a)]).toEqual([true, true])
    await run('2034-04-02T00:00:00+05:30')
    expect([await there('orders', settled.id), await there('complaints', a), await there('orders', open.id), await there('complaints', b)]).toEqual([false, false, true, true])
    expect((await payload.count({ collection: 'order-events', where: { what: { equals: 'complaint' } } })).totalDocs).toBe(0)
    expect(await record()).toEqual([`complaints ${a}`, `orders ${settled.number}`])
  }, LONG)
})

describe('what belongs to no order', () => {
  it('a complaint goes three years after it was settled; an open one never', async () => {
    const [settled, open] = [await complaint({ state: 'settled', settledAt: '2027-01-01T06:30:00.000Z' }), await complaint()]
    await write({ complaint: settled, kind: 'mail', what: 'complaint', doneAt: w.at(0) })
    await run('2030-01-01T11:59:00+05:30')
    expect(await there('complaints', settled)).toBe(true)
    await run('2030-01-01T12:00:00+05:30')
    expect([await there('complaints', settled), await there('complaints', open), (await payload.count({ collection: 'order-events', where: { what: { equals: 'complaint' } } })).totalDocs]).toEqual([false, true, 0])
  }, LONG)
  it('a line goes after seven full tax years', async () => {
    await write({ kind: 'message', what: 'payment.captured', key: 'msg:old', doneAt: w.at(0) })
    const left = async () => (await payload.count({ collection: 'order-events', where: { key: { equals: 'msg:old' } } })).totalDocs
    await run('2034-03-31T23:59:00+05:30'); expect(await left()).toBe(1)
    await run('2034-04-01T00:00:00+05:30'); expect(await left()).toBe(0)
  }, LONG)
  it('an enquiry goes thirteen months after its last change, and the record names nobody', async () => {
    const [old, young] = [await enquiry('2025-11-26T06:30:00.000Z'), await enquiry('2025-11-26T06:31:00.000Z')]
    expect((await run()).done).toMatchObject({ 'Enquiries deleted': 1 })
    expect([await there('enquiries', old), await there('enquiries', young)]).toEqual([false, true])
    expect(await record()).toEqual([`enquiries ${old}`])
  }, LONG)
  it('without a number of months enquiries stay', async () => {
    const old = await enquiry('2020-11-26T06:30:00.000Z')
    await payload.updateGlobal({ slug: 'selling', data: { enquiryMonths: null }, context: { internal: true } })
    await run(); expect(await there('enquiries', old)).toBe(true)
    await payload.updateGlobal({ slug: 'selling', data: { enquiryMonths: 13 }, context: { internal: true } })
    await run(); expect(await there('enquiries', old)).toBe(false)
  }, LONG)
  it('an enquiry that somebody opens again in this moment stays', async () => {
    const id = await enquiry('2025-01-01T06:30:00.000Z'), real = payload.db.updateOne.bind(payload.db)
    const spy = vi.spyOn(payload.db, 'updateOne').mockImplementation((async (args: { collection: string }) => {
      if (args.collection === 'enquiries') { spy.mockRestore(); await payload.update({ collection: 'enquiries', id, data: { status: 'in-hand' } }) }
      return real(args as never)
    }) as never)
    try { await run() } finally { spy.mockRestore() }
    expect((await payload.findByID({ collection: 'enquiries', id }) as Enquiry).status).toBe('in-hand')
  }, LONG)
  it('at most fifty in one run, the oldest first', async () => {
    const all: number[] = []
    for (let i = 0; i < 53; i++) all.push(await enquiry(new Date(Date.parse('2025-06-01T06:30:00.000Z') - i * DAY).toISOString()))
    expect((await run()).done).toMatchObject({ 'Enquiries deleted': 50 })
    expect(await Promise.all(all.slice(0, 4).map((id) => there('enquiries', id)))).toEqual([true, true, true, false])
    expect((await run()).done).toMatchObject({ 'Enquiries deleted': 3 })
  }, LONG)
})
