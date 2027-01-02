import type { Ids, MailKind, OrderEvent, OrderNow, Site } from './contract'
import { alarmSays, isAlarm } from './needs'
import { AS_ASKED } from './texts'
import { day, moment, money } from './words'

/** What happened to an order, line by line, in words for staff (15.3). What nobody has a word for stands as it was written. */
const STEPS: Record<string, string> = {
  place: 'Ordered', change: 'The buyer has changed the details', link: 'Payment link made', look: 'Payment looked at', 'more-time': 'More time to pay', again: 'The buyer has begun again', cancel: 'Cancelled by the buyer',
  end: 'Ended by the house', 'by-transfer': 'To be paid by bank transfer', 'paid-by-transfer': 'Paid by bank transfer', pay: 'Paid', expire: 'The time to pay has run out',
  take: 'Taken over', 'pan-ok': 'PAN checked', 'pan-ask': 'PAN asked for again', pan: 'The buyer has given the PAN', correct: 'Details corrected', begin: 'Work has begun', told: 'The buyer was told that work has begun',
  pack: 'Being packed', send: 'Handed to the courier', ready: 'Ready to collect', 'came-back': 'The parcel has come back', deliver: 'Delivered', proof: 'The courier’s proof is stored', arrived: 'The buyer says that it has arrived',
  'new-date': 'A later date', 'cancel-wish': 'The buyer wants to cancel', 'end-paid': 'Cancelled by the house', here: 'The piece is in the house', 'stands-again': 'The order stands again', 'part-ok': 'What has gone back is settled with the buyer',
  'return-wanted': 'The buyer wants to return it', keeps: 'The buyer keeps it after all', 'repair-in': 'Here for repair or replacement', 'take-back': 'Taken back', 'refunded-otherwise': 'Paid back by bank transfer', paper: 'Voucher or credit note noted',
  'back-on-sale': 'Back on sale', resend: 'The link was sent again', done: 'Dealt with',
  // These the site writes by itself.
  refunded: 'Money has gone back to the buyer', 'dispute-lost': 'The dispute is lost, and the bank has taken the money', late: 'The money came late, and goes back', 'money-waits': 'The money came late, and waits until the piece is free',
  second: 'A second payment, which Razorpay returns by itself', replaced: 'The same buyer has paid another order for this piece',
  sold: 'Sold in the boutique', hold: 'Held for a client', 'sold-to-client': 'Sold to the client', 'still-here': 'Free again: nobody was waiting for it', longer: 'Held for 24 hours more', 'end-hold': 'The hold was ended', hide: 'Taken off the site',
}
const MAILS: Record<MailKind, string> = {
  waiting: 'please pay', transfer: 'how to pay by bank transfer', paid: 'the receipt', 'too-late': 'the money came too late', 'money-waits': 'the money came late and waits', 'time-over': 'the time has run out', 'pan-again': 'the PAN once more', hello: 'who looks after the order',
  'work-begun': 'work has begun', sent: 'the piece is on its way', ready: 'ready to collect', 'arrived-ask': 'has it arrived?', delivered: 'delivered', 'new-date': 'a later date', late: 'we have not kept our date', ended: 'the order has ended', cancelled: 'the order is cancelled',
  'stands-again': 'the order stands again', 'return-noted': 'we have noted the return', keeps: 'the piece is not returned', 'repair-in': 'the piece has reached us', 'taken-back': 'we have taken the piece back', refunded: 'the money is on its way back', 'client-hold': 'the piece is held', added: 'an addition',
  'details-changed': 'the details were changed', complaint: 'the complaint has reached us', 'complaint-answer': 'the answer to the complaint',
  'house-order': 'a new order', 'house-refund': 'money to go back', 'house-alarm': 'please look today', 'house-daily': 'what needs something today', 'house-complaint': 'a new complaint', 'house-proof': 'a test',
}
const HOW: Record<string, string> = { phone: 'By telephone', whatsapp: 'By WhatsApp', email: 'By e-mail' }
/** Why late money could not be used, and why a piece comes back. */
const WHY: Record<string, string> = {
  sold: 'The piece had been sold', off: 'The piece was no longer on sale', 'let-go': 'The order had ended',
  mind: 'The buyer has changed their mind', fault: 'It is faulty', different: 'It is not as described', late: 'It came after the promised date', lost: 'It did not arrive',
}
const TOOK: Record<string, string> = { buyer: 'The buyer took it', named: 'The person whom the buyer had named took it', other: 'Somebody else took it' }
/** What a line knows besides its words. Not every line has it, and what is not known here is left out. */
function more(ids: Ids): string[] {
  const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''), say = (label: string, v: unknown) => (text(v) ? `${label} ${text(v)}` : '')
  return [
    (ids.why && WHY[ids.why]) || '', (ids.how && HOW[ids.how]) || '', ids.was ? `Before: ${day(new Date(ids.was))}` : '',
    typeof ids.amount === 'number' ? money(ids.amount) : '', say('Payment', ids.payment), say('Refund', ids.refund), say('Reference of the bank', ids.bankRef),
    say('Declared to the courier: Rs', ids.declared), say('Seal', ids.seal), typeof ids.tookIt === 'string' ? (TOOK[ids.tookIt] ?? '') : '', say('Card seen:', ids.card),
  ].filter(Boolean)
}
export type Told = { what: string; who: string; at: string; text: string | null; more: string[]; /** It has not gone out, or nobody has dealt with it. */ open: boolean }
export function told(e: OrderEvent, { order }: OrderNow, site: Site): Told {
  const ids = (e.ids ?? {}) as Ids, at = moment(new Date(e.at)), closed = e.doneAt ? moment(new Date(e.doneAt)) : null, line = { at, who: /^(buyer|site)$/i.test(e.byWhom ?? '') ? `The ${e.byWhom!.toLowerCase()}` : e.byWhom?.trim() || 'The site', text: e.text?.trim() || null, more: more(ids), open: false }
  switch (e.kind) {
    case 'mail': {
      const what = MAILS[e.what as MailKind] ?? e.what
      return { ...line, who: '', what: `E-mail to ${e.to === 'house' ? 'the house' : 'the buyer'}: ${what}`, text: closed ? (e.problem ? `Not sent: ${e.problem}` : `Sent at ${closed}`) : `${e.tries ? `Not gone out yet, tried ${e.tries} ${e.tries === 1 ? 'time' : 'times'}` : 'On its way'}${e.problem ? `: ${e.problem}` : ''}`, more: [], open: !closed && (e.tries ?? 0) > 0 }
    }
    case 'alarm': return { ...line, what: isAlarm(e.what) ? alarmSays(e.what, e, order, site) : e.what, text: closed ? `Over since ${closed}` : 'Still open', more: [], open: !closed }
    case 'message': return { ...line, who: 'Razorpay', what: `Message from Razorpay: ${e.what}` }
    case 'shown': return { ...line, what: 'The PAN was opened' }
    case 'note': return { ...line, what: e.to === 'buyer' || ids.toBuyer ? 'Note, also for the buyer' : 'Note' }
    default:
      if (e.what === 'end-paid' && line.text === AS_ASKED) return { ...line, what: 'Cancelled, as the buyer asked', text: null }
      return { ...line, what: (e.what === 'deliver' && order.delivery === 'collect' ? 'Collected' : e.what === 'pan-ok' && order.panProof === 'form97' ? 'Form 97 signed' : e.what === 'pan-ok' && order.panProof === 'abroad' ? 'Lives outside India, passport seen' : STEPS[e.what]) ?? e.what }
  }
}
