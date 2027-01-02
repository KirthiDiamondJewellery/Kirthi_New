import type { Role } from '@/access'
import { indiaDate } from '../india'
import { STATES } from '../states'
import type { Actor, AlarmCode, Order, OrderNow, SaidCode, Site } from './contract'
import { endOfNextWorkingDay } from './days'
import { alarmsOf } from './needs'
import { allGone, comesBack, DONE_BY_HAND, isAway, returnUntil, seenOf, stillOwed } from './rules'
import { said } from './said'
import { AS_ASKED, boutique } from './texts'
import { money, shortDay, weekday } from './words'

/** Who is signed in, as the rules want to know it. */
export type Staff = Extract<Actor, { kind: 'staff' }>
export function staffOf(user: unknown): Staff | null {
  const u = user as { id?: number | string; name?: string | null; email?: string; role?: Role } | null | undefined
  return u?.role ? { kind: 'staff', id: Number(u.id), name: u.name?.trim() || u.email || '', role: u.role } : null
}

/**
 * What staff are asked for each step (7.2, 7.3): the words on its button (15.3, 15.4), what they read before they press it,
 * and its boxes. The screens draw this and add nothing, so what a refusal calls a box is what stands above it. The names of the
 * boxes are those of 7.2 and 13.5. A tick is "on" or missing, a day is `YYYY-MM-DD`.
 */
type Choice = [value: string, label: string]
export type Box = { name: string; label: string; hint?: string; value?: string; must?: boolean; /** Shown only beside one answer to another question; `not-lost`: beside every answer but that one. */ when?: 'other' | 'courier' | 'collect' | 'recipient' | 'own' | 'mind' | 'not-lost' } & (
  | { kind: 'text'; keys?: 'numeric' | 'tel' | 'email'; /** What the browser takes, and what it says otherwise. */ like?: [pattern: string, says: string] }
  | { kind: 'long' } | { kind: 'tick' } | { kind: 'day'; from?: string; to?: string } | { kind: 'one'; options: Choice[] } | { kind: 'list'; options: Choice[] })
export type Ask = { step: string; button: string; says: string[]; /** What nobody may overlook. */ mind?: string; boxes: Box[]; /** Sent along unseen. */ send?: Record<string, string>; /** The same, and no answer of its own: what this screen was made from. */ since?: Record<string, string> }

type C = { o: Order; x: OrderNow; site: Site; today: string }
type Draft = Omit<Ask, 'step'>
const day = (iso?: string | null) => (iso ? indiaDate(new Date(iso)) : undefined)
const plus = (date: string, n: number) => new Date(Date.parse(date) + n * 24 * 3600_000).toISOString().slice(0, 10)
const words = (v?: string | null) => v ?? undefined
const id = (v: unknown) => { const n = v && typeof v === 'object' ? (v as { id: number }).id : v; return n ? String(n) : undefined }

const text = (name: string, label: string, more: Partial<Box> = {}) => ({ kind: 'text', name, label, ...more }) as Box
const long = (name: string, label: string, more: Partial<Box> = {}) => ({ kind: 'long', name, label, ...more }) as Box
const tick = (name: string, label: string, more: Partial<Box> = {}) => ({ kind: 'tick', name, label, must: true, ...more }) as Box
const date = (name: string, label: string, more: Partial<Extract<Box, { kind: 'day' }>> = {}): Box => ({ kind: 'day', name, label, ...more })
const one = (name: string, label: string, options: Choice[], more: Partial<Box> = {}) => ({ kind: 'one', name, label, options, must: true, ...more }) as Box

const HOW = one('how', 'How did you reach the buyer?', [['phone', 'By telephone'], ['whatsapp', 'By WhatsApp'], ['email', 'By e-mail']], { hint: 'At the number or address that stands in this order.' })
const CALLED = 'I called the number that stands in this order and spoke to the buyer'
const READ = 'The buyer reads this.'
const reason = (label: string) => long('reason', label, { must: true, hint: READ })
const PROOF = tick('proof', 'The courier’s proof of delivery is stored')
const BANK = text('bankRef', 'Reference of the bank', { must: true })
const PAYMENT = text('payment', 'Payment number (optional)', { hint: 'Only if it was paid through a Razorpay link that was made by hand. It begins with pay_.', like: ['\\s*pay_[A-Za-z0-9]{14,40}\\s*', 'A payment number begins with pay_, followed by at least 14 letters and digits. Please copy the whole of it.'] })
const WHY: Choice[] = [['fault', 'It is faulty'], ['different', 'It is not as described'], ['late', 'It came after the promised date']]
const MIND: Choice = ['mind', 'A change of mind'], LOST: Choice = ['lost', 'It did not arrive']
/** The reason he has given himself, unless that was before the piece went out to him again. */
const saidWhy = (o: Order) => (comesBack(o) ? words(o.returnWhy) : undefined)
/** What an order that ends now still owes. Somebody may have refunded first, in part or all of it. */
const owing = (o: Order) => (o.dispute === 'lost' && !o.refundSeen ? 0 : (o.paidAmount ?? o.amount ?? 0) - (o.refundSeen ?? 0))
const taken = (o: Order) => `${o.refundSeen ? money(o.refundSeen) : 'The money'} has gone back to them${o.dispute === 'lost' ? ' through the dispute' : ''} already.`

/** The bill, the hallmark and the PAN: what has to be right before a piece leaves the house, by courier or over the counter. */
const papers = ({ o, today }: C): Box[] => [
  text('billNumber', 'Number of the bill', { must: true, value: words(o.billNumber) }), date('billDate', 'Date of the bill', { must: true, value: day(o.billDate), to: today }),
  ...(['exempt', 'no-gold'].includes(o.pieceCopy?.hallmark ?? '') ? [] : [text('huid', 'HUID, as it is engraved', { must: true, value: words(o.huid), hint: 'Six letters or digits. For a pair one for each, with a comma between them.', like: ['\\s*[A-Za-z0-9]{6}(\\s*,\\s*[A-Za-z0-9]{6})*\\s*', 'A HUID has six letters or digits, for example AB12CD.'] })]),
  ...(o.needsPan ? [tick('panOnBill', { form97: 'The signed Form 97 lies with our copy of the bill', abroad: 'The number of the passport stands on the bill' }[o.panProof as string] ?? 'The PAN stands on the bill')] : []),
]
/** ₹1,85,000 as somebody types it: with or without commas, blanks and the sign. */
const typedAs = (paise: number) => `\\s*(₹|Rs\\.?)?\\s*${money(paise).replace(/^₹/, '').replace(/(\.\d+)$/, '').split('').map((c) => (c === ',' ? ',?' : c)).join('')}${paise % 100 ? `\\.${String(paise % 100).padStart(2, '0')}` : '(\\.00)?'}\\s*`

/** Everything that may be wrong in an order, as it stands there now. Whoever corrects one line leaves the others. */
const details = ({ o, site }: C): Box[] => [
  text('name', 'Name of the buyer', { must: true, value: words(o.buyerName) }), text('email', 'E-mail', { must: true, keys: 'email', value: words(o.buyerEmail) }), text('phone', 'Phone', { must: true, keys: 'tel', value: words(o.buyerPhone) }),
  text('reach', 'When to reach the buyer (optional)', { value: words(o.reach) }),
  one('delivery', 'How it is received', [['courier', 'By insured courier'], ['collect', 'Collected at a boutique']], { value: words(o.delivery) }),
  one('boutique', 'Collected at', site.boutiques.map((b) => [String(b.id), b.name]), { must: false, when: 'collect', value: id(o.collectAt) }),
  text('otherCollects', 'Somebody else may collect it: name (optional)', { when: 'collect', value: words(o.otherCollects) }),
  text('addressLine', 'House or flat, and street', { when: 'courier', value: words(o.addressLine) }), text('locality', 'Area or locality', { when: 'courier', value: words(o.locality) }), text('landmark', 'Landmark (optional)', { when: 'courier', value: words(o.landmark) }),
  text('pin', 'PIN code', { when: 'courier', keys: 'numeric', value: words(o.pin) }), text('town', 'Town or city', { when: 'courier', value: words(o.town) }),
  { kind: 'list', name: 'state', label: 'State or union territory', hint: 'Of the address for the courier. If the buyer collects the piece: where they live.', must: true, options: STATES.map((s) => [s.code, s.name]), value: words(o.stateCode) },
  one('who', 'Who receives it?', [['self', 'The buyer'], ['other', 'Somebody else']], { when: 'courier', must: false, value: o.recipientName?.trim() ? 'other' : 'self' }),
  text('recipientName', 'Name of the person who receives it', { when: 'recipient', value: words(o.recipientName) }), text('recipientPhone', 'Mobile number in India of that person', { when: 'recipient', keys: 'tel', value: words(o.recipientPhone) }),
  long('ownAddress', 'The buyer’s own address, for the papers', { when: 'own', value: words(o.ownAddress) }),
  long('wishes', o.madeToOrder ? 'Size and wishes' : 'What the courier should know (optional)', { must: Boolean(o.madeToOrder), value: words(o.wishes) }),
]

/** When “Done” is meant. */
const DEALT: Partial<Record<AlarmCode, string>> = { wish: 'the buyer has an answer', return: 'the way back is agreed with the buyer', 'cancel-wish': 'the buyer has an answer' }
/** The steps of an order, in the order in which they come. A step with several answers has a button for each. */
const ON_ORDER: Record<string, (c: C) => Draft | Draft[]> = {
  take: ({ o, site }) => {
    const ready = !o.madeToOrder && o.state === 'paid', now = typeof o.handler === 'object' ? o.handler?.name : null
    return { button: ready ? 'The piece is with me, I take this order' : 'I take this order', says: [now ? `${now} looks after this order. Whoever presses this looks after it from now on.` : 'The buyer gets an e-mail with your name.'],
      boxes: [one('boutique', ready ? 'Where is the piece now?' : 'Which boutique looks after it?', site.boutiques.map((b) => [String(b.id), b.name]), { value: id(o.handlerAt) ?? id(o.pieceCopy?.liesAt) ?? id(o.collectAt) })] }
  },
  'show-pan': () => ({ button: 'Show the PAN', says: ['A small page opens with the PAN, the name on the card and the date of birth. It is written down that you opened it.'], boxes: [] }),
  'pan-ok': () => [
    { button: 'PAN checked', says: ['Press this when the page of the Income Tax Department has confirmed the PAN, the name and the date of birth. The date of birth is then deleted here.'], boxes: [], send: { proof: 'pan' } },
    { button: 'Form 97 signed', says: ['For a buyer who has no PAN. The signed form stays with our copy of the bill. A PAN that was typed here is deleted.'], boxes: [], send: { proof: 'form97' } },
    { button: 'Lives outside India, passport seen', says: ['For a buyer who lives abroad and has no PAN. A PAN that was typed here is deleted.'], boxes: [], send: { proof: 'abroad' } },
  ],
  'pan-ask': ({ o }) => ({ button: 'Ask for the PAN again', says: [`The buyer gets an e-mail with a link, and types the PAN on the page of the order.${o.panSealed ? ' The PAN that stands here now is deleted.' : ''}`], boxes: [tick('called', 'I have called the buyer')] }),
  begin: () => ({ button: 'Work begins now', says: ['The buyer gets an e-mail with what you write here. When it has left, they can no longer cancel for a change of mind.'], boxes: [long('agreed', 'What we make, as agreed with the buyer', { must: true, hint: 'Size, metal and wishes. It also stands on the page of the order.' }), HOW] }),
  told: () => ({ button: 'I have told the buyer', says: ['Tell the buyer what we make, and that they can no longer cancel for a change of mind.'], boxes: [HOW] }),
  pack: () => ({ button: 'I am packing this', says: ['Film the packing without a break: the piece, its HUID, the certificate, the bill, the seal and its number.', 'From now on the buyer can only ask to cancel.'], boxes: [] }),
  send: (c) => {
    const { o, site } = c, total = o.amount ?? 0
    return { button: 'The courier has the parcel', mind: 'A piece leaves the house only when this order says Paid. Never on a screenshot, a slip, a text message or a call.', says: ['Agree the day with the buyer, and who receives the parcel. The buyer gets an e-mail with the number of the parcel.'], boxes: [
      ...papers(c), HOW, text('courier', 'Courier', { must: true, value: words(o.courier) ?? words(site.s.courierName) }), text('tracking', 'Number of the parcel', { must: true }),
      text('declared', 'Value declared to the courier, in rupees', { must: true, keys: 'numeric', hint: `The full amount: ${money(total)}.`, like: [typedAs(total), `Declare the full amount to the courier: ${money(total)}. Then write it here.`] }),
      text('seal', 'Number of the seal', { must: true }), tick('film', 'The film of the packing is stored')] }
  },
  ready: (c) => ({ button: 'It is ready to collect', says: [`The buyer gets an e-mail that the piece is ready${boutique(c.site, c.o.collectAt) ? ` at ${boutique(c.site, c.o.collectAt)!.name}` : ''}.`], boxes: papers(c) }),
  deliver: ({ o, today }) => {
    if (o.delivery !== 'collect') return { button: 'Delivered', says: ['Ask the courier for the proof of delivery, and keep it with our copy of the bill.'], boxes: [date('day', 'Delivered on', { must: true, from: day(o.sentAt), to: today }), PROOF] }
    const other = o.otherCollects?.trim(), paidToday = [o.paidAt, o.knownAt].some((t) => t && day(t) === today)
    return { button: 'Collected', says: ['Ask for a photo identity card. Never write its number down.'], boxes: [
      one('tookIt', 'Who takes the piece?', [['buyer', `The buyer${o.buyerName?.trim() ? `, ${o.buyerName.trim()}` : ''}`], ...(other ? [['named', `${other}, as the buyer has said`] as Choice] : []), ['other', 'Somebody else']]),
      text('name', 'Name of that person', { when: 'other' }), tick('called', CALLED, { when: 'other', must: false }),
      { kind: 'list', name: 'card', label: 'Which card did you see?', must: true, options: ['Aadhaar card', 'Driving licence', 'Passport', 'PAN card', 'Voter identity card', 'Another card with a photograph'].map((c) => [c, c]) },
      ...(paidToday ? [tick('shown', 'The buyer has shown this payment in their own app or on their card')] : []), tick('signed', 'Signed for it on our copy of the bill')] }
  },
  proof: ({ o, today }) => ({ button: 'The courier’s proof is stored', says: [`The buyer says that it arrived${o.deliveredAt ? ` on ${shortDay(new Date(o.deliveredAt))}` : ''}. Ask the courier for the proof of delivery.`], boxes: [date('day', 'Delivered on (optional)', { hint: 'Only if the courier names another day.', from: day(o.sentAt), to: today }), PROOF] }),
  'came-back': () => ({ button: 'The parcel has come back', says: ['Press this when the parcel is in the house again. Then correct the address if it was wrong, and send it once more.', 'If the buyer no longer wants the piece, press “Take the piece back” instead.'], boxes: [] }),
  'new-date': ({ o, today }) => ({ button: 'A later date', says: ['Call the buyer first. Then they get an e-mail with the new date. Their right to cancel because of the first date stays.'], boxes: [date('date', 'The new date', { must: true, from: plus([today, day(o.promisedBy) ?? today].sort().at(-1)!, 1) }), reason('Why it is later')] }),
  correct: (c) => ({ button: 'Correct the details', says: ['Change what is wrong, and leave the rest as it is. The buyer gets an e-mail at the address that stands here now.'], boxes: [...details(c), HOW, tick('called', CALLED, { must: false, hint: 'Needed for another address, another person, another telephone number or another e-mail address.' })] }),
  'return-wanted': ({ o, today }) => {
    // What he has not seen yet cannot be faulty, and nobody can repair it.
    const under = o.state === 'sent', unseen = under && !o.deliveredAt, mind = o.madeToOrder ? [] : [MIND]
    return { button: 'The buyer wants to return it', says: [`For a buyer who has called or written. ${under ? 'The parcel is still on its way, so the e-mail asks them to refuse it.' : 'They get an e-mail that says what happens now.'}`], ...(unseen ? { send: { wish: 'money' } } : {}), boxes: [
      one('why', 'Why?', unseen ? [...mind, ['late', 'It is late']] : [...mind, ...WHY], { value: saidWhy(o) }), ...(unseen ? [] : [one('wish', 'What would they like instead?', [['repair', 'A repair'], ['replace', 'Another one'], ['money', 'The money back']], { value: comesBack(o) ? words(o.returnWish) : undefined })]),
      long('text', 'What the buyer says (optional)'), date('day', 'The buyer told us on', { must: true, to: today, value: comesBack(o) ? day(o.returnAskedAt) : undefined }), { ...HOW, label: 'How did they tell us?', hint: undefined }] }
  },
  keeps: ({ o }) => ({ button: 'The buyer keeps it after all', says: [`The order then stands as if nobody had asked to return it, and nothing goes back. The buyer gets an e-mail${o.state === 'sent' && !o.deliveredAt ? ' that asks them to accept the parcel' : ''}.`], boxes: [HOW] }),
  'repair-in': () => ({ button: 'It is here for repair or replacement', says: ['Press this when the piece is in the house. The buyer gets an e-mail. When it is finished, send it or put it aside as before.', 'If they get another piece from the site instead, press “Sold in the boutique” on that one. Otherwise somebody else can still buy it.'], boxes: [] }),
  'take-back': ({ o, site }) => {
    const until = returnUntil(o), over = until && until < site.now && !(o.returnWhy === 'mind' && o.returnAskedAt && new Date(o.returnAskedAt) <= until), under = o.state === 'sent' && o.delivery === 'courier', back = owing(o) <= 0 ? `The buyer then gets an e-mail. ${taken(o)}` : o.dispute === 'open' ? 'The buyer then gets an e-mail. Their bank questions this payment, so refund nothing before it has decided.' : `The buyer then gets ${o.refundSeen ? 'the rest, ' : ''}${money(owing(o))}${o.refundSeen ? ',' : ''} back, and an e-mail about it.`
    const note: Partial<Box> = { hint: 'For the house only. No names, no numbers of cards or papers.' }
    return [
      { button: 'Take the piece back', says: [back], boxes: [
        one('why', 'Why?', [...(o.madeToOrder ? [] : [MIND]), ...WHY, ...(under || o.delivery === 'collect' ? [] : [LOST])], { value: saidWhy(o) }),
        ...(over ? [tick('agree', `The 7 days ended on ${shortDay(until)}. The house agrees all the same.`, { when: 'mind', must: false })] : []),
        long('note', 'What is wrong with it? (optional)', note), tick('here', 'The piece lies in front of me', { when: 'not-lost', must: false })] },
      // A parcel on its way that never came: nobody looks for this beneath “take back”.
      ...(under ? [{ button: LOST[1], says: [`Press this when the courier has given the parcel up. ${back}`], boxes: [long('note', 'What the courier says (optional)', note), tick('gone', 'The courier has given the parcel up')], send: { why: LOST[0] } }] : []),
    ]
  },
  // Money, and orders that end
  'more-time': () => ({ button: '30 minutes more', says: ['The buyer can pay for longer, and the piece stays held.'], boxes: [] }),
  'by-transfer': ({ o, site }) => ({ button: 'Let the buyer pay by bank transfer', says: [`The page of the order then shows our account, and nothing can be paid through Razorpay any more. ${o.madeToOrder ? 'The order' : 'The piece'} waits for the money until the end of ${weekday(endOfNextWorkingDay(site.now, site.boutiques))}.`], boxes: [] }),
  'paid-by-transfer': ({ o }) => ({ button: 'The money has arrived', mind: 'Look into the account yourself. A screenshot, a slip or a text message is not enough.', says: ['The buyer gets the receipt, and the order counts as paid.'], boxes: [BANK, tick('seen', `I have seen ${money(o.amount ?? 0)} in the account`)] }),
  end: ({ o }) => (o.attempt === 'wrong'
    ? { button: 'End it and refund', says: [`The order ends, and ${money(o.paidAmount ?? 0)} has to go back. This screen then says how.`], boxes: [reason('Why it ends')] }
    : { button: 'End this order', says: [`The buyer can then no longer pay${o.madeToOrder ? '' : ', and the piece is free again'}. The site asks Razorpay first whether a payment is under way.`], boxes: [reason('Why it ends')] }),
  // While the bank questions a payment, a refund by the house would come on top of what the bank takes.
  'end-paid': ({ o }) => {
    const none = owing(o) <= 0, asks = !none && o.dispute === 'open' ? 'The buyer’s bank questions this payment. Cancel only if Razorpay itself asks for the refund. Otherwise the house may pay twice.' : undefined
    const gets = none ? `. ${taken(o)}` : `, and ${o.refundSeen ? `the rest, ${money(owing(o))},` : 'the full amount'} back.`
    return [
      { button: 'Cancel this order', mind: asks ?? (none ? undefined : 'Do not cancel because gold has become dearer.'), says: [`Call the buyer first. Then they get an e-mail${gets}`], boxes: [reason('Why the house cancels'), HOW] },
      { button: 'Cancel it, as the buyer asked', mind: asks, says: [`Only when the buyer really wants it. Call them first. Then they get an e-mail that says so${gets}`], boxes: [HOW], send: { reason: AS_ASKED } },
    ]
  },
  here: ({ o }) => ({ button: 'The piece lies in front of me', says: [`Press this only when you hold the piece in your hand. ${stillOwed(o) ? 'After that its money is refunded, and a refund cannot be taken back.' : ''}`.trim()], boxes: [] }),
  'stands-again': () => ({ button: 'The buyer wants it after all', says: ['The order then stands as before, and nothing goes back. The buyer gets an e-mail.'], boxes: [HOW] }),
  'part-ok': ({ o }) => (allGone(o) ? { button: 'This is settled', says: ['Press this when it is settled with the buyer what becomes of the piece. The line then goes.'], boxes: [] } : { button: 'It was only a part', says: [`${money((o.refundSeen ?? 0) - (o.refundOk ?? 0))} has gone back to the buyer. Press this if the house agreed to give back only this part. The order then goes on.`], boxes: [] }),
  'refunded-otherwise': ({ o }) => ({ button: 'Paid back another way', mind: 'Only to the account the money came from. Never to another one because a caller asks for it.', says: [`Press this when ${money(o.refundDue ?? 0)} has left the account of the house. The buyer gets an e-mail that the money is on its way.`], boxes: [BANK] }),
  paper: ({ o }) => ({ button: 'Save the number', says: [o.billNumber ? `The credit note names the bill ${o.billNumber}.` : `The refund voucher names the receipt voucher ${o.number ?? o.reference}.`], boxes: [text('refundPaper', `Number of the ${o.billNumber ? 'credit note' : 'refund voucher'}`, { must: true, value: words(o.refundPaper) })] }),
  'back-on-sale': ({ o }) => ({ button: 'Back on sale', says: ['Press this when the piece is in the showcase again. Then anybody can buy it.'], boxes: o.returnWhy === 'lost' ? [tick('found', 'The parcel has been found')] : [] }),
  look: () => ({ button: 'Ask Razorpay now', says: [], boxes: [] }),
  resend: ({ o }) => ({ button: 'Send the link again', says: [`${o.state === 'held' ? 'The client gets the e-mail with the link' : 'The buyer gets the e-mail with the link to the order'} once more, at ${o.buyerEmail}.`], boxes: [] }),
  note: ({ o }) => ({ button: 'Add a note', says: [], boxes: [long('text', 'Note', { must: true, hint: 'No names, no numbers of cards or papers.' }), ...(o.buyerEmail && o.state !== 'held' && o.state !== 'sold' ? [tick('toBuyer', 'It belongs to the order: the buyer gets it by e-mail and reads it on the page of the order', { must: false })] : [])] }),
  // Every line that a person may close has a button of its own.
  done: ({ o, x }) => alarmsOf(x.events).filter(({ code }) => DONE_BY_HAND.includes(code)).map(({ code, e }) => ({ button: 'Done', says: [`Press this when ${code === 'return' && !isAway(o) ? 'the buyer wants the piece after all' : (DEALT[code] ?? 'it has been dealt with')}. The line then goes.`], boxes: [], send: { alarm: String(e.id) } })),
}
/** Whoever presses one of these goes by the name and the address on the screen: on a parcel, or in boxes that are filled already. */
const BY_DETAILS = ['correct', 'send', 'ready']
/** The steps that staff can find on the screen of an order, in the order in which they come there. */
export const ORDER_STEPS = Object.keys(ON_ORDER)
export function askOrder(step: string, x: OrderNow, site: Site): Ask[] {
  const made = ON_ORDER[step]?.({ o: x.order, x, site, today: indiaDate(site.now) })
  return made ? [made].flat().map((ask) => ({ step, ...ask, ...(BY_DETAILS.includes(step) ? { since: { stood: seenOf(x.order) } } : {}) })) : []
}
/** The button that closes this one line, if a person may. */
export const askDone = (x: OrderNow, site: Site, alarm: number) => askOrder('done', x, site).filter((a) => a.send?.alarm === String(alarm))

/** The steps on a piece. `price` decides whether the PAN is asked about, `staff` who may answer that. */
type P = { holder: Order | null; site: Site; needsPan: boolean; staff: boolean }
const ON_PIECE: Record<string, (p: P) => Draft> = {
  sold: () => ({ button: 'Sold in the boutique', mind: 'Press this first, then take the money.', says: ['Nobody can buy it online any more.'], boxes: [long('note', 'Note (optional)', { hint: 'If it was paid by bank transfer: the bank’s reference, and who saw the money in the account.' }), PAYMENT] }),
  hold: ({ site, needsPan, staff }) => ({ button: 'Hold for a client', says: [`For ${site.s.clientHours} hours nobody but this client can buy it. They get a link and can order it themselves.`], boxes: [
    text('name', 'Name of the client', { must: true }), text('phone', 'Phone', { must: true, keys: 'tel' }), text('email', 'E-mail (optional)', { keys: 'email', hint: 'With an e-mail address the client gets the link at once.' }),
    ...(needsPan && staff ? [one('proof', 'At this price the law asks for a PAN', [['', 'The client gives the PAN in the form'], ['form97', 'Form 97 is signed'], ['abroad', 'Lives outside India, passport seen']], { value: '', must: false })] : [])] }),
  'still-here': () => ({ button: 'It is here, and nobody is waiting for it', says: ['The hold ends, and anybody can buy the piece again.'], boxes: [] }),
  'sold-to-client': () => ({ button: 'Sold to this client', mind: 'Press this first, then take the money.', says: ['The hold ends, and nobody can buy the piece online any more.'], boxes: [PAYMENT] }),
  longer: () => ({ button: '24 hours more', says: ['The piece stays held for this client.'], boxes: [] }),
  'end-hold': () => ({ button: 'End the hold', says: ['Tell the client first. Then anybody can buy the piece again.'], boxes: [] }),
  'back-on-sale': ({ holder }) => ({ button: 'Back on sale', says: ['Press this when the piece is in the showcase again. Then anybody can buy it.'], boxes: holder?.returnWhy === 'lost' ? [tick('found', 'The parcel has been found')] : [] }),
  hide: () => ({ button: 'Take it off the site', says: ['Its page becomes a draft, and visitors no longer see it. Nothing is sold by this.'], boxes: [] }),
}
export const PIECE_STEPS = Object.keys(ON_PIECE)
/** Each says whose hold or sale it was about, or it would end the one that has come since. */
export const askPiece = (step: string, p: P): Ask[] => (ON_PIECE[step] ? [{ step, ...ON_PIECE[step](p), ...(p.holder ? { since: { holder: String(p.holder.id) } } : {}) }] : [])

/** The names of boxes, as the answer of a step has them, in the words that stand above those boxes, many of which end with a mark of their own. What is no box of this step is left out. */
export const labelled = (asks: Ask[], names: string) => [...new Set(names.split(',').flatMap((name) => asks.flatMap((a) => a.boxes).find((b) => b.name === name.trim())?.label.replace(/ \(optional\)$/, '') ?? []))].map((label) => `“${label}”`).join(', ')
/** What an address may bring along besides the code: which step it was, which boxes were empty, whether the State has changed. */
export type More = { step?: string; fields?: string; state?: string }
/** What staff read after a step on an order: the same beside its button and on the page that comes anew. */
export function saidOf(code: SaidCode, x: OrderNow, site: Site, more: More = {}): string {
  const ended = x.events.find((e) => e.kind === 'step' && ['cancel', 'end-paid'].includes(e.what))
  // Only the first who takes an order is introduced to the buyer.
  const taken = x.events.filter((e) => e.kind === 'step' && e.what === 'take').length
  return said(code, 'staff', x.order, { ...(more.fields ? { fields: labelled(askOrder(more.step ?? '', x, site), more.fields) } : {}), ...(more.state ? { state: more.state } : {}), ...(ended?.what === 'end-paid' ? { by: 'house' } : {}), ...(taken > 1 ? { again: '1' } : {}) })
}
