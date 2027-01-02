import { indiaDate } from '../india'
import { officerOf } from '../selling'
import { HOME_STATE, stateName } from '../states'
import { addressLine, oneLine, street } from '../text'
import type { AlarmCode, Complaint, Ids, MailContext, MailKind, Order, Site, TextName } from './contract'
import { addWorkingDays, callDay, openWhen } from './days'
import { alarmSays, alarmsOf, isAlarm, isPressing, needs } from './needs'
import { allGone, can, comesBack, isLate, keepUnpaidDays, LABEL, pieceIsBack, returnUntil, stillOwed } from './rules'
import { AS_ASKED, boutique, legalName, pieceName, text, toCall } from './texts'
import { day, hour, money, near, shortDay, weekday } from './words'

const DAY = 24 * 3600_000
const at = (iso?: string | null) => (iso ? new Date(iso) : null)
const some = (parts: (string | false | null | undefined)[], between: string) => parts.filter(Boolean).join(between)
/** What staff have typed, as sentences: on one line, from a capital to a full stop. */
const asSentence = (typed?: string | null) => { const t = oneLine(typed).replace(/^./u, (c) => c.toUpperCase()); return !t || /[.?!…]["”’)]?$/.test(t) ? t : `${t}.` }

// ---- What stands on the papers: in the mail, beside the bill, and in the house's own file ----
/** What the buyer has ordered, in the words of the page: metal, weight, stones and certificate. Only the weight that was typed as the net one is called so. */
export function described({ pieceCopy: c }: Order): string {
  if (!c) return ''
  const metal = some([c.metal ?? (c.purity && 'Gold'), c.purity, c.netWeight ? `${c.netWeight} g net` : c.goldWeight ? `${c.goldWeight} g` : null], ', ')
  return some([metal, ...c.stones, c.certificate && `Certificate ${c.certificate}`].map((part) => asSentence(part || '')), ' ')
}
/** Kerala: half and half to the State and the country. Everywhere else in one. Only the State of the order counts. */
export function taxOf({ priceCopy: p, stateCode }: Order): { label: string; paise: number }[] {
  if (!p) return []
  const half = Math.floor(p.gst / 2), rate = (n: number) => `${Number(n.toFixed(3))}%`
  return stateCode === HOME_STATE ? [{ label: `CGST ${rate(p.gstPercent / 2)}`, paise: p.gst - half }, { label: `SGST ${rate(p.gstPercent / 2)}`, paise: half }] : [{ label: `IGST ${rate(p.gstPercent)}`, paise: p.gst }]
}
/** The parts of the price as the buyer saw them, each with what it was worked out from. A fixed price has no parts. */
export const partsOf = ({ priceCopy: p }: Order) => (!p || p.fixed ? [] : p.lines.map(({ label, paise }, i) => ({ label, paise, from: i === 0 && p.gold ? `${money(p.gold.perGram)} per gram, rate of ${day(new Date(p.gold.rateDate))}` : null })))
/** "Kerala (32)": the State that decides the tax. */
export const placeOfSupply = (o: Order) => (o.stateCode ? `${stateName(o.stateCode)} (${o.stateCode})` : '')
/** Where the courier brings it, without the State. */
export const goesTo = (o: Order) => some([o.addressLine, o.locality, some([o.town, o.pin], ' ')].map(oneLine), ', ')
/** The buyer's own address: his own one, when somebody else receives the piece or when he collects it. */
export const ownAddress = (o: Order) => oneLine(o.ownAddress) || some([goesTo(o), stateName(o.stateCode)], ', ')
const METHOD: Record<string, string> = { card: 'card', netbanking: 'net banking', upi: 'UPI', wallet: 'wallet', emi: 'card in instalments' }
export function paidBy(o: Order): string {
  const known = new Date(o.knownAt ?? o.paidAt ?? 0), paid = new Date(o.paidAt ?? known), reference = /^bank:(.*)$/.exec(o.paymentId ?? '')?.[1]
  if (o.byTransfer || reference) return `Paid by bank transfer, seen on ${day(known)}${reference ? `, reference ${reference}` : ''}`
  return `Paid${o.paymentMethod ? ` by ${METHOD[o.paymentMethod] ?? o.paymentMethod}` : ''} through Razorpay on ${day(paid)} at ${hour(paid)}${o.paymentId ? `, payment number ${o.paymentId}` : ''}`
}
/**
 * The receipt voucher the law asks for when money comes before the piece. Its date is the day on which we learned of the
 * payment. The PAN stands on it only where it is printed for the house's own file: no mail ever has it.
 */
export function voucher(o: Order, site: Site, pan?: string): string {
  const { s } = site, there = boutique(site, o.collectAt), customers = some([s.mobile, s.customerEmail || site.house.email], ', '), line = (label: string, paise: number, more?: string | null) => `${label}: ${money(paise)}${more ? ` (${more})` : ''}`
  return some([
    'RECEIPT VOUCHER',
    `Number: ${o.number} (until you paid: ${o.reference})`,
    `Date: ${day(new Date(o.knownAt ?? o.paidAt ?? site.now))}`,
    `From: ${some([legalName(s), s.headOffice && street(s.headOffice), s.gstin && `GSTIN ${s.gstin}`], ', ')}`,
    `To: ${some([oneLine(o.buyerName), ownAddress(o)], ', ')}`,
    pan && `PAN: ${pan}`,
    o.delivery === 'courier' ? `Delivered to: ${some([oneLine(o.recipientName) || oneLine(o.buyerName), goesTo(o), placeOfSupply(o)], ', ')}` : there && `Collected at: ${there.name}, ${addressLine(there)}`,
    `For: ${some([pieceName(o), o.pieceCopy?.reference && `ref. ${o.pieceCopy.reference}`], ', ')}. Quantity: 1`,
    described(o),
    ...partsOf(o).map((p) => line(p.label, p.paise, p.from)),
    o.priceCopy && line('Value before GST', o.priceCopy.taxable),
    taxOf(o).map((t) => line(t.label, t.paise)).join(' and '),
    o.delivery === 'courier' && 'Insured delivery: included',
    line('Received', o.paidAmount ?? o.amount ?? 0),
    o.stateCode && `Place of supply: ${placeOfSupply(o)}`,
    'Reverse charge: no',
    paidBy(o),
    `Issued electronically by ${legalName(s)}.${customers && ` Customers: ${customers}`}`,
  ], '\n')
}

// ---- The words of the mails (14.2) ----
type Draft = [subject: string, ...paragraphs: (string | false | null | undefined)[]] | false
type X = { o: Order; site: Site; e: MailContext['event']; ids: Ids; piece: string; number: string; link: string; says: (name: TextName, x?: Record<string, string>) => string }
const HOW = { phone: ' by telephone', whatsapp: ' on WhatsApp', email: ' by e-mail' }
const how = (ids: Ids) => (ids.how ? HOW[ids.how] : '')
const sent = (o: Order) => (o.byTransfer ? 'we have sent it' : 'Razorpay has sent it')
const refOf = (o: Order) => some([pieceName(o), o.pieceCopy?.reference && `ref. ${o.pieceCopy.reference}`], ', ')
const forYou = (o: Order) => `${o.madeToOrder ? 'You have ordered this piece, which we make for you' : 'We hold this piece for you'}: ${refOf(o)}.`
const price = (o: Order) => `Price: ${money(o.amount ?? 0)}, including GST${o.delivery === 'courier' ? ' and insured delivery' : ''}.`
const yours = (link: string) => `Your order: ${link}`
const ALONE = 'The link opens your order without a password. Please do not pass it on.'
/** Who has ended the order, or brought it back: 14.1 keeps it in the line of the mail. */
const byBuyer = ({ e }: X) => /^(the )?buyer$/i.test(e.byWhom ?? '')
/** "today", "tomorrow", "on Monday, 28 December". */
const dayFrom = (d: Date, now: Date) => { const n = Math.round((Date.parse(indiaDate(d)) - Date.parse(indiaDate(now))) / DAY); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `on ${weekday(d)}` }
/** The way out that the order page offers him just now. */
const wayOut = ({ o, site }: X) => ['cancel', 'cancel-wish'].find((step) => can({ order: o, events: [], lock: null, next: null }, step, { kind: 'buyer' }, site) === true)
/** All of his money has left already: somebody has refunded first, and ended the order afterwards. What a bank has taken is told in other words. */
const left = (o: Order): Record<string, string> => (o.dispute !== 'lost' && (o.refundSeen ?? 0) >= (o.refundDue ?? Infinity) ? { left: 'all' } : {})
/** Not once he has had the mail about his money. */
const weWrite = (o: Order) => (o.dispute === 'lost' || (o.refunded ?? 0) >= (o.refundDue ?? Infinity) ? '' : ` We will write to you when ${o.dispute === 'open' && !left(o).left ? 'the money is on its way' : sent(o)}.`)

/** False means that it is no longer true. After an open bracket stands the subject. */
const TO_BUYER = {
  waiting: ({ o, site, link }) => {
    const by = new Date(o.payBy ?? 0)
    return o.state === 'awaiting' && !o.byTransfer && by > site.now && (!o.attempt || o.attempt === 'failed') && [`Your order, reference ${o.reference}: please pay by ${hour(by)} India time, ${shortDay(by)}`,
      `${forYou(o)}\n${price(o)}`,
      `Please pay by ${hour(by)} India time on ${shortDay(by)}. Here you see your order and can pay, change your details, or ask for more time:\n${link}`,
      `Nothing has been charged yet. If the time runs out, ${o.madeToOrder ? 'the order ends' : 'the piece becomes free again'} and you owe nothing.`,
      `${ALONE} If you did not order this, you need not do anything: nothing is charged, and we delete the details after ${keepUnpaidDays(site.s, site.now)} days.`]
  },
  transfer: ({ o, site, link }) => {
    const by = new Date(o.payBy ?? 0)
    return o.state === 'awaiting' && Boolean(o.byTransfer) && by > site.now && [`Your order, reference ${o.reference}: bank transfer by the end of ${weekday(by)}`,
      `${forYou(o)} ${price(o)}`,
      `The account and the words to write as the purpose stand on the page of your order:\n${link}`,
      'We never send account details in an e-mail and never change them by telephone. If somebody does, it is not us: please call us.',
      ALONE]
  },
  // Whatever has become of the order since: the voucher is the proof that the money has arrived.
  paid: ({ o, site, link, says }) => {
    const now = { making: true, cancelled: true, returned: true }[o.state as string] ? `${LABEL[o.state](o).buyer}.` : o.madeToOrder && o.state === 'paid' ? 'We call you about the size, then we begin.' : 'The piece is yours.'
    return Boolean(o.number) && [`Order ${o.number}: we have received your payment`,
      some([o.paidLate && o.state === 'paid' && `${says('accepted')} If you no longer want it, open your order and cancel it, and everything goes back.`, `We have received ${money(o.paidAmount ?? o.amount ?? 0)}. ${now}`], '\n'),
      `${yours(link)}\n${ALONE.replace('your order', 'it')}`,
      // The time had run out, and with it the PAN was deleted. The page of the order asks for it again.
      Boolean(o.panWanted) && o.state === 'paid' && 'We deleted your PAN when the time ran out, and your order stands after all. Please open your order and type it once more, or call us.',
      voucher(o, site),
      ['paid', 'making', 'sent'].includes(o.state) && `The bill comes with the piece.${o.needsPan && o.panSealed ? ' By law your PAN is printed on it. We have it; it is never written in an e-mail.' : ''}`,
      o.state === 'paid' && `WHAT HAPPENS NEXT\n${says('next')}${o.delivery === 'courier' ? '\nFor another address, please call us.' : ''}`,
      o.terms?.text && `THE TERMS YOU AGREED TO\n${o.terms.text.trim()}`]
  },
  'too-late': ({ o, ids, piece, link, says }) => Boolean(o.refundDue) && !o.number && !o.refunded && ['Your payment reached us after the time and goes back to you',
    `It is about ${piece}. ${says('too late', { why: String(ids.why ?? '') })}`, `We will write to you when ${o.byTransfer ? 'we have' : 'Razorpay has'} sent the money.`, yours(link)],
  'money-waits': ({ o, site, piece, says }) => Boolean(o.paymentId) && !o.number && o.refundDue == null && [`Your payment reached us late: we write to you again${o.nextAskAt ? ` ${dayFrom(new Date(o.nextAskAt), site.now)}` : ''}`,
    `It is about ${piece}. ${says('waits')}`],
  'time-over': ({ o, piece, link, says }) => o.state === 'expired' && !o.paymentId && o.attempt !== 'wrong' && [`The time for your order ${o.reference} has run out`,
    `The payment for ${piece} did not go through, and the time to pay has run out. ${o.madeToOrder ? '' : 'The piece is free again. '}${says('run out')}`,
    `If the money does not reach us: ${says('bank')}`, `If you would still like the piece, you can begin again here, or call us:\n${link}`],
  'work-begun': ({ o, number, link, says }) => o.state === 'making' && [`Order ${number}: work on your piece has begun`, `We have begun your piece. ${says('begun')}`, yours(link)],
  sent: ({ o, number, link, says }) => {
    const other = oneLine(o.recipientName), again = Boolean(o.deliveredAt)
    return o.state === 'sent' && o.delivery === 'courier' && [`Order ${number}: your piece is on its way`,
      `Your piece left us on ${day(new Date(o.sentAt!))}${o.courier ? ` with ${o.courier}` : ''}${o.tracking ? `, parcel number ${o.tracking}` : ''}. ${other ? `${other} signs` : 'You sign'} for it.${o.tracking ? ' Please keep the parcel number to yourself.' : ''}${other ? '' : ` ${says('parcel')}`}`,
      some([!again && `The bill is inside${other ? ', in a closed envelope with your name on it' : ''}.${o.needsPan && o.panProof === 'pan' ? ' By law your PAN is printed on it. If you would like a copy with the PAN covered, tell us.' : ''}`,
        `Until the piece is in ${other ? `${other}’s` : 'your'} hands it travels at our risk.`, !again && !o.madeToOrder && 'You can still return it within 7 days after it has arrived.'], ' '),
      // What to do at the door is for whoever stands there.
      other && `A text you can pass on to ${other}: “A parcel for you comes${o.courier ? ` with ${o.courier}` : ''} in the next days. ${says('parcel')}”`,
      `When it has arrived, please press “It has arrived” in your order:\n${link}`]
  },
  ready: ({ o, site, number }) => {
    const there = boutique(site, o.collectAt), other = oneLine(o.otherCollects)
    return o.state === 'sent' && o.delivery === 'collect' && Boolean(there) && [`Order ${number}: your piece is ready to collect`,
      some([`Your piece is ready for you at ${there!.name}, ${addressLine(there!)}.`, openWhen([there!]), `Please bring a photo identity card and the number ${number}.`, other ? `${other} may also collect it, with a photo identity card.` : 'If somebody else collects it, please call us first.'], ' ')]
  },
  'arrived-ask': ({ o, number, link }) => o.state === 'sent' && o.delivery === 'courier' && [`Order ${number}: has your piece arrived?`,
    `We sent your piece on ${day(new Date(o.sentAt!))} and have not heard that it arrived. If you have it, please press “It has arrived” in your order:\n${link}`, 'If you do not, please call us today.'],
  delivered: ({ o, site, number, link, says }) => {
    const there = o.delivery === 'collect' ? 'collected' : 'delivered', until = returnUntil(o), again = Boolean(o.sentAt && o.deliveredAt && o.sentAt > o.deliveredAt), hallmark = o.pieceCopy?.hallmark
    return o.state === 'delivered' && !o.repairSince && [`Order ${number}: ${there}`,
      // The row keeps the day of the first time only.
      again ? 'Your piece is with you again. We hope that all is well with it now.' : `Your piece was ${there} on ${day(new Date(o.deliveredAt!))}. We hope that it is what you wished for.`,
      some([until && until >= site.now && says('mind'), says('fault'), (hallmark === 'huid' || hallmark === 'before-delivery') && 'You can have the purity of this hallmarked jewellery checked at any Assaying and Hallmarking Centre recognised by the Bureau of Indian Standards.'], '\n'),
      `For all this there is a button in your order:\n${link}`]
  },
  'new-date': (x) => {
    const { o, e, ids, number, link, says } = x, was = at(ids.was), from = at(o.promisedFirst)
    const cancel = wayOut(x) ? 'you can cancel the order on its page, or by calling us' : o.state === 'sent' ? 'refuse the parcel or call us' : from ? `you can cancel the order on its page from ${shortDay(new Date(from.getTime() + DAY))} on, or now by calling us` : 'please call us'
    return ['paid', 'making', 'sent'].includes(o.state) && Boolean(o.promisedBy) && [`Order ${number}: a later date`,
      some([`We cannot keep the date we gave you, and we are sorry. Your piece will be ${says('by')}${was ? `, instead of by ${day(was)}` : ''}.`, asSentence(e.text)], ' '),
      `If this is too late for you, ${cancel}, and we refund you in full. Your right to cancel because of the first date stays.`, yours(link)]
  },
  late: (x) => {
    const { o, site, number, link, says } = x, way = wayOut(x), newer = o.promisedBy && indiaDate(new Date(o.promisedBy)) >= indiaDate(site.now)
    const cancel = way ? `To cancel, press “${way === 'cancel' ? 'Cancel and refund' : 'I want to cancel'}” in your order:\n${link}\n\n` : o.state === 'sent' ? 'Your piece is on its way. If you no longer want it, refuse the parcel or call us, and you get the full amount back. ' : 'To cancel, please call us, and you get the full amount back. '
    return isLate(o, site.now) && !allGone(o) && [`Order ${number}: we have not kept our date`,
      `${says('late')} We are sorry.${newer ? ` The new date is ${day(new Date(o.promisedBy!))}.` : ''}`, `${cancel}If you wait, you need do nothing. We will call you ${callDay(site.now, site.boutiques)}.`]
  },
  hello: ({ o, site, number }) => {
    const [who] = toCall(site, o), next = o.state === 'sent' ? '' : o.madeToOrder && o.state === 'paid' ? ' I call you about the size and your wishes.' : o.delivery === 'collect' ? ' I write to you when it is ready to collect.' : ' Before the piece leaves, I call you or write on WhatsApp to agree the day.'
    return ['paid', 'making', 'sent'].includes(o.state) && !allGone(o) && Boolean(who?.name) && [`Order ${number}: who looks after it`, `My name is ${who.name}, and I look after your order at our boutique in ${who.place}.${next} You reach me at ${who.phone}.`]
  },
  'pan-again': ({ o, e, site, number, piece, link }) => {
    const there = boutique(site, o.handlerAt ?? o.pieceCopy?.liesAt), when = indiaDate(new Date(e.at)) === indiaDate(site.now) ? 'today' : `on ${shortDay(new Date(e.at))}`
    const why = o.panTail ? `the PAN ending ${o.panTail}. We could not confirm it.` : `your PAN. ${o.paidLate ? 'We deleted it when the time ran out, and your order stands after all.' : 'The law asks for it because your orders belong together.'}`
    return Boolean(o.panWanted) && [`Order ${number}: the PAN we spoke about`,
      `On ${day(new Date(o.placedAt ?? o.createdAt))} you ordered ${piece}, order ${number}. ${oneLine(e.byWhom) || 'Somebody'} from our boutique${there ? ` in ${there.locality}` : ''} called you ${when} about ${why} Please open your order and type it exactly as it stands on the card:\n${link}`,
      'If you would rather not type it, show us the card at a boutique, or call us. Please do not send the PAN by e-mail.']
  },
  ended: ({ o, e, says }) => o.state === 'cancelled' && !o.paymentId && !o.refundDue && [`Your order ${o.reference} has ended`, says('ended', { reason: e.text ?? '' })],
  cancelled: (x) => {
    const { o, e, number, says } = x
    return o.state === 'cancelled' && Boolean(o.refundDue) && [`Order ${number} is cancelled`, `${says('cancelled', { reason: byBuyer(x) ? AS_ASKED : (e.text ?? ''), ...left(o) })}${weWrite(o)}`]
  },
  'stands-again': ({ o, ids, number, piece, link, says }) => ['paid', 'making'].includes(o.state) && [`Order ${number} stands again`,
    `As we agreed${how(ids)}, your order for ${piece} stands again. Nothing has gone back to you, and nothing more is to be paid. The piece is ${says('by')}.`, yours(link)],
  'return-noted': ({ o, number, says }) => comesBack(o) && !o.repairSince && ['sent', 'delivered'].includes(o.state) && [`Order ${number}: we have noted your message`, says('returning')],
  keeps: ({ o, ids, number, piece, site, link }) => {
    const until = returnUntil(o), still = !o.madeToOrder && until && until >= site.now ? ` Until ${shortDay(until)} you can still return it if you change your mind.` : ''
    return !comesBack(o) && ['sent', 'delivered'].includes(o.state) && [`Order ${number}: ${o.deliveredAt ? 'you keep the piece' : 'your piece comes to you'}`,
      `As we agreed${how(ids)}, ${o.deliveredAt ? `you keep ${piece}. Nothing has to be sent back, and nothing is refunded.${still}` : `you take ${piece} after all. Please accept the parcel when it comes. Nothing is refunded.`} Your rights when a piece is faulty do not change.`, yours(link)]
  },
  'repair-in': ({ o, number, says }) => o.state === 'delivered' && Boolean(o.repairSince) && [`Order ${number}: your piece has reached us`, says('repair')],
  'taken-back': ({ o, number, says }) => {
    const lost = o.returnWhy === 'lost'
    return o.state === 'returned' && Boolean(o.refundDue) && [`Order ${number}: ${lost ? 'your parcel did not arrive' : 'we have taken the piece back'}`, `${lost ? 'Your parcel did not arrive, and we are sorry.' : 'The piece is back with us.'} ${says('refund', left(o))}${weWrite(o)}`]
  },
  refunded: ({ o, e, site, ids, number }) => {
    const back = money(ids.amount ?? o.refunded ?? 0), byBank = Boolean(o.byTransfer || ids.bankRef)
    return Boolean(o.refunded) && [`Order ${number}: ${back} is on its way back to you`,
      `${byBank ? `We have sent ${back} to your account by bank transfer` : o.dispute === 'lost' ? `The dispute about your payment is settled, and ${back} goes back to the account or card you paid from` : `Razorpay has sent ${back} back to the account or card you paid from`}${ids.bankRef ? `, reference ${oneLine(ids.bankRef)}` : ''}. Your bank may need some days to show it. If it has not arrived by ${shortDay(addWorkingDays(new Date(e.at), site.s.refundDays, site.boutiques))}, please call us.`]
  },
  'client-hold': ({ o, site, piece, link, says }) => o.state === 'held' && Boolean(o.holdUntil) && new Date(o.holdUntil!) > site.now && [`${piece} is held for you`, `${says('held')}\n${link}`, 'If you do not want it after all, you need not do anything.'],
  added: ({ e, number, link }) => Boolean(e.text?.trim()) && [`Order ${number}: an addition`, `This now belongs to your order: “${e.text!.trim()}”`, `You find it on the page of your order:\n${link}`],
  // It goes to the address that stood in the order before, so it says nothing of what is in it now.
  'details-changed': ({ ids, number }) => [`Order ${number}: we have changed the details`, `We have changed the details of your order, as agreed${how(ids)}. If you did not ask for this, call us at once.`],
} satisfies Partial<Record<MailKind, (x: X) => Draft>>

const HELPLINE = 'the National Consumer Helpline, 1915'
const COMPLAINT: Partial<Record<MailKind, (c: Complaint, site: Site) => Draft>> = {
  complaint: (c, site) => {
    const who = officerOf(site.house)
    return [`Your complaint ${c.number}`, `Your complaint has reached us and is recorded as follows.${who ? ` ${who.name}, ${who.title}, deals with it.` : ''}`, `“${c.text.trim()}”`,
      `Number ${c.number}, received on ${day(new Date(c.receivedAt ?? c.createdAt))}. We settle it by ${day(new Date(c.settleBy ?? c.createdAt))}. You can also call ${HELPLINE}.`, `You can follow it here:\n${site.url}/complaints/${c.number}`]
  },
  'complaint-answer': (c) => c.state === 'settled' && Boolean(c.answer?.trim()) && [`Your complaint ${c.number} is settled`, c.answer, `If you do not agree, answer this e-mail, or call ${HELPLINE}.`],
  'house-complaint': (c, site) => [`New complaint ${c.number}`,
    `Confirm it within 48 hours${c.email ? `, a copy ${c.copySentAt ? 'went' : 'goes'} out by e-mail` : ': no e-mail address, send the copy by WhatsApp or post'}. Settle it by ${day(new Date(c.settleBy ?? c.createdAt))}.\n${site.url}/admin/collections/complaints/${c.id}`, c.text],
}

/** What an alarm is about that belongs to no order. */
const MATTER: Partial<Record<AlarmCode, string>> = {
  'unknown-money': 'money without an order', 'no-answer': 'Razorpay does not answer', 'key-refused': 'Razorpay does not accept our key', 'no-links': 'nobody can pay', 'closed-itself': 'online buying has closed itself',
  signature: 'a message that is not from Razorpay', 'many-holds': 'many pieces are held at once', 'messages-off': 'Razorpay’s messages', dispute: 'a payment is questioned',
}
const screen = (site: Site, o?: Order | null) => `${site.url}/admin${o ? `/collections/orders/${o.id}` : ''}`
/** Every order that needs somebody, with all that is needed, on one line each. */
const pressing = (c: MailContext) => (c.orders ?? []).flatMap((x) => { const lines = needs(x, c).filter(isPressing); return lines.length ? [{ x, lines }] : [] })
const TO_HOUSE = {
  'house-order': (c, o) => {
    const lies = boutique(c, o.pieceCopy?.liesAt), there = boutique(c, o.collectAt)
    const first = o.handler ? '' : o.madeToOrder ? `${refOf(o)}, made to order: call about the size, and press “I take this order”.` : `Take ${refOf(o)}${o.pieceCopy?.reference ? ',' : ''} out of the showcase now${lies ? ` in ${lies.locality}` : ''}, then press “The piece is with me, I take this order”.`
    return ['paid', 'making', 'sent', 'delivered'].includes(o.state) && [`Paid: ${o.number}, ${pieceName(o)}`,
      some([first, `${oneLine(o.buyerName)} has paid ${money(o.paidAmount ?? o.amount ?? 0)}.`, o.delivery === 'courier' ? `By courier to ${oneLine(o.town)}.` : there && `Collected in ${there.locality}.`, o.needsPan && !o.panProof && 'A PAN has to be checked.', o.promisedBy && `Promised by ${day(new Date(o.promisedBy))}.`], ' '),
      `Open the order:\n${screen(c, o)}`, voucher(o, c)]
  },
  'house-refund': (c, o) => {
    const why = o.state === 'returned' ? (o.returnWhy === 'lost' ? 'The parcel did not arrive.' : 'The piece has been taken back.') : byBuyer({ e: c.event } as X) ? `The buyer cancelled${o.closedAt ? ` at ${near(new Date(o.closedAt), c.now)}` : ''}.` : c.event.text === AS_ASKED ? 'The order was cancelled because the buyer asked for it.' : ''
    // While a bank questions the payment nobody may refund it. The alarm says what to do instead.
    return stillOwed(o) > 0 && [`Money to go back: ${o.number ?? o.reference}, ${money(stillOwed(o))}`,
      some([why || asSentence(c.event.text) || (o.number ? 'The order is cancelled.' : 'The payment came after the time had ended, and the piece could not be kept for it.'),
        !pieceIsBack(o) && 'First see where the piece is.', 'Open the order, it says what to do next.', o.refundBy && `The buyer was told that the refund starts by ${shortDay(new Date(o.refundBy))}.`], ' '), screen(c, o)]
  },
} satisfies Partial<Record<MailKind, (c: MailContext, o: Order) => Draft>>
const ALONE_TO_HOUSE = {
  'house-alarm': (c) => {
    const code = c.event.ids?.alarm, o = c.order ?? null
    // The alarm may have ended before its mail could go out.
    return isAlarm(code) && !(o && c.open && !alarmsOf(c.open, o).some((a) => a.code === code)) && [`Please look today: ${o ? (o.number ?? o.reference) : (MATTER[code] ?? 'Razorpay')}`, alarmSays(code, c.event, o, c), screen(c, o)]
  },
  'house-daily': (c) => {
    const found = pressing(c), n = found.length
    return n > 0 && [`${n} ${n === 1 ? 'order needs' : 'orders need'} something today`, ...found.map(({ x: { order: o }, lines }) => `${o.number ?? o.reference}, ${pieceName(o)}: ${lines.map((l) => l.text).join(' ')}\n${screen(c, o)}`)]
  },
  'house-proof': (c) => Boolean(c.event.ids?.code) && ['The site can send mail', `The code is ${c.event.ids!.code}. Enter it in the admin under Selling online.`],
} satisfies Partial<Record<MailKind, (c: MailContext) => Draft>>

/** Beneath every mail to a buyer. The house, its boutiques and who answers complaints are put below it by `sendMail`. */
function foot(site: Site): string {
  const { s, boutiques, house } = site, call = boutiques.map((b) => `${b.locality} ${b.phone}`).join(', ')
  return `${call ? some([`If anything is unclear, call us: ${call}.`, openWhen(boutiques), 'Or answer this e-mail.'], ' ') : 'If anything is unclear, answer this e-mail.'}\n${text('never', site, null)}\n\n${
    some([`${some([legalName(s), s.headOffice && street(s.headOffice)], ', ')}.${s.gstin ? ` GSTIN ${s.gstin}` : ''}`, officerOf(house) && `Complaints: ${site.url}/complaints`], '\n')}`
}

/** To whom a mail of the house goes: everybody who has to know, and with a new order also the boutique that has the piece, at its address for requests. */
export function toHouse(kind: MailKind, c: Site & { order?: Order }): string[] {
  const told = (c.s.alertsTo ?? []).map((a) => a.trim()).filter(Boolean), there = kind === 'house-order' ? boutique(c, c.order?.pieceCopy?.liesAt) : undefined
  return [...new Set([...(told.length ? told : [c.house.email]), there?.enquiryEmail || there?.email])].flatMap((a) => (a ? [a] : []))
}

/**
 * The words of every mail (14.2), made from the order as it is at the moment of sending. Null means that it is no longer
 * true and must not be sent. The subject of a trial says so already. `sendMail` puts the foot of the house beneath.
 */
export function mailFor(kind: MailKind, c: MailContext): { subject: string; text: string } | null {
  const o = c.order, made = (draft: Draft, before: string | false = false, after: string | false = false) => {
    if (!draft) return null
    const [subject, ...paragraphs] = draft
    return { subject: `${o?.mode === 'test' ? 'Test order: ' : ''}${oneLine(subject)}`, text: some([before, ...paragraphs, after], '\n\n') }
  }
  if (kind in ALONE_TO_HOUSE) return made(ALONE_TO_HOUSE[kind as keyof typeof ALONE_TO_HOUSE](c))
  if (COMPLAINT[kind]) return c.complaint ? made(COMPLAINT[kind](c.complaint, c)) : null
  if (!o) return null
  if (kind in TO_HOUSE) return made(TO_HOUSE[kind as keyof typeof TO_HOUSE](c, o))
  // Before anything is paid nobody has proved who he is, so his own words, his name among them, are sent to nobody.
  const name = Boolean(o.number || o.paymentId || o.refundDue) && kind !== 'details-changed' && oneLine(o.buyerName), write: ((x: X) => Draft) | undefined = TO_BUYER[kind as keyof typeof TO_BUYER]
  return write ? made(write({ o, site: c, e: c.event, ids: c.event.ids ?? {}, piece: pieceName(o), number: o.number ?? o.reference, link: `${c.url}/order/${o.token}`, says: (what, x) => text(what, c, o, x) }), name && `Dear ${name},`, foot(c)) : null
}
