import type { Order, SaidCode } from './contract'
import { allGone, comesBack, LABEL, LIMITS, pieceIsBack, returnUntil, stillOwed } from './rules'
import { clock, hour, masked, moment, money, shortDay, weekday } from './words'

/** What a page or a screen says after somebody has pressed a button: one finished sentence for every code, for whoever reads it. */
type X = Record<string, string>
type Line = string | ((x: X) => string) | { of: (o: Order, x: X) => string }
const of = (say: (o: Order, x: X) => string): Line => ({ of: say })
const at = (iso?: string | null) => (iso ? new Date(iso) : null)
const state = (who: 'buyer' | 'staff') => of((o) => `${LABEL[o.state](o)[who]}.`)
const payBy = (o: Order) => { const by = at(o.payBy) ?? at(o.holdUntil); return by ? (o.byTransfer ? `the end of ${weekday(by)}` : hour(by)) : 'the end of the time' }
/** What a bank has taken, or may still take, is never refunded as well, and what has gone back already goes back once. */
const refundNow = (o: Order) => {
  const left = stillOwed(o)
  if (left) return `Now ${o.byTransfer ? `pay ${money(left)} to the account the money came from` : `refund ${money(left)} in Razorpay`}.`
  return o.dispute === 'open' && (o.refundSeen ?? 0) < (o.refundDue ?? 0) ? 'Refund nothing before the bank has decided, unless Razorpay itself asks for it.' : 'Nothing more has to be refunded.'
}
const gone = (o: Order) => (o.dispute === 'open' ? 'The buyer’s bank questions this payment.' : o.dispute === 'lost' ? 'The payment was lost in a dispute.' : `${money((o.refundSeen ?? 0) - (o.refundOk ?? 0))} has gone back to this buyer.`)

const NOTED = 'Noted.', MAIL = 'The buyer gets an e-mail.', NOTED_MAIL = `${NOTED} ${MAIL}`
const both = (line: Line) => ({ buyer: line, staff: line })
const SAID: Record<SaidCode, { buyer?: Line; staff?: Line }> = {
  // The steps of a buyer (13.6), and those of the site, whose state he reads
  place: { buyer: 'Your order is made. Please check everything and pay.' },
  change: { buyer: 'Your details are changed.' },
  moved: { buyer: of((o) => `Your details are changed. The link in the first e-mail no longer works; the new one is on its way to ${o.buyerEmail ? masked(o.buyerEmail) : 'you'}.`) },
  link: { buyer: of((o) => (o.linkId ? 'You can pay now.' : 'Payment is not available at the moment. Please try again in a few minutes, or call us.')) },
  look: { buyer: of((o) => (o.state === 'awaiting' && !o.attempt ? 'We looked again. Nothing has reached us yet.' : `${LABEL[o.state](o).buyer}.`)), staff: state('staff') },
  'more-time': { buyer: of((o) => `You have ${LIMITS.moreTime / 60_000} minutes more: until ${payBy(o)}.`), staff: of((o) => `The buyer can pay until ${payBy(o)}.`) },
  again: { buyer: 'The time for this order has run out. You can begin again.' },
  cancel: { buyer: state('buyer') },
  pay: { buyer: state('buyer'), staff: state('staff') },
  expire: { buyer: state('buyer'), staff: state('staff') },
  pan: { buyer: 'Thank you. We check it now.' },
  arrived: { buyer: state('buyer') },
  'cancel-wish': { buyer: (x) => `We see where the piece is and call you${x.call ? ` ${x.call}` : ''}.` },
  'return-wanted': { buyer: 'Thank you. We have noted it, and you get an e-mail.', staff: NOTED_MAIL },
  // The steps of staff on an order (15.3)
  end: { staff: of((o) => `The order has ended.${o.refundDue ? ` ${refundNow(o)}` : ''}`) },
  'by-transfer': { staff: 'The page of the order now shows the account.' },
  'paid-by-transfer': { staff: 'Paid. The buyer gets the receipt.' },
  take: { staff: (x) => `You look after this order${x.again ? ' from now on.' : '. The buyer gets an e-mail with your name.'}` },
  'show-pan': { staff: 'It is written down that you opened it.' },
  'pan-ok': { staff: 'Noted. The date of birth has been deleted.' },
  'pan-ask': { staff: 'The buyer gets an e-mail with a link.' },
  correct: { staff: (x) => `Changed. The buyer gets an e-mail.${x.state ? ' The bill carries the new State. The sum stays the same.' : ''}` },
  begin: { staff: 'The buyer gets an e-mail that says what we make. When it has left, they can no longer cancel for a change of mind.' },
  told: { staff: NOTED },
  pack: { staff: 'Noted. From now on the buyer can only ask to cancel.' },
  send: { staff: MAIL }, ready: { staff: MAIL },
  'came-back': { staff: of((o) => `Noted. ${comesBack(o) && !o.deliveredAt ? 'The buyer did not want the piece any more, so call them first.' : 'Correct the address if it was wrong, then send it again.'}`) },
  // The seven days are those of the first time, also when a repaired piece has gone out to him again.
  deliver: { staff: of((o) => { const until = returnUntil(o); return `Done.${until && !(o.sentAt && o.sentAt > o.deliveredAt!) ? ` The buyer can return the piece until ${shortDay(until)}.` : ''}` }) },
  proof: { staff: NOTED },
  'new-date': { staff: 'The buyer gets an e-mail. Their right to cancel because of the first date stays.' },
  'end-paid': { staff: of((o) => `The buyer gets an e-mail. ${pieceIsBack(o) ? refundNow(o) : 'Now see where the piece is.'}`) },
  here: { staff: of(refundNow) }, 'take-back': { staff: of(refundNow) },
  'stands-again': { staff: 'The order stands again. The buyer gets an e-mail.' },
  'part-ok': { staff: of((o) => (allGone(o) ? NOTED : 'Noted. The order goes on.')) },
  keeps: { staff: 'Noted. The buyer keeps the piece, and gets an e-mail.' }, 'repair-in': { staff: NOTED_MAIL }, 'refunded-otherwise': { staff: NOTED_MAIL }, paper: { staff: NOTED },
  'back-on-sale': { staff: 'The piece can be bought again.' },
  resend: { staff: 'The e-mail goes out again.' }, note: { staff: NOTED }, done: { staff: 'The line is gone.' },
  // The steps on a piece (15.4)
  sold: { staff: NOTED }, 'sold-to-client': { staff: NOTED }, 'still-here': { staff: NOTED }, longer: { staff: NOTED }, 'end-hold': { staff: NOTED },
  hold: { staff: of((o, x) => `Held for ${x.name || 'a client'}${o.holdUntil ? ` until ${moment(new Date(o.holdUntil))}` : ''}.${o.buyerEmail ? ' The client gets an e-mail with the link.' : x.link ? ` Copy the link for the client: ${x.link}` : ''}`) },
  hide: { staff: 'The piece is off the site. Nothing has been sold.' },
  // Why not (7.5)
  'changed-meanwhile': both('This has changed in the meantime. Please look again.'),
  'not-now': { buyer: 'This cannot be done here any more. Please call us.', staff: 'This step is not possible now.' },
  missing: both((x) => (x.fields ? `Please fill in: ${x.fields}.` : 'Something is missing. Please look at the fields again.')),
  'pan-wrong': both('Please check the PAN: five letters, four digits and one letter. And the date of birth.'),
  'under-way': both('The bank has not answered yet. The order cannot be ended while a payment is under way. Please look again in ten minutes.'),
  'money-gone': { staff: of((o) => `Do not ${o.delivery === 'collect' ? 'hand over' : 'send'} the piece. ${gone(o)}`) },
  'no-answer': { buyer: 'Razorpay does not answer at the moment, so nothing was changed. Please try again in a few minutes, or call us.', staff: 'Razorpay does not answer, so nothing was changed. Please try again in a few minutes.' },
  'too-early': { staff: of((o) => (o.madeToOrder && o.state === 'paid' ? `Work can begin from ${clock(new Date(Math.max(Date.parse(o.paidAt ?? ''), Date.parse(o.knownAt ?? o.paidAt ?? '')) + LIMITS.beforeWork))}.` : 'Not on the day of payment. From tomorrow.')) },
  'answer-first': { staff: 'Answer the buyer first: the line at the top says what it is about. Then press Done there.' },
  'stop-parcel': { staff: of((o, x) => `${x.by === 'house' ? 'The order was cancelled' : 'The buyer cancelled'}${o.closedAt ? ` at ${moment(new Date(o.closedAt))}` : ''}. Call the courier and stop the parcel. Do not refund yet.`) },
  'buyer-paying': { staff: of((o) => (o.byTransfer ? `Ordered online. We wait for a bank transfer until ${payBy(o)}. Take no money for it in the meantime.` : o.attempt && o.attempt !== 'failed' ? 'Somebody has ordered this piece online, and the payment is not clear yet. Take no money for it until the piece is free again.' : `Somebody is buying this piece online and can pay until ${payBy(o)}. Take no money for it before then.`)) },
  'not-extended': { buyer: of((o) => `The time could not be extended. Please pay by ${payBy(o)}, or call us.`), staff: of((o) => `The time could not be extended. The buyer can pay until ${payBy(o)}.`) },
  'in-dispute': { staff: 'This payment is in dispute. Do not pay it back any other way; the money goes back through the dispute.' },
  'refund-runs': { staff: 'A refund is already under way at Razorpay.' },
  'old-address': { staff: 'Changed. The old e-mail address could not be told. Please call the buyer.' },
  fault: { buyer: 'Something went wrong on our side, and nothing was changed. Please try again, or call us.', staff: 'Something went wrong on our side, and nothing was changed. Please try again.' },
}

/** Whether an address may name this code in `?said=`. Whatever is not ours, or not meant for this reader, is passed over without a word. */
export const isSaid = (code: unknown, who: 'buyer' | 'staff'): code is SaidCode => typeof code === 'string' && Object.hasOwn(SAID, code) && Boolean(SAID[code as SaidCode][who])
/**
 * The sentence for a code. `order` is the row as it is after the step, and for `buyer-paying` the one that has the piece.
 * What the row does not say comes in `x`, always optional: `fields` (missing), `call` (cancel-wish: `callDay`), `state` (correct:
 * the State has changed), `by: 'house'` (stop-parcel: the house ended the order), `again` (take: not the first who does), `name` and `link` (hold). A contributor is never given `name`.
 */
export function said(code: SaidCode, who: 'buyer' | 'staff', order: Order | null, x: Record<string, string> = {}): string {
  const line = SAID[code][who] ?? (who === 'buyer' ? 'This is noted.' : NOTED)
  // A sentence about an order that is not at hand would say something untrue.
  return typeof line === 'string' ? line : typeof line === 'function' ? line(x) : order ? line.of(order, x) : 'This is noted.'
}
