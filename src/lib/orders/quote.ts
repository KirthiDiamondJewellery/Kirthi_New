import { GOLD_RATE_SOURCE, ratesToday } from '../goldRate'
import { fixedParts, gapsOf, isRated, labourLost, NO_GOLD, perGram, priceOf, purityInWords, stonesForgotten } from '../pricing'
import type { Facts, GoldRate, Lock, Order, Piece, PieceCopy, PriceCopy, Quote, Selling, Shop, Way } from './contract'

/** The one place that says whether a piece can be bought now, and for how much. Pure: whoever asks brings everything along. */

const paise = (rupees: number) => Math.round(rupees * 100)

/** Whether somebody has the piece, and until when. `sold` also for a piece that came back, until staff put it on sale again. */
export function lockSays(lock: Lock | null, now: Date): { why: 'sold' | 'held' | null; until: Date | null } {
  if (!lock) return { why: null, until: null }
  if (lock.state !== 'awaiting' && lock.state !== 'held') return { why: 'sold', until: null }
  const over = lock.until !== null && lock.until <= now
  // The clock frees only an unpaid order of which no payment is under way. What a person has promised, a person ends.
  if (over && lock.state === 'awaiting' && !lock.byTransfer && (!lock.attempt || lock.attempt === 'failed')) return { why: null, until: null }
  return { why: 'held', until: over ? null : lock.until }
}
/** The same of a piece. One that is made to order is made anew for every buyer: whoever has the one that stood on its page before is in nobody's way. */
export const takenNow = (piece: Pick<Piece, 'availability'>, lock: Lock | null, now: Date) => lockSays(piece.availability === 'made-to-order' ? null : lock, now)
/** Who stands in the way of this buyer. His own order or hold does not, except a hold whose time is over: first a person looks whether the piece is still there. */
export const inTheWay = (lock: Lock | null, own: Order | null, now: Date) => (lock && own?.id === lock.order && !(lock.state === 'held' && lock.until && lock.until <= now) ? null : lock)

/** How a piece of this price can reach the buyer. By courier only while everything about the courier is entered, and up to what the parcel is insured for. */
export const waysOf = (total: number, s: Selling): Way[] => ([s.courierName, s.courierContract, s.courierInsurer].every((x) => x?.trim()) && s.courierLimit && total <= paise(s.courierLimit) ? ['courier', 'collect'] : ['collect'])

/** The price in paise, taken apart as it stood when somebody looked. The parts always add up. */
function priceNow(piece: Piece, rate: GoldRate, percent: number, now: Date): PriceCopy | null {
  const rates = ratesToday(rate, now), perGramNow = perGram(piece.goldPurity, rates)
  if (piece.price && piece.price > 0) {
    const total = paise(piece.price), taxable = paise(fixedParts(piece.price, percent).taxable)
    return { total, lines: [{ label: 'Price before GST', paise: taxable }], taxable, gst: total - taxable, gstPercent: percent, fixed: true, gold: null }
  }
  const p = priceOf(piece, rates, percent)
  if (!p) return null
  // A figure that somebody in the house typed has neither a page it was read from nor a time of reading.
  const typed = rate.automatic === false || rate.overruled || !rate.readAt || (piece.goldPurity === '18kt' && rate.own18)
  return { total: paise(p.total), lines: (p.gst ? p.lines.slice(0, -1) : p.lines).map((l) => ({ label: l.label, paise: paise(l.amount) })), taxable: paise(p.subtotal), gst: paise(p.gst), gstPercent: percent, fixed: false,
    gold: perGramNow ? { weight: piece.goldWeight!, purity: purityInWords(piece.goldPurity)!, perGram: paise(perGramNow), rateDate: rate.rateDate!, readAt: typed ? null : rate.readAt!, source: typed ? null : GOLD_RATE_SOURCE } : null }
}

/** `lock` is who stands in the way: see `inTheWay`. `hold`: the buyer comes from a hold that the house has made for him. */
export function quoteOf({ piece, rate, facts, shop: { state, s }, lock, hold, now }: { piece: Piece; rate: GoldRate; facts: Facts; shop: Shop; lock: Lock | null; hold: boolean; now: Date }): Quote {
  const price = priceNow(piece, rate, facts.gstPercent ?? 3, now), total = price?.total ?? 0, taken = takenNow(piece, lock, now), gaps = gapsOf(piece, ratesToday(rate, now))
  const byRate = !piece.price && (piece.goldWeight ?? 0) > 0 && isRated(piece.goldPurity) && !stonesForgotten(piece) && !labourLost(piece), above = total > paise(s.maxOnline), byTransfer = above && hold && Boolean(s.bankDetails?.trim())
  const why = taken.why ?? (state === 'closed' ? 'closed' : piece.sellingMode === 'enquire' ? 'enquiry' : byRate && !price ? 'no-rate' : byRate && rate.heldRate22 ? 'rate-held' : gaps.length || !price ? 'incomplete' : above && !byTransfer ? 'above-limit' : null)
  return { price, needsPan: total > paise(facts.idThreshold ?? 200000), why, gaps, until: taken.until, ways: waysOf(total, s), byTransfer }
}

export const ORIGIN = { natural: 'Natural', 'laboratory-grown': 'Laboratory-grown' }
/** "12 × round diamond, 1.2 ct, natural, colour F, clarity VVS1". */
const stoneInWords = (s: NonNullable<Piece['stones']>[number]) => [[s.count && s.count > 1 ? `${s.count} ×` : '', s.shape, s.type].filter(Boolean).join(' '), s.carat && `${s.carat} ct`, s.origin && ORIGIN[s.origin].toLowerCase(), s.treatment, s.colour && `colour ${s.colour}`, s.clarity && `clarity ${s.clarity}`, s.cut && `cut ${s.cut}`, s.setting && `${s.setting} setting`].filter(Boolean).join(', ')
/** The piece as the buyer saw it. An order keeps this, whatever is changed on the page afterwards. Read the piece with depth 1, so that its photographs come along. */
export function pieceCopyOf(piece: Piece, { s }: Pick<Shop, 's'>): PieceCopy {
  const madeToOrder = piece.availability === 'made-to-order', lab = piece.certificateLab, liesAt = piece.liesAt
  const picture = (piece.images ?? []).map(({ image }) => (typeof image !== 'object' ? null : image?.mimeType?.startsWith('video/') ? (typeof image.poster === 'object' ? image.poster : null) : image)).find((m) => m?.url)
  return {
    id: piece.id, name: piece.name, slug: piece.slug, reference: piece.reference ?? null, category: piece.category ?? null,
    image: picture ? { url: picture.url!, alt: picture.alt ?? piece.name, width: picture.width ?? 0, height: picture.height ?? 0 } : null,
    // The purity is chosen beforehand in the admin. Only beside a weight of gold has somebody meant it.
    metal: piece.metal ?? null, purity: (piece.goldWeight ?? 0) > 0 ? purityInWords(piece.goldPurity) : null, goldWeight: piece.goldWeight ?? null, netWeight: piece.netWeight ?? null, grossWeight: piece.grossWeight ?? null,
    dimensions: piece.dimensions ?? null, size: piece.sizes ?? null, ringInside: (piece.isRing && piece.ringInside) || null, stones: (piece.stones ?? []).map(stoneInWords),
    certificate: [lab === 'Other' && piece.certificateNumber ? null : lab, piece.certificateNumber].filter(Boolean).join(' ') || null,
    hallmark: piece.huid ? 'huid' : piece.hallmarkExempt ? 'exempt' : piece.goldPurity === NO_GOLD ? 'no-gold' : 'before-delivery',
    days: piece.promiseDays ?? s.deliveryDays, madeToOrder, liesAt: madeToOrder || !liesAt ? null : typeof liesAt === 'object' ? liesAt.id : liesAt,
  }
}
