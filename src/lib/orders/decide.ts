import type { Around, Order, Payment, Seen, Verdict } from './contract'

/** What a payment means (11.3); no other file decides that. It asks nobody and writes nothing, so every combination that can come has been tried. */
export function decide(o: Order, seen: Seen, x: Around): Verdict {
  const got = seen.payments.filter((p) => p.status === 'captured' || p.status === 'refunded').sort((a, b) => a.at - b.at)
  const right = (p: Payment) => p.status === 'captured' && p.currency === 'INR' && p.amount === o.amount
  const lateMoney = (payment: Payment): Verdict => {
    if (!right(payment) || x.lock === 'gone') return { do: 'late', payment }
    if (x.lock === 'own') return { do: 'pay', payment, swap: true } // His other order or his hold gives way.
    if (o.state === 'cancelled') return { do: 'late', payment } // He let it go and has not come back.
    if (x.lock === 'unpaid') return { do: 'wait-for-lock', payment }
    return x.sellable ? { do: 'pay', payment, swap: false } : { do: 'late', payment }
  }
  if (o.state === 'held' || o.state === 'sold' || o.state === 'released') return { do: 'nothing' }
  if (o.paymentId) {
    const more = got.filter((p) => p.id !== o.paymentId && p.status === 'captured')
    if (more.length) return { do: 'second', payments: more }
    const kept = got.find((p) => p.id === o.paymentId)
    const waits = (o.state === 'expired' || o.state === 'cancelled') && o.refundDue == null && !o.number // Money that waits for the lock.
    return waits && kept ? lateMoney(kept) : { do: 'nothing' }
  }
  const payment = got.find(right) ?? got[0]
  if (o.state === 'expired' || o.state === 'cancelled') return payment ? lateMoney(payment) : { do: 'nothing' }
  // From here on the order is `awaiting`.
  if (payment) return right(payment) ? { do: 'pay', payment, swap: false } : payment.status === 'refunded' ? { do: 'late', payment } : { do: 'wrong', payment }
  const linkPaid = seen.link?.status === 'paid' || seen.link?.status === 'partially_paid'
  // What a person has promised, no clock takes back: this order ends when somebody ends it, and nothing may be under way on the link it had.
  if (o.byTransfer) return !x.end ? { do: 'nothing' } : linkPaid || seen.payments.some((p) => p.status !== 'failed') ? { do: 'unknown' } : { do: 'end', as: x.end }
  const taken = seen.payments.find((p) => p.status === 'authorized')
  if (taken) return { do: 'taken', payment: taken }
  if (seen.payments.some((p) => p.status === 'created')) return { do: 'wait' }
  if (linkPaid) return { do: 'unknown' } // The list lags behind.
  const end = x.end ?? (o.holdUntil && Date.parse(o.holdUntil) <= x.now.getTime() ? 'expired' : null)
  if (seen.link?.status === 'cancelled') return { do: 'end', as: end ?? 'cancelled' }
  if (end) return { do: 'end', as: end }
  return { do: seen.payments.length ? 'failed' : 'open' }
}
