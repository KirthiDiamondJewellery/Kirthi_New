import { describe, expect, it } from 'vitest'
import type { AlarmCode, Order, OrderEvent, PieceCopy } from '@/lib/orders/contract'
import { DEFAULT_BANNED, findBanned, UNLAWFUL } from '@/lib/bannedVocabulary'
import { alarmSays, isAlarm, isPressing, needs } from '@/lib/orders/needs'
import { can, DONE_BY_HAND } from '@/lib/orders/rules'
import { askOrder, ORDER_STEPS } from '@/lib/orders/staffSteps'
import { alarm, anOrder, aSite, asNow, COLLECT, days, later, paidThenEnded } from '../shop'

const COPY = { name: 'Lotus ring', liesAt: 1, days: 14 } as PieceCopy, ANU = { handler: { id: 5, name: 'Anu' } as Order['handler'], handlerAt: 1 }
const order = (x: Partial<Order>) => anOrder({ pieceCopy: COPY, ...x }), ended = (x: Partial<Order> = {}) => paidThenEnded({ pieceCopy: COPY, ...x })
const AT_KOCHI = { delivery: 'collect', collectAt: 1 } as const, AT_CALICUT = { delivery: 'collect', collectAt: 2 } as const, MADE = { madeToOrder: true, holdsPiece: null } as const
const mail = (what: string, x: Partial<OrderEvent>) => alarm(what, { kind: 'mail', ...x }), step = (what: string) => alarm(what, { kind: 'step' })
/** "today: Check the PAN. [show-pan]" */
const lines = (o: Order, events: OrderEvent[] = [], site = aSite()) => needs(asNow(o, events), site).map((n) => `${n.level}: ${n.text}${n.step ? ` [${n.step}]` : ''}`)

const LOST = 'urgent: The payment was lost in the dispute. ₹2,46,100 has been taken from the balance.', ON_ITS_WAY = 'info: On its way since 25 December. When the courier has delivered it, say so here. [deliver]'
const SITUATIONS: [string, Order, string[], OrderEvent[]?][] = [
  // Before payment
  ['somebody is paying', order({}), ['info: Waits for payment until 12:10.']],
  ['the bank is silent', order({ attempt: 'pending' }), ['info: The bank has not answered yet, and the piece stays held. The site asks again by itself. [look]']],
  ['Razorpay is silent', order({ attempt: 'unknown' }), ['info: Razorpay does not answer at the moment. The site asks again by itself. [look]']],
  ['the time to pay is over', order({ payBy: later(-1) }), ['info: The time to pay is over. The site asks Razorpay once more, then the order ends by itself.']],
  ['a transfer is on its way', order({ byTransfer: true, payBy: '2026-12-28T18:29:59.000Z', linkId: null }), ['info: Waits for a bank transfer until the end of Monday, 28 December.']],
  ['the day of the transfer is over', order({ byTransfer: true, payBy: later(-1), linkId: null }), ['today: Has the transfer of ₹2,46,100 arrived? Look into the account. [paid-by-transfer]']],
  ['late money waits', order({ state: 'expired', paymentId: 'pay_1', paidAmount: 24610000, nextAskAt: later(31) }), ['info: ₹2,46,100 has arrived late and waits until 12:30. Do nothing.']],
  ['late money that cannot be used', order({ state: 'expired', paymentId: 'pay_1', refundDue: 24610000, refundBy: days(3) }), ['today: Refund ₹2,46,100 in Razorpay by 29 December.']],
  ['an order that ended unpaid', order({ state: 'expired' }), []],
  ['a hold for a client', order({ state: 'held', holdUntil: later(120) }), ['info: Held for the client until 14:00.']],
  ['a hold whose time is over', order({ state: 'held', holdUntil: later(-1) }), ['today: The time of the hold is over. Is Lotus ring still in the showcase?']],
  // A ready piece, from payment to the door
  ['paid, and nobody has taken it', order({ state: 'paid' }), ['urgent: Take it out of the showcase now. [take]']],
  ['the PAN has to be checked first', order({ state: 'paid', needsPan: true, panSealed: 'x', ...ANU }), ['today: Check the PAN. [show-pan]']],
  ['there is no PAN any more', order({ state: 'paid', needsPan: true, ...ANU }), ['today: Check the PAN. [pan-ok]']],
  ['the buyer was asked for his PAN today', order({ state: 'paid', needsPan: true, panWanted: true, ...ANU }), ['today: Waiting for the buyer’s PAN since 26 December. Call the buyer.'], [mail('pan-ask', { kind: 'step' })]],
  ['two days ago', order({ state: 'paid', needsPan: true, panWanted: true, ...ANU }), ['urgent: Waiting for the buyer’s PAN since 24 December. Call the buyer.'], [mail('pan-ask', { kind: 'step', at: days(-2) })]],
  ['ready to be packed', order({ state: 'paid', ...ANU }), ['today: Write the bill and send it. [pack]']],
  ['on the day of payment', order({ state: 'paid', paidAt: later(-60), knownAt: later(-60), ...ANU }), ['today: Write the bill and send it tomorrow, not on the day of payment. [pack]']],
  ['being packed', order({ state: 'paid', packingAt: later(-5), ...ANU }), ['today: Write the bill and send it. [send]']],
  ['to be collected where it lies', order({ state: 'paid', ...AT_KOCHI, ...ANU }), ['today: Write the bill and put it aside. [ready]']],
  ['to be collected in the other boutique', order({ state: 'paid', ...AT_CALICUT, ...ANU }), ['today: Bring it from Kochi to Calicut, with a delivery challan.', 'today: Write the bill and put it aside. [ready]']],
  ['it has reached the other boutique', order({ state: 'paid', ...AT_CALICUT, ...ANU, handlerAt: 2 }), ['today: Write the bill and put it aside. [ready]']],
  // A piece that has its bill was finished and put aside or sent once. Nobody writes a second bill, and nobody waits for it to be made.
  ['it waited for him, and he wants it sent', order({ state: 'paid', ...ANU, billNumber: 'K 17' }), ['today: Send it. Its bill is K 17. [pack]']],
  ['nobody had taken the order', order({ state: 'paid', billNumber: 'K 17' }), ['today: Send it. Its bill is K 17. [pack]']],
  ['it waited at the other boutique', order({ state: 'paid', ...AT_KOCHI, ...ANU, billNumber: 'K 17' }), ['today: Put it aside. Its bill is K 17. [ready]']],
  // The page of his order tells a buyer to refuse a parcel that he no longer wants. So nobody sends it again without asking him.
  ['the parcel has come back', order({ state: 'paid', ...ANU, billNumber: 'K 17' }), ['today: The parcel has come back. Call the buyer. Then send it again, or press “Cancel it, as the buyer asked”. Its bill is K 17. [pack]'], [step('came-back'), step('send'), step('pack')]],
  ['it was made to order, sent early, and has come back', order({ state: 'making', ...MADE, ...ANU, workBegunAt: days(-1), workToldAt: days(-1), billNumber: 'K 17' }), ['today: The parcel has come back. Call the buyer. Then send it again, or press “Cancel it, as the buyer asked”. Its bill is K 17. [pack]'], [step('came-back')]],
  ['he has been called, and the address is right now', order({ state: 'paid', ...ANU, billNumber: 'K 17' }), ['today: Send it. Its bill is K 17. [pack]'], [step('correct'), step('came-back')]],
  ['it comes back on its way after a repair', order({ state: 'delivered', deliveredAt: days(-20), proofAt: days(-20), sentAt: null, returnAskedAt: days(-15), returnWhy: 'fault', repairSince: later(-5), billNumber: 'K 17' }), ['today: The parcel has come back. Call the buyer. Then send it again, or press “Take the piece back”. Its bill is K 17. [send]'], [step('came-back'), step('send')]],
  ['the promised day is near', order({ state: 'paid', ...ANU, promisedFirst: days(3), promisedBy: days(3) }), ['today: Write the bill and send it. [pack]', 'info: Promised by 29 December, in 3 days.']],
  ['the promised day is tomorrow', order({ state: 'paid', ...ANU, promisedFirst: days(1), promisedBy: days(1) }), ['today: Write the bill and send it. [pack]', 'info: Promised by 27 December, that is tomorrow.']],
  ['the promised day has passed', order({ state: 'paid', ...ANU, promisedFirst: days(-1), promisedBy: days(5) }), ['urgent: Late since 25 December. Call the buyer. [new-date]', 'today: Write the bill and send it. [pack]']],
  ['sent yesterday', order({ state: 'sent' }), ['info: On its way since 25 December. When the courier has delivered it, say so here. [deliver]']],
  ['sent three days ago', order({ state: 'sent', sentAt: days(-3) }), ['today: Sent 3 days ago. Ask the courier. [deliver]']],
  ['waits at the boutique', order({ state: 'sent', ...AT_KOCHI }), ['info: Ready to collect since 25 December. When the buyer takes it, say so here. [deliver]']],
  ['waits at the boutique for three days', order({ state: 'sent', ...AT_KOCHI, sentAt: days(-3) }), ['today: Waits to be collected since 23 December. Call the buyer. [deliver]']],
  ['the buyer says that it has arrived', order({ state: 'delivered' }), ['today: The buyer says that it has arrived. The courier’s proof is missing. [proof]']],
  ['delivered, and the proof is there', order({ state: 'delivered', proofAt: days(-1) }), []],
  ['collected', order({ state: 'delivered', ...AT_KOCHI }), []],
  // Made to order
  ['made to order, paid an hour ago', order({ state: 'paid', ...MADE, paidAt: later(-60), knownAt: later(-60), wishes: 'Not sure,\nperhaps 12' }), ['today: Call about the size: “Not sure, perhaps 12”. Work can begin from 11:00 on 27 December. [take]']],
  ['what the buyer wrote ends with a full stop', order({ state: 'paid', ...MADE, paidAt: later(-60), knownAt: later(-60), ...ANU, wishes: 'Size 14. Not engraved.' }), ['today: Call about the size: “Size 14. Not engraved.” Work can begin from 11:00 on 27 December.']],
  ['somebody has taken it', order({ state: 'paid', ...MADE, paidAt: later(-60), knownAt: later(-60), ...ANU }), ['today: Call about the size. Work can begin from 11:00 on 27 December.']],
  ['a day later', order({ state: 'paid', ...MADE, ...ANU }), ['today: Work can begin. [begin]']],
  ['a day later, and the PAN is not checked', order({ state: 'paid', ...MADE, ...ANU, needsPan: true, panSealed: 'x' }), ['today: Check the PAN. [show-pan]', 'today: Call about the size.']],
  ['work has begun, and the e-mail is on its way', order({ state: 'making', ...MADE, ...ANU, workBegunAt: later(-5) }), ['info: The e-mail that work has begun is on its way to the buyer. Until it has left, they can still cancel.'], [mail('work-begun', { to: 'buyer', dueAt: later(-5) })]],
  ['the e-mail does not go out', order({ state: 'making', ...MADE, ...ANU, workBegunAt: later(-15) }), ['today: Tell the buyer that work has begun: the e-mail does not go out. [told]'], [mail('work-begun', { to: 'buyer', tries: 1 })]],
  ['an hour has passed', order({ state: 'making', ...MADE, ...ANU, workBegunAt: later(-61) }), ['today: Tell the buyer that work has begun: the e-mail does not go out. [told]']],
  ['being made', order({ state: 'making', ...MADE, ...ANU, workBegunAt: days(-1), workToldAt: days(-1) }), ['info: Being made. Promised by 7 January. When it is finished, write the bill and send it. [pack]']],
  ['it is finished before its time, and being packed', order({ state: 'making', ...MADE, ...ANU, workBegunAt: days(-1), workToldAt: days(-1), packingAt: later(-5) }), ['today: Write the bill and send it. [send]']],
  ['the day it is promised for is near', order({ state: 'making', ...MADE, ...ANU, workToldAt: days(-9), promisedFirst: days(2), promisedBy: days(2) }), ['today: Write the bill and send it. [pack]', 'info: Promised by 28 December, in 2 days.']],
  // Back in the house, and money that goes back
  ['cancelled, and nobody knows where it is', ended({ refundBy: days(3) }), ['today: Where is the piece? Then the refund of ₹2,46,100 can start. [here]']],
  ['cancelled while it was packed', ended({ refundBy: days(3), packingAt: later(-90) }), ['urgent: Where is the piece? Then the refund of ₹2,46,100 can start. [here]']],
  ['cancelled, and it is here', ended({ refundBy: days(3), pieceHereAt: later(-5) }), ['today: Refund ₹2,46,100 in Razorpay by 29 December.']],
  ['cancelled after a transfer', ended({ refundBy: days(3), pieceHereAt: later(-5), byTransfer: true }), ['today: Pay ₹2,46,100 back by bank transfer by 29 December. [refunded-otherwise]']],
  ['a part has gone back', ended({ refundBy: days(3), pieceHereAt: later(-5), refundSeen: 10000000 }), ['today: Refund ₹1,46,100 in Razorpay by 29 December.']],
  ['the refund is under way', ended({ pieceHereAt: later(-5), refundSeen: 24610000 }), ['today: Lotus ring is still marked as sold. Put it back on sale, or take it off the site. [back-on-sale]', 'info: The refund of ₹2,46,100 is on its way. The site sees by itself when it has gone out, and tells the buyer.']],
  ['refunded', ended({ pieceHereAt: later(-5), refundSeen: 24610000, refunded: 24610000, refundedAt: later(-5) }), ['today: Lotus ring is still marked as sold. Put it back on sale, or take it off the site. [back-on-sale]', 'today: The number of the refund voucher or credit note is missing. [paper]']],
  ['refunded, and back on sale', ended({ holdsPiece: null, pieceHereAt: later(-5), refundSeen: 24610000, refunded: 24610000, refundedAt: later(-5), refundPaper: 'RV 1' }), []],
  // Whoever puts it back on sale has it in the showcase. A piece made to order is never on sale, so somebody has to say where it is.
  ['refunded before it was ended, and back on sale', ended({ holdsPiece: null, refundSeen: 24610000, refunded: 24610000, refundedAt: later(-5), refundPaper: 'RV 1' }), []],
  ['made to order, and refunded before it was ended', ended({ ...MADE, workBegunAt: days(-3), refundSeen: 24610000, refunded: 24610000, refundedAt: later(-5), refundPaper: 'RV 1' }), ['today: Where is the piece? [here]']],
  ['he no longer wants it, and it is on its way', order({ state: 'sent', promisedFirst: days(-1), promisedBy: days(-1), returnAskedAt: later(-60), returnWhy: 'late', returnWish: 'money' }), ['urgent: The buyer does not want the piece: it is late. Call the courier and stop the parcel. Then call the buyer. [take-back]', ON_ITS_WAY], [alarm('return')]],
  ['somebody has called him and the courier', order({ state: 'sent', returnAskedAt: later(-60), returnWhy: 'mind' }), ['info: The buyer does not want the piece. When the parcel is back, press “Take the piece back”. [take-back]', ON_ITS_WAY]],
  ['he no longer wants it, and it has come back', order({ state: 'paid', ...ANU, billNumber: 'K 17', sentAt: null, returnAskedAt: later(-60), returnWhy: 'mind' }), ['urgent: The buyer does not want the piece: a change of mind. It is in the house. Call the buyer. If it stays so, press “Cancel it, as the buyer asked”, otherwise “Done”. [end-paid]'], [alarm('return'), step('came-back')]],
  ['he no longer wants it repaired, and it has come back', order({ state: 'delivered', deliveredAt: days(-20), proofAt: days(-20), sentAt: null, returnAskedAt: later(-60), returnWhy: 'fault', returnWish: 'money', repairSince: later(-5) }), ['urgent: The buyer returns the piece: it is faulty. Wanted: the money. It is in the house. Call the buyer. If it stays so, press “Take the piece back”, otherwise “Done”. [take-back]'], [alarm('return'), step('came-back')]],
  ['the buyer returns it, and the courier is on his way', order({ state: 'delivered', proofAt: days(-1), returnAskedAt: days(-1), returnWhy: 'mind' }), ['info: The buyer returns the piece. When it is here, press “Take the piece back” or “It is here for repair or replacement”. [take-back]']],
  ['it is not here after a week', order({ state: 'delivered', sentAt: days(-11), deliveredAt: days(-9), proofAt: days(-9), returnAskedAt: days(-8), returnWhy: 'mind' }), ['today: The buyer returns the piece. When it is here, press “Take the piece back” or “It is here for repair or replacement”. [take-back]']],
  ['in for repair', order({ state: 'delivered', proofAt: days(-9), returnAskedAt: days(-5), returnWhy: 'fault', repairSince: days(-2) }), ['today: In for repair since 24 December. [send]']],
  // His wish stays on the order. It is answered once the piece has left the house again.
  ['repaired, and it waits for him again', order({ state: 'sent', ...AT_KOCHI, deliveredAt: days(-20), proofAt: days(-20), returnAskedAt: days(-15), returnWhy: 'fault' }), ['info: Ready to collect since 25 December. When the buyer takes it, say so here. [deliver]']],
  ['repaired, and he has it again', order({ state: 'delivered', sentAt: days(-3), deliveredAt: days(-20), proofAt: days(-1), returnAskedAt: days(-15), returnWhy: 'fault' }), []],
  ['repaired, and it is faulty again', order({ state: 'delivered', sentAt: days(-3), deliveredAt: days(-20), proofAt: days(-1), returnAskedAt: later(-60), returnWhy: 'fault' }), ['info: The buyer returns the piece. When it is here, press “Take the piece back” or “It is here for repair or replacement”. [take-back]']],
  ['did not arrive', order({ state: 'returned', returnWhy: 'lost', refundDue: 24610000, refundSeen: 24610000, refunded: 24610000, refundPaper: 'RV 1' }), []],
  // Things that go wrong
  ['a mail does not go out', order({ state: 'delivered', proofAt: days(-1) }), ['today: A mail to the buyer does not go out.'], [mail('delivered', { to: 'buyer', tries: 3 }), mail('house-order', { to: 'house', tries: 9 })]],
  ['the buyer wants to cancel while it is packed', order({ state: 'paid', ...ANU, packingAt: later(-60) }), ['urgent: The buyer asked at 12:00 to cancel. Where is the piece? Stop it if you can, and call the buyer today. [end-paid]'], [alarm('cancel-wish')]],
  ['he has written something', order({ state: 'paid', ...ANU, wishes: 'Please engrave “A”.' }), ['urgent: Answer the buyer before sending: “Please engrave “A”.”', 'today: Write the bill and send it. [pack]'], [alarm('wish')]],
  ['his bank questions the payment', order({ state: 'paid', ...ANU, dispute: 'open', disputeBy: days(5) }), ['urgent: The buyer’s bank questions this payment (chargeback). Do not send the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.'], [alarm('dispute', { ids: { phase: 'chargeback' } })]],
  ['his bank questions it, and the piece waits at a boutique', order({ state: 'sent', sentAt: days(-9), ...AT_KOCHI, dispute: 'open', disputeBy: days(5) }), ['urgent: The buyer’s bank questions this payment. Do not hand over the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.'], [alarm('dispute')]],
  ['his bank questions it, and he has the piece', order({ state: 'delivered', proofAt: days(-1), dispute: 'open', disputeBy: days(5) }), ['urgent: The buyer’s bank questions this payment. Do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.'], [alarm('dispute')]],
  // The refund came too late, so the buyer has asked his bank. Who refunds now as well pays twice.
  ['his bank questions it, and the refund was late', ended({ pieceHereAt: days(-4), refundBy: days(-1), dispute: 'open', disputeBy: days(5) }), ['urgent: The buyer’s bank questions this payment. Do not send the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.', 'today: Lotus ring is still marked as sold. Put it back on sale, or take it off the site. [back-on-sale]'], [alarm('dispute'), alarm('refund-late')]],
  ['the bank has decided for the house, and the refund is still late', ended({ pieceHereAt: days(-4), refundBy: days(-1), dispute: 'over' }), ['urgent: The refund of ₹2,46,100 has not been started. The buyer was told: by 25 December. Open Razorpay today.'], [alarm('dispute', { doneAt: later(-9), ids: { status: 'won' } }), alarm('refund-late')]],
  ['his bank questions a payment that came second', order({ state: 'paid', ...ANU, needsPan: false }), ['urgent: The buyer’s bank questions the second payment, pay_2. It has to go back anyway. Do not refund it as well. Open Razorpay, Disputes, and accept the dispute by 31 December.', 'today: Write the bill and send it. [pack]'], [alarm('dispute', { ids: { payment: 'pay_2', phase: 'chargeback', status: 'open', respondBy: Date.parse(days(5)) } }), alarm('two-payments', { ids: { payment: 'pay_2', amount: 24610000 } })]],
  ['the bank has given the second payment back', order({ state: 'paid', ...ANU, needsPan: false }), ['today: Write the bill and send it. [pack]'], [alarm('dispute', { doneAt: later(-9), ids: { payment: 'pay_2', status: 'lost' } }), alarm('two-payments', { ids: { payment: 'pay_2', amount: 24610000 } })]],
  ['the bank leaves the second payment here', order({ state: 'paid', ...ANU, needsPan: false }), ['urgent: Paid twice. Refund payment pay_2, ₹2,46,100, in Razorpay today. Leave pay_1 alone, it belongs to the order.', 'today: Write the bill and send it. [pack]'], [alarm('dispute', { doneAt: later(-9), ids: { payment: 'pay_2', status: 'won' } }), alarm('two-payments', { ids: { payment: 'pay_2', amount: 24610000 } })]],
  ['the second payment is on its way back', order({ state: 'paid', ...ANU, needsPan: false }), ['today: Write the bill and send it. [pack]'], [alarm('two-payments', { ids: { payment: 'pay_2', amount: 24610000, started: 24610000 } })]],
  ['a part of the second payment is on its way back', order({ state: 'paid', ...ANU, needsPan: false }), ['urgent: Paid twice. Refund payment pay_2, the rest, ₹2,46,000, in Razorpay today. Leave pay_1 alone, it belongs to the order.', 'today: Write the bill and send it. [pack]'], [alarm('two-payments', { ids: { payment: 'pay_2', amount: 24610000, started: 10000 } })]],
  ['the refund of the second payment did not go through', order({ state: 'paid', ...ANU, needsPan: false }), ['urgent: A refund did not go through. Do not start it again. Write to Razorpay’s support.', 'today: Write the bill and send it. [pack]'], [alarm('refund-failed', { ids: { payment: 'pay_2', refund: 'rfnd_1', amount: 24610000 } }), alarm('two-payments', { ids: { payment: 'pay_2', amount: 24610000, started: 0 } })]],
  ['Razorpay asks for the refund while the parcel is on its way', order({ state: 'sent', sentAt: days(-1), dispute: 'open' }), ['urgent: Razorpay asks the house to refund this payment itself. Call the courier and stop the parcel. Open Razorpay, Disputes, today.', ON_ITS_WAY], [alarm('dispute', { ids: { phase: 'fraud' } })]],
  ['the payment is lost, and the piece still here', order({ state: 'paid', ...ANU, dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Do not send the piece. [end-paid]`]],
  // Its money rings as well. One line says both, and what can still be done where the piece is.
  ['the payment is lost, and its money rings', order({ state: 'paid', ...ANU, dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Do not send the piece. [end-paid]`], [alarm('money-back')]],
  ['it is lost, and Razorpay does not say yet what is gone', order({ state: 'paid', ...ANU, dispute: 'lost' }), ['urgent: The payment was lost in the dispute. Do not send the piece. [end-paid]']],
  ['it is lost, and the piece waits at a boutique', order({ state: 'sent', sentAt: days(-1), ...AT_KOCHI, dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Do not hand over the piece. [end-paid]`], [alarm('money-back')]],
  ['it is lost, and the parcel is on its way', order({ state: 'sent', sentAt: days(-1), dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Call the courier and stop the parcel. Then call the buyer. [part-ok]`, ON_ITS_WAY], [alarm('money-back')]],
  ['it is lost, and the buyer has the piece', order({ state: 'delivered', proofAt: days(-1), dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Call the buyer: they have the piece as well. [part-ok]`], [alarm('money-back')]],
  ['it is lost, and the piece is here for repair', order({ state: 'delivered', deliveredAt: days(-9), proofAt: days(-9), returnAskedAt: days(-5), returnWhy: 'fault', repairSince: days(-2), dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Do not send the piece. [take-back]`, 'today: In for repair since 24 December.'], [alarm('money-back')]],
  ['it is lost, and that is settled', order({ state: 'delivered', proofAt: days(-1), dispute: 'lost', refundSeen: 24610000, refunded: 24610000, refundOk: 24610000 }), [], [alarm('money-back', { doneAt: later(-1) })]],
  ['it was lost, and the order is cancelled', ended({ dispute: 'lost', refundSeen: 24610000, refunded: 24610000, refundPaper: 'RV 1' }), ['today: Where is the piece? [here]']],
  ['it was lost, and Razorpay is still silent about the money', ended({ pieceHereAt: later(-5), dispute: 'lost', holdsPiece: null }), []],
  ['the order is cancelled while the bank decides', ended({ pieceHereAt: later(-5), dispute: 'open', disputeBy: days(5), holdsPiece: null }), ['urgent: The papers for the bank must be with Razorpay by 31 December.']],
  ['money has gone back to them', order({ state: 'paid', ...ANU, refundSeen: 100000 }), ['urgent: ₹1,000 has gone back to this buyer. Do not send the piece. Press “Cancel this order”, or confirm that “It was only a part”. [end-paid]'], [alarm('money-back')]],
  ['money has gone back to them while it is here for repair', order({ state: 'delivered', deliveredAt: days(-9), proofAt: days(-9), returnAskedAt: days(-5), returnWhy: 'fault', repairSince: days(-2), refundSeen: 100000 }), ['urgent: ₹1,000 has gone back to this buyer. Do not send the piece. Press “Take the piece back”, or confirm that “It was only a part”. [take-back]', 'today: In for repair since 24 December.'], [alarm('money-back')]],
  ['a part goes back while the parcel is on its way', order({ state: 'sent', sentAt: days(-1), refundSeen: 100000 }), ['urgent: ₹1,000 has gone back to this buyer. If that was agreed, press “It was only a part”. Otherwise call the courier and stop the parcel. [part-ok]', ON_ITS_WAY], [alarm('money-back')]],
  ['a part goes back after the delivery', order({ state: 'delivered', proofAt: days(-1), refundSeen: 100000, refunded: 100000 }), ['urgent: ₹1,000 has gone back to this buyer. If that was agreed, press “It was only a part”. If the piece is back as well, press “Take the piece back”. Otherwise call the buyer. [part-ok]'], [alarm('money-back')]],
  // Nothing beneath asks for what the money no longer pays for.
  ['his bank questions it, and the work could begin', order({ state: 'paid', ...MADE, ...ANU, dispute: 'open', disputeBy: days(5) }), ['urgent: The buyer’s bank questions this payment. Do not send the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.'], [alarm('dispute')]],
  ['his bank questions it, and it is being made', order({ state: 'making', ...MADE, ...ANU, workToldAt: days(-1), dispute: 'open', disputeBy: days(5) }), ['urgent: The buyer’s bank questions this payment. Do not send the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.'], [alarm('dispute')]],
  ['his bank questions it, and the piece lies at the other boutique', order({ state: 'paid', ...AT_CALICUT, ...ANU, dispute: 'open', disputeBy: days(5) }), ['urgent: The buyer’s bank questions this payment. Do not hand over the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.'], [alarm('dispute')]],
  ['the payment is lost, it is late, nobody has it and the PAN is open', order({ state: 'paid', needsPan: true, panSealed: 'x', promisedFirst: days(-1), promisedBy: days(-1), dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Do not send the piece. [end-paid]`], [alarm('money-back')]],
  ['the payment is lost, and it is being made', order({ state: 'making', ...MADE, ...ANU, workBegunAt: later(-61), promisedFirst: days(2), promisedBy: days(2), dispute: 'lost', refundSeen: 24610000 }), [`${LOST} Do not send the piece. [end-paid]`], [alarm('money-back')]],
  // Somebody has refunded all of it at Razorpay before anybody pressed here. Nothing says that the piece could still go.
  ['all of it has gone back, and the piece is here', order({ state: 'paid', ...ANU, refundSeen: 24610000, refunded: 24610000 }), [`urgent: The full amount, ₹2,46,100, has gone back to this buyer. Do not send the piece. Press “Cancel this order”. [end-paid]`], [alarm('money-back')]],
  ['all of it has gone back before anybody has taken the order, and the buyer had a wish', order({ state: 'paid', refundSeen: 24610000, wishes: 'Two rings' }), [`urgent: The full amount, ₹2,46,100, has gone back to this buyer. Do not send the piece. Press “Cancel this order”. [end-paid]`], [alarm('money-back'), alarm('not-taken'), alarm('wish')]],
  ['a part has gone back, and the rest of the order is as it was', order({ state: 'paid', refundSeen: 200000 }), ['urgent: Sold online: Lotus ring. Take it out of the showcase now and press “The piece is with me, I take this order”. [take]', 'urgent: ₹2,000 has gone back to this buyer. Do not send the piece. Press “Cancel this order”, or confirm that “It was only a part”. [end-paid]', 'urgent: Answer the buyer before sending.'], [alarm('money-back'), alarm('not-taken'), alarm('wish')]],
  ['all of it has gone back, and the piece waits at a boutique', order({ state: 'sent', sentAt: days(-1), ...AT_KOCHI, refundSeen: 24610000 }), [`urgent: The full amount, ₹2,46,100, has gone back to this buyer. Do not hand over the piece. Press “Cancel this order”. [end-paid]`], [alarm('money-back')]],
  ['all of it has gone back, and the parcel is on its way', order({ state: 'sent', sentAt: days(-1), refundSeen: 24610000 }), [`urgent: The full amount, ₹2,46,100, has gone back to this buyer. Call the courier and stop the parcel. Then call the buyer. [part-ok]`, ON_ITS_WAY], [alarm('money-back')]],
  ['all of it has gone back, and he has the piece', order({ state: 'delivered', proofAt: days(-1), refundSeen: 24610000 }), [`urgent: The full amount, ₹2,46,100, has gone back to this buyer. If the piece is back as well, press “Take the piece back”. Otherwise call the buyer. [part-ok]`], [alarm('money-back')]],
  // The buttons go by the order, so its line does as well, whatever sum the alarm brought along.
  ['all of it has gone back, and the alarm names less', order({ state: 'paid', ...ANU, refundSeen: 24610000 }), [`urgent: The full amount, ₹2,46,100, has gone back to this buyer. Do not send the piece. Press “Cancel this order”. [end-paid]`], [alarm('money-back', { ids: { amount: 7450000 } })]],
  ['a part of it was agreed before, and the alarm names all', order({ state: 'paid', ...ANU, refundSeen: 300000, refundOk: 100000 }), ['urgent: ₹2,000 has gone back to this buyer. Do not send the piece. Press “Cancel this order”, or confirm that “It was only a part”. [end-paid]'], [alarm('money-back', { ids: { amount: 300000 } })]],
  // Each part rings, and names what has gone in all. The newest comes first.
  ['it goes back in two parts', order({ state: 'delivered', proofAt: days(-1), refundSeen: 300000 }), ['urgent: ₹3,000 has gone back to this buyer. If that was agreed, press “It was only a part”. If the piece is back as well, press “Take the piece back”. Otherwise call the buyer. [part-ok]'], [alarm('money-back', { id: 2, ids: { amount: 300000 } }), alarm('money-back', { ids: { amount: 100000 } })]],
  ['the part was agreed', order({ state: 'delivered', proofAt: days(-1), refundSeen: 100000, refunded: 100000, refundOk: 100000 }), ['today: The number of the refund voucher or credit note is missing. [paper]'], [alarm('money-back', { doneAt: later(-1) })]],
  ['several at once stand in the order of their weight', order({ state: 'sent', sentAt: days(-8), needsPan: true, promisedFirst: days(-1), promisedBy: days(-1) }), [
    'urgent: Paid twice. Refund payment pay_2, ₹2,46,100, in Razorpay today. Leave pay_1 alone, it belongs to the order.',
    'urgent: Sent 8 days ago and not reported as delivered. Call the courier now. The last day for a claim is 5 January. An insurer wants to hear of a loss within 24 hours, and wants the claim form and a police report within 7 days. [deliver]',
    'urgent: Late since 25 December. Call the buyer. [new-date]'], [alarm('parcel-missing'), alarm('two-payments', { ids: { payment: 'pay_2', amount: 24610000 } }), alarm('wish', { doneAt: later(-9) })]],
]
describe('what is needed', () => {
  it.each(SITUATIONS)('%s', (_, o, expected, events) => { expect(lines(o, events)).toEqual(expected) })
  it('names only buttons that are really there', () => {
    const owner = { kind: 'staff', id: 5, name: 'Anu', role: 'owner' } as const
    for (const [title, o, , events = []] of SITUATIONS) {
      const x = asNow(o, events), may = (step: string) => !['not-now', 'money-gone'].includes(String(can(x, step, owner, aSite()))), there = [...ORDER_STEPS.filter(may).flatMap((step) => askOrder(step, x, aSite())), { button: 'Done' }].map((a) => a.button)
      for (const { step, text } of needs(x, aSite())) {
        if (step) expect(may(step), `${title}: ${step}`).toBe(true)
        for (const [, name] of text.matchAll(/(?:press|or|confirm that) “([^”]+)”/gi)) expect(there, `${title}: ${text}`).toContain(name)
      }
    }
  })
  it('no two lines tell the opposite, whatever happens to the money of the order as well', () => {
    const ALL = 24610000, happens: Partial<Order>[] = [{}, { dispute: 'open', disputeBy: days(5) }, { dispute: 'lost' }, { dispute: 'lost', refundSeen: ALL }, { dispute: 'lost', refundSeen: 200000 }, { refundSeen: 200000 }, { refundSeen: ALL }]
    const also = [...DONE_BY_HAND, 'refund-late', 'not-taken', 'two-payments'] as AlarmCode[], opposite: string[] = []
    for (const [title, was, , events = []] of SITUATIONS) for (const x of happens) for (const code of also) {
      const o = { ...was, ...x } as Order, gone = o.refundDue == null && (o.refundSeen ?? 0) > (o.refundOk ?? 0)
      const all = needs(asNow(o, [...events, alarm(code), ...(x.dispute === 'open' ? [alarm('dispute')] : []), ...(gone ? [alarm('money-back')] : [])]), aSite()), says = (what: RegExp) => all.some((n) => what.test(n.text))
      // What was paid by transfer is no matter of Razorpay's, and a second payment is another one: each is named.
      if (says(/do not refund\b/i) && !says(/^Paid back by/) && says(/^(Refund|Pay) ₹|has not been started/)) opposite.push(`${title}, ${JSON.stringify(x)}, ${code}: refund`)
      if (says(/^(?!Razorpay reports).*Do not (send|hand over)/) && all.some((n) => ['pack', 'send', 'ready', 'begin'].includes(n.step ?? ''))) opposite.push(`${title}, ${JSON.stringify(x)}, ${code}: send`)
    }
    expect(opposite).toEqual([])
  })
  it('the daily mail leaves out what only tells how things stand', () => {
    expect(needs(asNow(order({})), aSite()).some(isPressing)).toBe(false)
    expect(needs(asNow(order({ state: 'paid' })), aSite()).some(isPressing)).toBe(true)
  })
})

describe('what an alarm says', () => {
  const says = (code: AlarmCode, o: Order | null = null, ids: OrderEvent['ids'] = {}, site = aSite()) => alarmSays(code, alarm(code, { ids }), o, site)
  it('is the sentence of the document, with what is known filled in', () => {
    const paid = order({ state: 'paid' })
    expect([
      says('dispute', order({ state: 'paid', disputeBy: days(5) }), { phase: 'pre_arbitration' }), says('dispute', paid, { phase: 'fraud' }), says('dispute', null, { phase: 'retrieval', respondBy: Date.parse(days(5)) / 1000 }), says('dispute', null, { payment: 'pay_9' }), says('dispute', paid, { payment: 'pay_9', phase: 'fraud' }), says('dispute', paid, { payment: 'pay_9' }), says('dispute', order({ state: 'sent', dispute: 'lost', refundSeen: 24610000 })),
      says('wrong-amount', order({ attempt: 'wrong', paidAmount: 100 })), says('wrong-amount', order({ attempt: 'wrong' }), { amount: 24610000, currency: 'USD' }),
      says('not-collected', order({ attempt: 'taken' }), { payment: 'pay_1' }), says('refund-failed', paid), says('refund-late', ended({ refundBy: days(-1) })), says('refund-late', ended({ refundBy: days(-1), byTransfer: true })),
      says('paid-back', ended({ refundedAt: days(-1) })), says('paid-back-twice', paid), says('return', order({ state: 'delivered', returnWhy: 'fault', returnWish: 'replace' })), says('return', order({ state: 'delivered', returnWhy: 'mind' }), {}, aSite({ s: COLLECT })),
      says('unknown-money', null, { payment: 'pay_9', amount: 1200000 }), says('unknown-money', null, { payment: 'pay_9', amount: 12050, currency: 'USD' }), says('bank-waiting', paid), says('no-answer'), says('key-refused'),
      says('no-links', null, { code: 'BAD_REQUEST_ERROR', text: 'The amount is too high.', count: 1 }), says('no-links', null, { count: 2 }), says('closed-itself', null, { missing: ['The GSTIN is missing.', 'Razorpay refused to make payment links: The amount is too high'] }), says('closed-itself'), says('signature'), says('many-holds', null, { count: 6 }), says('messages-off'),
    ]).toEqual([
      'The buyer’s bank questions this payment (pre arbitration). Do not send the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.',
      'Razorpay asks the house to refund this payment itself. Do not send the piece. Open Razorpay, Disputes, today.',
      'The buyer’s bank questions this payment (retrieval). Do not send the piece, and do not refund. The papers must be with Razorpay by 31 December. Open Razorpay, Disputes. What to send is in the handbook.',
      'The buyer’s bank questions payment pay_9. Do not send the piece, and do not refund. It has asked since 26 December. Open Razorpay, Disputes. What to send is in the handbook.',
      'Razorpay asks the house to refund the second payment, pay_9, itself. Open Razorpay, Disputes, today.', 'The buyer’s bank questions the second payment, pay_9. It has to go back anyway. Do not refund it as well. Open Razorpay, Disputes, and accept the dispute today.',
      'The payment was lost in the dispute. ₹2,46,100 has been taken from the balance.',
      'Razorpay reports ₹1 for an order of ₹2,46,100. Do not send the piece. Press “End it and refund”, refund ₹1 in Razorpay, and call the person who looks after the site.',
      'Razorpay reports USD 246100.00 for an order of ₹2,46,100. Do not send the piece. Press “End it and refund”, refund USD 246100.00 in Razorpay, and call the person who looks after the site.',
      'The buyer has paid, but Razorpay has not collected the money. Open Razorpay, Payments, pay_1, and press Capture before 29 December. Then look at the capture setting: it must be automatic.',
      'A refund did not go through. Do not start it again. Write to Razorpay’s support.',
      'The refund of ₹2,46,100 has not been started. The buyer was told: by 25 December. Open Razorpay today.',
      'The refund of ₹2,46,100 has not been started. The buyer was told: by 25 December. Pay it back by bank transfer today.',
      'Paid back by bank transfer on 25 December. Do not refund pay_1 in Razorpay any more.',
      'This payment was paid back by bank transfer, and now Razorpay reports a refund as well. Call Razorpay’s support today.',
      'The buyer returns the piece: it is faulty. Wanted: another one. Send the courier for it, and agree the day.',
      'The buyer returns the piece: a change of mind. Agree with the buyer how it comes back.',
      '₹12,000 has arrived at Razorpay (pay_9) and fits no order. Is it for a piece you hold? Then press “Sold to this client” there and enter this number.',
      'USD 120.50 has arrived at Razorpay (pay_9) and fits no order. Is it for a piece you hold? Then press “Sold to this client” there and enter this number.',
      'The bank has not answered yet. The piece stays held. If this lasts until tomorrow, call the buyer.',
      'Razorpay does not answer. Open orders stay as they are.',
      'Razorpay does not accept our key. Nothing can be paid, and open orders stay as they are. Was the key changed? Enter the new one at the host.',
      'Razorpay refused to make a payment link: BAD_REQUEST_ERROR, The amount is too high.',
      'Razorpay refused to make a payment link. Online buying has closed itself. When the matter is settled, press “Try again” on the first screen.',
      'Online buying has closed itself: The GSTIN is missing. Razorpay refused to make payment links: The amount is too high.',
      'Online buying has closed itself. What is missing stands in the settings, under Selling online.',
      'A message with a wrong signature came to the address for Razorpay’s messages. If this repeats, compare the webhook secret at Razorpay and at the host.',
      '6 pieces are held by unpaid orders at the same time. Somebody may be holding pieces without wanting to buy. Look under Held now.',
      'Razorpay’s messages may be switched off. Open Razorpay, Account & Settings, Webhooks.',
    ])
  })
  it('is a whole sentence for every alarm there is, also when nothing is known', () => {
    const all: AlarmCode[] = [...DONE_BY_HAND, 'dispute', 'wrong-amount', 'not-taken', 'not-collected', 'two-payments', 'money-back', 'refund-late', 'parcel-missing', 'bank-waiting', 'no-answer', 'closed-itself']
    expect(new Set(all).size).toBe(23)
    for (const code of all) for (const o of [null, order({ state: 'paid', pieceCopy: null })]) {
      const line = says(code, o)
      expect(isAlarm(code)).toBe(true)
      expect(line, code).toMatch(/^[A-Z₹\d].*[.”]$/)
      expect(line, code).not.toMatch(/undefined|null|NaN|Invalid|!|—|–|  /)
      expect(findBanned(line, [...DEFAULT_BANNED, ...UNLAWFUL])).toEqual([])
    }
    expect(['odd', undefined, 'toString'].map(isAlarm)).toEqual([false, false, false])
  })
})
