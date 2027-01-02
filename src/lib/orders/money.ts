import type { Deps, Dispute, Ids, Order, OrderEvent, OrderNow, Payment, Refund } from './contract'
import { alarmLines, change, mailLine, mailsOut, once, raise } from './events'
import { heard, rzpFor } from './link'
import { openAlarms, orderNow, together } from './rules'

/** Whether the money of an order is still here (11.4): what went back, what a bank questions, and the look before a piece leaves the house. */
const DAY = 24 * 3600_000
/** A payment that Razorpay knows. One by bank transfer stands under the reference of the bank. */
export const atRazorpay = (id?: string | null): id is string => Boolean(id?.startsWith('pay_'))
const sum = (refunds: Refund[], ...of: Refund['status'][]) => refunds.filter((r) => of.includes(r.status)).reduce((n, r) => n + r.amount, 0)

// ---- Disputes: one line for each, renewed with everything that Razorpay says about it ----
const OVER: Dispute['status'][] = ['won', 'lost', 'closed']
const disputesIn = (events: OrderEvent[]) => events.filter((e) => e.key?.startsWith('alarm:dispute:')).map((e) => (e.ids ?? {}) as Ids & { status?: Dispute['status'] })
/** What the bank has taken back. Razorpay goes on calling the payment itself `captured`. */
export const lostIn = (events: OrderEvent[]) => disputesIn(events).filter((d) => d.status === 'lost').reduce((n, d) => n + (d.amount ?? 0), 0)

/** Writes down what Razorpay says of a dispute. `order` is null when its payment stands on none: then the house has to look. */
export async function disputed(deps: Deps, d: Dispute, order: number | null): Promise<void> {
  const { payload } = deps, key = `alarm:dispute:${d.id}`, over = OVER.includes(d.status), at = deps.now(), lost = d.status === 'lost'
  const ids: Ids = { dispute: d.id, payment: d.paymentId, amount: lost ? d.deducted || d.amount : d.amount, phase: d.phase, respondBy: d.respondBy, status: d.status }
  if (!over) await raise(deps, 'dispute', { order: order ?? undefined, fact: d.id, ids })
  // One that was over before anybody here heard of it rings no more, but what it has taken counts.
  else await once(deps, key, (t) => t.write({ ...alarmLines('dispute', ids, at, { key, mail: false })[0], order: order ?? undefined, doneAt: at.toISOString() }))
  await payload.db.updateOne({ collection: 'order-events', data: { ids, doneAt: over ? at.toISOString() : null, ...(order ? { order } : {}) }, where: { key: { equals: key } }, options: { atomic: true } } as never)
  if (!order) return
  const loss = `dispute-lost:${d.id}`
  if (lost) await once(deps, loss, (t) => t.write({ order, kind: 'step', what: 'dispute-lost', byWhom: 'Site', ids: { dispute: d.id, payment: d.paymentId, amount: ids.amount }, key: loss, at: at.toISOString() }))
  for (let tries = 0; tries < 3; tries++) {
    const { order: o, events } = (await orderNow(payload, { id: order }))!, all = disputesIn(events), open = all.filter((x) => !OVER.includes(x.status!))
    const until = Math.min(...open.flatMap((x) => (x.respondBy ? [x.respondBy] : [])))
    if (await together(payload, (t) => t.move({ id: order, state: o.state }, { dispute: all.some((x) => x.status === 'lost') ? 'lost' : open.length ? 'open' : 'over', disputeBy: Number.isFinite(until) ? new Date(until).toISOString() : null }))) break
  }
  if (lost) await readRefunds(deps, (await orderNow(payload, { id: order }))!.order)
}

// ---- Refunds ----
/** Second payments belong to nobody. When one has gone back whole, its alarm is over. It never counts against the order. */
async function secondsBack(deps: Deps, { order, events }: OrderNow): Promise<boolean> {
  const rzp = rzpFor(deps, order)
  for (const e of openAlarms(events, 'two-payments')) {
    const { payment, amount } = e.ids ?? {}, refunds = rzp && atRazorpay(payment) ? await heard(deps, rzp.refundsOf(payment)) : null
    if (!refunds?.ok) return false
    await failedOnes(deps, order.id, payment!, refunds.value)
    // What is on its way back is not asked for a second time. If it does not go through, it is here again.
    const started = sum(refunds.value, 'pending', 'processed')
    if (started !== (e.ids?.started ?? 0)) await change(deps, e.id, { ids: { ...e.ids, started } })
    if (sum(refunds.value, 'processed') >= (amount ?? Infinity)) await together(deps.payload, (t) => t.close({ id: e.id }))
  }
  return true
}
const failedOnes = async (deps: Deps, order: number, payment: string, refunds: Refund[]) => { for (const r of refunds) if (r.status === 'failed') await raise(deps, 'refund-failed', { order, fact: r.id, ids: { refund: r.id, payment, amount: r.amount } }) }

/** What has gone back of the payment on this order, written down, with a mail to the buyer whenever it has become more. */
async function write(deps: Deps, id: number, started: number, processed: number): Promise<Order> {
  for (let tries = 0; ; tries++) {
    const { order: o, events } = (await orderNow(deps.payload, { id }))!, now = deps.now(), at = now.toISOString(), payment = o.paymentId!
    // The house has paid it back itself. What stands there was written by hand, and one more refund would be one too many.
    if (events.some((e) => e.kind === 'step' && e.what === 'refunded-otherwise')) {
      if (started) await raise(deps, 'paid-back-twice', { order: id, fact: payment, ids: { payment, amount: started } })
      return o
    }
    const lost = lostIn(events), seen = started + lost, back = Math.max(processed + lost, o.refunded ?? 0), grown = back - (o.refunded ?? 0)
    const row = await together(deps.payload, async (t) => {
      const next = await t.move({ id, state: o.state, and: [{ refundSeen: { equals: o.refundSeen ?? 0 } }, { refunded: { equals: o.refunded ?? 0 } }] }, {
        refundSeen: seen, refunded: back, moneyLookedAt: at, ...(seen && !o.refundStartedAt ? { refundStartedAt: at } : {}), ...(o.refundDue != null && back >= o.refundDue && !o.refundedAt ? { refundedAt: at } : {}),
      })
      if (grown) for (const e of [{ kind: 'step' as const, what: 'refunded', byWhom: 'Site', ids: { payment, amount: grown }, at }, mailLine('refunded', 'buyer', now, { amount: grown })]) await t.write({ ...e, order: id })
      if (seen && openAlarms(events, 'refund-late').length) await t.close({ order: id, codes: ['refund-late'] })
      return next
    })
    if (!row && tries < 3) continue
    if (row && o.number && o.refundDue == null && seen > (o.refundOk ?? 0)) await raise(deps, 'money-back', { order: id, fact: `${payment}:${seen}`, ids: { payment, amount: seen - (o.refundOk ?? 0) } })
    if (row && grown) mailsOut(deps)
    return row ?? o
  }
}

/** Asks Razorpay about the money of this order and writes down what it says. Without a payment in the answer it has said nothing, and nothing was changed. */
export async function lookAtMoney(deps: Deps, id: number): Promise<{ order: Order; payment: Payment | null; heard: boolean }> {
  const now = (await orderNow(deps.payload, { id }))!, { order: o } = now, rzp = rzpFor(deps, o)
  const seconds = await secondsBack(deps, now)
  if (!atRazorpay(o.paymentId)) return { order: o, payment: null, heard: seconds }
  const payment = rzp ? await heard(deps, rzp.readPayment(o.paymentId)) : null, refunds = rzp && payment?.ok ? await heard(deps, rzp.refundsOf(o.paymentId)) : null
  if (!payment?.ok || !refunds?.ok) return { order: o, payment: null, heard: false }
  await failedOnes(deps, id, o.paymentId, refunds.value)
  // The payment may know of a refund before the list does.
  return { order: await write(deps, id, Math.max(sum(refunds.value, 'pending', 'processed'), payment.value.refunded), sum(refunds.value, 'processed')), payment: payment.value, heard: seconds }
}
export const readRefunds = async (deps: Deps, order: Order): Promise<Order> => (await lookAtMoney(deps, order.id)).order

/** Asked before a piece leaves the house, or work on it begins. Silence is not a yes: then only a good look of the last day counts. That a courier has delivered is never held up by it. */
export async function moneyIsHere(deps: Deps, order: Order): Promise<true | 'money-gone' | 'no-answer'> {
  const transfer = Boolean(order.paymentId) && !atRazorpay(order.paymentId), { order: o, payment } = await lookAtMoney(deps, order.id)
  if (o.dispute === 'open' || o.dispute === 'lost' || (o.refundSeen ?? 0) > (o.refundOk ?? 0)) return 'money-gone'
  if (payment) return payment.status === 'captured' && payment.amount === o.amount ? true : 'money-gone'
  return transfer || (o.moneyLookedAt && deps.now().getTime() - Date.parse(o.moneyLookedAt) < DAY) ? true : 'no-answer'
}
