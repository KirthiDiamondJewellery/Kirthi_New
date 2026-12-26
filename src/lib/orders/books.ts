import type { Deps, Dispute, Order, OrderEvent, Payment } from './contract'
import { raise } from './events'
import { heard, ourRzp } from './link'
import { orderOf } from './messages'
import { disputed, lookAtMoney, lostIn } from './money'
import { orderNow } from './rules'
import { settling } from './settle'
import { money } from './words'

/**
 * Razorpay's lists beside ours (12.3). This finds what a lost message or a restored backup has left out: every payment that
 * was collected has to stand on an order, on a sale in a boutique or in an alarm, and every refund and dispute has to be
 * known. What does not fit is put right at once, or rings. `odd` says for each what was found.
 */
const DAY = 24 * 3600_000
const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : (x ?? null))
const sum = (p: Payment) => `${p.currency === 'INR' ? money(p.amount) : `${p.amount / 100} ${p.currency}`} (${p.id})`
const nameOf = (o: Order) => `order ${o.number ?? o.reference}`

/** `heard` is false when Razorpay has not told all of it. Then the rest is not known, and it is compared once more. */
export async function compare(deps: Deps, days: number): Promise<{ heard: boolean; seen: number; odd: string[] }> {
  const { payload } = deps, rzp = ourRzp(deps), to = deps.now(), from = new Date(to.getTime() - days * DAY), odd: string[] = []
  if (!rzp) return { heard: false, seen: 0, odd: ['Razorpay’s keys are not set, so nothing was compared.'] }
  const payments = await heard(deps, rzp.paymentsBetween(from, to)), disputes = payments.ok && (await heard(deps, rzp.disputesSince(from)))
  if (!payments.ok || !disputes || !disputes.ok) return { heard: false, seen: 0, odd: ['Razorpay has not answered, so nothing was compared. Please try again later.'] }

  let all = true
  const lineOf = async (...keys: string[]) => (await payload.find({ collection: 'order-events', where: { key: { in: keys } }, limit: 1, depth: 0, overrideAccess: true })).docs[0] as OrderEvent | undefined
  const orderBy = async (box: 'paymentId' | 'rzpOrderId', value: string) => (await payload.find({ collection: 'orders', where: { [box]: { equals: value } }, limit: 1, depth: 0, select: { refundSeen: true }, overrideAccess: true })).docs[0] as Pick<Order, 'id' | 'refundSeen'> | undefined
  const alarmOf = (p: Payment) => lineOf(`alarm:two-payments:${p.id}`, `alarm:unknown-money:${p.id}`)
  const paid = payments.value.filter((p) => p.status === 'captured' || p.status === 'refunded')
  for (const p of paid) {
    const row = await orderBy('paymentId', p.id)
    if (row) {
      if (!p.refunded) continue
      const { events } = (await orderNow(payload, { id: row.id }))!
      // What a bank has taken back stands in the same box, and Razorpay does not count it as a refund.
      if (p.refunded <= (row.refundSeen ?? 0) - lostIn(events)) continue
      const { order, heard } = await lookAtMoney(deps, row.id)
      odd.push(`${money(p.refunded)} of ${sum(p)} has gone back, and that was not known here. See ${nameOf(order)}.`)
      all &&= heard
      continue
    }
    if (await alarmOf(p)) continue
    const found = (await orderOf(deps, { references: p.reference ? [p.reference] : [], payment: p.id })) ?? (p.orderId ? await orderBy('rzpOrderId', p.orderId) : undefined)
    const now = found && (await settling(deps, found.id, 'timer', { payment: p.id, rzpOrder: p.orderId ?? undefined }))
    if (now?.heard === false) { all = false; odd.push(`${sum(p)} was not known here. It belongs to ${nameOf(now.order)}, but Razorpay has not told more about it yet.`); continue }
    if (now && (now.order.paymentId === p.id || (await alarmOf(p)))) { odd.push(`${sum(p)} was not known here. It belongs to ${nameOf(now.order)}, and that is put right now.`); continue }
    await raise(deps, 'unknown-money', { fact: p.id, ids: { payment: p.id, amount: p.amount, currency: p.currency } })
    odd.push(`${sum(p)} fits no order.`)
  }

  const open = (await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'alarm' } }, { what: { equals: 'dispute' } }, { doneAt: { exists: false } }] }, pagination: false, depth: 0, select: { ids: true }, overrideAccess: true })).docs
  const told: Dispute[] = [...disputes.value]
  // One that began before these days may have ended in them.
  for (const id of open.flatMap((e) => e.ids?.dispute ?? [])) if (!told.some((d) => d.id === id)) {
    const one = await heard(deps, rzp.readDispute(id))
    if (one.ok) told.push(one.value); else all = false
  }
  for (const d of told) {
    const line = await lineOf(`alarm:dispute:${d.id}`), was = line?.ids, order = idOf(line?.order) ?? (await orderOf(deps, { payment: d.paymentId }))?.id ?? null
    if (line && was?.status === d.status && was.phase === d.phase && (was.respondBy ?? null) === d.respondBy && (line.order || !order)) continue
    await disputed(deps, d, order)
    odd.push(`The dispute ${d.id} about ${d.paymentId} is ${d.status.replace('_', ' ')}, and that was not known here.`)
  }
  return { heard: all, seen: paid.length, odd }
}
/** The same for the button in the admin. */
export async function books(deps: Deps, days: number): Promise<{ seen: number; odd: string[] }> { const { seen, odd } = await compare(deps, days); return { seen, odd } }
