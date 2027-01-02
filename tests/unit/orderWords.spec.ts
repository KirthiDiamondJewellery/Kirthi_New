import { afterEach, describe, expect, it } from 'vitest'
import type { Actor, Boutique, Order, SaidCode, State, TextName } from '@/lib/orders/contract'
import { timeLeft } from '@/components/admin/DaysLeft'
import { addWorkingDays, afterOpening, callDay, endOfNextWorkingDay, opensAt, openWhen, workingDay } from '@/lib/orders/days'
import { can, canClaim, LABEL, ON_PIECE, STEPS } from '@/lib/orders/rules'
import { isSaid, said } from '@/lib/orders/said'
import { AS_ASKED, text } from '@/lib/orders/texts'
import { clock, day, hour, masked, moment, money, near, shortDay, weekday } from '@/lib/orders/words'
import { DEFAULT_BANNED, findBanned, UNLAWFUL } from '@/lib/bannedVocabulary'
import { alarm, anOrder, aSite, asNow, CALICUT, COLLECT, days, KOCHI, later, NOW, paidThenEnded } from '../shop'

const at = (iso: string) => new Date(iso)
const zone = process.env.TZ
afterEach(() => { process.env.TZ = zone })

describe('a time is the one in India', () => {
  it.each(['UTC', 'America/New_York', 'Pacific/Kiritimati', 'Asia/Kolkata'])('whatever clock the machine keeps: %s', (tz) => {
    process.env.TZ = tz
    const noon = at('2026-12-25T09:05:00.000Z'), late = at('2026-12-25T18:29:00.000Z'), next = at('2026-12-25T18:30:00.000Z')
    expect([hour(noon), hour(next), clock(noon, NOW), clock(noon, noon), clock(noon)]).toEqual(['14:35', '00:00', '14:35 on 25 December, India time', '14:35 today, India time', '14:35 on 25 December, India time'])
    // Midnight in India, not that of the server.
    expect([clock(late, noon), clock(next, noon), near(next, noon), near(late, noon), day(late), day(next), shortDay(next)]).toEqual(['23:59 today, India time', '00:00 on 26 December, India time', '00:00 on 26 December', '23:59', '25 December 2026', '26 December 2026', '26 December'])
    expect([day(at('2026-12-31T18:30:00.000Z')), moment(at('2026-12-31T19:00:00.000Z')), weekday(at('2026-12-27T18:30:00.000Z'))]).toEqual(['1 January 2027', '00:30 on 1 January', 'Monday, 28 December'])
  })
})
it('amounts are counted the Indian way, and paise are named only when there are any', () => {
  expect([24610000, 100, 0, 1, 119950, 1234567800, 100000000000, 12050].map(money)).toEqual(['₹2,46,100', '₹1', '₹0', '₹0.01', '₹1,199.50', '₹1,23,45,678', '₹1,00,00,00,000', '₹120.50'])
})
it('an address is shown so that only its owner knows it', () => {
  expect(['anitha@example.com', 'ab@example.com', ' jo@mail.example.com ', 'x@example.com', 'odd'].map(masked)).toEqual(['an…@example.com', 'a…@example.com', 'j…@mail.example.com', 'x…@example.com', 'od…'])
})

describe('the working days of the house', () => {
  // 25 December 2026 is a Friday. Both boutiques open Monday to Saturday, 10:00 to 19:00.
  const both = [KOCHI, CALICUT], closed = (...dates: string[]) => dates.map((date) => ({ date: `${date}T06:30:00.000Z`, closed: true }))
  const shop = (x: Partial<Boutique>) => ({ ...KOCHI, ...x }) as Boutique
  it('are those on which one of them is open, holidays included', () => {
    expect(['2026-12-25', '2026-12-26', '2026-12-27'].map((d) => workingDay(d, both))).toEqual([true, true, false])
    const holiday = shop({ exceptions: closed('2026-12-28') as never }), sunday = shop({ exceptions: [{ date: '2026-12-27T06:30:00.000Z', closed: false, opens: '11:00', closes: '15:00' }] as never })
    expect([workingDay('2026-12-28', [holiday]), workingDay('2026-12-28', [holiday, CALICUT]), workingDay('2026-12-27', [sunday])]).toEqual([false, true, true])
    // Nobody has entered any hours yet: the usual ones are assumed.
    expect(['2026-12-26', '2026-12-27'].map((d) => workingDay(d, []))).toEqual([true, false])
  })
  it('a promise of so many of them ends with the last one, in India', () => {
    const end = (from: string, n: number, b = both) => addWorkingDays(at(from), n, b).toISOString()
    expect([end('2026-12-25T06:00:00.000Z', 1), end('2026-12-26T06:00:00.000Z', 1), end('2026-12-26T06:00:00.000Z', 2), end('2026-12-26T06:00:00.000Z', 0)]).toEqual(['2026-12-26T18:29:59.999Z', '2026-12-28T18:29:59.999Z', '2026-12-29T18:29:59.999Z', '2026-12-26T18:29:59.999Z'])
    // Half past midnight on Saturday in India is still Friday in London.
    expect(endOfNextWorkingDay(at('2026-12-25T19:00:00.000Z'), both).toISOString()).toBe('2026-12-28T18:29:59.999Z')
    expect(end('2026-12-26T06:00:00.000Z', 1, [shop({ exceptions: closed('2026-12-28', '2026-12-29') as never })])).toBe('2026-12-30T18:29:59.999Z')
    // Closed for good, as far as the admin says: still a date, and never an endless search.
    expect(end('2026-12-26T06:00:00.000Z', 3, [shop({ hours: [{ days: [], opens: '10:00', closes: '19:00' }] as never })])).toBe('2026-12-29T18:29:59.999Z')
  })
  it('somebody can be reached now, or when the next boutique opens', () => {
    const opens = (from: string, b = both) => opensAt(at(from), b).toISOString()
    expect([opens('2026-12-26T06:00:00.000Z'), opens('2026-12-26T01:00:00.000Z'), opens('2026-12-26T13:30:00.000Z'), opens('2026-12-26T13:29:00.000Z')]).toEqual(['2026-12-26T06:00:00.000Z', '2026-12-26T04:30:00.000Z', '2026-12-28T04:30:00.000Z', '2026-12-26T13:29:00.000Z'])
    expect(opens('2026-12-26T01:00:00.000Z', [KOCHI, { ...CALICUT, hours: [{ days: ['Saturday'], opens: '09:00', closes: '12:00' }] } as Boutique])).toBe('2026-12-26T03:30:00.000Z')
  })
  it('two hours of opening are counted while somebody is there', () => {
    const later = (from: string, b = both, hours = 2) => afterOpening(at(from), hours, b).toISOString(), early = { ...CALICUT, hours: [{ days: ['Saturday'], opens: '08:00', closes: '11:00' }] } as Boutique
    // At noon; before opening; half an hour before closing time on Saturday; on Sunday; at closing time itself.
    expect(['2026-12-26T06:30:00.000Z', '2026-12-26T01:00:00.000Z', '2026-12-26T13:00:00.000Z', '2026-12-27T06:30:00.000Z', '2026-12-26T13:30:00.000Z'].map((from) => later(from)))
      .toEqual(['2026-12-26T08:30:00.000Z', '2026-12-26T06:30:00.000Z', '2026-12-28T06:00:00.000Z', '2026-12-28T06:30:00.000Z', '2026-12-28T06:30:00.000Z'])
    // The two hours in which both are open are two hours, not four; and one that opens earlier begins the count.
    expect([later('2026-12-26T01:00:00.000Z', [KOCHI, early], 3), later('2026-12-26T01:00:00.000Z', [KOCHI, early], 4)]).toEqual(['2026-12-26T05:30:00.000Z', '2026-12-26T06:30:00.000Z'])
    // Longer than a day of theirs, over a holiday, and in a house that is closed for a year.
    expect([later('2026-12-26T04:30:00.000Z', both, 10), later('2026-12-26T13:30:00.000Z', [shop({ exceptions: closed('2026-12-28') as never })]), later('2026-12-26T13:30:00.000Z', [shop({ hours: [{ days: [], opens: '10:00', closes: '19:00' }] as never })])]).toEqual(['2026-12-28T05:30:00.000Z', '2026-12-29T06:30:00.000Z', '2026-12-26T15:30:00.000Z'])
  })
  it('“We will call you” names a day on which somebody is there', () => {
    const calls = (from: string, b = both) => callDay(at(from), b)
    // Until an hour before closing it is today, also early in the morning.
    expect([calls('2026-12-25T01:00:00.000Z'), calls('2026-12-25T12:30:00.000Z'), calls('2026-12-25T12:31:00.000Z')]).toEqual(['today', 'today', 'tomorrow'])
    // Saturday evening, and Sunday.
    expect([calls('2026-12-26T12:31:00.000Z'), calls('2026-12-27T06:00:00.000Z')]).toEqual(['on Monday', 'tomorrow'])
    const holidays = [shop({ exceptions: closed('2026-12-28', '2026-12-29') as never })], week = [shop({ exceptions: closed('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02') as never })]
    expect([calls('2026-12-26T12:31:00.000Z', holidays), calls('2026-12-26T12:31:00.000Z', week)]).toEqual(['on Wednesday', 'on Monday, 4 January'])
  })
  it('the hours are said once when both keep the same', () => {
    expect(openWhen(both)).toBe('Open Monday to Saturday, 10:00 to 19:00, India time.')
    expect(openWhen([KOCHI, { ...CALICUT, hours: [{ days: ['Monday', 'Tuesday'], opens: '11:00', closes: '18:00' }] } as Boutique])).toBe('Open in Kochi: Monday to Saturday, 10:00 to 19:00. In Calicut: Monday and Tuesday, 11:00 to 18:00. All times are India time.')
    expect(openWhen([shop({ hours: [] })])).toBe('')
  })
})

describe('every code has a sentence', () => {
  const STATES = Object.keys(LABEL) as State[], everything = { needsPan: true, panSealed: 'x', panWanted: true, refundDue: 24610000, refundSeen: 0, returnWhy: 'fault' as const }
  const REFUSALS: Record<string, 'buyer' | 'staff' | 'both'> = { 'changed-meanwhile': 'both', 'not-now': 'both', missing: 'both', 'pan-wrong': 'both', 'under-way': 'both', 'money-gone': 'staff', 'no-answer': 'both', 'too-early': 'staff', 'answer-first': 'staff', 'stop-parcel': 'staff', 'buyer-paying': 'staff', 'not-extended': 'both', 'in-dispute': 'staff', 'refund-runs': 'staff', 'old-address': 'staff', fault: 'both' }
  const whole = (s: string) => /^[A-Z₹].*[.]$/.test(s) && !/undefined|null|NaN|Invalid/.test(s) && !/!|—|–/.test(s) && !findBanned(s, [...DEFAULT_BANNED, ...UNLAWFUL, 'cart', 'checkout']).length
  it('for everybody who can press the button, in every state it can lead to', () => {
    const bad: string[] = []
    const check = (code: SaidCode, who: 'buyer' | 'staff', o: Order | null) => { if (!isSaid(code, who)) bad.push(`${code} has nothing for ${who}`); const s = said(code, who, o); if (!whole(s) || s === 'This is noted.') bad.push(`${code}, ${who}: ${s}`) }
    for (const rule of STEPS) {
      const readers = [...(rule.who.some((w) => w === 'buyer' || w === 'site') ? ['buyer' as const] : []), ...(rule.who.some((w) => ['staff', 'owner', 'everybody'].includes(w)) ? ['staff' as const] : [])]
      for (const who of readers) for (const state of rule.to ? [rule.to] : STATES) for (const x of [{}, { byTransfer: true }, { madeToOrder: true, holdsPiece: null }, { delivery: 'collect' as const }]) check(rule.step as SaidCode, who, anOrder({ state, ...everything, ...x }))
    }
    for (const [code, who] of Object.entries(REFUSALS)) for (const reader of who === 'both' ? (['buyer', 'staff'] as const) : [who as 'staff']) for (const state of STATES) for (const x of [{}, { byTransfer: true }, { madeToOrder: true, holdsPiece: null }, { dispute: 'open' as const }]) check(code as SaidCode, reader, anOrder({ state, ...everything, refundSeen: 100, ...x }))
    check('moved', 'buyer', anOrder())
    expect(bad).toEqual([])
  })
  it('and every answer of a rule is one of them', () => {
    const staff: Actor = { kind: 'staff', id: 1, name: 'Meera', role: 'editor' }, site = aSite(), odd: string[] = []
    for (const name of new Set(STEPS.map((r) => r.step))) for (const state of STATES) for (const x of [{}, { attempt: 'pending' as const }, { refundSeen: 5 }, { ...everything, dispute: 'open' as const }]) for (const who of [staff, { kind: 'buyer' } as Actor]) {
      const o = anOrder({ state, ...x })
      for (const answer of [can(asNow(o, [alarm('wish')]), name, who, site), ON_PIECE.includes(name) ? canClaim(o, name, who, NOW) : true]) if (answer !== true && !isSaid(answer, who.kind === 'staff' ? 'staff' : 'buyer')) odd.push(`${name}, ${state}: ${answer}`)
    }
    expect(odd).toEqual([])
  })
  it('as the document has them', () => {
    const o = anOrder({ payBy: '2026-12-26T09:05:00.000Z', holdUntil: '2026-12-26T09:20:00.000Z' }), ended = paidThenEnded({ closedAt: '2026-12-25T10:40:00.000Z' })
    const table: [SaidCode, 'buyer' | 'staff', Order | null, Record<string, string>?, string?][] = [
      ['more-time', 'buyer', o, {}, 'You have 30 minutes more: until 14:35.'], ['more-time', 'staff', o, {}, 'The buyer can pay until 14:35.'],
      ['not-extended', 'buyer', o, {}, 'The time could not be extended. Please pay by 14:35, or call us.'],
      ['moved', 'buyer', { ...o, buyerEmail: 'anitha@example.com' }, {}, 'Your details are changed. The link in the first e-mail no longer works; the new one is on its way to an…@example.com.'],
      ['cancel-wish', 'buyer', o, { call: 'on Monday' }, 'We see where the piece is and call you on Monday.'], ['look', 'buyer', o, {}, 'We looked again. Nothing has reached us yet.'], ['look', 'buyer', anOrder({ state: 'paid' }), {}, 'Paid.'],
      // Nobody has taken back what never arrived.
      ['look', 'staff', anOrder({ state: 'returned', returnWhy: 'mind' }), {}, 'Taken back.'], ['look', 'staff', anOrder({ state: 'returned', returnWhy: 'lost' }), {}, 'Did not arrive.'],
      ['look', 'buyer', anOrder({ state: 'returned', returnWhy: 'mind' }), {}, 'We have taken the piece back.'], ['look', 'buyer', anOrder({ state: 'returned', returnWhy: 'lost' }), {}, 'Your piece did not arrive.'],
      ['deliver', 'staff', anOrder({ state: 'delivered', deliveredAt: '2027-01-08T06:00:00.000Z' }), {}, 'Done. The buyer can return the piece until 15 January.'],
      ['came-back', 'staff', anOrder({ state: 'paid' }), {}, 'Noted. Correct the address if it was wrong, then send it again.'], ['came-back', 'staff', anOrder({ state: 'paid', returnAskedAt: later(-60), returnWhy: 'mind' }), {}, 'Noted. The buyer did not want the piece any more, so call them first.'],
      // Repaired, and with him again. The seven days are not counted anew.
      ['deliver', 'staff', anOrder({ state: 'delivered', deliveredAt: '2027-01-08T06:00:00.000Z', sentAt: '2027-02-01T06:00:00.000Z' }), {}, 'Done.'], ['deliver', 'staff', anOrder({ state: 'delivered', madeToOrder: true }), {}, 'Done.'],
      ['here', 'staff', ended, {}, 'Now refund ₹2,46,100 in Razorpay.'], ['take-back', 'staff', { ...ended, byTransfer: true }, {}, 'Now pay ₹2,46,100 to the account the money came from.'],
      // What a bank has taken, or may still take, is not refunded as well.
      ['here', 'staff', { ...ended, refundSeen: 10000000 }, {}, 'Now refund ₹1,46,100 in Razorpay.'], ['here', 'staff', { ...ended, dispute: 'open' }, {}, 'Refund nothing before the bank has decided, unless Razorpay itself asks for it.'], ['here', 'staff', { ...ended, dispute: 'open', refundSeen: 24610000 }, {}, 'Nothing more has to be refunded.'],
      ['here', 'staff', { ...ended, dispute: 'open', refundSeen: 10000000 }, {}, 'Refund nothing before the bank has decided, unless Razorpay itself asks for it.'], ['here', 'staff', { ...ended, dispute: 'lost', refundSeen: 10000000 }, {}, 'Now refund ₹1,46,100 in Razorpay.'], ['here', 'staff', { ...ended, refundSeen: 25000000 }, {}, 'Nothing more has to be refunded.'],
      ['here', 'staff', { ...ended, dispute: 'lost' }, {}, 'Nothing more has to be refunded.'], ['end-paid', 'staff', { ...ended, dispute: 'lost', refundSeen: 24610000, pieceHereAt: '2026-12-25T10:40:00.000Z' }, {}, 'The buyer gets an e-mail. Nothing more has to be refunded.'],
      ['part-ok', 'staff', anOrder({ state: 'paid' }), {}, 'Noted. The order goes on.'], ['part-ok', 'staff', anOrder({ state: 'delivered', dispute: 'lost' }), {}, 'Noted.'], ['part-ok', 'staff', anOrder({ state: 'delivered', refundSeen: 24610000 }), {}, 'Noted.'],
      ['end-paid', 'staff', ended, {}, 'The buyer gets an e-mail. Now see where the piece is.'], ['correct', 'staff', o, { state: '27' }, 'Changed. The buyer gets an e-mail. The bill carries the new State. The sum stays the same.'],
      ['missing', 'staff', null, { fields: 'the number of the bill, the HUID' }, 'Please fill in: the number of the bill, the HUID.'], ['fault', 'buyer', null, {}, 'Something went wrong on our side, and nothing was changed. Please try again, or call us.'],
      ['money-gone', 'staff', { ...ended, refundSeen: 120000 }, {}, 'Do not send the piece. ₹1,200 has gone back to this buyer.'], ['money-gone', 'staff', { ...ended, dispute: 'open', refundSeen: 5 }, {}, 'Do not send the piece. The buyer’s bank questions this payment.'],
      ['money-gone', 'staff', { ...ended, delivery: 'collect', dispute: 'lost' }, {}, 'Do not hand over the piece. The payment was lost in a dispute.'],
      ['too-early', 'staff', anOrder({ state: 'paid', madeToOrder: true, paidAt: '2026-12-25T08:51:00.000Z', knownAt: '2026-12-25T08:52:00.000Z' }), {}, 'Work can begin from 14:22 on 26 December, India time.'], ['too-early', 'staff', anOrder({ state: 'paid' }), {}, 'Not on the day of payment. From tomorrow.'],
      ['stop-parcel', 'staff', ended, {}, 'The buyer cancelled at 16:10 on 25 December. Call the courier and stop the parcel. Do not refund yet.'], ['stop-parcel', 'staff', ended, { by: 'house' }, 'The order was cancelled at 16:10 on 25 December. Call the courier and stop the parcel. Do not refund yet.'],
      ['buyer-paying', 'staff', o, {}, 'Somebody is buying this piece online and can pay until 14:35. Take no money for it before then.'], ['buyer-paying', 'staff', { ...o, attempt: 'unknown' }, {}, 'Somebody has ordered this piece online, and the payment is not clear yet. Take no money for it until the piece is free again.'], ['buyer-paying', 'staff', { ...o, byTransfer: true, payBy: '2026-12-28T18:29:59.999Z' }, {}, 'Ordered online. We wait for a bank transfer until the end of Monday, 28 December. Take no money for it in the meantime.'],
      ['hold', 'staff', anOrder({ state: 'held', buyerEmail: null, holdUntil: '2026-12-28T08:30:00.000Z' }), { name: 'Deepa', link: 'https://test.invalid/order/x' }, 'Held for Deepa until 14:00 on 28 December. Copy the link for the client: https://test.invalid/order/x'],
    ]
    expect(table.map(([code, who, order, x]) => [code, said(code, who, order, x)])).toEqual(table.map(([code, , , , wanted]) => [code, wanted]))
  })
  it('an address may name only what is meant for its reader', () => {
    expect([isSaid('show-pan', 'buyer'), isSaid('show-pan', 'staff'), isSaid('nonsense', 'staff'), isSaid('toString', 'buyer'), isSaid(undefined, 'buyer'), isSaid(['look'], 'buyer')]).toEqual([false, true, false, false, false, false])
  })
})

describe('the sentences that stand in several places', () => {
  const site = aSite(), collect = aSite({ s: COLLECT }), meera = { id: 1, name: 'Meera' } as Order['handler']
  const copy = { name: 'Lotus ring', days: 14, liesAt: 1, certificate: null, hallmark: 'huid' } as unknown as Order['pieceCopy']
  const o = (x: Partial<Order> = {}) => anOrder({ pieceCopy: copy, ...x })
  const says = (name: TextName, order: Order | null, x?: Record<string, string>, s = site) => text(name, s, order, x)
  it('are those of the document', () => {
    expect(says('ways', null, { paise: '10000000' })).toBe('You pay by net banking or with a card of a bank in India, or by UPI. A card issued abroad does not work here. If you live abroad, you can pay from your NRE or NRO account, if your bank allows it, or somebody in India can order for you.')
    expect(says('ways', null, { paise: '10000100' })).toContain('a bank in India. A card')
    expect(says('seller', null)).toBe('You buy from Test House LLP, with boutiques in Kochi and Calicut.')
    expect(says('seller', null, {}, aSite({ s: { legalName: null }, boutiques: [KOCHI] }))).toBe('You buy from (legal name not entered yet), with a boutique in Kochi.')
    expect(says('pan', null)).toBe('The law asks for your PAN when an order comes to more than ₹2,00,000. This also holds for orders that belong together.')
    expect(says('hold', null)).toBe('Ask us whether we can hold it for you. Until we have answered, anybody can buy it.')
    expect(says('late', o({ state: 'paid', promisedFirst: '2027-01-08T06:30:00.000Z' }))).toBe('We promised your piece by 8 January 2027 and have not kept that date. You can wait for it, or cancel and get the full amount back.')
    expect([says('accepted', o()), says('accepted', o({ madeToOrder: true }))]).toEqual(['Your bank confirmed your payment late. The piece is still here, so your order stands.', 'Your bank confirmed your payment late. Your order stands.'])
    expect(says('repair', o({ state: 'delivered', repairSince: '2027-01-20T06:30:00.000Z', handler: meera, handlerAt: 2, returnWish: 'replace' }))).toBe('Your piece came to us on 20 January 2027 to be replaced. It costs you nothing. Meera looks after it: +91 98000 00002. We will write to you when it leaves us again.')
    expect(says('held', o({ state: 'held', holdUntil: '2026-12-28T08:30:00.000Z', handler: meera }))).toBe('We hold Lotus ring for you until 14:00 on 28 December, India time. You can see it and buy it here, come to the boutique, or call us. Meera can help you on the telephone while you fill in the form.')
    expect(says('ended', o(), { reason: 'The clasp is damaged' })).toBe('We had to end your order for Lotus ring: The clasp is damaged. Nothing has been charged. Please call us if you would still like this piece.')
    expect(says('ended', o())).toBe('We had to end your order for Lotus ring. Nothing has been charged. Please call us if you would still like this piece.')
  })
  it('by when, and to whom', () => {
    expect([says('by', null, { paise: '100' }), says('by', null, { date: '2027-01-08T06:30:00.000Z', to: 'Deepa' }), says('by', null, { date: '2027-01-08T06:30:00.000Z', at: 'Kochi' })]).toEqual(['with you by 9 January 2027 at the latest', 'with Deepa by 8 January 2027 at the latest', 'ready for you at Kochi by 8 January 2027 at the latest'])
    const promisedBy = '2027-01-08T06:30:00.000Z'
    expect([says('by', o({ promisedBy, recipientName: 'Deepa' })), says('by', o({ promisedBy, delivery: 'collect', collectAt: 2 })), says('by', null, {}, collect)]).toEqual(['with Deepa by 8 January 2027 at the latest', 'ready for you at Calicut by 8 January 2027 at the latest', 'ready for you at Kochi or Calicut by 9 January 2027 at the latest'])
    // Dearer than a parcel is insured for: collected, though others are sent.
    expect(says('by', null, { paise: '100000100' })).toContain('ready for you')
  })
  it('money that goes back', () => {
    const back = paidThenEnded({ pieceCopy: copy })
    expect(says('refund', back)).toBe('The full amount goes back to the account or card you paid from. We start the refund by 29 December. Your bank then needs up to 10 working days to show it.')
    expect(says('refund', { ...back, refundDue: 120000, byTransfer: true, refundBy: '2026-12-30T06:30:00.000Z' })).toBe('₹1,200 goes back to the account your transfer came from. We start the refund by 30 December. Your bank then needs up to 10 working days to show it.')
    expect(says('cancelled', { ...back, handler: meera, handlerAt: 1 }, { reason: 'the ruby has a crack' })).toBe('We have to cancel your order for Lotus ring, and we are sorry. The ruby has a crack. The full amount goes back to the account or card you paid from. We start the refund by 29 December. Your bank then needs up to 10 working days to show it. If you would like another of our pieces instead, call Meera: +91 98000 00001.')
    // While a bank decides about the payment, and afterwards, the house can name no day.
    expect(says('refund', { ...back, dispute: 'open' })).toBe('Your bank is looking into this payment. When it has decided, the money comes back to you: through your bank, or from us.')
    expect(says('refund', { ...back, dispute: 'lost' })).toBe('The dispute about your payment is settled, and the money goes back to the account or card you paid from.')
    // Somebody has refunded first, and ended the order afterwards.
    expect([says('refund', back, { left: 'all' }), says('refund', { ...back, refundDue: 120000, byTransfer: true }, { left: 'all' })]).toEqual(['The full amount is on its way back to the account or card you paid from.', '₹1,200 is on its way back to the account your transfer came from.'])
    // He wanted it himself: nobody has to be sorry, and nobody offers him another piece.
    expect(says('cancelled', back, { reason: AS_ASKED })).toBe(`Your order for Lotus ring is cancelled, as you asked. ${says('refund', back)}`)
    expect(says('cancelled', back, { left: 'all' })).toContain('we are sorry. The full amount is on its way back to the account or card you paid from. If you would like')
    // Nobody has taken it yet: the boutique that has the piece, and for a piece made to order every one.
    expect([says('cancelled', back), says('cancelled', { ...back, madeToOrder: true })].map((s) => s.split('call ')[1])).toEqual(['our boutique in Kochi: +91 98000 00001.', 'our boutique in Kochi: +91 98000 00001, or our boutique in Calicut: +91 98000 00002.'])
  })
  it('money that came late', () => {
    const late = o({ state: 'expired', paymentId: 'pay_1', paidAmount: 24610000, knownAt: '2026-12-25T09:50:00.000Z', nextAskAt: '2026-12-26T10:21:00.000Z' })
    const begins = 'Your bank confirmed your payment of ₹2,46,100 to us only at 15:20 on 25 December, after the time had ended'
    expect(says('waits', late)).toBe(`${begins}. Someone else is buying the piece at the moment, until 15:50. If it becomes free again, it is yours. If not, the full amount goes back to you. We write to you as soon as we know. Please do not pay again.`)
    expect([says('waits', { ...late, nextAskAt: null }), says('waits', late, { until: '2026-12-27T03:40:00.000Z' })].map((s) => s.split('at the moment')[1].split(' If')[0])).toEqual(['.', ', until 09:10 on 27 December.'])
    const refund = 'The full amount goes back to the account or card you paid from. We start the refund by 29 December. Your bank then needs up to 10 working days to show it.'
    for (const [why, words] of [['sold', 'had been sold'], ['off', 'could no longer be sold'], ['let-go', 'was no longer reserved for you']]) expect(says('too late', { ...late, refundDue: 24610000 }, { why })).toBe(`${begins}, and by then the piece ${words}. ${refund} We will call you today. We are sorry.`)
    expect([says('run out', late), says('run out', { ...late, madeToOrder: true })]).toEqual(['If your bank has taken the money after all, your order becomes valid again as long as the piece is free, and we write to you at once. If it is not free, the full amount goes back to you.', 'If your bank has taken the money after all, your order becomes valid again, and we write to you at once.'])
  })
  it('a change of mind, and a return', () => {
    const there = o({ state: 'delivered', deliveredAt: '2027-01-08T06:00:00.000Z', pieceCopy: { ...copy!, certificate: 'GIA 1' } })
    expect(says('mind', there)).toBe('If you change your mind, tell us by 15 January. Trying it on is fine; it must not have been worn beyond that, and its certificate comes back with it. We collect it at an address in India, insured, at our cost, and refund what you paid.')
    expect(says('mind', { ...there, delivery: 'collect', pieceCopy: copy }, {}, collect)).toBe('If you change your mind, tell us by 15 January. Trying it on is fine; it must not have been worn beyond that. Bring it back to a boutique, or call us and we collect it at our cost, and refund what you paid.')
    expect(says('mind', { ...there, madeToOrder: true })).toBe('')
    const asked = (x: Partial<Order>, s = site) => says('returning', { ...there, returnAskedAt: '2027-01-15T06:00:00.000Z', ...x }, {}, s), ends = ' We send an insured courier to collect it and call you today to agree the day. It costs you nothing. Please send no jewellery by ordinary post: it is not insured.'
    expect(asked({ returnWhy: 'mind' })).toBe(`You told us on 15 January 2027 that you want to return the piece. That is in time.${ends}`)
    expect(asked({ returnWhy: 'mind', returnAskedAt: '2027-01-16T06:00:00.000Z' })).toBe(`You told us on 16 January 2027 that you want to return the piece.${ends}`)
    expect([asked({ returnWhy: 'fault', returnWish: 'repair' }), asked({ returnWhy: 'different', returnWish: 'replace' }), asked({ returnWhy: 'late', returnWish: 'money' })]).toEqual(['is faulty, and that you would like a repair', 'is not as described, and that you would like another one', 'came after the promised date, and that you would like your money back'].map((s) => `You told us on 15 January 2027 that the piece ${s}.${ends}`))
    // He can refuse what is still on its way, as the page of his order and the mail about a late piece tell him too.
    const under = { state: 'sent', deliveredAt: null } as const, refuse = ' It is still on its way, and we try to stop it. If it comes all the same, please refuse the parcel. You get the full amount back.'
    expect([asked({ ...under, returnWhy: 'late', returnWish: 'money' }), asked({ ...under, returnWhy: 'mind' })]).toEqual(['the piece is late, and that you would like your money back', 'you no longer want the piece'].map((s) => `You told us on 15 January 2027 that ${s}.${refuse}`))
    expect(asked({ returnWhy: 'fault' }, collect)).toBe('You told us on 15 January 2027 that the piece is faulty. Please bring it to a boutique, or call us and we collect it at our cost. Please send no jewellery by ordinary post: it is not insured.')
  })
  it('what happens next, and what was agreed', () => {
    const paid = o({ state: 'paid', promisedBy: '2027-01-08T06:30:00.000Z' }), made = { ...paid, madeToOrder: true, pieceCopy: { ...copy!, hallmark: 'before-delivery', liesAt: null } as never }
    expect(says('next', paid)).toBe('We check the piece, pack it and hand it to an insured courier. Before it leaves, somebody from our boutique calls you or writes on WhatsApp from +91 98000 00001. It is with you by 8 January 2027 at the latest.')
    expect(says('next', { ...paid, handler: meera, handlerAt: 2, recipientName: 'Deepa' })).toBe('We check the piece, pack it and hand it to an insured courier. Before it leaves, Meera calls you or writes on WhatsApp from +91 98000 00002. It is with Deepa by 8 January 2027 at the latest.')
    expect([1, 2].map((collectAt) => says('next', { ...paid, delivery: 'collect', collectAt }))).toEqual(['usually within 2 working days, ', ''].map((s) => `We check the piece and put it aside for you. You get an e-mail when it is ready, ${s}by 8 January 2027 at the latest.`))
    expect(says('next', made)).toBe('We call you about the size and your wishes. When work begins, you get an e-mail that says what we make. The finished piece is hallmarked, and is with you by 8 January 2027 at the latest.')
    expect(says('next', { ...made, pieceCopy: { ...copy!, hallmark: 'exempt' } })).toContain('The finished piece is with you by')
    expect(says('begun', { ...made, agreed: 'Size 14, 18 carat\n\n yellow gold\nengraving “A & R”.' })).toBe('We make: Size 14, 18 carat; yellow gold; engraving “A & R”. If anything here is not right, tell us today. We have been bound since you paid. Now you are bound too: you can no longer cancel because you change your mind. The piece is with you by 8 January 2027 at the latest.')
  })
  it('while pieces can only be collected, none of them speaks of a courier', () => {
    const names: TextName[] = ['ways', 'seller', 'pan', 'hold', 'by', 'refund', 'bank', 'parcel', 'mind', 'fault', 'late', 'never', 'accepted', 'waits', 'too late', 'run out', 'ended', 'begun', 'cancelled', 'returning', 'repair', 'held', 'next']
    const full = { delivery: 'collect' as const, collectAt: 1, deliveredAt: days(-1), promisedFirst: days(-1), returnAskedAt: days(0), returnWhy: 'mind' as const, repairSince: days(0), holdUntil: days(1), agreed: 'Size 12', knownAt: days(0), paidAmount: 24610000 }
    const found = names.flatMap((name) => [null, o(full), o({ ...full, madeToOrder: true, holdsPiece: null })].map((order) => [name, says(name, order, { paise: '24610000' }, collect)])).filter(([, s]) => /courier|parcel|insured delivery|deliver/i.test(s))
    expect(found).toEqual([])
    // With a courier they do, so that this test can find something.
    expect([says('parcel', o()), says('next', o({ state: 'paid' }))].every((s) => /courier/.test(s))).toBe(true)
  })
})

it('a complaint says how much time is left: two days for the copy, then a month for the answer', () => {
  const left = (now: string, x = {}) => timeLeft({ state: 'new', receivedAt: '2026-12-26T06:30:00.000Z', settleBy: '2027-01-26T00:00:00.000Z', copySentAt: '2026-12-26T07:00:00.000Z', ...x }, at(now))
  expect(left('2026-12-26T08:00:00.000Z', { copySentAt: null })).toBe('Confirm by 28 December 2026 at 12:00 pm')
  // The last day is a day in India: it begins there while it is still the day before in London.
  expect(['2026-12-26T08:00:00.000Z', '2027-01-25T18:29:00.000Z', '2027-01-25T18:30:00.000Z', '2027-01-26T18:29:00.000Z', '2027-01-26T18:30:00.000Z', '2027-01-28T06:00:00.000Z'].map((now) => left(now)))
    .toEqual(['31 days left', '1 day left', 'To be settled today', 'To be settled today', '1 day late', '2 days late'])
  expect([left('2027-03-01T06:00:00.000Z', { state: 'settled' }), left('2027-03-01T06:00:00.000Z', { receivedAt: null })]).toEqual([null, null])
})
