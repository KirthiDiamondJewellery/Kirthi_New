import { createHash } from 'node:crypto'
import type { Where } from 'payload'
import { readMessage } from '../razorpay'
import type { Deps, Dispute, Ids, NewEvent, Order, OrderEvent } from './contract'
import { change, endAlarm, nextTry, once, raise } from './events'
import { heard, ourRzp } from './link'
import { disputed, lookAtMoney } from './money'
import { settling } from './settle'

/**
 * Razorpay's messages (12.1). Each one is stored before it is answered and worked on afterwards; what gets lost on the way,
 * the timer takes up. None of them is believed: a message only says that it is time to ask. So it does not matter in which
 * order they come, how often, or how late.
 */
const DAY = 24 * 3600_000
const NO_ORDER = 'It fits no order.', SILENT = 'Razorpay has not answered.'
const DISPUTE = /^payment\.dispute\.[a-z_]+$/, REFUND = /^refund\.[a-z_]+$/, PAYMENT = /^(payment_link|order|payment)\.[a-z_]+$/
/** What stands in the line of a message, as `readMessage` has read it. */
type Told = Ids & { references?: string[]; about?: string; order?: string; currency?: string; status?: string; deducted?: number }
type Found = Pick<Order, 'id' | 'paymentId'>
const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : (x ?? null))

/** Writes down a message that Razorpay has signed, by its number, or by what it says when it has none. Its key, or null: it was there already. */
export async function store(deps: Deps, raw: string, number: string | null): Promise<string | null> {
  const key = `msg:${number && /^[\w-]{1,80}$/.test(number) ? number : createHash('sha256').update(raw).digest('hex')}`, at = deps.now().toISOString()
  const read = readMessage(raw), asks = read && [DISPUTE, REFUND, PAYMENT].some((about) => about.test(read.what))
  const line: NewEvent = { kind: 'message', what: read?.what ?? 'unreadable', ids: read?.ids, key, at, ...(asks ? { dueAt: at } : { doneAt: at }) }
  return (await once(deps, key, (t) => t.write(line))) ? key : null
}

/** The order that a message, or a payment, is about; the surest sign first. Never by the number of Razorpay's own order alone: in its examples that stands without its beginning. */
export async function orderOf({ payload }: Deps, { link, references = [], about, payment }: Told): Promise<Found | null> {
  const by = (box: string, value?: string): Where[] => (value ? [{ [box]: { equals: value } }] : [])
  for (const where of [...by('linkId', link), ...references.flatMap((r) => by('reference', r)), ...by('linkId', about), ...by('paymentId', payment)]) {
    const { docs: [o] } = await payload.find({ collection: 'orders', where, limit: 1, depth: 0, select: { paymentId: true }, overrideAccess: true })
    if (o) return o
  }
  // A second payment stands on no order, but its alarm does.
  const { docs: [alarm] } = await payload.find({ collection: 'order-events', where: { key: { equals: `alarm:two-payments:${payment}` } }, limit: 1, depth: 0, select: { order: true }, overrideAccess: true }), order = idOf(alarm?.order)
  return order ? { id: order, paymentId: payment } : null
}

/** What Razorpay says of a dispute now. While it is silent, one that nobody here has heard of counts as the message tells it: a piece that has left does not come back. */
async function questioned(deps: Deps, { dispute, payment, amount = 0, deducted = 0, status, phase = '', respondBy = null }: Told, order: number | null): Promise<boolean> {
  const rzp = ourRzp(deps), said = rzp && dispute ? await heard(deps, rzp.readDispute(dispute)) : null
  if (said?.ok) { await disputed(deps, said.value, order); return true }
  const known = await deps.payload.count({ collection: 'order-events', where: { key: { equals: `alarm:dispute:${dispute}` } }, overrideAccess: true })
  if (dispute && payment && !known.totalDocs) await disputed(deps, { id: dispute, paymentId: payment, amount, deducted, status: status as Dispute['status'], phase, respondBy }, order)
  return !dispute
}
/** Asks what the message wants to have asked. False: Razorpay has not answered. */
async function ask(deps: Deps, what: string, ids: Told, order: Found | null): Promise<boolean> {
  // Nobody may have heard of a payment before it is sent back or questioned. It is written down first.
  const silent = order && (PAYMENT.test(what) || !order.paymentId) && (await settling(deps, order.id, 'message', { payment: ids.payment, rzpOrder: ids.order })).heard === false
  if (DISPUTE.test(what)) return (await questioned(deps, ids, order?.id ?? null)) && !silent
  if (order) return !silent && (PAYMENT.test(what) || (await lookAtMoney(deps, order.id)).heard)
  if (PAYMENT.test(what) && ids.payment && ids.status === 'captured') await raise(deps, 'unknown-money', { fact: ids.payment, ids: { payment: ids.payment, amount: ids.amount, currency: ids.currency } })
  return true
}

/** The messages whose time has come: those that nobody has worked on, those to which Razorpay was silent, and those that fitted nothing a day ago. */
export const dueMessages = async ({ payload, now }: Deps, limit = 20): Promise<OrderEvent[]> =>
  (await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'message' } }, { dueAt: { less_than_equal: now().toISOString() } }] }, sort: ['dueAt', 'id'], limit, pagination: false, depth: 0, overrideAccess: true })).docs as OrderEvent[]
/** Does what one of them asks for, once, however many have it in their hands. False: Razorpay has not answered, and it is due again later. */
export async function work(deps: Deps, e: OrderEvent): Promise<boolean> {
  const now = deps.now(), at = now.toISOString(), tries = (e.tries ?? 0) + 1, ids = (e.ids ?? {}) as Told
  if (!(await change(deps, e.id, { tries, dueAt: nextTry(now, tries) }, [{ tries: { equals: e.tries ?? 0 } }, { dueAt: { less_than_equal: at } }]))) return true
  const order = await orderOf(deps, ids), answered = await ask(deps, e.what, ids, order)
  if (!answered) await change(deps, e.id, { order: order?.id, doneAt: null, problem: SILENT })
  else if (order) {
    await change(deps, e.id, { order: order.id, doneAt: at, dueAt: null, problem: null })
    if (ids.payment) await endAlarm(deps, 'unknown-money', ids.payment)
  // It is looked for once more a day later: the order may have come back with a backup.
  } else await change(deps, e.id, { doneAt: at, dueAt: e.problem === NO_ORDER ? null : new Date(now.getTime() + DAY).toISOString(), problem: NO_ORDER })
  return answered
}
/** The same for a message that has just been stored. */
export async function workOn(deps: Deps, key: string): Promise<void> {
  const { docs: [e] } = await deps.payload.find({ collection: 'order-events', where: { and: [{ key: { equals: key } }, { dueAt: { exists: true } }] }, limit: 1, depth: 0, overrideAccess: true })
  if (e) await work(deps, e as OrderEvent)
}
