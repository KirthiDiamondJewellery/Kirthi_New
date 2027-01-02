import { createHash } from 'node:crypto'
import type { Lock, Order, OrderNow, Quote, Site } from '@/lib/orders/contract'
import { indiaDate } from '@/lib/india'
import { callDay, openWhen, opensAt } from '@/lib/orders/days'
import { can, keepUnpaidDays, LABEL, LIMITS, openAlarms, returnUntil } from '@/lib/orders/rules'
import { isSaid, said } from '@/lib/orders/said'
import { boutique, pieceName, text } from '@/lib/orders/texts'
import { clock, day, masked, money, near, weekday } from '@/lib/orders/words'
import { officerOf } from '@/lib/selling'
import { addressLine } from '@/lib/text'

/** What has become of an order. The page has more to say than the word in `state` does (13.6, 13.7). */
export type Case =
  | 'waiting' | 'failed' | 'taken' | 'pending' | 'unknown' | 'wrong' | 'no-link' | 'over' | 'transfer' | 'transfer-over'
  | 'expired' | 'money-waits' | 'too-late' | 'ended-by-buyer' | 'ended-by-house' | 'cancelled-by-buyer' | 'cancelled-by-house'
  | 'paid' | 'about-to-begin' | 'being-made' | 'on-its-way' | 'unwanted' | 'back-here' | 'to-collect' | 'delivered' | 'returning' | 'in-repair' | 'returned' | 'lost'
  | 'held' | 'held-over' | 'ordering' | 'ordered' | 'hold-over' | 'sold'

/** In these cases the page has the link to pay, and says until when. */
export const PAYS: Case[] = ['waiting', 'failed']

const ahead = (iso: string | null | undefined, now: Date) => Boolean(iso && new Date(iso) > now)
/** The line of the trail that says how the order ended: who did it, and why. */
export const ending = ({ events }: OrderNow) => events.find((e) => e.kind === 'step' && ['late', 'cancel', 'end', 'end-paid', 'replaced'].includes(e.what))
/** The buyer has said that the piece comes back, and it has not been sent to him again since. */
const comesBack = (o: Order) => Boolean(o.returnAskedAt && !(o.sentAt && o.sentAt > o.returnAskedAt))
/** The parcel has come back to the house, and the piece has not left it again since. In its row the order then stands where it stood before. */
const cameBack = ({ events }: OrderNow) => events.find((e) => e.kind === 'step' && ['came-back', 'send', 'ready'].includes(e.what))?.what === 'came-back'
/** He has said that he does not want what was on its way to him, and nobody has settled that with him yet. */
export const refuses = (x: OrderNow, kind: Case) => kind === 'unwanted' || (kind === 'back-here' && openAlarms(x.events, 'return').length > 0)

export function caseOf(x: OrderNow, now: Date): Case {
  const { order: o } = x, by = ending(x)?.what
  switch (o.state) {
    case 'awaiting':
      // As long as Razorpay is still to be asked, the link may be open, and somebody paying on it. Until that is certain nobody gets the account.
      if (o.byTransfer) return o.nextAskAt ? 'unknown' : ahead(o.payBy, now) ? 'transfer' : 'transfer-over'
      if (o.attempt && !['failed', 'unknown'].includes(o.attempt)) return o.attempt
      // Whoever never had a link cannot have paid on it, also when Razorpay has not answered since. With the link his time begins anew.
      if (!o.linkUrl) return 'no-link'
      return o.attempt === 'unknown' ? o.attempt : ahead(o.payBy, now) ? (o.attempt ?? 'waiting') : 'over'
    case 'expired': case 'cancelled':
      // Money that came after the end stands on the row before anybody has decided about it.
      if (!o.number && o.paymentId && o.refundDue == null) return 'money-waits'
      if (!o.number && o.refundDue != null && by !== 'end') return 'too-late'
      if (o.state === 'expired') return 'expired'
      if (o.number || o.refundDue != null) return by === 'cancel' ? 'cancelled-by-buyer' : 'cancelled-by-house'
      return by === 'cancel' || by === 'replaced' ? 'ended-by-buyer' : 'ended-by-house'
    case 'paid': return cameBack(x) ? 'back-here' : 'paid'
    case 'making': return cameBack(x) ? 'back-here' : o.workToldAt ? 'being-made' : 'about-to-begin'
    case 'sent': return o.delivery === 'collect' ? 'to-collect' : comesBack(o) ? 'unwanted' : 'on-its-way'
    case 'delivered': return o.repairSince ? (cameBack(x) ? 'back-here' : 'in-repair') : comesBack(o) ? 'returning' : 'delivered'
    case 'returned': return o.returnWhy === 'lost' ? 'lost' : 'returned'
    case 'held': return ahead(o.holdUntil, now) ? 'held' : 'held-over'
    case 'released': return !x.next ? 'hold-over' : x.next.state === 'awaiting' ? 'ordering' : 'ordered'
    case 'sold': return 'sold'
  }
}
/** Two years after the delivery, or after an order has ended, its page is only an address. So long a consumer commission takes a complaint. */
export function isOver(o: Order, now: Date): boolean {
  const end = Math.max(...[o.deliveredAt, o.closedAt].map((at) => (at ? Date.parse(at) : 0)))
  return Boolean(o.number && end) && now.getTime() >= new Date(end).setUTCFullYear(new Date(end).getUTCFullYear() + LIMITS.showYears)
}
/** A short sign of where an order stands. When it is another one, the page that somebody has open is out of date. */
export const markOf = (x: OrderNow, now: Date) => createHash('sha256').update([x.order.state, x.order.attempt, x.order.payBy, x.order.linkId, caseOf(x, now)].join()).digest('base64url').slice(0, 10)

/** Why an unpaid order cannot begin again although its piece could be bought until now, as the buyer reads it. */
function takenBy({ why, until }: Quote, lock: Lock | null, now: Date): string {
  const link = ' If you are that buyer, the link to your order is in your e-mail.'
  if (why === 'sold') return `The piece has been sold in the meantime.${['paid', 'making', 'sent'].includes(lock?.state ?? '') ? link : ''}`
  if (why !== 'held') return ''
  if (lock?.state === 'held') return until ? `This piece is held for a client until ${near(until, now)}. Please ask us.` : 'This piece is held at the moment. Please ask us.'
  return `Someone else is buying it at the moment.${until ? ` It may become free again at ${near(until, now)}.` : ''}${link}`
}

/** What the page still has to know of the piece as it is offered today: null when it is not on the site any more. `root` is where all his orders for it have begun. */
export type Offer = { quote: Quote; lock: Lock | null; root: Order | null } | null
type C = { x: OrderNow; o: Order; site: Site; offer: Offer }
const t = ({ site, o }: C, name: Parameters<typeof text>[0], more?: Record<string, string>) => text(name, site, o, more)
const paid = (o: Order) => money(o.paidAmount ?? o.amount ?? 0)
/** Until when the house holds the piece for him whatever becomes of his order: a client’s hold gets it back when the order ends unpaid (6.5). */
export const holdGoesOn = (root: Order | null | undefined, now: Date) => (root && ['held', 'released'].includes(root.state) && !root.closedAt && ahead(root.holdUntil, now) ? clock(new Date(root.holdUntil!), now) : '')
/** What has become of the piece after an unpaid order, and nothing where that means nothing or is not known. */
function freeAgain({ o, offer, site }: C): string {
  if (o.madeToOrder || !offer) return ''
  const until = offer.root?.state === 'held' && holdGoesOn(offer.root, site.now)
  return until ? `. We still hold the piece for you until ${until}` : ['sold', 'held'].includes(offer.quote.why ?? '') ? '' : ', and the piece is free again'
}
const taken = ({ o, offer, site }: C) => (offer && !o.madeToOrder ? takenBy(offer.quote, offer.lock, site.now) : '')
const minutes = (until: string, now: Date) => { const n = Math.ceil((Date.parse(until) - now.getTime()) / 60_000); return `${n} ${n === 1 ? 'minute' : 'minutes'}` }
const small = (line: string) => line.charAt(0).toLowerCase() + line.slice(1)
const there = (o: Order) => (o.delivery === 'collect' ? 'Collected.' : 'Delivered.')
/** A mail to the buyer that could not leave at the first try. Then he should not rely on it. */
const notSent = ({ order: o, events }: OrderNow) => (events.some((e) => e.kind === 'mail' && e.to === 'buyer' && !e.doneAt && (e.tries || e.problem)) ? `The e-mail to you has not gone out yet. Please keep the address of this page${o.number ? ', or note your order number' : ''}.` : '')
const receipt = ({ x, o }: C) => (o.buyerEmail && !notSent(x) ? `The receipt goes to ${masked(o.buyerEmail)}. If it is not there in ten minutes, look among unwanted mail, or call us.` : '')

/** The heading of each case, and the sentences directly below it. */
const SAYS: Record<Case, (c: C) => string[]> = {
  waiting: ({ o, site: { now } }) => ['Check and pay', o.madeToOrder ? `We have your details. Please pay by ${clock(new Date(o.payBy!), now)}. Until then the price stays as it is.` : `The piece is held for you. You have ${minutes(o.payBy!, now)}: please pay by ${clock(new Date(o.payBy!), now)}.`],
  failed: (c) => ['Check and pay', `This attempt did not go through. Please look at your account first. If the money has left it, do not pay again: ${can(c.x, 'more-time', { kind: 'buyer' }, c.site) === true ? 'press “I need more time” and call us' : 'call us'}. If it has not, you can try again until ${near(new Date(c.o.payBy!), c.site.now)}. ${t(c, 'bank')}`],
  taken: () => ['Check and pay', 'Your payment has reached Razorpay and is being confirmed. Please do not pay again.'],
  pending: (c) => ['Check and pay', `We have not yet heard from your bank. Please do not pay a second time. This page will say Paid as soon as we know.${c.o.madeToOrder ? '' : ' The piece stays held for you meanwhile.'} If the payment fails and money has left your account: ${small(t(c, 'bank'))}`],
  unknown: () => ['Check and pay', 'We cannot see at the moment whether you have paid. If you have, please do not pay a second time. If you have not, please look again in a few minutes.'],
  wrong: ({ site: { now, boutiques } }) => ['Check and pay', `We are checking your payment and will call you ${callDay(now, boutiques)}.`],
  'no-link': ({ o, site: { now } }) => ['Check and pay', `Payment is not available at the moment.${ahead(o.holdUntil, now) ? ` ${o.madeToOrder ? 'Your order and its price stand' : 'We hold the piece for you'} until ${clock(new Date(o.holdUntil!), now)}.` : ''} Please try again in a few minutes, or call us.`],
  over: ({ o, site: { now } }) => ['Check and pay', `The time to pay has ended. We are asking Razorpay whether a payment is still on its way.${ahead(o.holdUntil, now) ? ` Please look again at ${clock(new Date(o.holdUntil!), now)}.` : ''}`],
  transfer: ({ o }) => ['Pay by bank transfer', `Please transfer ${money(o.amount ?? 0)} by the end of ${weekday(new Date(o.payBy!))}.`],
  'transfer-over': () => ['Pay by bank transfer', 'We have not seen your transfer yet. If you have sent it, please call us, so that we can look for it.'],

  expired: (c) => ['The time for this order has run out.', [
    c.o.attempt === 'failed' && 'The payment did not go through.', `Nothing has reached us${freeAgain(c)}.`, taken(c),
    c.offer && !c.offer.quote.why && `You can begin again; your details are kept for ${keepUnpaidDays(c.site.s, c.site.now)} days.`,
    // Without a link no bank can have taken anything.
  ].filter(Boolean).join(' '), c.o.linkUrl ? t(c, 'run out') : ''],
  'money-waits': (c) => { const { lock } = c.x, until = lock?.state === 'awaiting' && lock.until && lock.until > c.site.now ? lock.until.toISOString() : ''; return ['Your payment reached us late.', t(c, 'waits', { until })] },
  'too-late': (c) => ['Your payment came after the time had ended.', t(c, 'too late', { why: `${ending(c.x)?.ids?.why ?? ''}` })],
  'ended-by-buyer': (c) => ['This order has ended.', `Nothing has been charged${freeAgain(c)}. ${taken(c)}`.trim()],
  'ended-by-house': (c) => ['This order has ended.', t(c, 'ended', { reason: ending(c.x)?.text ?? '' })],
  'cancelled-by-buyer': (c) => ['This order is cancelled.', t(c, 'refund')],
  'cancelled-by-house': (c) => { const officer = officerOf(c.site.house); return ['This order is cancelled.', t(c, 'cancelled', { reason: ending(c.x)?.text ?? '' }), officer ? `You can also turn to ${officer.name}: ${officer.phone}, ${officer.email}.` : ''] },

  paid: (c) => ['Paid.', c.o.madeToOrder ? `We have received ${paid(c.o)}. We call you about the size, then we begin.` : `We have received ${paid(c.o)} for this piece. It is yours.`, c.o.paidLate ? t(c, 'accepted') : '', receipt(c)],
  // The first sentences of [begun]. The rest of them is true only once he has been told.
  'about-to-begin': (c) => ['We are about to begin.', `${t(c, 'begun').split(' We have been bound')[0]} You can still cancel.`],
  'being-made': (c) => ['Your piece is being made.', `${c.o.workBegunAt ? `Work began on ${day(new Date(c.o.workBegunAt))}. ` : ''}${t(c, 'begun')}`],
  'on-its-way': (c) => {
    const { o } = c, who = o.recipientName?.trim()
    return ['Your piece is on its way.',
      `It left us${o.sentAt ? ` on ${day(new Date(o.sentAt))}` : ''} by insured courier. The name of the courier and the number of the parcel are in the e-mail we sent you.`,
      // What the recipient has to know stands below, in the text to pass on.
      who ? `${who} signs for it.` : `You sign for it. ${t(c, 'parcel')}`,
      `Until it is in ${who ? `${who}’s` : 'your'} hands the piece travels at our risk.${!o.madeToOrder && !o.deliveredAt ? ` You can still return it within ${LIMITS.returnDays} days after it has arrived.` : ''}`,
    ]
  },
  // The parcel is to be refused, and that is for whoever stands at the door.
  unwanted: (c) => ['Your piece is on its way.', `${t(c, 'returning')}${c.o.recipientName?.trim() ? ` Please tell ${c.o.recipientName.trim()} too.` : ''}`],
  'back-here': ({ x, o }) => ['Your piece is back with us.', `The parcel has come back. ${!refuses(x, 'back-here') ? (o.delivery === 'collect' ? 'You get an e-mail when it is ready to collect.' : 'We will call you before we send it again.')
    // What he has had already he may want repaired, and not taken back.
    : o.deliveredAt || !o.returnAskedAt ? 'We will call you.' : `You told us on ${day(new Date(o.returnAskedAt))} that you no longer want the piece. We will call you, and you get the full amount back.`}`],
  'to-collect': ({ o, site }) => { const b = boutique(site, o.collectAt); return ['Your piece is ready to collect.', `It is ready for you${b ? ` at ${b.name}, ${addressLine(b)}. ${openWhen([b])}` : '.'} Please bring a photo identity card and your order number${o.otherCollects?.trim() ? `; ${o.otherCollects.trim()} may also collect it` : ''}.`] },
  delivered: (c) => { const until = returnUntil(c.o); return [there(c.o), until && until > c.site.now ? t(c, 'mind') : '', t(c, 'fault')] },
  returning: (c) => [there(c.o), t(c, 'returning')],
  'in-repair': (c) => ['Your piece is with us.', t(c, 'repair')],
  returned: (c) => ['We have taken the piece back.', t(c, 'refund')],
  lost: (c) => ['Your piece did not arrive.', `We are sorry. ${t(c, 'refund')}`],

  // While it cannot be bought here, nothing is said of buying it here.
  held: (c) => ['This piece is held for you.', c.offer && !c.offer.quote.why ? t(c, 'held') : `We hold ${pieceName(c.o)} for you until ${clock(new Date(c.o.holdUntil!))}. You can see it here, come to the boutique, or call us.`],
  'held-over': () => ['This piece is held for you.', 'The time has ended. Please call us, and we will see whether the piece is still here.'],
  ordering: () => ['You are ordering this piece.'],
  ordered: () => ['You have ordered this piece.', 'The link to your order is in your e-mail.'],
  'hold-over': () => ['This hold has ended.', 'Please ask us if you would still like the piece.'],
  sold: () => ['This piece has been sold to you at the boutique.'],
}

/** What is announced for a day is said only as long as it lies ahead. After that its own line says what has happened: the refund, or that a promise was not kept. */
function toCome(line: string, x: OrderNow, { now, boutiques }: Site): string {
  const { refundStartedAt, refunded, promisedBy } = x.order, end = ending(x)
  /** The next day on which somebody can call, as `callDay` names it: today until an hour before the last boutique closes. */
  const call = (from: Date) => indiaDate(opensAt(new Date(from.getTime() + 3_600_000), boutiques))
  const over = [
    (refundStartedAt || refunded) && / We start the refund by [^.]+\./, refunded && / Your bank then needs [^.]+\./, promisedBy && !ahead(promisedBy, now) && / The piece is [^.]+ at the latest\./,
    end?.what === 'late' && call(new Date(end.at)) < call(now) && / We will call you [^.]+\./, !openAlarms(x.events, 'return').length && / and call you [^.]+ to agree the day/,
  ]
  return over.reduce<string>((left, part) => (part ? left.replace(part, '') : left), line)
}

/** The heading of an order and the sentences that stand directly below it. */
export function says(x: OrderNow, site: Site, offer: Offer): { head: string; lines: string[] } {
  const [head, ...lines] = SAYS[caseOf(x, site.now)]({ x, o: x.order, site, offer })
  return { head, lines: [...lines, notSent(x)].filter(Boolean).map((line) => toCome(line, x, site)) }
}

/** Codes that say something only as long as this is so. The page can be opened again with the same address much later. */
const HOLDS: Record<string, (x: OrderNow, kind: Case) => boolean> = {
  change: ({ order: o }) => o.state === 'awaiting', moved: ({ order: o }) => o.state === 'awaiting',
  // Nobody is asked to pay who has perhaps paid already, or cannot. The browser's Back leads from Razorpay's page to the first of them.
  place: (_, kind) => kind === 'waiting' || kind === 'transfer', link: (_, kind) => kind === 'waiting', again: () => false,
  'more-time': (_, kind) => PAYS.includes(kind), 'not-extended': (_, kind) => PAYS.includes(kind),
  'under-way': ({ order: o }) => o.state === 'awaiting' && ['pending', 'taken', 'unknown'].includes(o.attempt ?? ''),
  pan: ({ order: o }) => ['paid', 'making'].includes(o.state) && !o.panWanted,
  'pan-wrong': ({ order: o }) => Boolean(o.panWanted),
  'cancel-wish': ({ events }) => openAlarms(events, 'cancel-wish').length > 0,
  'return-wanted': ({ order: o }) => o.state === 'delivered' && comesBack(o) && !o.repairSince,
}
/** The answer to the last step, which the address names (`?said=`). Nothing is said twice: where the answer is the new state, the page says it already. */
export function answer(code: unknown, x: OrderNow, site: Site): string | null {
  if (!isSaid(code, 'buyer') || HOLDS[code]?.(x, caseOf(x, site.now)) === false) return null
  const line = said(code, 'buyer', x.order, { call: callDay(site.now, site.boutiques) })
  return line === `${LABEL[x.order.state](x.order).buyer}.` ? null : line
}
