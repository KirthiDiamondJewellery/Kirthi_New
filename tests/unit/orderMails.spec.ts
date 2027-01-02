import { describe, expect, it } from 'vitest'
import type { Boutique, Complaint, MailContext, MailKind, Order, OrderEvent, Piece } from '@/lib/orders/contract'
import { DEFAULT_BANNED, findBanned, UNLAWFUL } from '@/lib/bannedVocabulary'
import { mailFor, toHouse } from '@/lib/orders/mails'
import { pieceCopyOf, quoteOf } from '@/lib/orders/quote'
import { AS_ASKED, termsFor } from '@/lib/orders/texts'
import { alarm, anOrder, aPiece, aRate, aShop, aSite, asNow, CALICUT, COLLECT, days, KOCHI, later, NOW, paidThenEnded } from '../shop'

// A house that has entered everything. It exists nowhere.
const FULL = { headOffice: 'Test Building,\nA street,\nKochi 682001', gstin: '32ABCDE1234F1Z5', mobile: '+91 98000 00003', customerEmail: 'orders@test.invalid', alertsTo: ['alerts@test.invalid'] }
const officer = { name: 'Test Officer', title: 'Head of customer care', phone: '+91 98000 00004', email: 'complaints@test.invalid' }
const site = (x: Parameters<typeof aSite>[0] = {}) => { const s = aSite({ ...x, s: { ...FULL, ...x.s } }); return { ...s, house: { ...s.house, email: 'house@test.invalid', complaints: officer } as typeof s.house } }

const ring: Partial<Piece> = { reference: 'KD-014', netWeight: 4.2, certificateLab: 'GIA', certificateNumber: '2141000000', stones: [{ type: 'Diamond', shape: 'round', count: 1, carat: 0.9, origin: 'natural', colour: 'F', clarity: 'VS1' }] as Piece['stones'] }
/** What the buyer saw, and the terms he agreed to, as the form would store them. */
function seen(x: Partial<Piece> = {}, s: Parameters<typeof aSite>[0] = {}): Partial<Order> {
  const at = site(s), shop = aShop(at.s), piece = aPiece({ ...ring, ...x }), { price, needsPan } = quoteOf({ piece, rate: aRate(), facts: at.facts, shop, lock: null, hold: false, now: NOW })
  return { pieceCopy: pieceCopyOf(piece, shop), priceCopy: price, amount: price!.total, needsPan, madeToOrder: piece.availability === 'made-to-order', terms: { text: termsFor(piece, ['courier', 'collect'], at.facts), changed: days(-30), agreedAt: days(-2) } }
}
const READY = seen(), SMALL = seen({ diamondValue: 60000 }), MADE = seen({ availability: 'made-to-order', promiseDays: 21, huid: null })
// The PAN is there wherever the law wants it, sealed as the site keeps it. No mail may say anything of it but its end.
const PAN = { panSealed: 'sealed-ABCDE1234F', dobSealed: 'sealed-1980-01-31', panTail: '234F', panName: 'TEST NAME ON CARD' }
const HOME = { delivery: 'courier', addressLine: 'House 7, Test Lane', locality: 'Test Nagar', landmark: 'Beside the test temple', pin: '682024', town: 'Kochi', stateCode: '32' } as const
const AWAY = { ...HOME, pin: '560001', town: 'Bengaluru', stateCode: '29' } as const
const FOR_DEEPA = { ...AWAY, recipientName: 'Deepa', recipientPhone: '+91 98000 00008', ownAddress: '12 Test Road, Dubai, United Arab Emirates' } as const
const AT_KOCHI = { delivery: 'collect', collectAt: 1, addressLine: null, stateCode: '32', ownAddress: 'House 7, Test Lane, Kochi 682024, Kerala' } as const, AT_CALICUT = { ...AT_KOCHI, collectAt: 2 } as const
const ANU = { handler: { id: 5, name: 'Anu' } as Order['handler'], handlerAt: 1 }
const LATE = { promisedFirst: days(-1), promisedBy: days(-1) }

const order = (x: Partial<Order>) => { const o = anOrder({ ...READY, ...PAN, ...HOME, wishes: 'Words of the buyer', ...x }); return o.number ? { ...o, paidAmount: x.paidAmount ?? o.amount, paymentMethod: x.paymentMethod ?? 'card' } as Order : o }
const ended = (x: Partial<Order> = {}) => order({ ...paidThenEnded(), ...READY, ...HOME, paidAmount: READY.amount, refundDue: READY.amount, refundBy: days(3), ...x })
const line = (what: string, x: Partial<OrderEvent> = {}) => ({ id: 1, kind: 'mail', what, at: NOW.toISOString(), createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), ...x }) as OrderEvent
const aComplaint = (x: Partial<Complaint> = {}) => ({ id: 3, number: 'C7KQ2M9XRT', receivedAt: NOW.toISOString(), settleBy: '2027-01-26T18:29:59.000Z', name: 'Test Buyer', email: 'buyer@test.invalid', text: 'The clasp does not close.\nPlease help.', state: 'new', ...x }) as Complaint

type Case = [variant: string, order: Order | null, event?: Partial<OrderEvent>, more?: Partial<MailContext>]
const write = (kind: MailKind, [, o, event, more]: Case) => mailFor(kind, { ...site(), ...(o ? { order: o } : {}), event: line(kind, event), ...more })

const MAILS: Record<MailKind, Case[]> = {
  waiting: [
    ['a ready piece, by courier', order({})],
    ['collected at a boutique', order(AT_KOCHI)],
    ['made to order', order(MADE)],
    ['after an attempt that failed', order({ attempt: 'failed' })],
  ],
  transfer: [
    ['collected at a boutique', order({ ...AT_KOCHI, byTransfer: true, payBy: '2026-12-28T18:29:59.000Z', holdUntil: '2026-12-28T18:29:59.000Z', linkId: null })],
    ['made to order', order({ ...MADE, ...AT_KOCHI, byTransfer: true, payBy: '2026-12-28T18:29:59.000Z', holdUntil: null, linkId: null })],
  ],
  paid: [
    ['a ready piece to an address in Kerala, with the PAN', order({ state: 'paid' })],
    ['to somebody else in another State, below the limit', order({ state: 'paid', ...SMALL, ...FOR_DEEPA, panSealed: null, dobSealed: null, panTail: null, panName: null })],
    ['collected where it lies', order({ state: 'paid', ...AT_KOCHI, paymentMethod: 'netbanking' })],
    ['collected in the other boutique', order({ state: 'paid', ...AT_CALICUT, paymentMethod: 'upi' })],
    ['made to order', order({ state: 'paid', ...MADE })],
    ['a fixed price, by transfer', order({ state: 'paid', ...seen({ price: 742600, priceAgain: 742600 }, { s: { maxOnline: 1000000 } }), ...AT_KOCHI, byTransfer: true, paymentId: 'bank:UTIB0001', paymentMethod: null })],
    ['late, and the PAN has to be typed again', order({ state: 'paid', paidLate: true, panWanted: true, panSealed: null, dobSealed: null, panTail: null, panName: null, knownAt: later(-60) })],
    ['late, made to order', order({ state: 'paid', ...MADE, paidLate: true })],
    ['asked for once more while it is on its way', order({ state: 'sent', panProof: 'pan' })],
    ['asked for once more after the order was cancelled', ended()],
  ],
  'too-late': [
    ['sold meanwhile', order({ state: 'expired', paymentId: 'pay_1', paidAmount: READY.amount, paidAt: later(-90), knownAt: later(-20), paidLate: true, refundDue: READY.amount, refundBy: days(3) }), { ids: { why: 'sold' } }],
    ['taken off the site meanwhile', order({ state: 'expired', paymentId: 'pay_1', paidAmount: READY.amount, paidAt: later(-90), knownAt: later(-20), paidLate: true, refundDue: READY.amount, refundBy: days(3) }), { ids: { why: 'off' } }],
    ['cancelled before', order({ state: 'cancelled', paymentId: 'pay_1', paidAmount: READY.amount, paidAt: later(-90), knownAt: later(-20), paidLate: true, refundDue: READY.amount, refundBy: days(3) }), { ids: { why: 'let-go' } }],
  ],
  'money-waits': [
    ['until later today', order({ state: 'expired', paymentId: 'pay_1', paidAmount: READY.amount, paidAt: later(-90), knownAt: later(-20), paidLate: true, nextAskAt: later(31) })],
    ['until tomorrow', order({ state: 'expired', paymentId: 'pay_1', paidAmount: READY.amount, paidAt: later(-90), knownAt: later(-20), paidLate: true, nextAskAt: days(1) })],
    ['nobody knows until when', order({ state: 'expired', paymentId: 'pay_1', paidAmount: READY.amount, paidAt: later(-90), knownAt: later(-20), paidLate: true })],
  ],
  'time-over': [
    ['a ready piece', order({ state: 'expired', attempt: 'failed' })],
    ['made to order', order({ state: 'expired', attempt: 'failed', ...MADE })],
  ],
  'work-begun': [['made to order', order({ state: 'making', ...MADE, ...ANU, workBegunAt: later(-5), agreed: 'Lotus ring in 18 carat yellow gold\ninside diameter 16.5 mm\nengraved “A”' })]],
  sent: [
    ['to the buyer, with the PAN on the bill', order({ state: 'sent', panProof: 'pan', courier: 'Test Courier', tracking: 'TC 100200' })],
    ['to somebody else', order({ state: 'sent', ...SMALL, ...FOR_DEEPA, needsPan: false, courier: 'Test Courier', tracking: 'TC 100200' })],
    ['made to order', order({ state: 'sent', ...MADE, panProof: 'form97', courier: 'Test Courier', tracking: 'TC 100200' })],
    ['again, after a repair', order({ state: 'sent', deliveredAt: days(-20), sentAt: later(-60), panProof: 'pan', courier: 'Test Courier', tracking: 'TC 100201' })],
  ],
  ready: [
    ['for the buyer', order({ state: 'sent', ...AT_CALICUT })],
    ['somebody else may collect it', order({ state: 'sent', ...AT_KOCHI, otherCollects: 'Deepa' })],
  ],
  'arrived-ask': [['by courier', order({ state: 'sent', sentAt: days(-10), courier: 'Test Courier', tracking: 'TC 100200' })]],
  delivered: [
    ['by courier, within the 7 days', order({ state: 'delivered' })],
    ['collected, while there is no courier', order({ state: 'delivered', ...AT_KOCHI }), {}, { s: site({ s: COLLECT }).s }],
    ['made to order, too light for a hallmark', order({ state: 'delivered', ...seen({ availability: 'made-to-order', huid: null, hallmarkExempt: 'under-2-grams' }) })],
    ['said late, when the 7 days are over', order({ state: 'delivered', sentAt: days(-12), deliveredAt: days(-9) })],
    ['for the second time, after a repair', order({ state: 'delivered', sentAt: days(-1), deliveredAt: days(-20) })],
  ],
  'new-date': [
    ['a ready piece, still in the house', order({ state: 'paid', promisedBy: days(20) }), { text: 'the stone setter is ill', ids: { was: days(12) } }],
    ['work has begun', order({ state: 'making', ...MADE, workToldAt: days(-1), promisedBy: days(20) }), { text: 'The stone setter is ill.', ids: { was: days(12) } }],
    ['work has begun, and the first day has passed', order({ state: 'making', ...MADE, workToldAt: days(-20), ...LATE, promisedBy: days(7) }), { text: 'The stone setter is ill.', ids: { was: days(-1) } }],
    ['on its way', order({ state: 'sent', promisedBy: days(20) }), { text: 'The courier has lost a day.', ids: { was: days(12) } }],
  ],
  late: [
    ['a ready piece, still in the house', order({ state: 'paid', ...LATE })],
    ['being packed', order({ state: 'paid', ...LATE, packingAt: later(-60) })],
    ['made to order, with a new date', order({ state: 'making', ...MADE, workToldAt: days(-20), ...LATE, promisedBy: days(7) })],
    ['on its way', order({ state: 'sent', ...LATE })],
  ],
  hello: [
    ['by courier', order({ state: 'paid', ...ANU })],
    ['made to order', order({ state: 'paid', ...MADE, ...ANU })],
    ['collected', order({ state: 'paid', ...AT_KOCHI, ...ANU })],
    ['taken only when it was on its way', order({ state: 'sent', ...ANU })],
  ],
  'pan-again': [
    ['it could not be confirmed', order({ state: 'paid', ...ANU, panWanted: true }), { byWhom: 'Anu' }],
    ['the orders belong together', order({ state: 'paid', ...SMALL, ...ANU, panWanted: true, panSealed: null, panTail: null }), { byWhom: 'Anu' }],
    ['it was deleted when the time ran out', order({ state: 'paid', ...ANU, panWanted: true, panSealed: null, panTail: null, paidLate: true }), { byWhom: 'Anu', at: days(-1) }],
  ],
  ended: [
    ['with a reason', order({ state: 'cancelled' }), { text: 'the piece was sold in the boutique', byWhom: 'Anu' }],
    ['without one', order({ state: 'cancelled' }), { byWhom: 'Anu' }],
  ],
  // Whoever refunds first and ends the order afterwards has no day to promise any more.
  cancelled: [
    ['by the buyer', ended(), { byWhom: 'buyer' }],
    ['by the house', ended(ANU), { byWhom: 'Anu', text: 'a stone has a crack we had not seen' }],
    ['by staff, because the buyer asked for it', ended(ANU), { byWhom: 'Anu', text: AS_ASKED }],
    ['paid by transfer', ended({ byTransfer: true, paymentId: 'bank:UTIB0001' }), { byWhom: 'buyer' }],
    ['by the house, while his bank questions the payment', ended({ ...ANU, dispute: 'open' }), { byWhom: 'Anu', text: 'your bank questions the payment' }],
    ['by the house, while the refund is under way', ended({ ...ANU, refundSeen: READY.amount }), { byWhom: 'Anu', text: 'a stone has a crack we had not seen' }],
    ['by the house, after all of it has gone back', ended({ ...ANU, refundSeen: READY.amount, refunded: READY.amount }), { byWhom: 'Anu', text: 'a stone has a crack we had not seen' }],
    ['by the house, because Razorpay itself asked for the refund', ended({ ...ANU, dispute: 'open', refundSeen: READY.amount, refunded: READY.amount }), { byWhom: 'Anu', text: 'Razorpay has asked us to refund this payment' }],
    ['by the house, after his bank has taken the money', ended({ ...ANU, dispute: 'lost', refundSeen: READY.amount, refunded: READY.amount }), { byWhom: 'Anu', text: 'your bank has taken the payment back' }],
  ],
  'stands-again': [
    ['by telephone', order({ state: 'paid' }), { ids: { how: 'phone' } }],
    ['on WhatsApp, collected', order({ state: 'making', ...MADE, ...AT_KOCHI }), { ids: { how: 'whatsapp' } }],
  ],
  'return-noted': [
    ['a change of mind', order({ state: 'delivered', returnAskedAt: NOW.toISOString(), returnWhy: 'mind' })],
    ['it is faulty', order({ state: 'delivered', returnAskedAt: NOW.toISOString(), returnWhy: 'fault', returnWish: 'repair' })],
    ['while there is no courier', order({ state: 'delivered', ...AT_KOCHI, returnAskedAt: NOW.toISOString(), returnWhy: 'different', returnWish: 'money' }), {}, { s: site({ s: COLLECT }).s }],
    ['before the parcel has reached him', order({ state: 'sent', returnAskedAt: NOW.toISOString(), returnWhy: 'late', returnWish: 'money' })],
  ],
  keeps: [
    ['within the seven days', order({ state: 'delivered' }), { ids: { how: 'phone' } }],
    ['after the seven days', order({ state: 'delivered', deliveredAt: days(-20) }), { ids: { how: 'whatsapp' } }],
    ['made to order', order({ state: 'delivered', ...MADE }), { ids: { how: 'email' } }],
    ['before the parcel has reached them', order({ state: 'sent', deliveredAt: null }), { ids: { how: 'phone' } }],
  ],
  'repair-in': [
    ['to be repaired', order({ state: 'delivered', repairSince: NOW.toISOString(), returnWish: 'repair', ...ANU })],
    ['to be replaced', order({ state: 'delivered', repairSince: NOW.toISOString(), returnWish: 'replace' })],
  ],
  'taken-back': [
    ['a change of mind', order({ state: 'returned', refundDue: READY.amount, refundBy: days(3), returnWhy: 'mind' })],
    ['less than the whole, by transfer', order({ state: 'returned', refundDue: 24000000, refundBy: days(3), returnWhy: 'fault', byTransfer: true })],
    ['it did not arrive', order({ state: 'returned', refundDue: READY.amount, refundBy: days(3), returnWhy: 'lost' })],
    ['after all of it has gone back', order({ state: 'returned', refundDue: READY.amount, refundBy: days(3), returnWhy: 'mind', refundSeen: READY.amount, refunded: READY.amount })],
    ['after his bank has taken the money', order({ state: 'returned', refundDue: READY.amount, returnWhy: 'mind', dispute: 'lost', refundSeen: READY.amount, refunded: READY.amount })],
  ],
  refunded: [
    ['by Razorpay', ended({ refundSeen: READY.amount, refunded: READY.amount, refundedAt: NOW.toISOString() }), { ids: { amount: READY.amount! } }],
    ['the first part of it', ended({ refundSeen: 100000, refunded: 100000 }), { ids: { amount: 100000 } }],
    ['by bank transfer', ended({ byTransfer: true, refundSeen: READY.amount, refunded: READY.amount, refundedAt: NOW.toISOString() }), { ids: { amount: READY.amount!, bankRef: 'UTIB0002' } }],
    ['by the bank, after a dispute', order({ state: 'delivered', dispute: 'lost', refundSeen: READY.amount, refunded: READY.amount }), { ids: { amount: READY.amount! } }],
  ],
  'client-hold': [['with an e-mail address', order({ state: 'held', ...ANU, holdUntil: days(2) })]],
  added: [['a note for the buyer', order({ state: 'paid' }), { text: 'We exchange this ring at the full weight of its gold.' }]],
  'details-changed': [
    ['by telephone', order({ state: 'paid' }), { ids: { how: 'phone' } }],
    ['by e-mail', order({ state: 'paid' }), { ids: { how: 'email' } }],
  ],
  complaint: [
    ['somebody is named', null, {}, { complaint: aComplaint() }],
    ['nobody is named yet', null, {}, { complaint: aComplaint(), house: aSite().house }],
  ],
  'complaint-answer': [['settled', null, {}, { complaint: aComplaint({ state: 'settled', answer: 'We repair the clasp, and it costs you nothing.' }) }]],
  'house-order': [
    ['by courier, with the PAN', order({ state: 'paid' })],
    ['collected in the other boutique, below the limit', order({ state: 'paid', ...SMALL, ...AT_CALICUT })],
    ['made to order', order({ state: 'paid', ...MADE })],
    ['somebody was faster than the mail', order({ state: 'paid', ...ANU })],
  ],
  'house-refund': [
    ['the buyer cancelled a piece that is still there', ended({ pieceHereAt: NOW.toISOString(), closedAt: later(-20) }), { byWhom: 'buyer' }],
    ['the house cancelled, and nobody has looked for the piece', ended(), { byWhom: 'Anu', text: 'a stone has a crack we had not seen' }],
    ['staff cancelled because the buyer asked for it', ended(), { byWhom: 'Anu', text: AS_ASKED }],
    ['late money', order({ state: 'expired', paymentId: 'pay_1', paidAmount: READY.amount, refundDue: READY.amount, refundBy: days(3) })],
    ['the parcel did not arrive', order({ state: 'returned', refundDue: READY.amount, refundBy: days(3), returnWhy: 'lost' })],
    ['taken back', order({ state: 'returned', refundDue: READY.amount, refundBy: days(3), returnWhy: 'mind', pieceHereAt: NOW.toISOString() })],
    ['a part went back before, so only the rest is named', ended({ pieceHereAt: NOW.toISOString(), closedAt: later(-20), refundSeen: 100000, refunded: 100000 }), { byWhom: 'buyer' }],
    ['the bank has taken a part, so the house owes the rest', ended({ pieceHereAt: NOW.toISOString(), dispute: 'lost', refundSeen: 1000000 }), { byWhom: 'Anu', text: 'a stone has a crack we had not seen' }],
  ],
  'house-alarm': [
    ['about an order', order({ state: 'paid' }), { ids: { alarm: 'not-taken' } }, { open: [alarm('not-taken')] }],
    ['about money without an order', null, { ids: { alarm: 'unknown-money', payment: 'pay_9', amount: 1200000 } }],
    ['about the key', null, { ids: { alarm: 'key-refused' } }],
  ],
  'house-daily': [
    ['three orders, one of which needs nothing', null, {}, { orders: [asNow(order({ state: 'paid' })), asNow(order({ id: 101, number: 'W2627-0002', state: 'sent', sentAt: days(-4) })), asNow(order({ id: 102, state: 'awaiting' }))] }],
    ['one order', null, {}, { orders: [asNow(order({ id: 103, reference: 'HLD2M9XRTW', state: 'held', holdUntil: later(-30) }))] }],
  ],
  'house-complaint': [
    ['with an e-mail address', null, {}, { complaint: aComplaint() }],
    ['the copy has gone out', null, {}, { complaint: aComplaint({ copySentAt: NOW.toISOString() }) }],
    ['without one', null, {}, { complaint: aComplaint({ email: null }) }],
  ],
  'house-proof': [['a test', null, { ids: { code: '123456' } }]],
}
const KINDS = Object.keys(MAILS) as MailKind[], ALL = KINDS.flatMap((kind) => MAILS[kind].map((c) => ({ kind, title: `${kind}: ${c[0]}`, c, mail: write(kind, c)! })))
const toBuyer = ({ kind }: { kind: MailKind }) => !kind.startsWith('house-') && !kind.startsWith('complaint')

describe('every mail, as it is read', () => {
  // The stored texts are there to be read by a person. After a change on purpose: vitest --update, and read them again.
  it.each(KINDS)('%s', async (kind) => {
    const texts = ALL.filter((m) => m.kind === kind).map(({ c, mail }) => `=== ${c[0]}\n${mail ? `Subject: ${mail.subject}\n\n${mail.text}` : 'NOT SENT'}\n`)
    expect(texts.join('\n')).not.toMatch(/undefined|null|NaN|Invalid|\[object|NOT SENT/)
    await expect(texts.join('\n')).toMatchFileSnapshot(`../mail/orders/${kind}.txt`)
  })
})

describe('no mail', () => {
  const texts = ALL.map((m) => [m.title, m] as const)
  it.each(texts)('says what must never stand in one: %s', (_, { kind, mail }) => {
    const all = `${mail.subject}\n${mail.text}`
    // The PAN as such, the name on the card, the day of birth, our bank account. The GSTIN holds the PAN of the house, and that one is public.
    expect(all.replaceAll(FULL.gstin, '')).not.toMatch(/[A-Z]{5}\d{4}[A-Z]|NAME ON CARD|1980|sealed-|Test Bank|account 1/)
    expect(findBanned(all, [...DEFAULT_BANNED, ...UNLAWFUL, 'cart', 'checkout'])).toEqual([])
    expect(all).not.toMatch(/!|—|–|  |\n{3}|\. \.|\.\.|,\.| ,/)
    expect(mail.subject).not.toMatch(/\n|\.$/)
    // A full stop that sticks to a link leads to a page that is not there.
    for (const [link] of all.matchAll(/https:\S+/g)) expect(link).toMatch(/[a-zA-Z0-9]$/)
    if (toBuyer({ kind })) expect(all).toContain('We never call to ask for a card number')
  })
  it('begins its first sentence with a small letter', () => {
    const greeted = ALL.filter(({ mail }) => mail.text.startsWith('Dear '))
    for (const { mail } of greeted) expect(mail.text).toMatch(/^Dear Test Buyer,\n\n[A-Z“₹]/)
    // Whoever has paid is called by his name.
    expect(KINDS.filter((k) => greeted.some((m) => m.kind === k)).sort()).toEqual(KINDS.filter((kind) => toBuyer({ kind }) && !['waiting', 'transfer', 'time-over', 'ended', 'client-hold', 'details-changed'].includes(kind)).sort())
  })
  it('carries the words of a stranger to anybody before something is paid', () => {
    const typed = { buyerName: 'SPAM ONE', wishes: 'SPAM TWO', addressLine: 'SPAM THREE', landmark: 'SPAM FOUR', recipientName: 'SPAM FIVE', ownAddress: 'SPAM SIX', otherCollects: 'SPAM SEVEN', town: 'SPAM EIGHT', locality: 'SPAM NINE' }
    for (const kind of ['waiting', 'transfer', 'time-over', 'ended', 'client-hold'] as const) for (const [title, o] of MAILS[kind]) expect(write(kind, [title, { ...o!, ...typed } as Order])!.text, kind).not.toContain('SPAM')
  })
  it('of a trial can be taken for a real one', () => {
    expect(write('paid', ['', order({ state: 'paid', mode: 'test', number: 'TEST2627-0001' })])!.subject).toBe('Test order: Order TEST2627-0001: we have received your payment')
    expect(write('house-order', ['', order({ state: 'paid', mode: 'test', number: 'TEST2627-0001' })])!.subject).toBe('Test order: Paid: TEST2627-0001, Lotus ring')
  })
})

describe('a mail that is no longer true is not sent', () => {
  const o = (x: Partial<Order>) => order(x), gone = { refundSeen: READY.amount, refunded: READY.amount, refundedAt: NOW.toISOString() }
  const OVER: Record<string, [MailKind, Order, Partial<OrderEvent>?, Partial<MailContext>?][]> = {
    'the order is paid': [['waiting', o({ state: 'paid' })], ['transfer', o({ state: 'paid', byTransfer: true })], ['time-over', o({ state: 'paid' })], ['money-waits', o({ state: 'paid', paidLate: true })], ['too-late', o({ state: 'paid', paidLate: true })], ['ended', o({ state: 'paid' })]],
    'the time has run out, or a payment is under way': [['waiting', o({ payBy: later(-1) })], ['waiting', o({ attempt: 'pending' })], ['waiting', o({ attempt: 'taken' })], ['waiting', o({ state: 'expired' })], ['transfer', o({ byTransfer: true, payBy: later(-1) })], ['client-hold', o({ state: 'held', holdUntil: later(-1) })]],
    'he pays in another way': [['waiting', o({ byTransfer: true })], ['transfer', o({})]],
    'late money came after all': [['time-over', o({ state: 'expired', paymentId: 'pay_1' })], ['ended', o({ state: 'cancelled', paymentId: 'pay_1' })], ['money-waits', o({ state: 'expired', paymentId: 'pay_1', refundDue: 1 })]],
    'it has been cancelled': [['work-begun', ended()], ['sent', ended()], ['ready', ended()], ['hello', ended(ANU)], ['late', ended(LATE)], ['new-date', ended()], ['house-order', ended()]],
    'it stands again': [['cancelled', o({ state: 'paid' })], ['house-refund', o({ state: 'paid' })]],
    'the money is back': [['house-refund', ended(gone)], ['too-late', o({ state: 'expired', paymentId: 'pay_1', refundDue: READY.amount, ...gone })]],
    'a bank questions the payment, so nobody may refund it': [['house-refund', ended({ dispute: 'open' })], ['house-refund', ended({ dispute: 'lost' })], ['house-alarm', ended({ dispute: 'open' }), { ids: { alarm: 'refund-late' } }, { open: [alarm('refund-late')] }]],
    'all of his money has gone back, or the bank has taken it': [['late', o({ state: 'paid', ...LATE, refundSeen: READY.amount })], ['late', o({ state: 'making', ...MADE, ...LATE, dispute: 'lost' })], ['hello', o({ state: 'paid', ...ANU, refundSeen: READY.amount })]],
    'it has arrived': [['arrived-ask', o({ state: 'delivered' })], ['sent', o({ state: 'delivered' })], ['ready', o({ state: 'delivered', ...AT_KOCHI })], ['late', o({ state: 'delivered', ...LATE })]],
    'it came back': [['sent', o({ state: 'paid' })], ['arrived-ask', o({ state: 'paid' })], ['delivered', o({ state: 'returned' })], ['return-noted', o({ state: 'returned', returnAskedAt: NOW.toISOString() })]],
    'the buyer keeps it, and then wants to return it after all': [['keeps', o({ state: 'delivered', returnAskedAt: NOW.toISOString() })], ['return-noted', o({ state: 'delivered' })]],
    'it was repaired and has left again': [['return-noted', o({ state: 'sent', sentAt: later(-5), deliveredAt: days(-20), returnAskedAt: days(-15), returnWhy: 'fault', returnWish: 'repair' })]],
    'it lies at a boutique, or goes by courier': [['sent', o({ state: 'sent', ...AT_KOCHI })], ['ready', o({ state: 'sent' })], ['arrived-ask', o({ state: 'sent', ...AT_KOCHI })]],
    'it was ready in time': [['late', o({ state: 'sent', ...AT_KOCHI, promisedFirst: days(-1), sentAt: days(-3) })]],
    'he has typed the PAN': [['pan-again', o({ state: 'paid', panWanted: false })]],
    'nobody looks after it yet': [['hello', o({ state: 'paid' })]],
    'the alarm has ended': [['house-alarm', o({ state: 'paid' }), { ids: { alarm: 'not-taken' } }, { open: [] }]],
    'there is nothing to say': [['added', o({ state: 'paid' })], ['refunded', ended()], ['house-alarm', o({ state: 'paid' }), { ids: {} }]],
  }
  it.each(Object.entries(OVER))('%s', (_, cases) => {
    for (const [kind, o, event, more] of cases) expect(write(kind, ['', o, event, more]), kind).toBeNull()
  })
  it('nor is one without what it is about', () => {
    for (const kind of KINDS) expect(mailFor(kind, { ...site(), event: line(kind) }), kind).toBeNull()
    expect(write('house-daily', ['', null, {}, { orders: [] }])).toBeNull()
    expect(write('complaint-answer', ['', null, {}, { complaint: aComplaint() }])).toBeNull()
  })
})

describe('a mail of the house', () => {
  const shops = [{ ...KOCHI, enquiryEmail: 'kochi@test.invalid' }, { ...CALICUT, email: 'calicut@test.invalid' }] as unknown as Boutique[], c = { ...site(), boutiques: shops }
  it('goes to everybody who has to know, and a new order also to the boutique that has the piece', () => {
    const paid = order({ state: 'paid' }), there = order({ state: 'paid', pieceCopy: { ...paid.pieceCopy!, liesAt: 2 } })
    expect(toHouse('house-order', { ...c, order: paid })).toEqual(['alerts@test.invalid', 'kochi@test.invalid'])
    expect(toHouse('house-order', { ...c, order: there })).toEqual(['alerts@test.invalid', 'calicut@test.invalid'])
    expect(toHouse('house-alarm', { ...c, order: paid })).toEqual(['alerts@test.invalid'])
    // Nobody is entered yet: the address of the house. The same one twice gets one mail.
    expect(toHouse('house-daily', { ...c, s: { ...c.s, alertsTo: [] } })).toEqual(['house@test.invalid'])
    expect(toHouse('house-order', { ...c, order: paid, s: { ...c.s, alertsTo: ['kochi@test.invalid', ' '] } })).toEqual(['kochi@test.invalid'])
    expect(toHouse('house-order', { ...aSite(), order: paid })).toEqual([])
  })
})
