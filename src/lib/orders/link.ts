import type { Deps, Order } from './contract'

// The payment link of an order (10.2, 10.3). Not built yet (builder B): no link is made, extended or closed, and nobody is told that one was.

/** The order as it is afterwards. While it has no link, its page says that payment is not available at the moment. */
export const ensureLink = async (_deps: Deps, order: Order): Promise<Order> => order
/** The order with its new times, or null when Razorpay has not said yes. */
export const moreTime = async (_deps: Deps, _order: Order): Promise<Order | null> => null
/** Only `closed` ends an order. */
export const closeLink = async (_deps: Deps, _order: Order): Promise<'closed' | 'paid' | 'unknown'> => 'unknown'
