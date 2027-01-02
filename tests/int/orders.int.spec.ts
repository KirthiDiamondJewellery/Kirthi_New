import { inspect } from 'node:util'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AlarmCode, NewEvent, Order, State, T } from '@/lib/orders/contract'
import { clashOf, holderOf, lockKey, moveOrder, newReference, newToken, openAlarms, openOrders, orderNow, together } from '@/lib/orders/rules'
import config from '@/payload.config'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** What the database itself keeps, whatever our code does; the one way to write; the one way to read; and who sees any of it. */
let payload: Payload
const token: Record<string, string> = {}
let n = 0
const NOW = '2026-12-25T09:00:00.000Z'
const row = (x: Partial<Order> = {}): Partial<Order> => ({ title: 'Lotus ring', mode: 'live', state: 'awaiting', reference: newReference(), token: newToken(), amount: 24610000, ...x })
const paid = (x: Partial<Order> = {}): Partial<Order> => ({ paidAmount: 24610000, paymentId: `pay_${++n}`, paidAt: NOW, number: `W2627-${String(n).padStart(4, '0')}`, ...x })
const make = (x: Partial<Order>, events: NewEvent[] = []) => together(payload, async (t) => { const o = await t.make(row(x)); for (const e of events) await t.write({ ...e, order: o.id }); return o })
/** The name of the rule that refused, or "stored". */
const says = async (work: () => Promise<unknown>) => { try { return (await work()) === null ? 'somebody was faster' : 'stored' } catch (e) { return (e as { cause?: { constraint?: string } }).cause?.constraint ?? clashOf(e) ?? (e as Error).message } }
const step = (what: string): NewEvent => ({ kind: 'step', what, byWhom: 'Buyer' }), mail = (what: string): NewEvent => ({ kind: 'mail', what, to: 'buyer', dueAt: NOW })
const stored = async (id: number) => (await orderNow(payload, { id }))!.order
const lines = async (id: number) => (await orderNow(payload, { id }))!.events.map((e) => `${e.kind} ${e.what}`).sort()
const count = async () => [(await payload.count({ collection: 'orders' })).totalDocs, (await payload.count({ collection: 'order-events' })).totalDocs]

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'] as const) {
    const account = { email: `${role}@orders.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, name: role === 'editor' ? 'Meera' : undefined, role } })
    token[role] = ((await (await handleEndpoints({ config, request: new Request('http://localhost/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).json()) as { token: string }).token
  }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('the database refuses', () => {
  it('a piece that is promised without its lock, and a free one that still has it', async () => {
    const STATES: State[] = ['awaiting', 'expired', 'cancelled', 'paid', 'making', 'sent', 'delivered', 'returned', 'held', 'sold', 'released']
    const taken: Record<string, string> = {}
    for (const state of STATES) for (const lock of [true, false]) taken[`${state}${lock ? ', locked' : ''}`] = await says(() => make({ state, ...(['paid', 'making', 'sent', 'delivered', 'returned'].includes(state) ? paid() : {}), holdsPiece: lock ? `9${++n}` : null }))
    const no = 'orders_live_holds_piece', yes = 'stored'
    expect(taken).toEqual({
      awaiting: no, 'awaiting, locked': yes, expired: yes, 'expired, locked': no, cancelled: yes, 'cancelled, locked': yes, paid: no, 'paid, locked': yes, making: no, 'making, locked': no, sent: no, 'sent, locked': yes,
      delivered: no, 'delivered, locked': yes, returned: yes, 'returned, locked': yes, held: no, 'held, locked': yes, sold: no, 'sold, locked': yes, released: yes, 'released, locked': no,
    })
    // A piece made to order can be ordered by anybody at any time, so nobody holds it.
    expect([await says(() => make({ madeToOrder: true })), await says(() => make({ madeToOrder: true, state: 'making', ...paid() })), await says(() => make({ madeToOrder: true, holdsPiece: '13' }))]).toEqual([yes, yes, no])
  })
  it('a second lock on a piece, and whoever comes second is told so', async () => {
    const first = await make({ holdsPiece: '7' }), before = await count()
    expect([await says(() => make({ holdsPiece: '7' })), await count()]).toEqual(['holdsPiece', before])
    const late = await make({ state: 'expired' })
    const comesBack = () => moveOrder(payload, { id: late!.id, state: 'expired' }, { state: 'paid', holdsPiece: '7', ...paid() })
    expect([await says(comesBack), (await stored(late!.id)).state]).toEqual(['orders_holds_piece_idx', 'expired'])
    await moveOrder(payload, { id: first!.id, state: 'awaiting' }, { state: 'expired', holdsPiece: null })
    expect(await says(comesBack)).toBe('stored')
  })
  it('“paid” without a payment, with another amount, without its number or its time', async () => {
    const says1 = (x: Partial<Order>) => says(() => make({ state: 'paid', holdsPiece: `5${++n}`, ...x })), no = 'orders_money_has_payment'
    expect([await says1({}), await says1(paid({ paidAmount: 24609999 })), await says1(paid({ number: null })), await says1(paid({ paidAt: null })), await says1(paid({ amount: null, paidAmount: null })), await says1(paid())]).toEqual([no, no, no, no, no, 'stored'])
    const w = await make({ holdsPiece: '9' })
    // Money of a wrong amount is written down on the waiting order. It never makes it a paid one.
    expect(await says(() => moveOrder(payload, { id: w!.id, state: 'awaiting' }, { paymentId: 'pay_odd', paidAmount: 100, paidAt: NOW, attempt: 'wrong' }))).toBe('stored')
    expect(await says(() => moveOrder(payload, { id: w!.id, state: 'awaiting' }, { state: 'paid', number: 'W2627-0999' }))).toBe(no)
  })
  it('“paid” with nothing written where the payment or the number stands, or with nothing paid', async () => {
    const no = 'orders_money_has_payment', odd: Partial<Order>[] = [{ paymentId: '' }, { paymentId: ' ' }, { number: '' }, { amount: 0, paidAmount: 0 }, { amount: -1, paidAmount: -1 }]
    for (const x of odd) expect([x, await says(() => make({ state: 'paid', holdsPiece: `5${++n}`, ...paid(x) }))]).toEqual([x, no])
  })
  it('a lock that names another piece than its row', async () => {
    const piece = await payload.create({ collection: 'pieces', data: { name: 'Lotus ring', _status: 'draft' } as never }), no = 'orders_live_holds_piece', own = (mode: Order['mode']) => lockKey(mode, piece.id)
    for (const [mode, holdsPiece] of [['live', `${piece.id + 1}`], ['live', ''], ['live', `0${piece.id}`], ['test', `test-${piece.id + 1}`], ['test', 'test-']] as const) expect([mode, holdsPiece, await says(() => make({ mode, piece: piece.id, holdsPiece }))]).toEqual([mode, holdsPiece, no])
    const o = await make({ piece: piece.id, holdsPiece: own('live') })
    expect([await says(() => make({ mode: 'test', piece: piece.id, holdsPiece: own('test') })), await says(() => moveOrder(payload, { id: o!.id, state: 'awaiting' }, { holdsPiece: `${piece.id + 1}` }))]).toEqual(['stored', no])
  })
  it('a trial that holds a real piece or takes a real number, and the other way round', async () => {
    const no = 'orders_test_stays_test', test = { mode: 'test' as const }
    expect(await Promise.all([says(() => make({ ...test, holdsPiece: '501' })), says(() => make({ holdsPiece: 'test-501' })), says(() => make({ ...test, state: 'paid', holdsPiece: 'test-502', ...paid() })), says(() => make({ state: 'paid', holdsPiece: '503', ...paid({ number: 'TEST-0001' }) }))])).toEqual([no, no, no, no])
    expect([lockKey('test', 504), lockKey('live', 504)]).toEqual(['test-504', '504'])
    // A trial never stands in the way of a real order for the same piece.
    expect([await says(() => make({ ...test, holdsPiece: lockKey('test', 504) })), await says(() => make({ holdsPiece: lockKey('live', 504) })), await says(() => make({ ...test, state: 'paid', holdsPiece: 'test-505', ...paid({ number: 'TEST-0001' }) }))]).toEqual(['stored', 'stored', 'stored'])
  })
  it('a row that does not say its state, or whether it is a trial', async () => {
    const { rows } = await (payload.db as unknown as { pool: { query: (q: string) => Promise<{ rows: { column_name: string }[] }> } }).pool.query(`select column_name from information_schema.columns where table_name = 'orders' and is_nullable = 'NO' order by 1`)
    expect(rows.map((r) => r.column_name)).toEqual(expect.arrayContaining(['mode', 'reference', 'state', 'token']))
    for (const x of ['state', 'mode'] as const) expect(await says(() => make({ holdsPiece: `6${++n}`, [x]: null }))).toMatch(/invalid/)
  })
  it('one payment, number, link, reference, address or key twice, and names it, whether a row is made or changed', async () => {
    const one = await make({ holdsPiece: '21', state: 'paid', ...paid(), linkId: 'plink_1' }), other = await make({ holdsPiece: '22' })
    const clash = async (work: () => Promise<unknown>) => { try { await work(); return 'stored' } catch (e) { return clashOf(e) } }
    for (const name of ['holdsPiece', 'number', 'paymentId', 'linkId', 'reference', 'token'] as const) {
      const same = { [name]: one![name] }
      expect([name, await clash(() => make({ state: 'cancelled', ...same })), await clash(() => moveOrder(payload, { id: other!.id, state: 'awaiting' }, same))]).toEqual([name, name, name])
    }
    const ring = () => together(payload, (t) => t.write({ kind: 'alarm', what: 'dispute', key: 'alarm:dispute:disp_1', order: one!.id }))
    expect([await clash(ring), await clash(ring)]).toEqual(['stored', 'key'])
    expect([await clash(() => make({ holdsPiece: null })), clashOf(new Error('Something else')), clashOf(null)]).toEqual(['rule', null, null])
  })
  it('without a word about the buyer, whoever prints the refusal', async () => {
    const o = await make({ state: 'expired', buyerName: 'Anitha Raman', buyerEmail: 'anitha@buyer.invalid', panSealed: 'sealed-pan' })
    const refused = [await moveOrder(payload, { id: o!.id, state: 'expired' }, { state: 'paid' }).catch((e: Error) => e), await moveOrder(payload, { id: o!.id, state: 'expired' }, { token: (await make({ state: 'expired' }))!.token }).catch((e: Error) => e)]
    expect(refused.map(clashOf)).toEqual(['rule', 'token'])
    const printed = inspect(refused, { depth: 9 })
    expect(printed).toContain('orders_live_holds_piece')
    expect(['Anitha Raman', 'anitha@buyer.invalid', 'sealed-pan', o!.token].filter((word) => printed.includes(word))).toEqual([])
    expect(printed).not.toMatch(/[0-9a-f]{40}/)
  })
})

describe('what belongs together is written together', () => {
  /** A connection that breaks at the last word: the database drops the step, and the caller hears of a fault. */
  const breakAtCommit = () => {
    type Client = { query: (q: string | { text: string }, ...more: unknown[]) => Promise<unknown> }
    const pool = (payload.db as unknown as { pool: { connect: () => Promise<Client> } }).pool, connect = pool.connect.bind(pool)
    vi.spyOn(pool, 'connect').mockImplementationOnce(async () => {
      const client = await connect(), query = client.query
      client.query = async function (q, ...more) {
        if (!/^commit/i.test(typeof q === 'string' ? q : q.text)) return query.call(client, q, ...more)
        client.query = query
        await query.call(client, 'rollback')
        throw Object.assign(new Error('Connection terminated unexpectedly'), { code: '08006' })
      }
      return client
    })
  }
  it('an order, its line and its mail', async () => {
    const o = await make({ holdsPiece: '31' }, [step('place'), mail('waiting')])
    expect([o!.state, o!.token.length, await lines(o!.id)]).toEqual(['awaiting', 40, ['mail waiting', 'step place']])
  })
  it('nothing at all when one of them is refused, or when the connection breaks at COMMIT', async () => {
    const before = await count()
    expect(await says(() => make({ holdsPiece: '31' }, [step('place'), mail('waiting')]))).toBe('holdsPiece')
    expect(await says(() => make({ holdsPiece: '32' }, [step('place'), { ...mail('waiting'), what: null as never }]))).toMatch(/invalid/)
    breakAtCommit()
    expect(await says(() => make({ holdsPiece: '32' }, [step('place'), mail('waiting')]))).not.toBe('stored')
    expect(await count()).toEqual(before)
    // Afterwards it can be done, and nothing of the broken step is left in the way.
    const o = await make({ holdsPiece: '32' }, [step('place')])
    breakAtCommit()
    await expect(moveOrder(payload, { id: o!.id, state: 'awaiting' }, { state: 'expired', holdsPiece: null }, [step('expire'), mail('time-over')])).rejects.toThrow()
    expect([(await stored(o!.id)).state, await lines(o!.id)]).toEqual(['awaiting', ['step place']])
    expect(Object.keys((payload.db as unknown as { sessions: object }).sessions)).toEqual([])
  })
  it('nothing at all, too, when the step itself has caught the refusal, and no line that stands alone', async () => {
    const before = await count(), line: NewEvent = { kind: 'note', what: 'note' }
    const caught = (refused: (t: T) => Promise<unknown>) => says(() => together(payload, async (t) => { const o = await t.make(row({ holdsPiece: `3${++n}` })); await refused(t).catch(() => null); await t.write(line).catch(() => null); return o }))
    expect([await caught((t) => t.make(row({ holdsPiece: '31' }))), await caught((t) => t.move({ id: 0, state: 'paid' }, { state: 'sent' }))]).toEqual(['holdsPiece', 'somebody was faster'])
    expect(await caught((t) => t.write({ ...line, what: null as never }))).toMatch(/invalid/)
    // Two at once, of which the slower one comes when the step has failed already.
    const wait = () => new Promise((r) => setTimeout(r, 300))
    expect(await says(() => together(payload, (t) => Promise.all([t.move({ id: 0, state: 'paid' }, { state: 'sent' }), wait().then(() => t.write(line))])))).toBe('somebody was faster')
    await wait(); await wait()
    expect(await count()).toEqual(before)
    // One that nobody waited for belongs to its step all the same.
    await together(payload, async (t) => { void t.write(line); void t.write(line).then(() => t.write(line)) })
    expect(await count()).toEqual([before[0], before[1] + 3])
  })
  it('of two steps at the same moment one counts, and the other writes nothing', async () => {
    const o = await make({ holdsPiece: '33' })
    const both = await Promise.all([
      moveOrder(payload, { id: o!.id, state: 'awaiting' }, { state: 'paid', ...paid() }, [step('pay')]),
      moveOrder(payload, { id: o!.id, state: 'awaiting' }, { state: 'expired', holdsPiece: null }, [step('expire')]),
    ])
    const now = await stored(o!.id)
    expect(both.filter(Boolean).map((r) => r!.state)).toEqual([now.state])
    expect(await lines(o!.id)).toEqual([now.state === 'paid' ? 'step pay' : 'step expire'])
  })
  it('a row that must be as expected undoes all, a neighbour that is not undoes nothing', async () => {
    const a = await make({ holdsPiece: '34' }), b = await make({ state: 'expired' })
    const swap = (how: 'move' | 'also') => together(payload, async (t) => { const o = await t.move({ id: a!.id, state: 'awaiting' }, { state: 'paid', ...paid() }); await t[how]({ id: b!.id, state: 'awaiting' }, { closedAt: NOW }); await t.write({ ...step('pay'), order: o.id }); return o })
    expect([await swap('move'), (await stored(a!.id)).state]).toEqual([null, 'awaiting'])
    expect([(await swap('also'))?.state, (await stored(a!.id)).state, (await stored(b!.id)).closedAt ?? null]).toEqual(['paid', 'paid', null])
  })
  it('an alarm with the step that ends it, and no other one', async () => {
    const o = await make({ holdsPiece: '36', state: 'paid', ...paid() }), other = await make({ holdsPiece: '37', state: 'paid', ...paid() })
    const ring = (what: AlarmCode, order?: number) => together(payload, (t) => t.write({ kind: 'alarm', what, order }))
    const open = async (id: number) => openAlarms((await orderNow(payload, { id }))!.events).map((e) => e.what).sort()
    for (const what of ['not-taken', 'wish', 'wish', 'dispute'] as const) await ring(what, o!.id)
    await together(payload, (t) => t.write({ ...mail('hello'), order: o!.id }))
    await ring('wish', other!.id); await ring('no-answer')
    const pack = (then: State) => together(payload, async (t) => { const had = await t.close({ order: o!.id, codes: ['not-taken', 'wish', 'return'] }); await t.move({ id: o!.id, state: then }, { packingAt: NOW }); return had })
    expect([await pack('making'), await open(o!.id)]).toEqual([null, ['dispute', 'not-taken', 'wish', 'wish']])
    // A second time there is nothing left to end, and whoever asks is told so.
    expect([await pack('paid'), await open(o!.id), await pack('paid'), await open(other!.id)]).toEqual([true, ['dispute'], false, ['wish']])
    expect((await orderNow(payload, { id: o!.id }))!.events.find((e) => e.kind === 'mail')!.doneAt ?? null).toBeNull()
    // By its number, as a person does it, and one that belongs to no order.
    const { id } = (await orderNow(payload, { id: other!.id }))!.events[0], alone = () => payload.count({ collection: 'order-events', where: { and: [{ what: { equals: 'no-answer' } }, { doneAt: { exists: false } }] } })
    expect([await together(payload, (t) => t.close({ id })), await together(payload, (t) => t.close({ id })), await open(other!.id), (await alone()).totalDocs]).toEqual([true, false, [], 1])
    expect([await together(payload, (t) => t.close({ order: null, codes: ['no-answer'] })), (await alone()).totalDocs]).toEqual([true, 0])
  })
  it('a hold passes its lock to the order that comes from it, and takes it back', async () => {
    const hold = await make({ state: 'held', holdsPiece: '35', amount: null, holdUntil: '2026-12-28T08:30:00.000Z' })
    const buys = () => together(payload, async (t) => { await t.move({ id: hold!.id, state: 'held' }, { state: 'released', holdsPiece: null }); return t.make(row({ holdsPiece: '35', cameFrom: hold!.id })) })
    const order = await buys()
    expect([await buys(), (await orderNow(payload, { id: hold!.id }))!.next?.id]).toEqual([null, order!.id])
    await together(payload, async (t) => { await t.move({ id: order!.id, state: 'awaiting' }, { state: 'expired', holdsPiece: null, closedAt: NOW }); await t.move({ id: hold!.id, state: 'released', and: [{ closedAt: { exists: false } }] }, { state: 'held', holdsPiece: '35' }) })
    expect((await orderNow(payload, { id: order!.id }))!.lock).toBeNull()
    expect(await stored(hold!.id)).toMatchObject({ state: 'held', holdsPiece: '35' })
  })
})

describe('one way to read an order', () => {
  it('gives its secrets, its trail, its handler’s name and who has the piece now', async () => {
    const piece = await payload.create({ collection: 'pieces', data: { name: 'Lotus ring', _status: 'draft' } as never }), meera = (await payload.find({ collection: 'users', where: { email: { equals: 'editor@orders.invalid' } } })).docs[0]
    const mine = await make({ piece: piece.id, state: 'expired', handler: meera.id, panSealed: 'sealed' }, [{ ...step('place'), at: '2026-12-25T08:00:00.000Z' }, { ...step('expire'), at: NOW }])
    const now = await orderNow(payload, { token: mine!.token })
    expect(now!.order).toMatchObject({ id: mine!.id, token: mine!.token, panSealed: 'sealed', piece: piece.id, handler: { id: meera.id, name: 'Meera' } })
    expect(JSON.stringify(now)).not.toContain('editor@orders.invalid')
    expect([now!.events.map((e) => e.what), now!.lock, now!.next]).toEqual([['expire', 'place'], null, null])
    const other = await make({ piece: piece.id, holdsPiece: lockKey('live', piece.id), holdUntil: NOW })
    // A trial for the same piece says nothing about the real one. In a trial the real one counts, as it does for whoever has the piece now.
    const trial = await make({ mode: 'test', piece: piece.id, holdsPiece: lockKey('test', piece.id) }), over = await make({ mode: 'test', piece: piece.id, state: 'expired' })
    const whoHas = async (id: number) => (await orderNow(payload, { id }))!.lock?.order
    expect((await orderNow(payload, { id: mine!.id }))!.lock).toEqual({ order: other!.id, state: 'awaiting', until: new Date(NOW), byTransfer: false, attempt: null })
    expect([await whoHas(over!.id), (await holderOf(payload, piece.id, 'test'))!.id, await whoHas(trial!.id)]).toEqual([other!.id, other!.id, trial!.id])
    await moveOrder(payload, { id: other!.id, state: 'awaiting' }, { state: 'expired', holdsPiece: null })
    expect([await whoHas(over!.id), (await holderOf(payload, piece.id, 'test'))!.id, await whoHas(mine!.id), await holderOf(payload, piece.id, 'live')]).toEqual([trial!.id, trial!.id, undefined, null])
    for (const odd of ['', 'x'.repeat(40), mine!.token.toUpperCase(), `${mine!.token}0`, newToken()]) expect(await orderNow(payload, { token: odd })).toBeNull()
    // A number out of an address can be anything.
    for (const id of [0, -1, NaN, 1.5, Infinity, 99_999_999_999]) expect(await orderNow(payload, { id })).toBeNull()
  })
  it('finds every order that may need somebody, and no other', async () => {
    const done = { state: 'delivered' as const, deliveredAt: NOW, proofAt: NOW }, ended = { state: 'cancelled' as const, closedAt: NOW }, back = { refundDue: 100, refunded: 100, refundedAt: NOW, refundPaper: 'CN 1' }
    const open: Record<string, Partial<Order>> = {
      waiting: { holdsPiece: '61' }, held: { state: 'held', holdsPiece: '62' }, 'no proof of delivery': { ...done, proofAt: null, holdsPiece: '63', ...paid() }, 'in for repair': { ...done, repairSince: NOW, holdsPiece: '64', ...paid() },
      'lock left behind': { ...ended, holdsPiece: '65', ...paid() }, 'money owed': { ...ended, ...paid(), refundDue: 100 }, 'paper missing': { ...ended, ...paid(), refundDue: 100, refunded: 100, refundedAt: NOW }, 'money waits': { state: 'expired', paymentId: 'pay_waits', paidAmount: 24610000 },
      'paper missing for a part': { ...done, holdsPiece: '68', ...paid(), refundSeen: 100, refundOk: 100, refunded: 100 },
      'papers for the bank': { ...done, holdsPiece: '70', ...paid(), dispute: 'open', disputeBy: NOW }, 'where is the piece': { ...ended, ...paid(), ...back, madeToOrder: true, workBegunAt: NOW },
    }
    const closed: Record<string, Partial<Order>> = { delivered: { ...done, holdsPiece: '66', ...paid() }, sold: { state: 'sold', holdsPiece: '67' }, 'run out': { state: 'expired', closedAt: NOW }, refunded: { ...ended, ...paid(), ...back }, 'made for him, and in the house': { ...ended, ...paid(), ...back, madeToOrder: true, workBegunAt: NOW, pieceHereAt: NOW }, 'the bank has decided': { ...done, holdsPiece: '72', ...paid(), dispute: 'over', disputeBy: NOW }, 'a part refunded': { ...done, holdsPiece: '69', ...paid(), refundSeen: 100, refundOk: 100, refunded: 100, refundPaper: 'CN 2' } }
    const ids = new Map<number, string>()
    for (const [name, x] of [...Object.entries(open), ...Object.entries(closed)]) ids.set((await make(x))!.id, name)
    const alarm = await make({ state: 'expired', closedAt: NOW }, [{ kind: 'alarm', what: 'two-payments' }]), stuck = await make({ state: 'expired', closedAt: NOW }, [mail('time-over')]), quiet = await make({ state: 'expired', closedAt: NOW }, [{ kind: 'alarm', what: 'wish', doneAt: NOW }, mail('time-over')])
    await payload.update({ collection: 'order-events', where: { and: [{ order: { equals: stuck!.id } }] }, data: { tries: 3 } })
    ids.set(alarm!.id, 'alarm'); ids.set(stuck!.id, 'mail does not go out'); ids.set(quiet!.id, 'nothing open')
    // The alarm about a return is closed as soon as the courier has been sent. The piece is still to come, and the wish stays in the row also after a repair.
    const ago = (days: number) => new Date(Date.parse(NOW) - days * 24 * 3600_000).toISOString()
    const returns = { 'on its way back': { sentAt: ago(9), returnAskedAt: ago(5) }, 'repaired, and wanted back again': { sentAt: ago(3), returnAskedAt: ago(1) }, 'repaired and with the buyer': { sentAt: ago(3), returnAskedAt: ago(5) } }
    for (const [name, days] of Object.entries(returns)) ids.set((await make({ ...done, holdsPiece: `10${ids.size}`, ...paid(), ...days }))!.id, name)
    const found = (await openOrders(payload)).flatMap((x) => ids.get(x.order.id) ?? [])
    expect(found.sort()).toEqual([...Object.keys(open), 'alarm', 'mail does not go out', 'on its way back', 'repaired, and wanted back again'].sort())
  })
})

describe('the data interface', () => {
  const ask = async (who: string | null, method: string, path: string, data?: unknown) => {
    const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `JWT ${token[who]}` } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }) })
    return { status: r.status, text: await r.text() }
  }
  const person = { buyerName: 'Anitha Raman', buyerEmail: 'anitha@buyer.invalid', buyerPhone: '+91 98470 86990', phoneClean: '919847086990', panTail: '234F' }
  const secrets = { panSealed: 'sealed-pan', dobSealed: 'sealed-birth', sender: 'connection-of-the-buyer' }
  let order: Order, complaint: { id: number; number: string }
  beforeAll(async () => {
    order = (await make({ state: 'paid', holdsPiece: '71', ...paid(), ...person, ...secrets }, [step('pay')]))!
    const told = { name: 'Anitha Raman', email: 'anitha@buyer.invalid', text: 'The clasp of the chain has broken.', order: order.id, orderNumber: order.number }
    complaint = (JSON.parse((await ask('editor', 'POST', '/complaints?depth=0', told)).text) as { doc: typeof complaint }).doc
  })
  it('gives strangers and contributors nothing', async () => {
    const lists = ['orders', 'order-events', 'complaints']
    for (const who of [null, 'contributor']) {
      for (const list of lists) for (const path of [`/${list}`, `/${list}/count`, `/${list}?where[id][exists]=true&depth=2`]) expect([who, path, (await ask(who, 'GET', path)).status]).toEqual([who, path, 403])
      for (const path of [`/orders/${order.id}`, `/complaints/${complaint.id}`]) for (const [method, data] of [['GET'], ['PATCH', { state: 'settled' }], ['DELETE']] as const) expect([who, method, path, (await ask(who, method, path, data)).status]).toEqual([who, method, path, 403])
      expect((await ask(who, 'POST', '/complaints', { name: 'X', phone: '1', text: 'x' })).status).toBe(403)
    }
  })
  it('gives an editor and the owner an order without its address, its lock and its PAN, and no way to look for them', async () => {
    for (const who of ['editor', 'owner']) {
      const seen = [await ask(who, 'GET', `/orders/${order.id}?depth=2`), await ask(who, 'GET', '/orders?limit=100&select[token]=true&select[panSealed]=true'), await ask(who, 'GET', '/order-events?depth=2&limit=200'), await ask(who, 'GET', `/complaints/${complaint.id}?depth=2`)]
      expect(seen.map((r) => r.status)).toEqual([200, 200, 200, 200])
      expect(seen[0].text).toContain('Anitha Raman')
      for (const secret of [order.token, ...Object.values(secrets), '"holdsPiece"']) expect(seen.filter((r) => r.text.includes(secret))).toEqual([])
      for (const field of ['token', 'panSealed', 'dobSealed', 'sender', 'holdsPiece']) for (const asked of [`/orders?where[${field}][exists]=true`, `/orders?sort=${field}`, `/orders?where[cameFrom.${field}][exists]=true`, `/order-events?where[order.${field}][like]=a`, `/complaints?where[or][0][order.${field}][exists]=true`])
        expect([asked, (await ask(who, 'GET', asked)).status]).toEqual([asked, 400])
    }
  })
  it('lets an editor write complaints and nothing else', async () => {
    for (const who of ['editor', 'owner']) {
      expect([(await ask(who, 'POST', '/orders', row())).status, (await ask(who, 'PATCH', `/orders/${order.id}`, { state: 'delivered' })).status, (await ask(who, 'DELETE', `/orders/${order.id}`)).status, (await ask(who, 'PATCH', '/orders?where[id][exists]=true', { state: 'delivered' })).status, (await ask(who, 'POST', '/order-events', step('pay'))).status, (await ask(who, 'DELETE', `/complaints/${complaint.id}`)).status]).toEqual([403, 403, 403, 403, 403, 403])
      expect((await ask(who, 'PATCH', `/complaints/${complaint.id}`, { state: 'in-hand', text: 'Nothing was wrong.' })).status).toBe(200)
    }
    expect((await stored(order.id)).state).toBe('paid')
    // What was recorded stays as it was told.
    expect(await payload.findByID({ collection: 'complaints', id: complaint.id, depth: 0 })).toMatchObject({ state: 'in-hand', text: 'The clasp of the chain has broken.', via: 'phone' })
  })
  it('a complaint that was settled at once, on the telephone, has its day, and one that is taken up again has none', async () => {
    const send = async (method: string, path: string, data: object) => (JSON.parse((await ask('editor', method, path, data)).text) as { doc: { id: number; settledAt: string | null } }).doc
    const told = await send('POST', '/complaints', { name: 'Anitha Raman', phone: '+91 98470 86990', text: 'The box came open.', state: 'settled', answer: 'We sent another box.', settledAt: '2020-01-01T00:00:00.000Z' })
    expect(Date.now() - Date.parse(told.settledAt ?? '')).toBeLessThan(60_000)
    // A day that cannot be read is said beside its box. It is no fault of the site.
    const odd = await ask('editor', 'POST', '/complaints', { name: 'Anitha Raman', phone: '+91 98470 86990', text: 'The box came open.', receivedAt: 'yesterday' })
    expect([odd.status, odd.text]).toEqual([400, expect.stringContaining('Received')])
    // The three years until it is deleted begin with that day, whatever is changed afterwards.
    expect((await send('PATCH', `/complaints/${told.id}`, { copySentBy: 'whatsapp' })).settledAt).toBe(told.settledAt)
    expect((await send('PATCH', `/complaints/${told.id}`, { state: 'in-hand' })).settledAt).toBeNull()
    await payload.delete({ collection: 'complaints', id: told.id })
  })
  it('names nobody in the log, not even when an order goes for good', async () => {
    await payload.delete({ collection: 'order-events', where: { order: { equals: order.id } } })
    await payload.delete({ collection: 'complaints', id: complaint.id })
    await payload.delete({ collection: 'orders', id: order.id })
    const log = (await payload.find({ collection: 'audit-log', limit: 500 })).docs, all = JSON.stringify(log)
    for (const word of ['Anitha', 'buyer.invalid', '98470', '919847086990', '234F', order.token, 'clasp']) expect([word, all.includes(word)]).toEqual([word, false])
    expect(log.filter((l) => l.area === 'orders' && l.action === 'deleted').map((l) => l.title)).toEqual([order.number])
    // A complaint stands there by its number in the database. What it is about is looked up when the line is read.
    expect(log.filter((l) => l.area === 'complaints' && l.action === 'deleted').map((l) => [l.document, l.title ?? null])).toEqual(expect.arrayContaining([[String(complaint.id), null]]))
    expect(log.filter((l) => l.area === 'order-events')).toEqual([])
  })
})
