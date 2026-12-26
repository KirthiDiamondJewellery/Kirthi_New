import type { Fact as Facts, Piece } from '@/payload-types'

/** The terms beside the price as the house begins with them: for a ready piece, and for one that is made to order. The owner can change both in the admin. */
export const TERMS = {
  ready: 'The price includes GST and insured delivery within India. You can cancel without charge until we pack the piece. You can also return it if you change your mind: tell us within 7 days of delivery. Trying it on is fine; it must not have been worn beyond that, and its certificate, if it has one, comes back with it. We have it collected at an address in India, insured, at our cost, or you bring it to a boutique, and we refund what you paid. If it is faulty, not as described, or later than promised, you choose: we repair it, replace it if we can, or take it back and refund you in full. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
  made: 'The price includes GST and insured delivery within India. This piece is made for you. You can cancel it without charge until we write to you that work has begun, at the earliest 24 hours after your payment. From then on you can no longer cancel or return it because you change your mind. If it is faulty, not what we agreed, or later than the promised date, you choose: we repair it, replace it if we can, or take it back and refund you in full. If we have to wait for your answer about the size or your PAN, we write to you with a new date. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
}
/** The same while pieces can only be collected. Then nothing that is not true may be said of a courier. */
const COLLECTED = {
  ready: 'The price includes GST. You collect the piece at a boutique. You can cancel without charge until you have collected it. You can also return it if you change your mind: tell us within 7 days after that. Trying it on is fine; it must not have been worn beyond that, and its certificate, if it has one, comes back with it. You bring it to a boutique, or call us and we collect it at our cost, and we refund what you paid. If it is faulty, not as described, or later than promised, you choose: we repair it, replace it if we can, or take it back and refund you in full. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
  made: TERMS.made.replace('The price includes GST and insured delivery within India.', 'The price includes GST. You collect the piece at a boutique.'),
}
const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b
/** The terms that hold for this piece. What the owner has written stands as it is; the words the house began with follow the ways a piece can go. */
export function termsFor(piece: Pick<Piece, 'availability'>, ways: ('courier' | 'collect')[], facts: Pick<Facts, 'orderTerms' | 'madeToOrderTerms'>): string {
  const [kind, own] = piece.availability === 'made-to-order' ? (['made', facts.madeToOrderTerms] as const) : (['ready', facts.orderTerms] as const)
  return own?.trim() && !same(own, TERMS[kind]) ? own : (ways.includes('courier') ? TERMS : COLLECTED)[kind]
}
