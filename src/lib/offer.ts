import { cms, facts, goldRate, lockedPieces, shop } from './cms'
import type { Lock, Order, Piece, Quote } from './orders/contract'
import { inTheWay, quoteOf } from './orders/quote'
import { orderNow, rootOf } from './orders/rules'

/**
 * What this piece costs just now, and whether it can be bought by somebody who comes from an order or a hold of his own
 * (`own`), which is not in his way. `root` is where all his orders for this piece have begun, `lock` whoever else has it.
 */
export async function offerFor(piece: Piece, own: Order | null, now: Date): Promise<{ quote: Quote; lock: Lock | null; root: Order | null }> {
  const [payload, open, rate, said] = await Promise.all([cms(), shop(), goldRate(), facts()])
  const root = own?.cameFrom ? ((await orderNow(payload, { id: rootOf(own) }))?.order ?? null) : own
  const lock = inTheWay((await lockedPieces(open.mode)).get(piece.id) ?? null, root, now)
  return { quote: quoteOf({ piece, rate, facts: said, shop: open, lock, hold: root?.state === 'held', now }), lock, root }
}
