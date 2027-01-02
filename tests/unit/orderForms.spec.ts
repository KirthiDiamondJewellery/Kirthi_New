import { describe, expect, it } from 'vitest'
import { DEFAULT_BANNED, findBanned, UNLAWFUL } from '@/lib/bannedVocabulary'
import type { AlarmCode, Order, OrderEvent, PieceCopy } from '@/lib/orders/contract'
import { isAlarm } from '@/lib/orders/needs'
import { holderSays, shortly } from '@/lib/orders/onPiece'
import { BORN, opened, PAN, panPage } from '@/lib/orders/panPage'
import { can, DONE_BY_HAND, lockOf, ON_PIECE, STEPS } from '@/lib/orders/rules'
import { type Ask, askDone, askOrder, askPiece, labelled, ORDER_STEPS, PIECE_STEPS, saidOf } from '@/lib/orders/staffSteps'
import { AS_ASKED } from '@/lib/orders/texts'
import { told } from '@/lib/orders/trail'
import { alarm, anOrder, aSite, asNow, days, later, NOW, paidThenEnded } from '../shop'

/** What staff are asked before they press something, what stands on the way from the first tap to the last, and what the lines of an order say afterwards. */
const COPY = { name: 'Lotus ring', liesAt: 1, days: 14, hallmark: 'huid', stones: [] as string[] } as PieceCopy, site = aSite()
const order = (x: Partial<Order>) => anOrder({ pieceCopy: COPY, ...x }), now = (x: Partial<Order>, events: OrderEvent[] = []) => asNow(order(x), events)
/** "billNumber, huid, (note)": what must be filled in, and in brackets what need not be. */
const boxes = (a: Ask) => a.boxes.map((b) => (b.must ? b.name : `(${b.name})`)).join(', ')
const asks = (step: string, x: Partial<Order>, events: OrderEvent[] = []) => askOrder(step, now(x, events), site)
const DETAILS = 'name, email, phone, (reach), delivery, (boutique), (otherCollects), (addressLine), (locality), (landmark), (pin), (town), state, (who), (recipientName), (recipientPhone), (ownAddress)'

/** Each step of the table 7.2 with an order it belongs to, and the boxes that the table names. */
const FORMS: [string, Partial<Order>, string[]][] = [
  ['more-time', {}, ['']], ['by-transfer', {}, ['']], ['look', {}, ['']], ['end', {}, ['reason']], ['end', { attempt: 'wrong', paidAmount: 100 }, ['reason']],
  ['paid-by-transfer', { byTransfer: true }, ['bankRef, seen']],
  ['take', { state: 'paid' }, ['boutique']], ['show-pan', { state: 'paid', needsPan: true }, ['']], ['pan-ok', { state: 'paid', needsPan: true }, ['', '', '']], ['pan-ask', { state: 'paid' }, ['called']],
  ['begin', { state: 'paid', madeToOrder: true }, ['agreed, how']], ['told', { state: 'making', madeToOrder: true }, ['how']], ['pack', { state: 'paid' }, ['']],
  ['send', { state: 'paid', needsPan: true }, ['billNumber, billDate, huid, panOnBill, how, courier, tracking, declared, seal, film']],
  ['send', { state: 'paid', pieceCopy: { ...COPY, hallmark: 'exempt' } }, ['billNumber, billDate, how, courier, tracking, declared, seal, film']],
  ['ready', { state: 'paid', delivery: 'collect', collectAt: 1, pieceCopy: { ...COPY, hallmark: 'no-gold' } }, ['billNumber, billDate']],
  ['came-back', { state: 'sent' }, ['']], ['deliver', { state: 'sent' }, ['day, proof']],
  ['deliver', { state: 'sent', delivery: 'collect' }, ['tookIt, (name), (called), card, signed']],
  ['deliver', { state: 'sent', delivery: 'collect', paidAt: later(-60), knownAt: later(-60) }, ['tookIt, (name), (called), card, shown, signed']],
  ['proof', { state: 'delivered' }, ['(day), proof']], ['new-date', { state: 'paid' }, ['date, reason']],
  ['correct', { state: 'paid' }, [`${DETAILS}, (wishes), how, (called)`]], ['correct', { state: 'paid', madeToOrder: true }, [`${DETAILS}, wishes, how, (called)`]],
  ['return-wanted', { state: 'delivered' }, ['why, wish, (text), day, how']], ['return-wanted', { state: 'sent', deliveredAt: null }, ['why, (text), day, how']], ['keeps', { state: 'delivered' }, ['how']], ['repair-in', { state: 'delivered' }, ['']],
  ['take-back', { state: 'delivered' }, ['why, (note), (here)']], ['take-back', { state: 'delivered', deliveredAt: days(-9) }, ['why, (agree), (note), (here)']],
  ['take-back', { state: 'sent' }, ['why, (note), (here)', '(note), gone']], ['take-back', { state: 'sent', delivery: 'collect', collectAt: 1 }, ['why, (note), (here)']],
  ['end-paid', { state: 'paid' }, ['reason, how', 'how']], ['here', { state: 'cancelled' }, ['']], ['stands-again', { state: 'cancelled' }, ['how']], ['part-ok', { state: 'paid', refundSeen: 100 }, ['']],
  ['refunded-otherwise', { state: 'cancelled' }, ['bankRef']], ['paper', { state: 'cancelled' }, ['refundPaper']],
  ['back-on-sale', { state: 'cancelled' }, ['']], ['back-on-sale', { state: 'returned', returnWhy: 'lost' }, ['found']],
  ['resend', {}, ['']], ['note', {}, ['text, (toBuyer)']], ['note', { state: 'sold', buyerEmail: null }, ['text']], ['note', { state: 'held' }, ['text']],
]
const all = [...FORMS.flatMap(([step, x]) => asks(step, x)), ...PIECE_STEPS.flatMap((step) => askPiece(step, { holder: order({ state: 'held' }), site, needsPan: true, staff: true }))]

describe('the forms of staff', () => {
  it.each(FORMS)('%s asks for what the step needs, and for nothing else', (step, x, expected) => { expect(asks(step, x).map(boxes)).toEqual(expected) })
  it('are there for every step that staff may press', () => {
    const theirs = (piece: boolean) => [...new Set(STEPS.filter((r) => r.who.some((w) => w !== 'buyer' && w !== 'site') && ON_PIECE.includes(r.step) === piece).map((r) => r.step))].sort()
    expect([...ORDER_STEPS].sort()).toEqual(theirs(false))
    expect([...new Set(FORMS.map(([step]) => step)), 'done'].sort()).toEqual(theirs(false))
    expect([...PIECE_STEPS].sort()).toEqual([...theirs(true), 'back-on-sale'].sort())
  })
  it('on a piece ask a contributor nothing about the PAN', () => {
    const ask = (step: string, x: Partial<Parameters<typeof askPiece>[1]> = {}) => askPiece(step, { holder: null, site, needsPan: true, staff: true, ...x }).map(boxes)
    expect([ask('sold'), ask('hold'), ask('hold', { needsPan: false }), ask('hold', { staff: false }), ask('sold-to-client'), ask('still-here'), ask('longer'), ask('end-hold'), ask('hide')]).toEqual(
      [['(note), (payment)'], ['name, phone, (email), (proof)'], ['name, phone, (email)'], ['name, phone, (email)'], ['(payment)'], [''], [''], [''], ['']])
  })
  it('take the full amount as somebody types it, and no other', () => {
    const like = (paise: number) => { const b = asks('send', { state: 'paid', amount: paise })[0].boxes.find((b) => b.name === 'declared')!; return new RegExp(`^(?:${b.kind === 'text' ? b.like![0] : ''})$`, 'v') }
    for (const typed of ['246100', '2,46,100', '₹2,46,100', ' Rs. 2,46,100 ', '246100.00', '2,46100']) expect(like(24610000).test(typed), typed).toBe(true)
    for (const typed of ['246099', '46100', '2461000', '2,46,100.50', '1', '']) expect(like(24610000).test(typed), typed).toBe(false)
    expect(['94500.50', '94,500.50', '94500'].map((typed) => like(9450050).test(typed))).toEqual([true, true, false])
  })
  it('say beforehand what cannot be taken back, or whom it reaches', () => {
    const every = (step: string, x: Partial<Order>) => asks(step, x).map((a) => [a.mind, ...a.says].filter(Boolean).join(' ')), says = (step: string, x: Partial<Order>) => (step === 'end-paid' ? every(step, x)[0] : every(step, x).join(' | '))
    expect(says('send', { state: 'paid' })).toMatch(/^A piece leaves the house only when this order says Paid\. Never on a screenshot, a slip, a text message or a call\./)
    expect(says('paid-by-transfer', { byTransfer: true })).toMatch(/^Look into the account yourself\./)
    expect(says('end-paid', { state: 'paid' })).toMatch(/^Do not cancel because gold has become dearer\. .* the full amount back\.$/)
    // While a bank questions the payment it could go back twice, and afterwards it has gone back.
    const lost = { dispute: 'lost', refundSeen: 24610000 } as const, through = '₹2,46,100 has gone back to them through the dispute already.'
    expect(says('end-paid', { state: 'paid', dispute: 'open' })).toMatch(/^The buyer’s bank questions this payment\. .* may pay twice\. /)
    expect(says('end-paid', { state: 'paid', ...lost })).toBe(`Call the buyer first. Then they get an e-mail. ${through}`)
    expect(says('end-paid', { state: 'paid', dispute: 'lost' })).toMatch(/ The money has gone back to them through the dispute already\.$/)
    expect(says('take-back', { state: 'delivered', dispute: 'open' })).toBe('The buyer then gets an e-mail. Their bank questions this payment, so refund nothing before it has decided.')
    expect(says('take-back', { state: 'delivered', ...lost })).toBe(`The buyer then gets an e-mail. ${through}`)
    // Somebody may have refunded first, in part or all of it.
    const some = { refundSeen: 10000000 }, whole = { refundSeen: 24610000 }
    expect([says('take-back', { state: 'delivered', ...some }), says('take-back', { state: 'delivered', ...whole })]).toEqual(['The buyer then gets the rest, ₹1,46,100, back, and an e-mail about it.', 'The buyer then gets an e-mail. ₹2,46,100 has gone back to them already.'])
    expect([says('end-paid', { state: 'paid', ...some }), says('end-paid', { state: 'paid', ...whole }), says('end-paid', { state: 'paid', ...whole, dispute: 'open' })]).toEqual(['Do not cancel because gold has become dearer. Call the buyer first. Then they get an e-mail, and the rest, ₹1,46,100, back.', ...Array(2).fill('Call the buyer first. Then they get an e-mail. ₹2,46,100 has gone back to them already.')])
    // What was only a part, and what a dispute has taken, are two different things.
    expect(asks('part-ok', { state: 'delivered', refundSeen: 100000 }).map((a) => a.button)).toEqual(['It was only a part'])
    expect([lost, whole].map((x) => asks('part-ok', { state: 'delivered', ...x })[0].button)).toEqual(['This is settled', 'This is settled'])
    // The bank has taken a part of it: when the order ends, the house owes the rest.
    expect(says('end-paid', { state: 'paid', dispute: 'lost', ...some })).toMatch(/ and the rest, ₹1,46,100, back\.$/)
    const here = (x: Partial<Order> = {}) => says('here', { state: 'cancelled', refundDue: 24610000, ...x }), only = 'Press this only when you hold the piece in your hand.'
    expect([here(), here(some), here(whole), here(lost), here({ dispute: 'open' })]).toEqual([...Array(2).fill(`${only} After that its money is refunded, and a refund cannot be taken back.`), ...Array(3).fill(only)])
    expect(says('take-back', { state: 'delivered' })).toBe('The buyer then gets ₹2,46,100 back, and an e-mail about it.')
    // Whoever wanted it himself is not told that the house has to cancel.
    const wanted = (x: Partial<Order> = {}) => every('end-paid', { state: 'paid', ...x })[1], himself = 'Only when the buyer really wants it. Call them first. Then they get an e-mail that says so'
    expect([wanted(), wanted(some), wanted(whole), wanted(lost)]).toEqual([`${himself}, and the full amount back.`, `${himself}, and the rest, ₹1,46,100, back.`, `${himself}. ₹2,46,100 has gone back to them already.`, `${himself}. ${through}`])
    expect(wanted({ dispute: 'open' })).toMatch(/^The buyer’s bank questions this payment\. .* may pay twice\. Only when /)
    expect(asks('end-paid', { state: 'paid' }).map((a) => [a.button, a.send?.reason])).toEqual([['Cancel this order', undefined], ['Cancel it, as the buyer asked', AS_ASKED]])
    // Whoever gets an e-mail by a step is named beside its button.
    for (const step of ['take', 'pan-ask', 'begin', 'ready', 'new-date', 'correct', 'return-wanted', 'keeps', 'repair-in', 'take-back', 'end-paid', 'stands-again', 'refunded-otherwise', 'resend', 'paid-by-transfer']) expect(says(step, { state: 'paid', delivery: 'collect', collectAt: 1 }), step).toMatch(/e-mail|receipt/)
  })
  it('call a box in a refusal what stands above it', () => {
    expect(saidOf('missing', now({ state: 'paid', needsPan: true }), site, { step: 'send', fields: 'billNumber,huid,film,nobody' })).toBe('Please fill in: “Number of the bill”, “HUID, as it is engraved”, “The film of the packing is stored”.')
    expect(labelled(asks('return-wanted', { state: 'delivered' }), 'why,text')).toBe('“Why?”, “What the buyer says”')
    expect(saidOf('missing', now({ state: 'paid' }), site, { step: 'nothing', fields: 'x' })).toBe('Something is missing. Please look at the fields again.')
    // Whoever takes over an order is not introduced to the buyer again, and does not read that he is.
    const take = { kind: 'step', what: 'take' } as OrderEvent
    expect([[take], [take, take]].map((events) => saidOf('take', now({ state: 'paid' }, events), site))).toEqual(['You look after this order. The buyer gets an e-mail with your name.', 'You look after this order from now on.'])
  })
  it('offer as a reason only what can have happened', () => {
    const why = (x: Partial<Order>) => { const b = asks('take-back', x)[0].boxes.find((b) => b.name === 'why')!; return 'options' in b ? b.options.map(([v]) => v) : [] }
    // What somebody has collected has arrived, and a parcel that got lost has a button of its own.
    expect([why({ state: 'delivered' }), why({ state: 'delivered', delivery: 'collect', collectAt: 1 }), why({ state: 'sent' }), why({ state: 'delivered', madeToOrder: true })]).toEqual([['mind', 'fault', 'different', 'late', 'lost'], ['mind', 'fault', 'different', 'late'], ['mind', 'fault', 'different', 'late'], ['fault', 'different', 'late', 'lost']])
  })
  it('offer to a buyer who has not seen the piece yet only what he can say of it', () => {
    const [ask] = asks('return-wanted', { state: 'sent' }), why = ask.boxes.find((b) => b.name === 'why')!, made = asks('return-wanted', { state: 'sent', madeToOrder: true })[0].boxes.find((b) => b.name === 'why')!
    expect([why, made].map((b) => 'options' in b && b.options)).toEqual([[['mind', 'A change of mind'], ['late', 'It is late']], [['late', 'It is late']]])
    expect([ask.send, ask.says]).toEqual([{ wish: 'money' }, ['For a buyer who has called or written. The parcel is still on its way, so the e-mail asks them to refuse it.']])
  })
  it('bring along what the buyer has said, until the piece has gone out to him again', () => {
    const wish = { sentAt: days(-22), deliveredAt: days(-20), returnAskedAt: days(-15), returnWhy: 'fault', returnWish: 'repair' } as const, stands = (step: string, x: Partial<Order>) => asks(step, x)[0].boxes.flatMap((b) => ('value' in b && b.value ? [`${b.name} ${b.value}`] : []))
    const here = { state: 'delivered', ...wish, repairSince: days(-9) } as const, again = { state: 'delivered', ...wish, sentAt: days(-3) } as const
    expect([stands('return-wanted', { state: 'delivered', ...wish }), stands('take-back', here)]).toEqual([['why fault', 'wish repair', 'day 2026-12-11'], ['why fault']])
    expect([stands('return-wanted', again), stands('take-back', again)]).toEqual([[], []])
  })
  it('call whoever has a piece held a client', () => {
    expect(asks('resend', { state: 'held', buyerEmail: 'client@test.invalid' })[0].says).toEqual(['The client gets the e-mail with the link once more, at client@test.invalid.'])
    expect(asks('resend', { state: 'paid', buyerEmail: 'buyer@test.invalid' })[0].says).toEqual(['The buyer gets the e-mail with the link to the order once more, at buyer@test.invalid.'])
  })
  it('close only the lines that a person may close', () => {
    const codes = STEPS.length ? (['dispute', 'wrong-amount', 'not-taken', 'refund-late', 'parcel-missing', 'bank-waiting', ...DONE_BY_HAND] as AlarmCode[]) : []
    const x = now({ state: 'paid' }, codes.map((what, i) => alarm(what, { id: i + 1 })))
    expect(codes.filter((_, i) => askDone(x, site, i + 1).length)).toEqual(DONE_BY_HAND)
    expect(askDone(x, site, codes.indexOf('wish') + 1)).toEqual([{ step: 'done', button: 'Done', says: ['Press this when the buyer has an answer. The line then goes.'], boxes: [], send: { alarm: String(codes.indexOf('wish') + 1) } }])
    // While the piece is away its way back is agreed. Once it is here, only his change of mind is left to be settled.
    const says = (o: Partial<Order>) => askDone(now(o, [alarm('return')]), site, 1)[0].says[0]
    expect([says({ state: 'delivered' }), says({ state: 'sent' }), says({ state: 'paid' }), says({ state: 'delivered', repairSince: days(-1) })])
      .toEqual([...Array(2).fill('Press this when the way back is agreed with the buyer. The line then goes.'), ...Array(2).fill('Press this when the buyer wants the piece after all. The line then goes.')])
  })
  it('are plain', () => {
    const texts = all.flatMap((a) => [a.button, a.mind ?? '', ...a.says, ...a.boxes.flatMap((b) => [b.label, b.hint ?? '', ...('options' in b ? b.options.map(([, label]) => label) : [])])]).filter(Boolean)
    expect(texts.length).toBeGreaterThan(150)
    for (const text of texts) { expect(findBanned(text, [...DEFAULT_BANNED, ...UNLAWFUL]), text).toEqual([]); expect(text).not.toMatch(/[!–—]| - |undefined|null|NaN|Invalid/) }
  })
})

describe('what happened to an order', () => {
  const says = (kind: OrderEvent['kind'], what: string, x: Partial<OrderEvent> = {}, o: Partial<Order> = {}) => told(alarm(what, { kind, ...x }), now({ state: 'paid', ...o }), site)
  it('has words for every step and every alarm', () => {
    for (const { step } of STEPS) if (step !== 'show-pan' && step !== 'note') expect(says('step', step).what, step).toMatch(/^[A-Z][a-z]* ?[A-Za-z0-9 ’:]+$/)
    for (const { step } of STEPS) expect(says('step', step).what === step && step !== 'show-pan' && step !== 'note', step).toBe(false)
    for (const code of DONE_BY_HAND) expect(isAlarm(code) && says('alarm', code).what.length, code).toBeGreaterThan(30)
  })
  it('has words for what the site writes by itself', () => {
    const line = (what: string, x: Partial<OrderEvent>) => { const t = says('step', what, x); return [t.what, t.who, ...t.more] }, paid = { payment: 'pay_1', amount: 24610000 }
    expect([
      line('place', { byWhom: 'Buyer' }), line('refunded', { byWhom: 'Site', ids: paid }), line('dispute-lost', { byWhom: 'Site', ids: { dispute: 'disp_1', ...paid } }), line('late', { byWhom: 'Site', ids: { why: 'sold', ...paid } }),
      line('late', { byWhom: 'Site', ids: { why: 'off' } }), line('late', { byWhom: 'Site', ids: { why: 'let-go' } }), line('money-waits', { byWhom: 'Site', ids: paid }), line('second', { byWhom: 'Site', ids: paid }), line('replaced', { byWhom: 'Site' }), line('return-wanted', { byWhom: 'buyer', ids: { why: 'fault' } }),
    ]).toEqual([
      ['Ordered', 'The buyer'], ['Money has gone back to the buyer', 'The site', '₹2,46,100', 'Payment pay_1'], ['The dispute is lost, and the bank has taken the money', 'The site', '₹2,46,100', 'Payment pay_1'], ['The money came late, and goes back', 'The site', 'The piece had been sold', '₹2,46,100', 'Payment pay_1'],
      ['The money came late, and goes back', 'The site', 'The piece was no longer on sale'], ['The money came late, and goes back', 'The site', 'The order had ended'], ['The money came late, and waits until the piece is free', 'The site', '₹2,46,100', 'Payment pay_1'],
      ['A second payment, which Razorpay returns by itself', 'The site', '₹2,46,100', 'Payment pay_1'], ['The same buyer has paid another order for this piece', 'The site'], ['The buyer wants to return it', 'The buyer', 'It is faulty'],
    ])
  })
  it('names who, when, and what is known besides', () => {
    expect(says('step', 'send', { byWhom: 'Anu', at: later(-60), ids: { how: 'phone', declared: '246100', seal: 'S 12' } })).toEqual({ what: 'Handed to the courier', who: 'Anu', at: '11:00 on 26 December', text: null, more: ['By telephone', 'Declared to the courier: Rs 246100', 'Seal S 12'], open: false })
    expect(says('step', 'pay', { ids: { payment: 'pay_1', amount: 24610000 } })).toMatchObject({ what: 'Paid', who: 'The site', more: ['₹2,46,100', 'Payment pay_1'] })
    expect(says('step', 'deliver', { ids: { tookIt: 'other', card: 'Passport' } }, { delivery: 'collect' })).toMatchObject({ what: 'Collected', more: ['Somebody else took it', 'Card seen: Passport'] })
    expect([says('step', 'pan-ok', {}, { panProof: 'form97' }).what, says('shown', 'show-pan').what, says('note', 'note', { to: 'buyer', text: ' Two rings. ' }), says('message', 'payment.captured').what]).toMatchObject(['Form 97 signed', 'The PAN was opened', { what: 'Note, also for the buyer', text: 'Two rings.' }, 'Message from Razorpay: payment.captured'])
  })
  it('says who wanted that the order ends', () => {
    expect([says('step', 'end-paid', { text: 'The stone has a flaw' }), says('step', 'end-paid', { text: AS_ASKED }), says('step', 'cancel', { byWhom: 'buyer' })].map((t) => [t.what, t.text])).toEqual([['Cancelled by the house', 'The stone has a flaw'], ['Cancelled, as the buyer asked', null], ['Cancelled by the buyer', null]])
  })
  it('stays true when more has happened since', () => {
    // A part was agreed, and the rest has gone back later.
    const all = { refundSeen: 24610000 }, first = { ids: { amount: 100000 } }
    expect([says('step', 'part-ok', {}, all).what, says('step', 'part-ok', {}, { refundSeen: 100000 }).what]).toEqual(Array(2).fill('What has gone back is settled with the buyer'))
    expect([says('alarm', 'money-back', { ...first, doneAt: later(-9) }, { ...all, refundOk: 100000 }), says('alarm', 'money-back', { ids: { amount: 24510000 } }, { ...all, refundOk: 100000 })].map((t) => t.what.split(' has gone')[0])).toEqual(['₹1,000', 'The full amount, ₹2,46,100,'])
    // He did not want what was on its way, took it in the end, and returned it when it was faulty.
    const now = { state: 'delivered', deliveredAt: later(-60), returnAskedAt: later(-9), returnWhy: 'fault', returnWish: 'repair' } as const, back = (x: Partial<OrderEvent>) => says('alarm', 'return', x, now).what
    expect([back({ at: later(-90), doneAt: later(-80), ids: { why: 'late', wish: 'money' } }), back({ at: later(-9), doneAt: later(-5), ids: { why: 'different', wish: 'replace' } }), back({ at: later(-9) })]).toEqual(['The buyer does not want the piece: it is late.', 'The buyer returns the piece: it is not as described. Wanted: another one.', 'The buyer returns the piece: it is faulty. Wanted: a repair. Send the courier for it, and agree the day.'])
    // The refund has gone out since, or the order stands again. The parcel arrived, and was sent once more after a repair.
    const told = 'The refund has not been started. The buyer was told', over = { doneAt: later(-9) }
    expect([says('alarm', 'refund-late', over, { state: 'cancelled', refundDue: 24610000, refundSeen: 24610000, refundBy: '2026-12-25T06:00:00.000Z' }).what, says('alarm', 'refund-late', over, { state: 'paid' }).what]).toEqual([`${told}: by 25 December.`, `${told} that it would be.`])
    expect(says('alarm', 'parcel-missing', { ...over, at: '2026-12-10T06:00:00.000Z' }, { state: 'sent', sentAt: '2026-12-24T06:00:00.000Z' }).what).toMatch(/^Sent 7 days ago .* The last day for a claim is 21 December\./)
  })
  it('shows what has not gone out, and what nobody has dealt with', () => {
    const mail = (x: Partial<OrderEvent>) => { const t = says('mail', 'sent', { to: 'buyer', ...x }); return [t.what, t.text, t.open] }
    expect([mail({ doneAt: later(0) }), mail({}), mail({ tries: 2 }), mail({ tries: 1, problem: 'The address does not exist.' }), mail({ doneAt: later(0), problem: 'No longer true.' })]).toEqual([
      ['E-mail to the buyer: the piece is on its way', 'Sent at 12:00 on 26 December', false], ['E-mail to the buyer: the piece is on its way', 'On its way', false],
      ['E-mail to the buyer: the piece is on its way', 'Not gone out yet, tried 2 times', true], ['E-mail to the buyer: the piece is on its way', 'Not gone out yet, tried 1 time: The address does not exist.', true],
      ['E-mail to the buyer: the piece is on its way', 'Not sent: No longer true.', false],
    ])
    expect([says('alarm', 'refund-failed').open, says('alarm', 'refund-failed', { doneAt: later(0) }).text]).toEqual([true, 'Over since 12:00 on 26 December'])
  })
})

describe('who has a piece', () => {
  const SITUATIONS: [string, Order | null, { client?: boolean; by?: { who?: string | null; at: Date } }, string[], string[], string][] = [
    ['nobody', null, {}, ['Free.'], ['Free.'], 'Free'],
    ['an order whose time ran out', order({ payBy: later(-20), holdUntil: later(-5) }), {}, ['Free.'], ['Free.'], 'Free'],
    ['somebody is paying', order({}), {}, ['Somebody is buying it online and can pay until 12:10.', 'Take no money for it before then.'], ['Somebody is buying it online and can pay until 12:10.', 'Take no money for it before then.'], 'Being bought online'],
    ['the client is paying', order({}), { client: true }, ['Test Buyer is buying it online and can pay until 12:10.', 'Take no money for it before then.'], ['The client is buying it online and can pay until 12:10.', 'Take no money for it before then.'], 'Being bought online'],
    ['his time to pay is over, and the piece waits a little longer', order({ payBy: later(-1), holdUntil: later(14) }), {}, ['Somebody is buying it online.', 'The time to pay is over, but a payment may still be under way. Take no money for it yet.'], ['Somebody is buying it online.', 'The time to pay is over, but a payment may still be under way. Take no money for it yet.'], 'Being bought online'],
    ['the bank is silent', order({ payBy: later(-20), holdUntil: later(-5), attempt: 'pending' }), {}, ['Somebody is buying it online.', 'The time to pay is over, but a payment may still be under way. Take no money for it yet.'], ['Somebody is buying it online.', 'The time to pay is over, but a payment may still be under way. Take no money for it yet.'], 'Being bought online'],
    ['a transfer', order({ byTransfer: true, payBy: '2026-12-28T18:29:59.000Z', holdUntil: '2026-12-28T18:29:59.000Z' }), {}, ['Ordered. We wait for a bank transfer until Monday, 28 December.', 'Take no money for it in the meantime.'], ['Ordered. We wait for a bank transfer until Monday, 28 December.', 'Take no money for it in the meantime.'], 'Ordered, waits for a bank transfer'],
    ['a hold', order({ state: 'held', holdUntil: later(120) }), {}, ['Held for Test Buyer until 14:00.'], ['Held for a client until 14:00.'], 'Held for a client until 14:00'],
    ['a hold whose time is over', order({ state: 'held', holdUntil: later(-1) }), {}, ['Held for Test Buyer until 11:59.', 'The time is over. Is it still in the showcase?'], ['Held for a client until 11:59.', 'The time is over. Is it still in the showcase?'], 'Held for a client. The time is over'],
    ['sold online', order({ state: 'sent' }), {}, ['Sold online, order W2627-0001.'], ['Sold online, order W2627-0001.'], 'Sold online'],
    ['cancelled, and still marked as sold', paidThenEnded({ pieceCopy: COPY }), {}, ['Sold online, order W2627-0001.', 'Cancelled at 12:00 on 25 December. When it is in the showcase again, put it back on sale.'], ['Sold online, order W2627-0001.', 'Cancelled at 12:00 on 25 December. When it is in the showcase again, put it back on sale.'], 'Sold online'],
    ['its parcel did not arrive', order({ state: 'returned', returnWhy: 'lost', closedAt: later(-60) }), {}, ['Sold online, order W2627-0001.', 'The parcel did not arrive. If it is found, the owner can put the piece back on sale.'], ['Sold online, order W2627-0001.', 'The parcel did not arrive. If it is found, the owner can put the piece back on sale.'], 'Sold online'],
    ['sold over the counter', order({ state: 'sold' }), { by: { who: 'Ravi', at: NOW } }, ['Sold in the boutique on 26 December 2026 by Ravi.'], ['Sold in the boutique on 26 December 2026 by Ravi.'], 'Sold in the boutique'],
  ]
  it.each(SITUATIONS)('%s', (_, holder, x, forStaff, forOthers, short) => {
    expect([holderSays(holder, NOW, { names: true, ...x }), holderSays(holder, NOW, { names: false, ...x }), shortly(holder && lockOf(holder), NOW)]).toEqual([forStaff, forOthers, short])
  })
})

describe('the small page with the PAN', () => {
  const o = order({ state: 'paid', needsPan: true, panName: 'Anitha <b>Test', buyerName: 'Anitha Test' }), page = async (x: Partial<Parameters<typeof panPage>[0]> = {}) => { const r = panPage({ order: o, site, pan: 'ABCPT1234K', born: '1985-03-14', ...x }); return { html: await r.text(), headers: r.headers } }
  it('shows what the department wants to know, and is kept nowhere', async () => {
    const { html, headers } = await page()
    for (const part of ['<dd>ABCPT1234K</dd>', '<dd>Anitha &#60;b&#62;Test</dd>', '<dd>14/03/1985</dd>', 'It is written down that you opened it.', 'press “PAN checked”', 'href="/admin/collections/orders/100"']) expect(html).toContain(part)
    expect([headers.get('cache-control'), headers.get('referrer-policy'), headers.get('x-robots-tag')]).toEqual(['no-store', 'no-referrer', 'noindex, nofollow'])
    // Nothing comes from elsewhere, and no form leads anywhere.
    expect(headers.get('content-security-policy')).toMatch(/^default-src 'none'; style-src 'sha256-[^']+'; script-src 'sha256-[^']+'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'$/)
    expect(html).not.toMatch(/<(img|iframe|form|link)|src=/)
  })
  it('says what to do when it can no longer be read', async () => {
    const { html } = await page({ pan: null, born: null })
    expect(html).toContain('This PAN can no longer be read')
    expect(html).not.toMatch(/ABCPT|voucher"/)
  })
  it('asks for no check when it was checked, and prints a voucher only for an order that is paid', async () => {
    expect((await page({ order: { ...o, panProof: 'pan' } })).html).not.toContain('Income Tax')
    expect((await page({ order: { ...o, number: null } })).html).not.toMatch(/voucher"|Print/)
    expect((await page()).html).toMatch(/<div class="voucher">[^]*ABCPT1234K/)
  })
  it('takes for a PAN only what has the shape of one', () => {
    const open = (text: string | null) => opened(() => { if (text === null) throw new Error('no'); return text }, 'sealed', PAN)
    expect([open('ABCPT1234K'), open('\u0001\u0002'), open(null), opened(() => 'x', null, PAN), opened(() => '1985-03-14', 'x', BORN)]).toEqual(['ABCPT1234K', null, null, null, '1985-03-14'])
  })
})

it('a button is there only when the rules allow its step', () => {
  // The screens ask `can` first. Here: whatever `can` allows an owner has a form that fits the order.
  const owner = { kind: 'staff', id: 5, name: 'Anu', role: 'owner' } as const
  for (const state of ['awaiting', 'expired', 'cancelled', 'paid', 'making', 'sent', 'delivered', 'returned'] as const) for (const delivery of ['courier', 'collect'] as const) {
    const x = now({ state, delivery, needsPan: true, ...(state === 'cancelled' ? { number: 'W2627-0001', paidAmount: 100 } : {}) })
    for (const step of ORDER_STEPS) if (can(x, step, owner, site) === true && step !== 'done') expect(askOrder(step, x, site).length, `${step} in ${state}`).toBeGreaterThan(0)
  }
})
