import type { Boutique, Facts, GoldRate, Order, OrderEvent, OrderNow, Piece, Selling, Shop, Site } from '@/lib/orders/contract'
import { lockKey, newReference, newToken } from '@/lib/orders/rules'

/** What the tests of online buying start from: a house, a piece and an order that exist nowhere. Each test changes what it is about. */
export const NOW = new Date('2026-12-26T06:30:00.000Z') // Saturday, noon in India
export const later = (minutes: number, from = NOW) => new Date(from.getTime() + minutes * 60_000).toISOString()
export const days = (n: number, from = NOW) => later(n * 24 * 60, from)

export const aSelling = (x: Partial<Selling> = {}) => ({
  id: 1, on: true, payMinutes: 30, clientHours: 72, maxOnline: 500000, upiLimit: 100000, refundDays: 10, deliveryDays: 14, courierMissing: 7, courierClaim: 18, keepUnpaidDays: 7, keepPanDays: 30, enquiryMonths: 13,
  legalName: 'Test House LLP', courierName: 'Test Courier', courierContract: 'C 1', courierLimit: 1000000, courierInsurer: 'Test Insurer', bankDetails: 'Test Bank, account 1', ...x,
}) as Selling
/** Pieces can only be collected. */
export const COLLECT = { courierName: null, courierContract: null, courierLimit: null, courierInsurer: null }
const week = (opens = '10:00', closes = '19:00') => [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens, closes }]
export const aBoutique = (id: number, locality: string, x: Partial<Boutique> = {}) => ({ id, name: `Test House ${locality}`, slug: locality.toLowerCase(), locality, streetAddress: 'A street', phone: `+91 98000 0000${id}`, hours: week(), exceptions: [], ...x }) as unknown as Boutique
export const KOCHI = aBoutique(1, 'Kochi'), CALICUT = aBoutique(2, 'Calicut')
export const aSite = ({ s, facts, now = NOW, boutiques = [KOCHI, CALICUT] }: { s?: Partial<Selling>; facts?: Partial<Facts>; now?: Date; boutiques?: Boutique[] } = {}): Site =>
  ({ s: aSelling(s), house: { id: 1, name: 'Test House' } as Site['house'], facts: { id: 1, gstPercent: 3, idThreshold: 200000, ...facts } as Facts, boutiques, url: 'https://test.invalid', now })
export const aShop = (s: Partial<Selling> = {}, x: Partial<Shop> = {}): Shop => ({ state: 'live', mode: 'live', missing: [], warnings: [], pause: null, s: aSelling(s), ...x })

export const aRate = (x: Partial<GoldRate> = {}) => ({ id: 1, rate22: 11000, rate18: 9005, rate24: 12010, rateDate: '2026-12-26T00:00:00.000Z', readAt: '2026-12-26T04:42:00.000Z', keepDays: 3, automatic: true, ...x }) as GoldRate
/** A ready ring that lacks nothing. */
export const aPiece = (x: Partial<Piece> = {}) => ({ id: 7, name: 'Lotus ring', slug: 'lotus-ring', _status: 'published', availability: 'available', sellingMode: 'buy', huid: 'AB12CD', goldWeight: 4.2, goldPurity: '18kt', diamondValue: 180000, labour: 21110, isRing: true, sizes: '12', ringInside: 16.5, liesAt: 1, ...x }) as Piece

/** An order in this state, as it is when everything went well. */
export function anOrder(x: Partial<Order> = {}): Order {
  const state = x.state ?? 'awaiting', paid = ['paid', 'making', 'sent', 'delivered', 'returned'].includes(state), free = ['expired', 'released'].includes(state) || x.madeToOrder
  return {
    id: 100, title: 'Lotus ring', mode: 'live', state, reference: '7KQ2M9XRTW', token: 'a'.repeat(40), piece: 7, madeToOrder: false, holdsPiece: free ? null : '7', amount: 24610000, buyerName: 'Test Buyer', buyerEmail: 'buyer@test.invalid', buyerPhone: '+91 98000 00009', phoneClean: '919800000009',
    delivery: 'courier', moreTime: 0, refundSeen: 0, refunded: 0, refundOk: 0, createdAt: days(-2), updatedAt: days(-2), placedAt: days(-2),
    ...(state === 'awaiting' ? { payBy: later(10), holdUntil: later(25), linkId: 'plink_1' } : {}), ...(state === 'held' ? { holdUntil: days(2) } : {}),
    ...(paid ? { number: 'W2627-0001', paymentId: 'pay_1', paidAmount: 24610000, paidAt: days(-2), knownAt: days(-2), promisedFirst: days(12), promisedBy: days(12) } : {}),
    ...(['expired', 'cancelled'].includes(state) ? { closedAt: days(-1) } : {}), ...(state === 'sent' ? { sentAt: days(-1) } : {}), ...(state === 'delivered' ? { sentAt: days(-1), deliveredAt: days(-1) } : {}), ...x,
  } as Order
}
let rows = 0
/** The same as a new row for the table: an order for this piece, whose numbers stand on no other row. */
export function orderFor(piece: number, x: Partial<Order> = {}): Omit<Order, 'id'> {
  const { id: _, ...o } = anOrder({ ...x, piece }), own = `${++rows}`.padStart(4, '0')
  return { ...o, holdsPiece: o.holdsPiece && lockKey(o.mode, piece), reference: newReference(), token: newToken(), ...(o.linkId ? { linkId: `plink_${own}` } : {}), ...(o.paymentId ? { paymentId: `pay_${own}`, number: `${o.mode === 'test' ? 'TEST' : 'W'}2627-${own}` } : {}) }
}
/** The same after it was paid and then ended. */
export const paidThenEnded = (x: Partial<Order> = {}) => anOrder({ ...anOrder({ state: 'paid' }), state: 'cancelled', closedAt: days(-1), refundDue: 24610000, ...x })
export const alarm = (what: string, x: Partial<OrderEvent> = {}) => ({ id: 1, kind: 'alarm', what, at: NOW.toISOString(), createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), ...x }) as OrderEvent
export const asNow = (order: Order, events: OrderEvent[] = []): OrderNow => ({ order, events, lock: null, next: null })
