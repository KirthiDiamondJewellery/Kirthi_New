import { describe, expect, it } from 'vitest'
import type { Actor, Order, OrderEvent, State } from '@/lib/orders/contract'
import { can, canClaim, dueForDeletion, financialYear, goesTo, isLate, keepUnpaidDays, LABEL, LIMITS, newReference, newToken, ON_PIECE, returnUntil, rootOf, sameBuyer, STEPS } from '@/lib/orders/rules'
import { alarm, anOrder, aSelling, aSite, asNow, days, later, NOW, paidThenEnded } from '../shop'

/** The steps of an order as the document describes them (7.2, 7.3), written down a second time and compared with what the site allows. */
const STATES = Object.keys(LABEL) as State[], ANY = STATES.join(' ')
const staff = (role: 'contributor' | 'editor' | 'owner'): Actor => ({ kind: 'staff', id: 1, name: 'Meera', role })
const WHO: Record<string, Actor> = { buyer: { kind: 'buyer' }, site: { kind: 'site' }, contributor: staff('contributor'), editor: staff('editor'), owner: staff('owner') }
const site = aSite()
const made: Partial<Order> = { madeToOrder: true }, collected: Partial<Order> = { delivery: 'collect' }

/** For each step: who may press it in which states, and what else has to be true, so that the answer is yes there. */
type Row = { may: Record<string, string>; when?: (state: State) => Partial<Order>; events?: OrderEvent[] }
const forStaff = (states: string, buyer?: string) => ({ editor: states, owner: states, ...(buyer ? { buyer } : {}) })
const goesOut = (state: State): Partial<Order> => (state === 'making' ? made : state === 'delivered' ? { repairSince: days(-1) } : {})
const afterPay = 'paid making sent'
const TABLE: Record<string, Row> = {
  change: { may: { buyer: 'awaiting' } },
  link: { may: { buyer: 'awaiting', site: 'awaiting' }, when: () => ({ linkId: null }) },
  look: { may: forStaff(ANY, ANY) },
  'more-time': { may: forStaff('awaiting', 'awaiting') },
  again: { may: { buyer: 'awaiting' }, when: () => ({ payBy: later(-1) }) },
  cancel: { may: { buyer: `awaiting ${afterPay}` }, when: (s) => (s === 'sent' ? collected : s === 'making' ? made : {}) },
  end: { may: forStaff('awaiting') },
  'by-transfer': { may: forStaff('awaiting') },
  'paid-by-transfer': { may: forStaff('awaiting'), when: () => ({ byTransfer: true }) },
  pay: { may: { site: 'awaiting expired cancelled' } },
  expire: { may: { site: 'awaiting' } },
  take: { may: forStaff(afterPay) },
  'show-pan': { may: forStaff(ANY), when: () => ({ panSealed: 'sealed' }) },
  'pan-ok': { may: forStaff(ANY), when: () => ({ needsPan: true }) },
  'pan-ask': { may: forStaff('paid making') },
  pan: { may: { buyer: 'paid making' }, when: () => ({ panWanted: true }) },
  correct: { may: forStaff(`${afterPay} delivered`), when: () => ({ ...collected, repairSince: days(-1) }) },
  begin: { may: forStaff('paid'), when: () => made },
  told: { may: forStaff('making'), when: () => made },
  pack: { may: forStaff('paid making'), when: goesOut },
  send: { may: forStaff('paid making delivered'), when: goesOut },
  ready: { may: forStaff('paid making delivered'), when: (s) => ({ ...collected, ...goesOut(s) }) },
  'came-back': { may: forStaff('sent') },
  deliver: { may: forStaff('sent') },
  proof: { may: forStaff('delivered') },
  arrived: { may: { buyer: 'sent' } },
  'new-date': { may: forStaff(afterPay) },
  'cancel-wish': { may: { buyer: 'paid making' }, when: (s) => ({ packingAt: later(-5), ...goesOut(s) }) },
  'end-paid': { may: forStaff(afterPay), when: () => collected },
  here: { may: forStaff('cancelled'), when: () => ({ number: 'W2627-0001' }) },
  'stands-again': { may: forStaff('cancelled'), when: () => ({ number: 'W2627-0001' }) },
  'part-ok': { may: forStaff(ANY), when: () => ({ refundSeen: 100 }) },
  'return-wanted': { may: forStaff('sent delivered', 'delivered') },
  keeps: { may: forStaff('sent delivered'), when: () => ({ returnAskedAt: later(-5) }) },
  'repair-in': { may: forStaff('delivered') },
  'take-back': { may: forStaff('sent delivered') },
  'refunded-otherwise': { may: { owner: ANY }, when: () => ({ refundDue: 24610000 }) },
  paper: { may: forStaff(ANY), when: () => ({ refunded: 100 }) },
  'back-on-sale': { may: forStaff('cancelled returned sold') },
  resend: { may: forStaff(ANY) },
  note: { may: forStaff(ANY) },
  done: { may: forStaff(ANY), events: [alarm('refund-failed')] },
}
const allows = (name: string, o: Partial<Order>, who = 'editor', events: OrderEvent[] = [], at = site) => can(asNow(anOrder(o), events), name, WHO[who], at)

describe('who may do what, and when', () => {
  it('every step, in every state, for everybody', () => {
    const real: Record<string, Record<string, string>> = {}, odd: string[] = []
    for (const [name, { when, events }] of Object.entries(TABLE)) {
      real[name] = {}
      for (const who of Object.keys(WHO)) {
        const yes = STATES.filter((state) => {
          const answer = allows(name, { state, ...when?.(state) }, who, events)
          // Whoever may not, or not in this state, hears nothing but that. The one exception: a parcel that can still be stopped.
          if (answer !== true && answer !== 'not-now') odd.push(`${name}, ${state}, ${who}: ${answer}`)
          return answer === true
        })
        if (yes.length) real[name][who] = yes.join(' ')
      }
    }
    const inOrder = (states: string) => STATES.filter((s) => states.split(' ').includes(s)).join(' ')
    expect(real).toEqual(Object.fromEntries(Object.entries(TABLE).map(([k, { may }]) => [k, Object.fromEntries(Object.entries(may).map(([who, states]) => [who, inOrder(states)]))])))
    expect(odd).toEqual([])
  })
  it('the table knows every step, and those on a piece are never made on an order', () => {
    expect([...new Set(STEPS.map((r) => r.step))].sort()).toEqual([...Object.keys(TABLE), 'place', ...ON_PIECE].sort())
    for (const name of [...ON_PIECE, 'place', 'nonsense', 'toString', '']) for (const who of Object.keys(WHO)) for (const state of STATES) expect(allows(name, { state }, who)).toBe('not-now')
  })
  it('where a step leads', () => {
    const to = (name: string, o: Partial<Order>) => STEPS.filter((r) => r.step === name && r.from.includes(o.state!)).map((r) => goesTo(r, anOrder(o)))
    expect([to('cancel', { state: 'awaiting' }), to('begin', { state: 'paid' }), to('send', { state: 'making' }), to('take', { state: 'sent' }), to('back-on-sale', { state: 'sold' }), to('back-on-sale', { state: 'returned' })]).toEqual([['cancelled'], ['making'], ['sent'], ['sent'], ['released'], ['returned']])
    // A parcel that comes back goes to where it was sent from.
    expect([to('came-back', { state: 'sent' }), to('came-back', { state: 'sent', ...made }), to('came-back', { state: 'sent', ...made, deliveredAt: days(-3) })]).toEqual([['paid'], ['making'], ['delivered']])
  })
})

describe('before payment', () => {
  it('nothing changes while a bank has not answered, or once money has been seen', () => {
    for (const attempt of ['pending', 'taken', 'unknown'] as const) expect(['change', 'cancel', 'again'].map((s) => allows(s, { attempt, ...(s === 'again' ? { payBy: later(-1) } : {}) }, 'buyer')).concat(['end', 'by-transfer'].map((s) => allows(s, { attempt })))).toEqual(Array(5).fill('under-way'))
    // Money of a wrong amount: the house ends the order and pays it back, and nobody else touches it.
    const wrong = { attempt: 'wrong' as const, paymentId: 'pay_1' }
    expect([allows('change', wrong, 'buyer'), allows('cancel', wrong, 'buyer'), allows('by-transfer', wrong), allows('end', wrong)]).toEqual(['not-now', 'not-now', 'not-now', true])
    expect([allows('cancel', { attempt: 'failed' }, 'buyer'), allows('end', { attempt: 'failed' })]).toEqual([true, true])
  })
  it('details change and more time is given while there is time, ten times at most; beginning again comes after', () => {
    const over = { payBy: later(0) }
    expect([allows('change', over, 'buyer'), allows('more-time', over, 'buyer'), allows('again', over, 'buyer'), allows('again', {}, 'buyer'), allows('more-time', { moreTime: 9 }, 'buyer'), allows('more-time', { moreTime: 10 }, 'buyer')]).toEqual(['not-now', 'not-now', true, 'not-now', true, 'not-now'])
  })
  it('a transfer has no clock and no link', () => {
    const byTransfer = { byTransfer: true, linkId: null }
    expect(['more-time', 'link', 'again'].map((s) => allows(s, { ...byTransfer, ...(s === 'again' ? { payBy: later(-1) } : {}) }, 'buyer'))).toEqual(['not-now', 'not-now', 'not-now'])
    expect([allows('by-transfer', byTransfer), allows('paid-by-transfer', {}), allows('paid-by-transfer', { ...byTransfer, payBy: later(-5000), holdUntil: later(-5000) }), allows('by-transfer', {}, 'owner', [], aSite({ s: { bankDetails: ' ' } }))]).toEqual(['not-now', 'not-now', true, 'not-now'])
    expect([allows('link', { linkId: 'plink_1' }, 'site'), allows('cancel', byTransfer, 'buyer'), allows('end', byTransfer)]).toEqual(['not-now', true, true])
  })
})

describe('from payment to delivery', () => {
  it('work begins 24 hours after payment is known, only on a piece made to order, and not without the PAN', () => {
    const at = (known: string) => allows('begin', { state: 'paid', ...made, paidAt: days(-3), knownAt: known })
    expect([at(later(-24 * 60)), at(later(-24 * 60 + 1)), allows('begin', { state: 'paid' }), allows('begin', { state: 'paid', ...made, needsPan: true }), allows('begin', { state: 'paid', ...made, needsPan: true, panProof: 'form97' })]).toEqual([true, 'too-early', 'not-now', 'not-now', true])
  })
  it('a piece leaves the house a day later, made, answered, and with the PAN checked', () => {
    const today = later(-1), send = (o: Partial<Order>, events?: OrderEvent[], at = site) => allows('send', { state: 'paid', ...o }, 'editor', events, at)
    // The day in India counts, not 24 hours: paid shortly before midnight, sent in the morning.
    const night = new Date('2026-12-25T18:29:00.000Z'), morning = aSite({ now: new Date('2026-12-26T04:30:00.000Z') })
    expect([send({ paidAt: today, knownAt: today }), send({ paidAt: night.toISOString(), knownAt: night.toISOString() }, [], morning), send({ paidAt: later(2, night), knownAt: later(2, night) }, [], morning)]).toEqual(['too-early', true, 'too-early'])
    expect([send({}, [alarm('wish')]), send({}, [alarm('cancel-wish')]), send({}, [alarm('wish', { doneAt: today })]), send({}, [alarm('no-answer')]), send({ needsPan: true }), send({ needsPan: true, panProof: 'pan' }), send(collected), send(made), allows('send', { state: 'delivered' }), allows('ready', { state: 'delivered', ...collected }), allows('ready', { state: 'paid', ...collected, paidAt: today, knownAt: today })])
      .toEqual(['answer-first', 'answer-first', true, true, 'not-now', true, 'not-now', 'not-now', 'not-now', 'not-now', true])
    // It has come back because the buyer no longer wants it, or not as it was repaired. Nobody sends it to him again before he was asked.
    for (const back of [{}, { state: 'delivered', deliveredAt: days(-9), repairSince: days(-3) }] as Partial<Order>[]) expect([send(back, [alarm('return')]), send(back, [alarm('return', { doneAt: today })])]).toEqual(['answer-first', true])
  })
  it('a parcel that left before the buyer cancelled is stopped, whatever else is asked', () => {
    const gone = { ...paidThenEnded(), packingAt: later(-60) }
    expect([allows('send', gone), allows('send', gone, 'buyer'), allows('send', gone, 'contributor'), allows('send', { ...gone, pieceHereAt: later(-5) }), allows('send', { state: 'cancelled' }), allows('send', { ...gone, ...collected })]).toEqual(['stop-parcel', 'not-now', 'not-now', 'not-now', 'not-now', 'not-now'])
  })
  it('money that has gone back, or is questioned, keeps the piece in the house, whichever step it is', () => {
    for (const money of [{ refundSeen: 100 }, { refundSeen: 100, refundOk: 50 }, { dispute: 'open' as const }, { dispute: 'lost' as const }]) {
      expect([allows('begin', { state: 'paid', ...made, ...money }), allows('pack', { state: 'paid', ...money }), allows('send', { state: 'paid', ...money }), allows('ready', { state: 'paid', ...collected, ...money }), allows('deliver', { state: 'sent', ...collected, ...money })]).toEqual(Array(5).fill('money-gone'))
      // Whatever is still to be done before: that the money is gone is said first.
      expect(allows('send', { state: 'paid', ...money }, 'editor', [alarm('wish')])).toBe('money-gone')
      // The parcel is on its way already: that it has arrived is only written down.
      expect(allows('deliver', { state: 'sent', ...money })).toBe(true)
    }
    for (const fine of [{ refundSeen: 100, refundOk: 100 }, { dispute: 'over' as const }]) expect(allows('send', { state: 'paid', ...fine })).toBe(true)
  })
  it('details are corrected until the piece is with the buyer, and again when it goes out after a repair', () => {
    expect([allows('correct', { state: 'sent' }), allows('correct', { state: 'sent', ...collected }), allows('correct', { state: 'delivered' }), allows('correct', { state: 'delivered', repairSince: days(-1) })]).toEqual(['not-now', true, 'not-now', true])
    expect([allows('came-back', { state: 'sent', ...collected }), allows('arrived', { state: 'sent', ...collected }, 'buyer'), allows('proof', { state: 'delivered', proofAt: days(-1) }), allows('told', { state: 'making', ...made, workToldAt: days(-1) }), allows('pack', { state: 'paid', packingAt: later(-5) })]).toEqual(Array(5).fill('not-now'))
  })
})

it('a return is noted while the piece is away. One that waits here, or is here for repair, is cancelled or taken back', () => {
  expect(([{ state: 'sent' }, { state: 'delivered' }, { state: 'sent', ...collected }, { state: 'delivered', repairSince: days(-1) }] as Partial<Order>[]).map((x) => allows('return-wanted', x))).toEqual([true, true, 'not-now', 'not-now'])
  // Only what somebody had, or what was on its way to him, can be taken back.
  expect(([{ state: 'sent' }, { state: 'delivered' }, { state: 'sent', ...collected }, { state: 'sent', ...collected, deliveredAt: days(-9) }, { state: 'delivered', repairSince: days(-1) }] as Partial<Order>[]).map((x) => allows('take-back', x))).toEqual([true, true, 'not-now', true, true])
})

describe('the right to cancel, and money back', () => {
  const cancels = (o: Partial<Order>, events?: OrderEvent[]) => [allows('cancel', o, 'buyer', events), allows('cancel-wish', o, 'buyer', events)]
  it('ends when the piece is packed, when the buyer has been told that work has begun, or when it is sent or delivered', () => {
    const packing = { packingAt: later(-5) }, told = { state: 'making' as const, ...made, workToldAt: days(-1) }
    expect(cancels({ state: 'paid' })).toEqual([true, 'not-now'])
    expect(cancels({ state: 'paid', ...packing })).toEqual(['not-now', true])
    expect(cancels({ state: 'paid', ...packing }, [alarm('cancel-wish')])).toEqual(['not-now', 'not-now'])
    expect(cancels({ state: 'making', ...made })).toEqual([true, 'not-now'])
    expect(cancels(told)).toEqual(['not-now', 'not-now'])
    expect(cancels({ state: 'sent' })).toEqual(['not-now', 'not-now'])
    expect(cancels({ state: 'sent', ...collected })).toEqual([true, 'not-now'])
    // Repaired and waiting at the boutique: it was his already, so it is a return and no cancelling.
    expect(cancels({ state: 'sent', ...collected, deliveredAt: days(-9) })).toEqual(['not-now', 'not-now'])
    expect([allows('end-paid', { state: 'sent', ...collected, deliveredAt: days(-9) }), allows('end-paid', { state: 'sent' }), allows('end-paid', told)]).toEqual(['not-now', 'not-now', true])
  })
  it('comes back when the first promised date has passed, whatever date was offered since', () => {
    const late = { promisedFirst: days(-1), promisedBy: days(20) }, told = { state: 'making' as const, ...made, workToldAt: days(-9), ...late }
    expect(cancels(told)).toEqual([true, 'not-now'])
    expect(cancels({ ...told, packingAt: later(-5) })).toEqual(['not-now', true])
    // On its way he refuses the parcel instead.
    expect(cancels({ state: 'sent', ...late })).toEqual(['not-now', 'not-now'])
  })
  it('the piece is looked for before money goes back, and an order can stand again until some has gone', () => {
    const o = paidThenEnded()
    expect([allows('here', o), allows('here', { ...o, pieceHereAt: later(-5) }), allows('here', { ...o, returnWhy: 'lost' }), allows('here', { ...o, ...made }), allows('here', { ...o, ...made, workBegunAt: days(-1) }), allows('here', { state: 'cancelled' })]).toEqual([true, 'not-now', 'not-now', 'not-now', true, 'not-now'])
    expect([allows('stands-again', o), allows('stands-again', { ...o, holdsPiece: null }), allows('stands-again', { ...o, holdsPiece: null, ...made }), allows('stands-again', { ...o, refundSeen: 1 }), allows('stands-again', { ...o, refunded: 1 }), allows('stands-again', { state: 'cancelled' })]).toEqual([true, 'not-now', true, 'not-now', 'not-now', 'not-now'])
  })
  it('paying back another way is for the owner, and never beside a refund or a dispute at Razorpay', () => {
    const o = paidThenEnded(), pays = (x: Partial<Order>, who = 'owner') => allows('refunded-otherwise', { ...o, ...x }, who)
    expect([pays({}), pays({}, 'editor'), pays({ dispute: 'open' }), pays({ dispute: 'lost' }), pays({ refundSeen: 100 }), pays({ refunded: 24610000, refundSeen: 24610000 }), pays({ refundDue: null }), pays({ byTransfer: true, refundSeen: 100, refunded: 100 })]).toEqual([true, 'not-now', 'in-dispute', 'in-dispute', 'refund-runs', 'not-now', 'not-now', true])
    expect([allows('part-ok', { ...o, refundSeen: 100 }), allows('part-ok', { state: 'paid', refundSeen: 100, refundOk: 100 }), allows('paper', o)]).toEqual(['not-now', 'not-now', 'not-now'])
  })
  it('nobody confirms “only a part” of the whole amount while the piece can still go', () => {
    const part = { refundSeen: 100000 }, all = { refundSeen: 24610000 }, lost = { dispute: 'lost' as const, refundSeen: 5000000 }, says = (x: Partial<Order>) => [part, all, lost].map((gone) => allows('part-ok', { ...x, ...gone }))
    // In the house, at a boutique, or in for repair: what follows would be “Write the bill and send it”.
    for (const here of [{ state: 'paid' }, { state: 'making', ...made }, { state: 'sent', ...collected }, { state: 'delivered', repairSince: days(-1) }] as Partial<Order>[]) expect(says(here), JSON.stringify(here)).toEqual([true, 'not-now', 'not-now'])
    // Away: it only says that the matter is settled with the buyer.
    for (const away of [{ state: 'sent' }, { state: 'delivered' }] as Partial<Order>[]) expect(says(away), JSON.stringify(away)).toEqual([true, true, true])
  })
  it('after “it did not arrive” only the owner puts the piece on sale again, and nobody without its lock', () => {
    const back = { state: 'returned' as const }, lost = { ...back, returnWhy: 'lost' as const }
    expect([allows('back-on-sale', back), allows('back-on-sale', lost), allows('back-on-sale', lost, 'owner'), allows('back-on-sale', { ...back, holdsPiece: null }), allows('repair-in', { state: 'delivered', repairSince: days(-1) })]).toEqual([true, 'not-now', true, 'not-now', 'not-now'])
  })
  it('“Done” closes only what a person may close', () => {
    const done = (what: string, x = {}) => allows('done', { state: 'paid' }, 'editor', [alarm(what, x)])
    expect(['refund-failed', 'paid-back', 'paid-back-twice', 'cancel-wish', 'return', 'wish', 'unknown-money', 'key-refused', 'no-links', 'signature', 'many-holds', 'messages-off'].map((w) => done(w))).toEqual(Array(12).fill(true))
    expect(['dispute', 'wrong-amount', 'not-taken', 'not-collected', 'two-payments', 'money-back', 'refund-late', 'parcel-missing', 'bank-waiting', 'no-answer', 'closed-itself'].map((w) => done(w))).toEqual(Array(11).fill('not-now'))
    expect([done('wish', { doneAt: days(-1) }), done('wish', { kind: 'note' })]).toEqual(['not-now', 'not-now'])
  })
})

it('a step on a piece asks who has it now', () => {
  const over = later(-1), had = { payBy: later(-20), holdUntil: over }
  const holders: Record<string, Order | null> = {
    nobody: null, 'a buyer': anOrder(), 'a buyer whose time is over': anOrder(had), 'over, bank silent': anOrder({ ...had, attempt: 'pending' }), 'over, wrong amount': anOrder({ ...had, attempt: 'wrong' }), 'over, attempt failed': anOrder({ ...had, attempt: 'failed' }), 'over, by transfer': anOrder({ ...had, byTransfer: true }),
    'a client': anOrder({ state: 'held' }), 'a client whose time is over': anOrder({ state: 'held', holdUntil: over }), 'sold in the boutique': anOrder({ state: 'sold' }), 'sold online': anOrder({ state: 'paid' }), 'cancelled after payment': paidThenEnded(), lost: anOrder({ state: 'returned', returnWhy: 'lost' }),
  }
  const answers = (name: string, who: string) => Object.fromEntries(Object.entries(holders).flatMap(([k, h]) => { const a = canClaim(h, name, WHO[who], NOW); return a === 'not-now' ? [] : [[k, a]] }))
  const paying = Object.fromEntries(['a buyer', 'over, bank silent', 'over, wrong amount', 'over, by transfer'].map((k) => [k, 'buyer-paying']))
  const free = { nobody: true, 'a buyer whose time is over': true, 'over, attempt failed': true, ...paying }
  for (const who of ['contributor', 'editor', 'owner']) {
    expect([who, answers('sold', who), answers('hold', who)]).toEqual([who, free, free])
    expect([who, answers('sold-to-client', who)]).toEqual([who, { 'a client': true, 'a client whose time is over': true, ...paying }])
    expect([who, answers('still-here', who)]).toEqual([who, { 'a client whose time is over': true, ...paying }])
  }
  for (const who of ['editor', 'owner']) {
    expect([who, answers('hide', who)]).toEqual([who, free])
    expect([who, answers('longer', who), answers('end-hold', who)]).toEqual([who, ...Array(2).fill({ 'a client': true, 'a client whose time is over': true, ...paying })])
    expect([who, answers('back-on-sale', who)]).toEqual([who, { 'sold in the boutique': true, 'cancelled after payment': true, ...(who === 'owner' ? { lost: true } : {}) }])
  }
  for (const name of ['longer', 'end-hold', 'hide', 'back-on-sale']) expect([name, answers(name, 'contributor')]).toEqual([name, {}])
  for (const name of [...ON_PIECE, 'back-on-sale']) expect([name, answers(name, 'buyer'), answers(name, 'site')]).toEqual([name, {}, {}])
  expect([answers('take', 'owner'), answers('nonsense', 'owner')]).toEqual([{}, {}])
})

describe('days and years are those of India', () => {
  const at = (iso: string) => new Date(iso)
  it('an order is late from the day after its first promised one', () => {
    const o = (x: Partial<Order> = {}) => anOrder({ state: 'paid', promisedFirst: '2026-12-31T06:30:00.000Z', promisedBy: '2027-01-20T06:30:00.000Z', ...x })
    expect([isLate(o(), at('2026-12-31T18:29:59.000Z')), isLate(o(), at('2026-12-31T18:30:00.000Z'))]).toEqual([false, true])
    const after = at('2027-01-05T06:30:00.000Z'), waits = (sentAt: string) => isLate(o({ state: 'sent', delivery: 'collect', sentAt }), after)
    // Ready at the boutique in time is in time, however long it waits there. A parcel on its way is not.
    expect([waits('2026-12-31T18:29:00.000Z'), waits('2026-12-31T18:31:00.000Z'), isLate(o({ state: 'sent', sentAt: '2026-12-30T06:30:00.000Z' }), after)]).toEqual([false, true, true])
    expect(STATES.filter((state) => isLate(o({ state }), after))).toEqual(['paid', 'making', 'sent'])
    expect([isLate(o({ state: 'sent', deliveredAt: '2026-12-28T06:30:00.000Z' }), after), isLate(o({ promisedFirst: null }), after)]).toEqual([false, false])
  })
  it('a change of mind counts until the end of the seventh day after delivery', () => {
    const until = (deliveredAt: string, x: Partial<Order> = {}) => returnUntil(anOrder({ state: 'delivered', deliveredAt, ...x }))?.toISOString() ?? null
    expect(until('2026-12-28T18:29:00.000Z')).toBe('2027-01-04T18:29:59.999Z')
    expect(until('2026-12-28T18:30:00.000Z')).toBe('2027-01-05T18:29:59.999Z')
    expect([until('2026-12-28T06:00:00.000Z', made), returnUntil(anOrder({ state: 'sent' }))]).toEqual([null, null])
  })
  it('a financial year begins on the first of April in India', () => {
    expect(['2027-03-31T18:29:59.000Z', '2027-03-31T18:30:00.000Z', '2026-12-31T20:00:00.000Z', '2099-04-01T06:00:00.000Z', '2009-01-01T06:00:00.000Z'].map((d) => financialYear(at(d)))).toEqual(['2627', '2728', '2627', '9900', '0809'])
  })
})

describe('what is deleted, and when', () => {
  const s = aSelling(), due = (row: object, now: Date, x = s) => dueForDeletion(row as Order, x, now)
  it('the connection after a day, and never the rest of an order that is open', () => {
    const o = anOrder({ sender: 'a connection', panSealed: 'x', dobSealed: 'y', createdAt: NOW.toISOString() })
    expect([due(o, new Date(later(24 * 60 - 1))), due(o, new Date(later(24 * 60))), due({ ...o, sender: null }, new Date(days(400)))]).toEqual([[], ['sender'], []])
  })
  it('an unpaid order after the days of the settings, from the 13th of May 2027 after a year', () => {
    const o = anOrder({ state: 'expired', closedAt: '2026-12-26T06:30:00.000Z' })
    expect([due(o, new Date(days(7))), due(o, new Date(later(7 * 24 * 60 - 1)))]).toEqual([['all'], []])
    expect([keepUnpaidDays(s, new Date('2027-05-12T18:29:00.000Z')), keepUnpaidDays(s, new Date('2027-05-12T18:30:00.000Z')), keepUnpaidDays({ keepUnpaidDays: 500 }, new Date('2027-06-01'))]).toEqual([7, 365, 500])
    const spring = anOrder({ state: 'cancelled', closedAt: '2027-05-10T06:30:00.000Z' })
    expect([due(spring, new Date('2027-05-17T06:30:00.000Z')), due(spring, new Date('2028-05-09T06:30:00.000Z'))]).toEqual([[], ['all']])
    // A client's hold that became an order goes when that order has been decided, not before.
    expect([due(anOrder({ state: 'released' }), new Date(days(400))), due(anOrder({ state: 'held', closedAt: null }), new Date(days(400)))]).toEqual([[], []])
    // Money that came too late, or in a wrong amount, makes it a matter of the books.
    expect(due({ ...o, paymentId: 'pay_1', paidAt: '2026-12-26T07:00:00.000Z' }, new Date(days(400)))).toEqual([])
  })
  it('a sale after the seventh full tax year', () => {
    const paid = (paidAt: string, x: Partial<Order> = {}) => anOrder({ state: 'delivered', placedAt: paidAt, createdAt: paidAt, paidAt, knownAt: paidAt, deliveredAt: paidAt, ...x })
    const last = new Date('2034-03-31T18:29:59.000Z'), first = new Date('2034-03-31T18:30:00.000Z')
    expect([due(paid('2027-02-10T06:00:00.000Z'), last), due(paid('2027-02-10T06:00:00.000Z'), first)]).toEqual([[], ['all']])
    // Delivered in April: the next year counts.
    expect(due(paid('2027-03-25T06:00:00.000Z', { deliveredAt: '2027-04-02T06:00:00.000Z' }), first)).toEqual([])
    const shop = anOrder({ state: 'sold', placedAt: null, createdAt: '2027-02-10T06:00:00.000Z', updatedAt: '2027-02-10T06:00:00.000Z' })
    expect([due(shop, last), due(shop, first)]).toEqual([[], ['all']])
  })
  it('the PAN when it has done its work, at the latest 90 days after sending, and the date of birth when it is checked', () => {
    const pan = { panSealed: 'x', panTail: '234F', dobSealed: 'y' }, sent = { ...pan, sentAt: days(0), deliveredAt: days(3) }
    expect(due(anOrder({ state: 'paid', ...pan }), new Date(days(60)))).toEqual([])
    expect(due(anOrder({ state: 'paid', ...pan, panProof: 'pan' }), NOW)).toEqual(['birth'])
    expect([due(anOrder({ state: 'delivered', ...sent }), new Date(days(32.9))), due(anOrder({ state: 'delivered', ...sent }), new Date(days(33)))]).toEqual([[], ['birth', 'pan']])
    expect([due(anOrder({ state: 'sent', ...pan, sentAt: days(0) }), new Date(days(89))), due(anOrder({ state: 'sent', ...pan, sentAt: days(0) }), new Date(days(90)))]).toEqual([[], ['birth', 'pan']])
    expect([due(paidThenEnded(pan), new Date(days(200))), due(paidThenEnded({ ...pan, refundedAt: days(0) }), new Date(days(29))), due(paidThenEnded({ ...pan, refundedAt: days(0) }), new Date(days(30)))]).toEqual([[], [], ['birth', 'pan']])
    expect(due(anOrder({ state: 'expired', ...pan, closedAt: days(0) }), NOW)).toEqual(['birth', 'pan'])
    // Money that came after the time had run out, and went back.
    const tooLate = anOrder({ state: 'expired', ...pan, closedAt: days(0), paymentId: 'pay_1', paidAt: days(0), refundDue: 24610000 })
    expect([due(tooLate, new Date(days(200))), due({ ...tooLate, refundedAt: days(1) }, new Date(days(30.9))), due({ ...tooLate, refundedAt: days(1) }, new Date(days(31)))]).toEqual([[], [], ['birth', 'pan']])
    expect(due(anOrder({ state: 'delivered', ...sent, panSealed: null, panTail: null, dobSealed: null }), new Date(days(40)))).toEqual([])
  })
  it('a line of the trail and a complaint go with their order, or on their own when they have none', () => {
    const line = alarm('signature', { at: '2027-02-10T06:00:00.000Z' }), first = new Date('2034-03-31T18:30:00.000Z')
    expect([due(line, first), due({ ...line, order: 1 }, first), due({ ...line, complaint: 1 }, first), due(line, new Date('2034-03-31T18:29:00.000Z'))]).toEqual([['all'], [], [], []])
    const c = { id: 1, number: 'X', name: 'A', text: 'b', state: 'settled', receivedAt: '2027-01-05T06:00:00.000Z', settleBy: '2027-02-05T06:30:00.000Z', settledAt: '2027-01-10T06:00:00.000Z', createdAt: '2027-01-05T06:00:00.000Z', updatedAt: '2027-01-10T06:00:00.000Z', sender: 'x' }
    expect([due(c, new Date('2027-01-06T05:59:00.000Z')), due(c, new Date('2027-01-06T06:00:00.000Z')), due({ ...c, sender: null }, new Date('2030-01-10T05:59:00.000Z')), due(c, new Date('2030-01-10T06:00:00.000Z')), due({ ...c, order: 5, sender: null }, new Date('2036-01-01')), due({ ...c, settledAt: null, sender: null }, new Date('2036-01-01'))]).toEqual([[], ['sender'], [], ['all'], [], []])
  })
  it('a request some months after its last change', () => {
    const e = { id: 1, name: 'A', phone: '1', createdAt: '2026-11-30T06:00:00.000Z', updatedAt: '2026-11-30T06:00:00.000Z' }
    expect([due(e, new Date('2027-12-30T05:59:00.000Z')), due(e, new Date('2027-12-30T06:00:00.000Z')), due(e, new Date('2027-02-01'), aSelling({ enquiryMonths: 1 }))]).toEqual([[], ['all'], ['all']])
  })
})

it('the same buyer: from one hold, or with the same telephone and the same e-mail address', () => {
  const a = anOrder({ id: 1, buyerEmail: 'Anitha@test.invalid ' }), b = anOrder({ id: 2, buyerEmail: 'anitha@test.invalid' }), hold = anOrder({ id: 3, state: 'held', phoneClean: '1', buyerEmail: null })
  expect([sameBuyer(a, b), sameBuyer(a, { ...b, phoneClean: '2' }), sameBuyer(a, { ...b, buyerEmail: 'other@test.invalid' }), sameBuyer(a, hold), sameBuyer({ ...a, cameFrom: 3 }, hold), sameBuyer({ ...hold, id: 4, phoneClean: null }, { ...hold, phoneClean: null })]).toEqual([true, false, false, false, true, false])
  expect([rootOf(a), rootOf({ ...a, cameFrom: 3 }), rootOf({ ...a, cameFrom: hold })]).toEqual([1, 3, 3])
})
it('a reference is read out without a mistake, and an address cannot be guessed', () => {
  const some = Array.from({ length: 200 }, newReference)
  expect(some.every((r) => /^[2-9A-HJKMNP-Z]{10}$/.test(r)) && new Set(some).size === 200 && !/[ILO01]/.test(some.join(''))).toBe(true)
  expect([newToken(), newToken()].every((t) => /^[0-9a-f]{40}$/.test(t))).toBe(true)
  expect(LIMITS).toMatchObject({ extraHold: 15 * 60_000, moreTime: 30 * 60_000, moreTimes: 10, returnDays: 7 })
})
