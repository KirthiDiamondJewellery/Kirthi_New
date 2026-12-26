import type { Lock, Order } from './contract'
import { lockSays } from './quote'
import { LABEL, lockOf } from './rules'
import { day, moment, near, weekday } from './words'

const passed = (iso: string | null | undefined, now: Date) => Boolean(iso && Date.parse(iso) <= now.getTime())

/** Who has a piece just now, in a few words for a list (15.4). Never who it is: contributors read it too. */
export function shortly(lock: Lock | null, now: Date): string {
  const { why, until } = lockSays(lock, now)
  if (!lock || !why) return 'Free'
  if (why === 'sold') return lock.state === 'sold' ? 'Sold in the boutique' : 'Sold online'
  if (lock.state === 'held') return until ? `Held for a client until ${near(until, now)}` : 'Held for a client. The time is over'
  // The piece is held a little longer than the buyer can pay, so a time here would be another one than on the order.
  return lock.byTransfer ? 'Ordered, waits for a bank transfer' : 'Being bought online'
}
/**
 * The same as a whole answer for the tab “Sold or held”: how it stands, and then what follows from it. `names`: whether the
 * reader may know who the client is. `client`: the order began as a hold that the house had made. `by`: who has sold it in the
 * boutique, and when.
 */
export function holderSays(o: Order | null, now: Date, { names, client, by }: { names: boolean; client?: boolean; by?: { who?: string | null; at: Date } | null }): string[] {
  if (!o || !lockSays(lockOf(o), now).why) return ['Free.']
  const name = (names && o.buyerName?.trim()) || null, payBy = o.payBy ? new Date(o.payBy) : now, over = passed(o.state === 'held' ? o.holdUntil : o.payBy, now)
  if (o.state === 'held') return [`Held for ${name ?? 'a client'}${o.holdUntil ? ` until ${near(new Date(o.holdUntil), now)}` : ''}.`, ...(over ? ['The time is over. Is it still in the showcase?'] : [])]
  if (o.state === 'awaiting') {
    if (o.byTransfer) return [`Ordered. We wait for a bank transfer until ${weekday(payBy)}.`, `${over ? 'That day is over: has the money arrived? ' : ''}Take no money for it in the meantime.`]
    const who = client ? (name ?? 'The client') : 'Somebody'
    return over ? [`${who} is buying it online.`, 'The time to pay is over, but a payment may still be under way. Take no money for it yet.'] : [`${who} is buying it online and can pay until ${near(payBy, now)}.`, 'Take no money for it before then.']
  }
  if (o.state === 'sold') return [`Sold in the boutique${by ? ` on ${day(by.at)}${by.who ? ` by ${by.who}` : ''}` : ''}.`]
  const ended = o.state === 'cancelled' || o.state === 'returned', lost = o.state === 'returned' && o.returnWhy === 'lost'
  return [`Sold online, order ${o.number ?? o.reference}.`, ...(lost ? ['The parcel did not arrive. If it is found, the owner can put the piece back on sale.'] : ended ? [`${LABEL[o.state](o).staff}${o.closedAt ? ` at ${moment(new Date(o.closedAt))}` : ''}. When it is in the showcase again, put it back on sale.`] : [])]
}
