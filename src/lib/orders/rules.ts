import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload, PayloadRequest, Where } from 'payload'
import { dayBegins, indiaDate } from '../india'
import { oneAtATime } from '../oneAtATime'
import type { Actor, AlarmCode, Complaint, Enquiry, Lock, NewEvent, Order, OrderEvent, OrderNow, SaidCode, Selling, Site, State, StepRule, T, Where1 } from './contract'
import { lockSays } from './quote'

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** What nobody in the house needs to turn. What the owner can turn stands on the page "Selling online". */
export const LIMITS = {
  extraHold: 15 * MINUTE, // The piece is held that much longer than the buyer can pay.
  moreTime: 30 * MINUTE, moreTimes: 10,
  notCollected: 15 * MINUTE, bankWaiting: 2 * HOUR, noAnswer: HOUR, // Then a payment that is only taken, a bank that says nothing, and a silent Razorpay become alarms.
  returnDays: 7, // After the day of delivery, to the end of the last one in India.
  beforeWork: DAY, // Between payment and the beginning of work on a piece made to order.
  remindDays: 3, // Before the promised date.
  refundWorkingDays: 2, refundAlarmWorkingDays: 1,
  hasItArrivedDays: 10,
  ordersAnHour: 5, // From one connection.
  togetherDays: 7, // Orders of one buyer within this time may belong together.
  askEndedDays: 6, // So long Razorpay is asked about an order that has ended: late money can take days.
  keepComplaintYears: 3, keepTaxYears: 7, showYears: 2,
}

/** Signs that nobody takes for one another when they are read out or written down. */
const SIGNS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
/** Ten of them: the reference of an order, and the number of a complaint. */
export const newReference = () => Array.from({ length: 10 }, () => SIGNS[randomInt(SIGNS.length)]).join('')
/** The secret address of an order: 20 random bytes. */
export const newToken = () => randomBytes(20).toString('hex')

// ---- Small questions about one row ----
const time = (iso?: string | null) => (iso ? Date.parse(iso) : NaN)
const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : (x ?? null))
const later = (...isos: (string | null | undefined)[]) => Math.max(...isos.map(time).filter((t) => !Number.isNaN(t)))
const years = (from: number, n: number) => { const d = new Date(from); return d.setUTCFullYear(d.getUTCFullYear() + n) }
/** A bank, or Razorpay, has not said yet what became of a payment. */
const underWay = (o: Order) => o.attempt === 'pending' || o.attempt === 'taken' || o.attempt === 'unknown'
/** Money of ours has been seen, right or wrong, whatever was decided about it. */
const paidSomething = (o: Order) => Boolean(o.paymentId) || o.attempt === 'wrong'

/** Who the buyer is, and where the piece goes: what colleagues can correct, and what stands on a parcel. */
export const DETAILS = ['buyerName', 'buyerEmail', 'buyerPhone', 'phoneClean', 'reach', 'delivery', 'collectAt', 'otherCollects', 'addressLine', 'locality', 'landmark', 'pin', 'town', 'stateCode', 'recipientName', 'recipientPhone', 'ownAddress', 'wishes'] as const satisfies (keyof Order)[]
/** A mark for these details as they are now. A form that was filled from them brings it along, so that it shows whether somebody has changed them since. */
export const seenOf = (o: Order) => createHash('sha256').update(JSON.stringify(DETAILS.map((box) => { const v = o[box]; return (v && typeof v === 'object' ? v.id : v) || null }))).digest('hex').slice(0, 16)

export const lockKey = (mode: Order['mode'], pieceId: number) => `${mode === 'test' ? 'test-' : ''}${pieceId}`
/** The locks that count for a row of this kind, the first of them first: in a trial a real one and then one of the trial, on the real site only real ones. */
const locksOn = (mode: Order['mode'], piece: number) => (mode === 'test' ? [lockKey('live', piece), lockKey('test', piece)] : [lockKey('live', piece)])
/** Of the rows found for these locks the one that has the piece. */
const firstOf = (locks: string[], holders: Order[]) => locks.flatMap((lock) => holders.find((h) => h.holdsPiece === lock) ?? [])[0] ?? null
export const lockOf = (holder: Order): Lock => ({ order: holder.id, state: holder.state, until: holder.holdUntil ? new Date(holder.holdUntil) : null, byTransfer: Boolean(holder.byTransfer), attempt: holder.attempt ?? null })
/** The first row of this buyer for this piece: a client's hold, or an order that ended. */
export const rootOf = (order: Order): number => idOf(order.cameFrom) ?? order.id
const mail = (o: Order) => o.buyerEmail?.trim().toLowerCase()
export const sameBuyer = (a: Order, b: Order) => rootOf(a) === rootOf(b) || Boolean(a.phoneClean && a.phoneClean === b.phoneClean && mail(a) && mail(a) === mail(b))

/** Whether the first promised day has passed. A new date is only an offer: the right of the buyer from the first one stays. */
export function isLate(o: Order, now: Date): boolean {
  if (!['paid', 'making', 'sent'].includes(o.state) || o.deliveredAt || !o.promisedFirst) return false
  const promised = indiaDate(new Date(o.promisedFirst))
  const readyInTime = o.state === 'sent' && o.delivery === 'collect' && o.sentAt && indiaDate(new Date(o.sentAt)) <= promised
  return promised < indiaDate(now) && !readyInTime
}
/** The last moment at which the buyer of a ready piece can say that he has changed his mind. */
export const returnUntil = (o: Order): Date | null => (o.deliveredAt && !o.madeToOrder ? new Date(Date.parse(dayBegins(new Date(o.deliveredAt), LIMITS.returnDays + 1)) - 1) : null)
/** Whether the piece is in the house again, or never left it, so that money may go back. Never with the courier, and not while nobody has looked. */
export const pieceIsBack = (o: Order) => Boolean(!o.number || o.pieceHereAt || o.returnWhy === 'lost' || (o.madeToOrder && !o.workBegunAt))
/** The piece has left the house. One that is in for repair, or waits to be collected, has not. */
export const isAway = (o: Order) => (o.state === 'delivered' && !o.repairSince) || (o.state === 'sent' && o.delivery === 'courier')
/** The buyer wants to return the piece, and it has not gone out to them again since they said so. */
export const comesBack = (o: Order) => Boolean(o.returnAskedAt && !(o.sentAt && o.sentAt > o.returnAskedAt))
/** Nothing of the money is left: all of it has gone back, or a bank has taken it. */
export const allGone = (o: Order) => o.dispute === 'lost' || (o.refundSeen ?? 0) >= (o.paidAmount ?? Infinity)
/** What the house itself still has to refund of an order that has ended. Nothing while a bank may still take it, nor before it is known how much a bank has taken. */
export const stillOwed = (o: Order) => (o.dispute === 'open' || (o.dispute === 'lost' && !o.refundSeen) ? 0 : Math.max(0, (o.refundDue ?? 0) - (o.refundSeen ?? 0)))
/** "2627" for the year from April 2026 to March 2027, as it is in India. */
export function financialYear(at: Date): string {
  const [year, month] = indiaDate(at).split('-').map(Number), from = month < 4 ? year - 1 : year
  return `${String(from).slice(2)}${String(from + 1).slice(2)}`
}

// ---- What each state is called ----
const label = (staff: string, buyer: string) => ({ staff, buyer })
export const LABEL: Record<State, (o: Order) => { staff: string; buyer: string }> = {
  awaiting: () => label('Waiting for payment', 'Check and pay'),
  expired: () => label('Time run out', 'The time for this order has run out'),
  cancelled: () => label('Cancelled', 'This order is cancelled'),
  paid: () => label('Paid', 'Paid'),
  making: () => label('Being made', 'Your piece is being made'),
  sent: (o) => (o.delivery === 'collect' ? label('Ready to collect', 'Ready to collect') : label('Sent', 'On its way')),
  delivered: (o) => { const there = o.delivery === 'collect' ? 'Collected' : 'Delivered'; return label(o.repairSince ? 'In for repair' : there, there) },
  returned: (o) => (o.returnWhy === 'lost' ? label('Did not arrive', 'Your piece did not arrive') : label('Taken back', 'We have taken the piece back')),
  held: () => label('Held for a client', 'This piece is held for you'),
  sold: () => label('Sold in the boutique', 'This piece has been sold to you at the boutique'),
  released: (o) => (o.closedAt ? label('Free again', 'This hold has ended') : label('The client is ordering it', 'You are ordering this piece')),
}

// ---- The steps: who, from where, to where (7.2, 7.3) ----
const ANY: State[] = ['awaiting', 'expired', 'cancelled', 'paid', 'making', 'sent', 'delivered', 'returned', 'held', 'sold', 'released']
const step = (name: string, who: StepRule['who'], from: State[], to: State | null = null, here?: StepRule['here']): StepRule => ({ step: name, who, from, to, ...(here ? { here } : {}) })
const always = () => true
/** Every step of an order. Two of them have two rows, because they mean something else before and after payment, or for a sale in the boutique. */
export const STEPS: StepRule[] = [
  // Before payment
  step('place', ['buyer'], [], 'awaiting'),
  step('change', ['buyer'], ['awaiting']),
  step('link', ['site', 'buyer'], ['awaiting']),
  step('look', ['buyer', 'staff'], ANY),
  step('more-time', ['buyer', 'staff'], ['awaiting']),
  step('again', ['buyer'], ['awaiting'], 'expired'),
  step('cancel', ['buyer'], ['awaiting'], 'cancelled'),
  step('end', ['staff'], ['awaiting'], 'cancelled'),
  step('by-transfer', ['staff'], ['awaiting']),
  step('paid-by-transfer', ['staff'], ['awaiting'], 'paid'),
  step('pay', ['site'], ['awaiting', 'expired', 'cancelled'], 'paid'),
  step('expire', ['site'], ['awaiting'], 'expired'),
  // After payment
  step('take', ['staff'], ['paid', 'making', 'sent']),
  step('show-pan', ['staff'], ANY),
  step('pan-ok', ['staff'], ANY),
  step('pan-ask', ['staff'], ['paid', 'making']),
  step('pan', ['buyer'], ['paid', 'making']),
  step('correct', ['staff'], ['paid', 'making', 'sent', 'delivered']),
  step('begin', ['staff'], ['paid'], 'making', always),
  step('told', ['staff'], ['making']),
  step('pack', ['staff'], ['paid', 'making'], null, always),
  step('send', ['staff'], ['paid', 'making', 'delivered'], 'sent', always),
  step('ready', ['staff'], ['paid', 'making', 'delivered'], 'sent', always),
  step('came-back', ['staff'], ['sent'], 'paid'),
  step('deliver', ['staff'], ['sent'], 'delivered', (o) => o.delivery === 'collect'),
  step('proof', ['staff'], ['delivered']),
  step('arrived', ['buyer'], ['sent'], 'delivered'),
  step('new-date', ['staff'], ['paid', 'making', 'sent']),
  step('cancel', ['buyer'], ['paid', 'making', 'sent'], 'cancelled'),
  step('cancel-wish', ['buyer'], ['paid', 'making']),
  step('end-paid', ['staff'], ['paid', 'making', 'sent'], 'cancelled'),
  step('here', ['staff'], ['cancelled']),
  step('stands-again', ['staff'], ['cancelled'], 'paid'),
  step('part-ok', ['staff'], ANY),
  step('return-wanted', ['buyer'], ['delivered']),
  step('return-wanted', ['staff'], ['sent', 'delivered']),
  step('keeps', ['staff'], ['sent', 'delivered']),
  step('repair-in', ['staff'], ['delivered']),
  step('take-back', ['staff'], ['sent', 'delivered'], 'returned'),
  step('refunded-otherwise', ['owner'], ANY),
  step('paper', ['staff'], ANY),
  step('back-on-sale', ['staff'], ['cancelled', 'returned']),
  step('back-on-sale', ['staff'], ['sold'], 'released'),
  step('resend', ['staff'], ANY),
  step('note', ['staff'], ANY),
  step('done', ['staff'], ANY),
  // On a piece, pressed on its own page: `canClaim`
  step('sold', ['everybody'], [], 'sold'),
  step('hold', ['everybody'], [], 'held'),
  step('sold-to-client', ['everybody'], ['held'], 'sold'),
  step('still-here', ['everybody'], ['held'], 'released'),
  step('longer', ['staff'], ['held']),
  step('end-hold', ['staff'], ['held'], 'released'),
  step('hide', ['staff'], []),
]
/** The steps on a piece. `can` never says yes to them, because they are not made on the row of an order but on whoever has the piece now. */
export const ON_PIECE = ['sold', 'hold', 'sold-to-client', 'still-here', 'longer', 'end-hold', 'hide']
/** Where this order goes with a step. A parcel that comes back goes to where it was sent from. */
export const goesTo = (rule: StepRule, o: Order): State => (rule.step !== 'came-back' ? (rule.to ?? o.state) : o.deliveredAt ? 'delivered' : o.madeToOrder ? 'making' : 'paid')

const mayPress = (rule: StepRule, who: Actor) => rule.who.some((w) => (who.kind !== 'staff' ? w === who.kind
  : w === 'everybody' || (w === 'staff' && who.role !== 'contributor') || (w === 'owner' && who.role === 'owner')))

/** The alarms that a person may close with "Done" (12.4). The others end when what they say is no longer so. */
export const DONE_BY_HAND: AlarmCode[] = ['refund-failed', 'paid-back', 'paid-back-twice', 'cancel-wish', 'return', 'wish', 'unknown-money', 'key-refused', 'no-links', 'signature', 'many-holds', 'messages-off']
export const openAlarms = (events: OrderEvent[], ...codes: AlarmCode[]) => events.filter((e) => e.kind === 'alarm' && !e.doneAt && (!codes.length || codes.includes(e.what as AlarmCode)))

/** As far as our own row knows, the money of this order is not all there any more. `moneyIsHere` asks Razorpay as well. */
const moneyGone = (o: Order) => o.dispute === 'open' || o.dispute === 'lost' || (o.refundSeen ?? 0) > (o.refundOk ?? 0)

/** What the step asks for besides the right person and the right state. */
function conditions(name: string, x: OrderNow, who: Actor, site: Site): boolean | SaidCode {
  const o = x.order, now = site.now.getTime(), paid = later(o.paidAt, o.knownAt)
  const courier = o.delivery === 'courier', waits = o.state === 'sent' && o.delivery === 'collect', payable = time(o.payBy) > now
  const panProven = !o.needsPan || Boolean(o.panProof)
  const goesOut = (o.state === 'paid' && !o.madeToOrder) || (o.state === 'making' && Boolean(o.madeToOrder)) || (o.state === 'delivered' && Boolean(o.repairSince))
  // The buyer cancels: a ready piece, one whose work he has not been told of, or one that is late. Never after a first delivery.
  const mayCancel = !o.deliveredAt && (o.state !== 'sent' || waits) && (!o.madeToOrder || !o.workToldAt || isLate(o, site.now))
  const nothingYet = () => (underWay(o) ? 'under-way' : !paidSomething(o))
  switch (name) {
    case 'change': return payable ? nothingYet() : false
    case 'link': return !o.linkId && !o.byTransfer
    case 'more-time': return payable && (o.moreTime ?? 0) < LIMITS.moreTimes && !o.byTransfer
    // What a person has promised, no clock takes back: an order by transfer ends when somebody ends it.
    case 'again': return !payable && !o.byTransfer ? nothingYet() : false
    case 'cancel': return o.state === 'awaiting' ? nothingYet() : mayCancel && !o.packingAt
    case 'end': return o.attempt === 'wrong' || nothingYet()
    case 'by-transfer': return site.s.bankDetails?.trim() && !o.byTransfer ? nothingYet() : false
    case 'paid-by-transfer': return Boolean(o.byTransfer) && !paidSomething(o)
    case 'show-pan': return Boolean(o.panSealed)
    case 'pan-ok': return Boolean(o.needsPan)
    case 'pan': return Boolean(o.panWanted)
    // Also when a parcel has come back after a repair: it is sent again, perhaps to another address.
    case 'correct': return o.state === 'delivered' ? Boolean(o.repairSince) : o.state !== 'sent' || waits
    case 'begin': return !o.madeToOrder || !panProven ? false : now < paid + LIMITS.beforeWork ? 'too-early' : true
    case 'told': return !o.workToldAt
    // From here on the buyer can only ask to cancel, so nobody packs a piece that has not been made yet.
    case 'pack': return courier && goesOut && !o.packingAt
    case 'send':
      if (o.state === 'cancelled') return courier && o.number && !o.pieceHereAt ? 'stop-parcel' : false
      if (!courier || !goesOut) return false
      if (openAlarms(x.events, 'wish', 'cancel-wish', 'return').length) return 'answer-first'
      return indiaDate(site.now) <= indiaDate(new Date(paid)) ? 'too-early' : panProven
    case 'ready': return o.delivery === 'collect' && goesOut && panProven
    case 'came-back': case 'arrived': return courier
    case 'proof': return !o.proofAt
    case 'cancel-wish': return mayCancel && Boolean(o.packingAt) && !openAlarms(x.events, 'cancel-wish').length
    case 'end-paid': return !o.deliveredAt && (o.state !== 'sent' || waits)
    case 'here': return Boolean(o.number) && !pieceIsBack(o)
    case 'stands-again': return Boolean(o.number) && !o.refundSeen && !o.refunded && Boolean(o.madeToOrder || o.holdsPiece)
    // After this step the piece may go. So nobody says it of the whole amount while the piece is still here.
    case 'part-ok': return (o.refundSeen ?? 0) > (o.refundOk ?? 0) && o.refundDue == null && (isAway(o) || !allGone(o))
    // What waits at a boutique, or is here for repair, need not come back: it is cancelled or taken back.
    case 'return-wanted': return isAway(o)
    // What the buyer never had, and what waits for him here, is cancelled.
    case 'take-back': return isAway(o) || Boolean(o.deliveredAt)
    case 'repair-in': return !o.repairSince
    // A piece that is here for repair goes out again anyway.
    case 'keeps': return comesBack(o) && !o.repairSince
    case 'refunded-otherwise':
      if (!o.refundDue || (o.refunded ?? 0) >= o.refundDue) return false
      if (o.byTransfer) return true
      return o.dispute === 'open' || o.dispute === 'lost' ? 'in-dispute' : o.refundSeen ? 'refund-runs' : true
    case 'paper': return Boolean(o.refunded)
    // "It did not arrive": only the owner says that the parcel has been found.
    case 'back-on-sale': return Boolean(o.holdsPiece) && (o.returnWhy !== 'lost' || (who.kind === 'staff' && who.role === 'owner'))
    case 'resend': return Boolean(o.buyerEmail)
    case 'done': return openAlarms(x.events, ...DONE_BY_HAND).length > 0
    default: return true
  }
}

/** Whether this step can be made now by this person: yes, or the code of why not. The screens show exactly the buttons for which it says yes, and the server asks again before it writes. */
export function can(x: OrderNow, name: string, who: Actor, site: Site): true | SaidCode {
  const rules = STEPS.filter((r) => r.step === name && !ON_PIECE.includes(name) && mayPress(r, who))
  const rule = rules.find((r) => r.from.includes(x.order.state))
  // A parcel that may still be stopped is the one thing to say about a state from which nothing is sent.
  if (!rule) return rules.length && name === 'send' && conditions(name, x, who, site) === 'stop-parcel' ? 'stop-parcel' : 'not-now'
  const answer = conditions(name, x, who, site)
  // Before anything else that keeps a piece in the house for a while, staff read that its money is gone.
  return answer && (rule.here?.(x.order) && moneyGone(x.order) ? 'money-gone' : answer) || 'not-now'
}

/** Whether nobody has the piece: no row holds it, or only an unpaid order whose time has run out by itself. That one is cleared first, which asks Razorpay. */
export const isFree = (holder: Order | null, now: Date) => !lockSays(holder && lockOf(holder), now).why
/** The same for a step on a piece. `holder` is the row that has the lock now. That a piece made to order cannot be held is asked where the piece is read. */
export function canClaim(holder: Order | null, name: string, who: Actor, now: Date): true | SaidCode {
  const rules = STEPS.filter((r) => r.step === name && (ON_PIECE.includes(name) || name === 'back-on-sale') && mayPress(r, who))
  if (!rules.length) return 'not-now'
  const free = isFree(holder, now)
  if (rules.some((r) => !r.from.length)) return free || (holder!.state === 'awaiting' ? 'buyer-paying' : 'not-now')
  if (free || !holder) return 'not-now'
  // The client whose hold it was is ordering it on the site just now.
  if (holder.state === 'awaiting') return name === 'back-on-sale' ? 'not-now' : 'buyer-paying'
  if (!rules.some((r) => r.from.includes(holder.state))) return 'not-now'
  if (name === 'still-here') return time(holder.holdUntil) <= now.getTime() || 'not-now'
  return name !== 'back-on-sale' || holder.returnWhy !== 'lost' || (who.kind === 'staff' && who.role === 'owner') || 'not-now'
}

// ---- What is kept, and how long (14.3) ----
/** From this day on the law wants it a year, whatever the setting says. */
const A_YEAR_FROM = '2027-05-13'
/** How many days an order that was never paid is kept: the number that pages and mails name. */
export const keepUnpaidDays = (s: Pick<Selling, 'keepUnpaidDays'>, now: Date) => (indiaDate(now) >= A_YEAR_FROM ? Math.max(365, s.keepUnpaidDays) : s.keepUnpaidDays)
/** The end of the seventh full tax year after the one of the sale: a sale in February 2027 goes after 31 March 2034. */
const taxYearsOver = (sale: number) => { const from = 2000 + Number(financialYear(new Date(sale)).slice(0, 2)); return Date.parse(`${from + 1 + LIMITS.keepTaxYears}-04-01T00:00:00+05:30`) }

/**
 * The moment from which an entry may go as a whole, or null while nobody can say it: an order that is still under way, a
 * complaint that is not settled, one that belongs to an order, or a request while the house has set no time for it.
 */
export function goesFrom(row: Order | OrderEvent | Complaint | Enquiry, s: Selling, now: Date): Date | null {
  if ('mode' in row) {
    const o = row, unpaid = !o.paymentId && !o.number, sold = o.state === 'sold'
    if (['expired', 'cancelled', 'released'].includes(o.state) && unpaid) return o.closedAt ? new Date(time(o.closedAt) + keepUnpaidDays(s, now) * DAY) : null
    // A sale in the boutique has no time of payment. Its row does not change any more once it is sold.
    return !unpaid || sold ? new Date(taxYearsOver(later(o.paidAt, o.knownAt, o.placedAt, o.deliveredAt, o.closedAt, sold ? o.updatedAt : null, o.createdAt))) : null
  }
  if ('kind' in row) return row.order || row.complaint ? null : new Date(taxYearsOver(time(row.at)))
  if ('settleBy' in row || 'receivedAt' in row) return !row.order && row.settledAt ? new Date(years(time(row.settledAt), LIMITS.keepComplaintYears)) : null
  const d = new Date((row as Enquiry).updatedAt)
  return s.enquiryMonths ? new Date(d.setUTCMonth(d.getUTCMonth() + s.enquiryMonths)) : null
}

/**
 * What has to go from this row by now. The timer asks, and nothing else decides. It sees one row: whoever deletes an order
 * looks first whether an alarm is still open on it, or a complaint that may not go yet. A line of the trail, and a complaint
 * that belongs to an order, go with the order.
 */
export function dueForDeletion(row: Order | OrderEvent | Complaint | Enquiry, s: Selling, now: Date): ('sender' | 'birth' | 'pan' | 'all')[] {
  const t = now.getTime(), over = (from: number, days: number) => t >= from + days * DAY
  const end = goesFrom(row, s, now)
  if (end && now >= end) return ['all']
  // What a request stores is not changed here, so its connection stays with it until it goes.
  const sender = ('mode' in row || 'settleBy' in row || 'receivedAt' in row) && row.sender && over(time(row.createdAt), 1) ? (['sender'] as const) : []
  if ('mode' in row) {
    const o = row, unpaid = !o.paymentId && !o.number, ended = ['expired', 'cancelled', 'released'].includes(o.state)
    const done = time(ended || o.state === 'returned' ? o.refundedAt : o.deliveredAt)
    const pan = (ended && unpaid && Boolean(o.closedAt)) || over(done, s.keepPanDays) || over(time(o.sentAt), 90)
    return [...sender, ...(o.dobSealed && (pan || o.panProof) ? (['birth'] as const) : []), ...(pan && (o.panSealed || o.panTail || o.panName) ? (['pan'] as const) : [])]
  }
  return [...sender]
}

// ---- Reading ----
const secret = { depth: 0, showHiddenFields: true, overrideAccess: true } as const
const locksFor = (o: Order) => { const piece = idOf(o.piece); return piece && !o.madeToOrder ? locksOn(o.mode, piece) : [] }
const find = async (payload: Payload, where: Where, limit = 0, req?: PayloadRequest) => (await payload.find({ collection: 'orders', where, limit, pagination: false, sort: '-id', req, ...secret })).docs as Order[]
/** Pages and mails say who looks after an order, so that name comes along. Nothing else of the account does. */
async function withNames(payload: Payload, orders: Order[]) {
  const ids = [...new Set(orders.map((o) => idOf(o.handler)).filter((id) => id !== null))]
  const users = ids.length ? (await payload.find({ collection: 'users', where: { id: { in: ids } }, limit: 0, pagination: false, depth: 0, select: { name: true } })).docs : []
  for (const o of orders) { const user = users.find((u) => u.id === idOf(o.handler)); if (user) o.handler = { id: user.id, name: user.name } as Order['handler'] }
}

/** One order with everything a page, a mail or a screen needs to know. The only way to read one. All relations are numbers, only `handler` comes with its name. */
export async function orderNow(payload: Payload, by: { id: number } | { token: string }): Promise<OrderNow | null> {
  // What comes out of an address can be anything, also a number that no row can have.
  if ('token' in by ? !/^[0-9a-f]{40}$/.test(by.token) : !(Number.isInteger(by.id) && by.id > 0 && by.id < 2 ** 31)) return null
  const [order] = await find(payload, 'token' in by ? { token: { equals: by.token } } : { id: { equals: by.id } }, 1)
  return order ? (await complete(payload, [order]))[0] : null
}
/** Who has this piece now: the row with its lock, or nobody. */
export async function holderOf(payload: Payload, piece: number, mode: Order['mode'], req?: PayloadRequest): Promise<Order | null> {
  const locks = locksOn(mode, piece)
  return firstOf(locks, await find(payload, { holdsPiece: { in: locks } }, 0, req))
}
/** Those of these pieces that have an order, now or earlier. */
export async function everOrdered(payload: Payload, pieces: (number | string)[], req?: PayloadRequest): Promise<(number | string)[]> {
  if (!pieces.length) return []
  const { docs } = await payload.find({ collection: 'orders', where: { piece: { in: pieces } }, pagination: false, depth: 0, select: { piece: true }, overrideAccess: true, req })
  return [...new Set(docs.map((o) => idOf(o.piece)).filter((id) => id !== null))]
}
/** Every order that may need somebody: under way, held, by transfer, money owed or waiting, a paper missing, a dispute, a piece that comes back or that nobody has seen, a lock left behind, an open alarm, a mail that does not go out. */
export async function openOrders(payload: Payload): Promise<OrderNow[]> {
  const calls = (await payload.find({ collection: 'order-events', where: { and: [{ order: { exists: true } }, { doneAt: { exists: false } }, { or: [{ kind: { equals: 'alarm' } }, { and: [{ kind: { equals: 'mail' } }, { tries: { greater_than_equal: 3 } }] }] }] }, limit: 0, pagination: false, depth: 0, select: { order: true } })).docs
  const ids = [...new Set(calls.map((e) => idOf(e.order)).filter((id) => id !== null))]
  const open = await find(payload, { or: [
    { state: { in: ['awaiting', 'paid', 'making', 'sent', 'held'] } }, { dispute: { equals: 'open' } },
    { and: [{ state: { equals: 'delivered' } }, { or: [{ proofAt: { exists: false } }, { repairSince: { exists: true } }] }] },
    { and: [{ state: { in: ['cancelled', 'returned'] } }, { holdsPiece: { exists: true } }] },
    { and: [{ state: { equals: 'cancelled' } }, { workBegunAt: { exists: true } }, { pieceHereAt: { exists: false } }] },
    { and: [{ refundDue: { exists: true } }, { refundedAt: { exists: false } }] },
    { and: [{ or: [{ refundDue: { exists: true } }, { refunded: { greater_than: 0 } }] }, { refundPaper: { exists: false } }] },
    { and: [{ state: { in: ['expired', 'cancelled'] } }, { paymentId: { exists: true } }, { number: { exists: false } }, { refundDue: { exists: false } }] },
    ...(ids.length ? [{ id: { in: ids } }] : []),
  ] })
  // The wish stays in the row after a repair, so the row is asked whether the piece has gone out again since.
  const asked = (await find(payload, { and: [{ state: { equals: 'delivered' } }, { returnAskedAt: { exists: true } }] })).filter((o) => comesBack(o) && !open.some((x) => x.id === o.id))
  return complete(payload, [...open, ...asked])
}
async function complete(payload: Payload, orders: Order[]): Promise<OrderNow[]> {
  if (!orders.length) return []
  const wanted = [...new Set(orders.filter((o) => !o.holdsPiece).flatMap(locksFor))]
  // A client's hold that has passed its lock on: the order it has become.
  const passed = orders.filter((o) => o.state === 'released' && !o.closedAt).map((o) => o.id)
  const [events, holders, next] = await Promise.all([
    payload.find({ collection: 'order-events', where: { order: { in: orders.map((o) => o.id) } }, limit: 0, pagination: false, sort: ['-at', '-id'], depth: 0 }).then((r) => r.docs as OrderEvent[]),
    wanted.length ? find(payload, { holdsPiece: { in: wanted } }) : [],
    passed.length ? find(payload, { cameFrom: { in: passed } }) : [],
  ])
  await withNames(payload, orders)
  return orders.map((order) => {
    const holder = order.holdsPiece ? order : firstOf(locksFor(order), holders)
    return { order, events: events.filter((e) => idOf(e.order) === order.id), lock: holder ? lockOf(holder) : null, next: next.find((o) => idOf(o.cameFrom) === order.id) ?? null }
  })
}

// ---- Writing (6.4) ----
class Faster extends Error {}
/** Everything was written, and only the answer to the last word is missing, because the connection broke. It stands there, or it does not: whoever hears this looks once more, and never says that nothing has happened. */
export class Unsure extends Error { name = 'Unsure' }
/**
 * Everything that belongs together, that is rows, their lines in the trail and their mails, all or nothing.
 * Null: somebody else was faster, and nothing was written. It throws when the database refuses, and `Unsure` when the connection breaks at COMMIT.
 * One write that fails undoes them all, even if `work` has caught the fault: whoever wants to try again calls this anew.
 */
export async function together<R>(payload: Payload, work: (t: T) => Promise<R>): Promise<R | null> {
  const db = payload.db as unknown as PostgresAdapter
  let whole = false
  try {
    return await db.drizzle.transaction(async (tx) => {
      await tx.execute(sql`select set_config('lock_timeout', '5s', true), set_config('idle_in_transaction_session_timeout', '15s', true)`)
      const writes: Promise<unknown>[] = []
      let over = false
      // Payload finds a running transaction by its number. Its own commit hides a failure; drizzle's does not. After a fault
      // Payload drops the number and would write the rest beside the transaction, so each write has a number of its own.
      const write = <X>(one: (req: PayloadRequest) => Promise<X>) => {
        if (over) throw new Error('This comes after the end of its step.')
        const transactionID = randomUUID()
        db.sessions[transactionID] = { db: tx, resolve: async () => {}, reject: async () => {} }
        const done = one({ payload, transactionID, context: {} } as unknown as PayloadRequest).finally(() => { delete db.sessions[transactionID] })
        done.catch(() => {})
        writes.push(done)
        return done
      }
      const update = (w: Where1, data: Partial<Order>) => async (req: PayloadRequest) => (await db.updateOne({ collection: 'orders', data, req, options: { atomic: true },
        where: { and: [{ id: { equals: w.id } }, { state: { in: [w.state].flat() } }, ...(w.and ?? [])] } })) as Order | null
      try {
        const answer = await work({
          make: (data) => write((req) => payload.create({ collection: 'orders', data: data as never, req, depth: 0, showHiddenFields: true }) as Promise<Order>),
          move: (w, data) => write(async (req) => { const row = await update(w, data)(req); if (!row) throw new Faster(); return row }),
          also: (w, data) => write(update(w, data)),
          write: (e) => write(async (req) => { await payload.create({ collection: 'order-events', data: { at: new Date().toISOString(), ...e } as never, req, depth: 0 }) }),
          alone: (things, room) => write(async (req) => { await oneAtATime(req, ...things); if (!(await room(req))) throw new Faster() }),
          close: (a) => write(async (req) => Boolean(await db.updateOne({ collection: 'order-events', data: { doneAt: new Date().toISOString() }, req, options: { atomic: true },
            where: { and: [{ kind: { equals: 'alarm' } }, { doneAt: { exists: false } }, ...('id' in a ? [{ id: { equals: a.id } }] : [{ order: a.order === null ? { exists: false } : { equals: a.order } }, { what: { in: a.codes } }])] } }))),
        })
        for (const one of writes) await one
        whole = true
        return answer
      } finally { over = true; await Promise.allSettled(writes) }
    })
  } catch (e) { if (e instanceof Faster) return null; throw whole ? new Unsure('The connection broke at the end.', { cause: e }) : e }
}
/** The common case: one row, its lines and its mails. */
export const moveOrder = (payload: Payload, where: Where1, data: Partial<Order>, events: NewEvent[] = []) => together(payload, async (t) => {
  const row = await t.move(where, data)
  for (const e of events) await t.write({ ...e, order: row.id })
  return row
})

const UNIQUE = ['holdsPiece', 'number', 'paymentId', 'linkId', 'reference', 'token', 'key'] as const
/** Which of our own rules a fault of the database names, or null. A new row reports a clash by the name of its field, a changed one by the name of the rule. */
export function clashOf(e: unknown): (typeof UNIQUE)[number] | 'rule' | null {
  const { cause, data } = (e ?? {}) as { cause?: { code?: string; constraint?: string }; data?: { errors?: { path?: string; tableName?: string }[] } }
  if (cause?.code === '23514') return 'rule'
  // A box that is needed and empty is reported by its name as well, but without a table.
  const said = cause?.code === '23505' ? cause.constraint?.replace(/^(orders|order_events)_|_idx$/g, '') : data?.errors?.find((x) => x.tableName)?.path
  const name = said?.replace(/_(\w)/g, (_, c: string) => c.toUpperCase())
  return UNIQUE.find((u) => u === name) ?? null
}
