import { describe, expect, it } from 'vitest'

import type { Around, Link, Order, Payment, Seen, State, Verdict } from '@/lib/orders/contract'
import { decide } from '@/lib/orders/decide'
import { anOrder, NOW } from '../shop'

/** Every combination of states, payments, links and locks that `decide` can meet, against the rules that must hold in all of them (11.3, test 12). */
const T = NOW.getTime()
const pay = (id: string, status: Payment['status'], amount = 100, currency = 'INR', at = T - 1000): Payment => ({ id, orderId: 'order_1', status, amount, currency, method: 'card', refunded: 0, reference: null, at })
const PAYMENTS: Record<string, Payment[]> = {
  none: [], failed: [pay('p1', 'failed')], created: [pay('p1', 'created')], authorized: [pay('p1', 'authorized')], good: [pay('p1', 'captured')], 'failed, then good': [pay('p0', 'failed'), pay('p1', 'captured')], 'failed, then created': [pay('p0', 'failed'), pay('p1', 'created')],
  'an odd amount': [pay('p1', 'captured', 102)], dollars: [pay('p1', 'captured', 100, 'USD')], 'gone back': [pay('p1', 'refunded')], twice: [pay('p1', 'captured'), pay('p2', 'captured', 100, 'INR', T)], 'good, then authorized': [pay('p1', 'captured'), pay('p2', 'authorized')], other: [pay('p9', 'captured')],
}
const LINKS: (Link['status'] | null)[] = [null, 'created', 'paid', 'expired', 'cancelled', 'partially_paid']
const STATES: State[] = ['awaiting', 'expired', 'cancelled', 'paid', 'making', 'sent', 'delivered', 'returned', 'held', 'sold', 'released']
const link = (status: Link['status'] | null): Link | null => status && { id: 'plink_1', url: 'https://pages.invalid', status, amount: 100, orderId: 'order_1', payments: [], expireBy: T }
const right = (p: Payment) => p.status === 'captured' && p.amount === 100 && p.currency === 'INR'

describe('What a payment means', () => {
  it('holds in every combination: no order ends while money is there or under way, none is paid by the wrong money, and none is overlooked', () => {
    const faults: string[] = [], met = new Set<string>()
    let n = 0
    for (const state of STATES) for (const [name, list] of Object.entries(PAYMENTS)) for (const status of LINKS) for (const lock of ['free', 'own', 'unpaid', 'gone'] as const) for (const sellable of [true, false]) for (const end of [null, 'expired', 'cancelled'] as const) for (const over of [true, false])
      for (const paymentId of [null, 'p1']) for (const refundDue of [null, 100]) for (const byTransfer of [false, true]) {
        const paid = ['paid', 'making', 'sent', 'delivered', 'returned'].includes(state)
        if ((paid || refundDue) && !paymentId) continue
        const o = { state, amount: 100, paymentId, refundDue, number: paid ? 'W1' : null, byTransfer, holdUntil: new Date(over ? T - 1 : T + 60_000).toISOString() } as Order
        const v = decide(o, { link: link(status), payments: list }, { now: NOW, end, lock, sellable })
        n++
        met.add(v.do + ('as' in v ? `:${v.as}` : '') + ('swap' in v && v.swap ? ':swap' : ''))
        const wrong = (what: string) => faults.push(`${what}: ${JSON.stringify({ state, name, status, lock, sellable, end, over, paymentId, refundDue, byTransfer })} -> ${JSON.stringify(v)}`)
        const captured = list.filter((p) => p.status === 'captured'), under = list.some((p) => ['created', 'authorized'].includes(p.status)), back = list.some((p) => p.status === 'refunded')
        const linkPaid = status === 'paid' || status === 'partially_paid', claims = !['held', 'sold', 'released'].includes(state)
        if (v.do === 'end' && (captured.length || under || back || linkPaid)) wrong('It ends although money is there')
        if (v.do === 'end' && (state !== 'awaiting' || (byTransfer && v.as !== end))) wrong('It ends what does not end this way')
        if (v.do === 'pay' && !right(v.payment)) wrong('Paid with the wrong money')
        if (v.do === 'pay' && state !== 'awaiting' && (lock === 'gone' || lock === 'unpaid')) wrong('Late money takes a piece that somebody else has')
        if (v.do === 'pay' && state !== 'awaiting' && lock === 'free' && (!sellable || state === 'cancelled')) wrong('Late money takes what it may not')
        if (captured.length && !paymentId && claims && !['pay', 'late', 'wrong', 'wait-for-lock'].includes(v.do)) wrong('Money is overlooked')
        if (refundDue && !['second', 'nothing'].includes(v.do)) wrong('What is owed back already is decided again')
        if (paymentId === 'p1' && captured.some((p) => p.id !== 'p1') && claims && v.do !== 'second') wrong('A second payment is overlooked')
        if (state === 'awaiting' && !paymentId && !captured.length && !under && !back && !linkPaid && (end || (!byTransfer && (over || status === 'cancelled'))) && v.do !== 'end') wrong('It does not end')
        if (state === 'awaiting' && !captured.length && !back && linkPaid && !under && (!byTransfer || end) && !paymentId && v.do !== 'unknown') wrong('A link that is paid without a payment to be seen is not left open')
      }
    expect(faults.slice(0, 10)).toEqual([])
    expect(n).toBe(209_664)
    expect([...met].sort()).toEqual(['end:cancelled', 'end:expired', 'failed', 'late', 'nothing', 'open', 'pay', 'pay:swap', 'second', 'taken', 'unknown', 'wait', 'wait-for-lock', 'wrong'])
  })

  const say = (x: Partial<Order>, seen: Partial<Seen>, around: Partial<Around> = {}): Verdict => decide(anOrder({ amount: 100, ...x }), { link: link('created'), payments: [], ...seen }, { now: NOW, end: null, lock: 'free', sellable: true, ...around })
  it('takes the right payment, also when a wrong one came before it', () => {
    const good = pay('p2', 'captured', 100, 'INR', T)
    expect(say({}, { payments: [pay('p1', 'captured', 99), good] })).toEqual({ do: 'pay', payment: good, swap: false })
    expect(say({}, { payments: [pay('p1', 'captured', 99)] })).toEqual({ do: 'wrong', payment: pay('p1', 'captured', 99) })
  })
  it('counts a payment that has gone back completely as money to be written down, never as nothing', () => {
    expect(say({}, { payments: [pay('p1', 'refunded')] })).toEqual({ do: 'late', payment: pay('p1', 'refunded') })
  })
  it('ends an order whose link was cancelled at Razorpay, as cancelled, or as run out when its time is over as well', () => {
    expect(say({}, { link: link('cancelled') })).toEqual({ do: 'end', as: 'cancelled' })
    expect(say({ holdUntil: new Date(T - 1).toISOString() }, { link: link('cancelled') })).toEqual({ do: 'end', as: 'expired' })
  })
  it('gives late money the lock again only if nobody else has the piece and it is still on sale', () => {
    const payments = [pay('p1', 'captured')], ended = { state: 'expired' as const }
    expect(say(ended, { payments })).toMatchObject({ do: 'pay', swap: false })
    expect(say(ended, { payments }, { lock: 'own' })).toMatchObject({ do: 'pay', swap: true })
    expect(say(ended, { payments }, { lock: 'unpaid' })).toMatchObject({ do: 'wait-for-lock' })
    expect(say(ended, { payments }, { lock: 'gone' })).toMatchObject({ do: 'late' })
    expect(say(ended, { payments }, { sellable: false })).toMatchObject({ do: 'late' })
    expect(say({ state: 'cancelled' }, { payments })).toMatchObject({ do: 'late' })
  })
})
