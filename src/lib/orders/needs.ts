import { indiaDate } from '../india'
import { gist, oneLine } from '../text'
import type { AlarmCode, Ids, Need, Order, OrderEvent, OrderNow, Site } from './contract'
import { waysOf } from './quote'
import { allGone, comesBack, isAway, isLate, LIMITS, openAlarms, pieceIsBack, stillOwed } from './rules'
import { boutique, pieceName } from './texts'
import { money, near, shortDay, weekday } from './words'

const DAY = 24 * 3600_000
const at = (iso?: string | null) => (iso ? new Date(iso) : null)
const plus = (from: Date, days: number) => new Date(from.getTime() + days * DAY)
/** Whole days between two days in India: 0 on the same one. */
const daysFrom = (a: Date, b: Date) => Math.round((Date.parse(indiaDate(b)) - Date.parse(indiaDate(a))) / DAY)
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
const by = (d: Date | null) => (d ? ` by ${shortDay(d)}` : '')

// ---- What an alarm says (12.4) ----
type Alarm = { o: Order | null; e: OrderEvent; ids: Ids; site: Site }
const WHY = { mind: 'a change of mind', fault: 'it is faulty', different: 'it is not as described', late: 'it came after the promised date', lost: 'it did not arrive' }
const WANTED = { repair: 'a repair', replace: 'another one', money: 'the money' }
const paidWith = ({ o, ids }: Alarm) => ids.payment ?? o?.paymentId ?? 'the payment'
/** As Razorpay counts, in whole parts of a hundred. Of a payment in another currency its name comes along. */
const sum = (paise: unknown, currency?: unknown) => (typeof currency === 'string' && currency !== 'INR' ? `${currency} ${(Number(paise ?? 0) / 100).toFixed(2)}` : money(Number(paise ?? 0)))
/** Razorpay names a moment in seconds. */
const moment = (n: number) => new Date(n < 1e12 ? n * 1000 : n)
const lost = (paise?: number | null) => `The payment was lost in the dispute.${paise ? ` ${money(paise)} has been taken from the balance.` : ''}`
const keep = (o: Order | null) => `Do not ${o?.delivery === 'collect' ? 'hand over' : 'send'} the piece`, STOP = 'all the courier and stop the parcel.'
/** What ends an order while its piece is here, because its money has gone back or because the buyer wants it. After a first delivery it is no longer cancelled, but taken back. */
const ending = (o: Order | null, wanted = false) => (o?.deliveredAt ? { step: 'take-back', button: 'Take the piece back' } : { step: 'end-paid', button: wanted ? 'Cancel it, as the buyer asked' : 'Cancel this order' })
/** The sentences, the most urgent first. In quotation marks stand the names of the buttons. */
const ALARMS: Record<AlarmCode, (a: Alarm) => string> = {
  dispute: ({ o, e, ids }) => {
    const until = ids.respondBy ? moment(ids.respondBy) : at(o?.disputeBy), away = o && isAway(o)
    // One that came second has to go back in any case, and the order does not hang on it.
    if (o?.paymentId && ids.payment && ids.payment !== o.paymentId) return ids.phase === 'fraud' ? `Razorpay asks the house to refund the second payment, ${ids.payment}, itself. Open Razorpay, Disputes, today.`
      : `The buyer’s bank questions the second payment, ${ids.payment}. It has to go back anyway. Do not refund it as well. Open Razorpay, Disputes, and accept the dispute${until ? ` by ${shortDay(until)}` : ' today'}.`
    if (o?.dispute === 'lost') return lost(ids.amount ?? o.refundSeen)
    if (ids.phase === 'fraud') return `Razorpay asks the house to refund this payment itself. ${!away ? `${keep(o)}. ` : o.state === 'sent' ? `C${STOP} ` : ''}Open Razorpay, Disputes, today.`
    return `The buyer’s bank questions ${o || !ids.payment ? 'this payment' : `payment ${ids.payment}`}${ids.phase ? ` (${String(ids.phase).replaceAll('_', ' ')})` : ''}. ${away ? 'Do not refund.' : `${keep(o)}, and do not refund.`} ${until ? `The papers must be with Razorpay by ${shortDay(until)}.` : `It has asked since ${shortDay(new Date(e.at))}.`} Open Razorpay, Disputes. What to send is in the handbook.`
  },
  'wrong-amount': ({ o, ids }) => { const seen = sum(ids.amount ?? o?.paidAmount, ids.currency); return `Razorpay reports ${seen} for an order of ${money(o?.amount ?? 0)}. ${keep(o)}. Press “End it and refund”, refund ${seen} in Razorpay, and call the person who looks after the site.` },
  'not-taken': ({ o }) => `Sold online: ${pieceName(o)}. Take it out of the showcase now and press “The piece is with me, I take this order”.`,
  // The payment is a quarter of an hour older than its alarm.
  'not-collected': (a) => `The buyer has paid, but Razorpay has not collected the money. Open Razorpay, Payments, ${paidWith(a)}, and press Capture before ${shortDay(new Date(Date.parse(a.e.at) - LIMITS.notCollected + 3 * DAY))}. Then look at the capture setting: it must be automatic.`,
  'two-payments': ({ o, ids }) => `Paid twice. Refund payment ${ids.payment ?? 'that came second'}, ${ids.started ? 'the rest, ' : ''}${money((ids.amount ?? o?.amount ?? 0) - (ids.started ?? 0))}, in Razorpay today.${o?.paymentId ? ` Leave ${o.paymentId} alone, it belongs to the order.` : ''}`,
  'money-back': ({ o, e, ids }) => {
    const away = o && isAway(o), under = o?.state === 'sent', stop = `C${STOP} Then call the buyer.`, back = 'If the piece is back as well, press “Take the piece back”. Otherwise call the buyer.'
    if (o?.dispute === 'lost') return `${lost(o.refundSeen)} ${!away ? `${keep(o)}.` : under ? stop : 'Call the buyer: they have the piece as well.'}`
    // An open line goes by the order itself, as its buttons do. One that is over stays about the sum it was about.
    const then = o && !e.doneAt ? undefined : ids.amount
    if (o && allGone(o) && (then ?? Infinity) + (o.refundOk ?? 0) >= (o.paidAmount ?? 0)) return `The full amount, ${money(o.refundSeen ?? 0)}, has gone back to this buyer. ${!away ? `${keep(o)}. Press “${ending(o).button}”.` : under ? stop : back}`
    return `${money(then ?? (o?.refundSeen ?? 0) - (o?.refundOk ?? 0))} has gone back to this buyer. ${!away ? `${keep(o)}. Press “${ending(o).button}”, or confirm that “It was only a part”.` : `If that was agreed, press “It was only a part”. ${under ? `Otherwise c${STOP}` : back}`}`
  },
  'refund-failed': () => 'A refund did not go through. Do not start it again. Write to Razorpay’s support.',
  'refund-late': ({ o }) => { const left = o ? stillOwed(o) : 0; return `The refund${left ? ` of ${money(left)}` : ''} has not been started. The buyer was told${o?.refundBy ? `: by ${shortDay(new Date(o.refundBy))}` : ' that it would be'}.${left ? ` ${o!.byTransfer ? 'Pay it back by bank transfer' : 'Open Razorpay'} today.` : ''}` },
  'paid-back': (a) => `Paid back by bank transfer on ${shortDay(at(a.o?.refundedAt) ?? new Date(a.e.at))}. Do not refund ${paidWith(a)} in Razorpay any more.`,
  'paid-back-twice': () => 'This payment was paid back by bank transfer, and now Razorpay reports a refund as well. Call Razorpay’s support today.',
  'cancel-wish': ({ e, site }) => `The buyer asked at ${near(new Date(e.at), site.now)} to cancel. Where is the piece? Stop it if you can, and call the buyer today.`,
  return: ({ o, e, ids, site }) => {
    // What has not reached him yet he can only refuse. A line that is over keeps what he said then.
    const had = Boolean(o?.deliveredAt && o.deliveredAt <= e.at), said = e.doneAt && ids.why ? ids : { why: o?.returnWhy, wish: o?.returnWish }, why = (said.why ?? 'mind') as keyof typeof WHY
    const says = `The buyer ${had ? 'returns' : 'does not want'} the piece: ${!had && why === 'late' ? 'it is late' : WHY[why]}.${had && said.wish ? ` Wanted: ${WANTED[said.wish as keyof typeof WANTED]}.` : ''}`
    if (e.doneAt) return says
    if (o && !isAway(o)) return `${says} It is in the house. Call the buyer. If it stays so, press “${ending(o, true).button}”, otherwise “Done”.`
    return `${says} ${o?.state === 'sent' ? `C${STOP} Then call the buyer.` : waysOf(o?.amount ?? 0, site.s).includes('courier') ? 'Send the courier for it, and agree the day.' : 'Agree with the buyer how it comes back.'}`
  },
  wish: ({ o }) => (o?.wishes?.trim() ? `Answer the buyer before sending: “${gist(o.wishes, 300)}”` : 'Answer the buyer before sending.'),
  // A line that is over stays as it was on the day it rang: the piece may have been sent once more since.
  'parcel-missing': ({ o, e, site }) => { const rang = new Date(e.at), sent = (e.doneAt ? null : at(o?.sentAt)) ?? plus(rang, -site.s.courierMissing); return `Sent ${days(daysFrom(sent, e.doneAt ? rang : site.now))} ago and not reported as delivered. Call the courier now. The last day for a claim is ${shortDay(plus(sent, site.s.courierClaim))}. An insurer wants to hear of a loss within 24 hours, and wants the claim form and a police report within 7 days.` },
  'unknown-money': (a) => `${sum(a.ids.amount, a.ids.currency)} has arrived at Razorpay (${paidWith(a)}) and fits no order. Is it for a piece you hold? Then press “Sold to this client” there and enter this number.`,
  'bank-waiting': () => 'The bank has not answered yet. The piece stays held. If this lasts until tomorrow, call the buyer.',
  'no-answer': () => 'Razorpay does not answer. Open orders stay as they are.',
  'key-refused': () => 'Razorpay does not accept our key. Nothing can be paid, and open orders stay as they are. Was the key changed? Enter the new one at the host.',
  'no-links': ({ ids }) => `Razorpay refused to make a payment link${ids.code || ids.text ? `: ${[ids.code, ids.text].filter(Boolean).join(', ').replace(/\.$/, '')}` : ''}.${(ids.count ?? 0) > 1 ? ' Online buying has closed itself. When the matter is settled, press “Try again” on the first screen.' : ''}`,
  'closed-itself': ({ ids }) => (ids.missing?.length ? `Online buying has closed itself: ${ids.missing.map((m) => (/[.!?]$/.test(m) ? m : `${m}.`)).join(' ')}` : 'Online buying has closed itself. What is missing stands in the settings, under Selling online.'),
  signature: () => 'A message with a wrong signature came to the address for Razorpay’s messages. If this repeats, compare the webhook secret at Razorpay and at the host.',
  'many-holds': ({ ids }) => `${ids.count ?? 'Many'} pieces are held by unpaid orders at the same time. Somebody may be holding pieces without wanting to buy. Look under Held now.`,
  'messages-off': () => 'Razorpay’s messages may be switched off. Open Razorpay, Account & Settings, Webhooks.',
}
const CODES = Object.keys(ALARMS) as AlarmCode[]
export const isAlarm = (code: unknown): code is AlarmCode => CODES.includes(code as AlarmCode)
/**
 * What staff read for one alarm, on the screens and in its mail. `ids` of its line say what the order does not: `payment`,
 * `amount` in paise and `currency` (two-payments, unknown-money, wrong-amount, money-back), `phase` and `respondBy` (dispute),
 * `code`, `text` and `count`, the refusals in a row (no-links), `missing` (closed-itself), `count` (many-holds).
 */
export const alarmSays = (code: AlarmCode, e: OrderEvent, o: Order | null, site: Site) => ALARMS[code]({ o, e, ids: e.ids ?? {}, site })
/**
 * The open alarms among these lines, the most urgent first. Money that goes back in parts rings for each, and each names the
 * sum of them all: only the newest is told. What a bank questions, or has taken, nobody is asked to refund: it would go back twice.
 * Nor is a second payment that is on its way back, or whose refund did not go through: Razorpay has to answer for that one first.
 * Nor is anybody asked to take a piece out of the showcase, or to answer before sending it, once its money is gone.
 */
export function alarmsOf(events: OrderEvent[], o?: Order) {
  const gone = () => Boolean(o && allGone(o))
  const atBank = events.filter((e) => e.kind === 'alarm' && e.what === 'dispute' && (!e.doneAt || e.ids?.status === 'lost')).map((e) => e.ids?.payment)
  const failed = openAlarms(events, 'refund-failed').map((e) => e.ids?.payment)
  const quiet: Partial<Record<AlarmCode, (e: OrderEvent, i: number) => boolean>> = { 'not-taken': gone, wish: gone, 'money-back': (_, i) => i > 0, 'refund-late': () => Boolean(o && !stillOwed(o)), 'two-payments': ({ ids }) => Boolean(ids?.payment && [...atBank, ...failed].includes(ids.payment)) || (ids?.started ?? 0) >= (ids?.amount ?? Infinity) }
  return CODES.flatMap((code) => openAlarms(events, code).filter((e, i) => !quiet[code]?.(e, i)).map((e) => ({ code, e })))
}

/** The button that answers an alarm. Those without one are closed by “Done”, or by themselves. */
const ANSWER: Partial<Record<AlarmCode, string>> = { 'wrong-amount': 'end', 'not-taken': 'take', 'cancel-wish': 'end-paid', 'parcel-missing': 'deliver', 'bank-waiting': 'look' }

const LEVELS: Need['level'][] = ['urgent', 'today', 'info']
const urgent = (text: string, step?: string): Need => ({ text, level: 'urgent', ...(step ? { step } : {}) })
const today = (text: string, step?: string): Need => ({ ...urgent(text, step), level: 'today' })
const info = (text: string, step?: string): Need => ({ ...urgent(text, step), level: 'info' })
/** What the last look at Razorpay has shown while nothing is decided. A wrong amount is an alarm. */
const UNDER_WAY: Partial<Record<NonNullable<Order['attempt']>, string>> = { pending: 'The bank has not answered yet, and the piece stays held.', taken: 'Razorpay has the payment and has not confirmed it yet.', unknown: 'Razorpay does not answer at the moment.' }
const inDays = (n: number) => (n > 1 ? `in ${n} days` : n ? 'that is tomorrow' : 'that is today')
/** What staff do with a parcel. Whatever follows after it has come back shows that the buyer was asked. */
const MOVES = ['came-back', 'correct', 'pack', 'send', 'ready', 'stands-again']
/** Shortly after the state has changed nobody has to call yet. */
const QUIET = 3

/**
 * What staff have to do for this order, the most urgent first (15.2): all of it on its screen, the first line in lists, and
 * all but the level `info` in the daily mail. `step` is the button that does it. What only tells how things stand comes
 * last, so that no order is without a word.
 */
export function needs({ order: o, events }: OrderNow, site: Site): Need[] {
  const { now } = site, alarms = alarmsOf(events, o), open = (code: AlarmCode) => alarms.some((a) => a.code === code)
  const over = (iso?: string | null) => Boolean(iso && Date.parse(iso) <= now.getTime()), since = (iso?: string | null) => (iso ? daysFrom(new Date(iso), now) : 0)
  const { state, handler, madeToOrder: made } = o, courier = o.delivery === 'courier', disputed = o.dispute === 'open' || o.dispute === 'lost'
  const seen = o.refundSeen ?? 0, owes = stillOwed(o) > 0, left = money(stillOwed(o))
  const back = pieceIsBack(o), ended = state === 'cancelled' || state === 'returned', panProven = !o.needsPan || Boolean(o.panProof)
  const promised = at(o.promisedBy), ahead = promised ? daysFrom(now, promised) : null, late = isLate(o, now), soon = ahead !== null && ahead <= LIMITS.remindDays
  const paid = Math.max(Date.parse(o.paidAt ?? ''), Date.parse(o.knownAt ?? o.paidAt ?? '')), begins = new Date(paid + LIMITS.beforeWork)
  const lies = boutique(site, o.handlerAt ?? o.pieceCopy?.liesAt), goal = boutique(site, o.collectAt)
  // Once nothing of the money is left, no line asks for what would take the order further.
  const alive = !allGone(o), sold = state === 'paid' && alive, making = state === 'making' && alive
  // While its money is gone, or the buyer wants to cancel, nobody is told to send it.
  const whole = !disputed && seen <= (o.refundOk ?? 0), mayGo = panProven && whole && !open('cancel-wish') && !open('return')
  // One that has its bill was finished and has gone out before.
  const bill = oneLine(o.billNumber), begun = Boolean(o.packingAt || bill)
  const goes = mayGo && (state === 'paid' ? !made && Boolean(handler || begun) : state === 'making' && Boolean(o.workToldAt) && (soon || late || begun))
  // No parcel leaves on the day of payment.
  const go = !courier ? 'put it aside' : indiaDate(now) <= indiaDate(new Date(paid || 0)) ? 'send it tomorrow, not on the day of payment' : 'send it'
  // He may have refused it, as the page of his order tells him to when he no longer wants it.
  const refused = events.find((e) => e.kind === 'step' && MOVES.includes(e.what))?.what === 'came-back' && `The parcel has come back. Call the buyer. Then send it again, or press “${ending(o, true).button}”.`
  const send = bill ? `${refused || `${go[0].toUpperCase()}${go.slice(1)}.`} Its bill is ${bill}.` : `Write the bill and ${go}.`, out = courier ? (o.packingAt ? 'send' : 'pack') : 'ready'
  const asked = events.find((e) => e.kind === 'step' && e.what === 'pan-ask')?.at ?? o.knownAt
  // The mail about the beginning of the work has not left although it was tried, or an hour has passed.
  const stuck = events.some((e) => e.kind === 'mail' && e.what === 'work-begun' && !e.doneAt && (e.tries || e.problem)) || over(o.workBegunAt && new Date(Date.parse(o.workBegunAt) + DAY / 24).toISOString())

  const lines: (Need | false)[] = [
    // The alarms, in their order. A dispute that is lost tells it here for as long as the piece is still in the house.
    ...alarms.map(({ code, e }) => urgent(alarmSays(code, e, o, site), !['money-back', 'return'].includes(code) ? ANSWER[code] : !isAway(o) ? ending(o).step : code === 'return' ? 'take-back' : 'part-ok')),
    o.dispute === 'lost' && !open('dispute') && !open('money-back') && !ended && !isAway(o) && urgent(`${lost(seen)} ${keep(o)}.`, ending(o).step),
    Boolean(o.disputeBy) && o.dispute === 'open' && !open('dispute') && urgent(`The papers for the bank must be with Razorpay by ${shortDay(new Date(o.disputeBy!))}.`),
    late && alive && !open('return') && urgent(`Late since ${shortDay(new Date(o.promisedFirst!))}. Call the buyer.`, 'new-date'),
    sold && !made && !handler && !begun && !open('not-taken') && urgent('Take it out of the showcase now.', 'take'),
    // Money that goes back, and money that waits
    // It was being packed when the order ended, so the courier may have it at any moment.
    !back && (owes || (state === 'cancelled' && Boolean(o.number) && Boolean(o.holdsPiece || made))) && { ...today(`Where is the piece?${owes ? ` Then the refund of ${left} can start.` : ''}`, 'here'), level: o.packingAt && !o.sentAt ? 'urgent' : 'today' },
    back && owes && !open('refund-late') && today(o.byTransfer ? `Pay ${left} back by bank transfer${by(at(o.refundBy))}.` : `Refund ${left} in Razorpay${by(at(o.refundBy))}.`, o.byTransfer ? 'refunded-otherwise' : undefined),
    (state === 'expired' || state === 'cancelled') && Boolean(o.paymentId) && !o.number && o.refundDue == null && info(`${money(o.paidAmount ?? o.amount ?? 0)} has arrived late and waits${o.nextAskAt && !over(o.nextAskAt) ? ` until ${near(new Date(Date.parse(o.nextAskAt) - 60_000), now)}` : ''}. Do nothing.`),
    state === 'awaiting' && Boolean(o.byTransfer) && over(o.payBy) && today(`Has the transfer of ${money(o.amount ?? 0)} arrived? Look into the account.`, 'paid-by-transfer'),
    state === 'held' && over(o.holdUntil) && today(`The time of the hold is over. Is ${pieceName(o)} still in the showcase?`),
    // Papers and wishes of the buyer
    (sold || making) && !panProven && (o.panWanted ? { ...today(`Waiting for the buyer’s PAN since ${shortDay(new Date(asked ?? now))}. Call the buyer.`), level: since(asked) >= 2 ? 'urgent' : 'today' } : today('Check the PAN.', o.panSealed ? 'show-pan' : 'pan-ok')),
    state === 'delivered' && Boolean(o.repairSince) && !open('return') && today(refused ? send : `In for repair since ${shortDay(new Date(o.repairSince!))}.`, !whole ? undefined : courier ? 'send' : 'ready'),
    (state === 'delivered' || state === 'sent') && comesBack(o) && !o.repairSince && !open('return') && { ...info(state === 'sent' ? 'The buyer does not want the piece. When the parcel is back, press “Take the piece back”.' : 'The buyer returns the piece. When it is here, press “Take the piece back” or “It is here for repair or replacement”.', 'take-back'), level: since(o.returnAskedAt) > site.s.courierMissing ? 'today' : 'info' },
    // A piece that is made to order
    state === 'paid' && Boolean(made) && whole && (panProven && now >= begins ? today('Work can begin.', handler ? 'begin' : 'take') : today(`Call about the size${o.wishes?.trim() ? `: “${gist(o.wishes, 200)}”` : ''}${/[.!?]$/.test(o.wishes?.trim() ?? '') ? '' : '.'}${now < begins ? ` Work can begin from ${near(begins, now)}.` : ''}`, handler ? undefined : 'take')),
    making && !o.workToldAt && stuck && today('Tell the buyer that work has begun: the e-mail does not go out.', 'told'),
    // Out of the house
    state === 'paid' && !made && !courier && whole && Boolean(lies && goal && lies.id !== goal.id) && today(`Bring it from ${lies!.locality} to ${goal!.locality}, with a delivery challan.`),
    goes && today(send, out),
    state === 'sent' && !courier && whole && since(o.sentAt) >= QUIET && today(`Waits to be collected since ${shortDay(new Date(o.sentAt!))}. Call the buyer.`, 'deliver'),
    state === 'sent' && courier && since(o.sentAt) >= QUIET && !open('parcel-missing') && today(`Sent ${days(since(o.sentAt))} ago. Ask the courier.`, 'deliver'),
    state === 'delivered' && courier && !o.proofAt && !o.repairSince && today('The buyer says that it has arrived. The courier’s proof is missing.', 'proof'),
    // What is left over
    ended && back && !owes && Boolean(o.holdsPiece) && o.returnWhy !== 'lost' && today(`${pieceName(o)} is still marked as sold. Put it back on sale, or take it off the site.`, 'back-on-sale'),
    // What a bank has taken for a piece that the buyer keeps is no refund of the house, and a part has to be confirmed first.
    (o.refunded ?? 0) > 0 && !o.refundPaper && (ended || (seen <= (o.refundOk ?? 0) && o.dispute !== 'lost')) && today('The number of the refund voucher or credit note is missing.', 'paper'),
    events.some((e) => e.kind === 'mail' && e.to !== 'house' && !e.doneAt && (e.tries ?? 0) >= 3) && today('A mail to the buyer does not go out.'),
    // How things stand
    (sold || making) && !late && soon && info(`Promised by ${shortDay(promised!)}, ${inDays(ahead!)}.`),
    state === 'making' && whole && Boolean(o.workToldAt) && !begun && !soon && !late && info(`Being made.${promised ? ` Promised by ${shortDay(promised)}.` : ''} When it is finished, write the bill and ${courier ? 'send it' : 'put it aside'}.`, out),
    making && !o.workToldAt && !stuck && info('The e-mail that work has begun is on its way to the buyer. Until it has left, they can still cancel.'),
    state === 'awaiting' && Boolean(o.attempt && UNDER_WAY[o.attempt]) && info(`${UNDER_WAY[o.attempt!]} The site asks again by itself.`, 'look'),
    state === 'awaiting' && (!o.attempt || o.attempt === 'failed') && !(o.byTransfer && over(o.payBy)) && info(o.byTransfer ? `Waits for a bank transfer until the end of ${weekday(new Date(o.payBy ?? now))}.`
      : over(o.payBy) ? 'The time to pay is over. The site asks Razorpay once more, then the order ends by itself.' : `Waits for payment until ${near(new Date(o.payBy ?? now), now)}.`),
    state === 'held' && !over(o.holdUntil) && info(`Held for the client until ${near(new Date(o.holdUntil ?? now), now)}.`),
    state === 'sent' && (courier || whole) && since(o.sentAt) < QUIET && info(courier ? `On its way since ${shortDay(new Date(o.sentAt ?? now))}. When the courier has delivered it, say so here.` : `Ready to collect since ${shortDay(new Date(o.sentAt ?? now))}. When the buyer takes it, say so here.`, 'deliver'),
    o.refundDue != null && seen >= o.refundDue && (o.refunded ?? 0) < o.refundDue && !disputed && info(`The refund of ${money(o.refundDue)} is on its way. The site sees by itself when it has gone out, and tells the buyer.`),
  ]
  return lines.filter((l) => l !== false).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
}
/** Whether somebody has to do something, and not only wait. */
export const isPressing = (n: Need) => n.level !== 'info'
