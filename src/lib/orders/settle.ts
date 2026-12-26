import type { By, Deps, Order } from './contract'
import { orderNow } from './rules'

/** Asks Razorpay what is true of an order, and writes it down (section 11). Not built yet (builder B): the order comes back as it is. */
export async function settle(deps: Deps, orderId: number, _by: By, _x?: { end?: 'expired' | 'cancelled'; payment?: string; rzpOrder?: string /* both from a signed message */ }): Promise<Order> {
  const now = await orderNow(deps.payload, { id: orderId })
  if (!now) throw new Error('There is no such order.')
  return now.order
}
/** Whether the money is still here, asked before a piece leaves the house (11.4). */
export const moneyIsHere = async (_deps: Deps, _order: Order): Promise<true | 'money-gone' | 'no-answer'> => 'no-answer'
export const readRefunds = async (_deps: Deps, order: Order): Promise<Order> => order
