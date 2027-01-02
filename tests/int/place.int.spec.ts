import { getPayload, type Payload, type Where } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { indiaDate } from '@/lib/india'
import { partsOf } from '@/lib/orders/mails'
import type { FormState, Order, Piece } from '@/lib/orders/contract'
import { placeOrder } from '@/lib/orders/place'
import { orderNow } from '@/lib/orders/rules'
import { open, seal, termsSign } from '@/lib/orders/seal'
import { settle } from '@/lib/orders/settle'
import { TERMS } from '@/lib/orders/texts'
import config from '@/payload.config'
import { DAY, HOUR, MINUTE, shopOpen, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** The form arrives (tests 9 to 11, and the parts of 17, 18, 20 and 25 that belong to it). */
let payload: Payload, w: World, senders = 0
beforeAll(async () => { payload = await getPayload({ config: await config }); w = await shopOpen(payload) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

const LONG = 300_000
type Typed = Record<string, string | undefined>
const GOOD = { name: 'Anitha Menon', email: 'anitha@test.invalid', phone: '+91 98470 12345', delivery: 'courier', who: 'self', addressLine: '12 Marine Drive', locality: 'Ernakulam', pin: '682031', town: 'Kochi', state: '32', agree: 'on' }
const PAN = { pan: 'ABCPE1234F', bornDay: '5', bornMonth: '7', bornYear: '1980' }
const OTHER = { name: 'Biju Thomas', email: 'biju@test.invalid', phone: '94470 11111' }
const HELD = 'Someone else is buying this piece at the moment. It may become free again at 12:45. If you are that buyer, the link to your order is in your e-mail.'
/** Below the amount from which a PAN is needed. */
const piece = (x: Partial<Piece> = {}) => w.piece({ price: 150000, ...x })
/** Today's gold rate, as it is read during the day. */
const rate = (rate22: number) => payload.updateGlobal({ slug: 'gold-rate', data: { rate22, rate18: rate22 * 0.8, rate24: rate22 * 1.1, rateDate: `${indiaDate(new Date())}T00:00:00.000Z`, readAt: new Date().toISOString(), automatic: true } as never, context: { internal: true } })
const connection = () => String(++senders).padStart(32, '0')
/** What the page of a piece writes into its form. It was opened four seconds ago. */
const sealed = (p: Piece, x: Partial<Parameters<typeof seal>[0]> = {}) => seal({ mode: 'test', piece: p.id, token: null, from: null, paise: (p.price ?? 0) * 100, at: w.clock.now.getTime() - 4000, ...x }, payload.secret)
const send = async (p: Piece, typed: Typed = {}, own = sealed(p), sender = connection()) => {
  const form = new FormData()
  for (const [box, value] of Object.entries({ website: '', sure: '', seal: own, ...GOOD, ...typed })) if (value !== undefined) form.set(box, value)
  const answer = await placeOrder(w.deps, { slug: p.slug!, form, sender })
  await w.quiet()
  return answer
}
/** The form comes back, and says why. */
const refused = async (...x: Parameters<typeof send>): Promise<FormState> => { const a = await send(...x); expect(a).toHaveProperty('state'); return (a as { state: FormState }).state }
/** It leads to the page of an order. */
const placed = async (...x: Parameters<typeof send>): Promise<Order & { said?: string }> => {
  const a = await send(...x)
  expect(a, JSON.stringify(a)).toHaveProperty('go')
  const [, token, said] = /^\/order\/([0-9a-f]{40})(?:\?said=(\w+)#now)?$/.exec((a as { go: string }).go)!, now = await orderNow(payload, { token })
  return Object.assign(now!.order, { said })
}
const all = async () => (await payload.find({ collection: 'orders', pagination: false, depth: 0, showHiddenFields: true })).docs as Order[]
/** The form that has come back, sent once more, as a browser does it. */
const again = (p: Piece, s: FormState, typed: Typed = {}) => [p, { ...s.values, ...typed }, s.seal!] as const
/** An order whose time runs out: `ms` later nobody has paid, and the clock ends it. */
const runsOut = async (o: Order) => { w.clock.pass(46 * MINUTE); const row = await settle(w.deps, o.id, 'timer'); await w.quiet(); expect(row.state).toBe('expired'); return row }

describe('a good form', () => {
  it('makes an order that holds the piece, with everything as the buyer saw it, a mail and a payment link', async () => {
    const p = await piece(), own = sealed(p), o = await placed(p, { reach: 'after six', wishes: 'Ring twice' }, own, 'c'.repeat(32))
    expect(o).toMatchObject({
      said: 'place', state: 'awaiting', mode: 'test', token: open(own, { mode: 'test', piece: p.id }, payload.secret)!.token, title: `${o.reference}, ${p.name}`, piece: p.id, madeToOrder: false, holdsPiece: `test-${p.id}`,
      placedAt: w.at(0), payBy: w.at(30 * MINUTE), holdUntil: w.at(45 * MINUTE), amount: 15000000, needsPan: false, huid: p.huid, sender: 'c'.repeat(32), cameFrom: null, byTransfer: false, linkId: expect.stringMatching(/^plink_/), attempt: null,
      buyerName: 'Anitha Menon', buyerEmail: 'anitha@test.invalid', phoneClean: '919847012345', pin: '682031', stateCode: '32', reach: 'after six', wishes: 'Ring twice', panSealed: null, panTail: null, number: null,
      pieceCopy: { id: p.id, name: p.name, days: 14, size: '12' }, priceCopy: { total: 15000000, fixed: true }, terms: { text: TERMS.ready, agreedAt: w.at(0) },
    })
    expect([await w.trail(o.id), (await w.events(o.id))[0], w.refreshed]).toMatchObject([['step place', 'mail waiting'], { byWhom: 'Buyer', at: w.at(0) }, [p.slug]])
  })
  it('for a piece above the limit wants the PAN, and stores it so that nobody can read it in the table', async () => {
    const p = await piece({ price: 246100 })
    expect((await refused(p)).errors).toEqual({ pan: 'Please give us your PAN. The law asks for it when an order comes to more than ₹2,00,000.', bornDay: 'Please give us your date of birth.' })
    const o = await placed(p, { ...PAN, panOther: 'on', panName: 'Anitha K Menon' })
    expect(o).toMatchObject({ needsPan: true, panTail: '234F', panName: 'Anitha K Menon', panProof: null })
    expect([payload.decrypt(o.panSealed!), payload.decrypt(o.dobSealed!)]).toEqual(['ABCPE1234F', '1980-07-05'])
    expect(JSON.stringify([await all(), await w.events(o.id)])).not.toMatch(/ABCPE|1980/)
  })
  it('for a piece that is made holds nothing, and keeps what the buyer has agreed to twice', async () => {
    const p = await piece({ availability: 'made-to-order', promiseDays: 28 }), typed = { wishes: 'Size 14', agreeMade: 'on' }
    const [a, b] = [await placed(p, typed), await placed(p, { ...typed, ...OTHER })]
    for (const o of [a, b]) expect(o).toMatchObject({ madeToOrder: true, holdsPiece: null, state: 'awaiting', huid: null, wishes: 'Size 14', pieceCopy: { days: 28 }, terms: { text: `${TERMS.made}\n\nThis piece is made for me. I can cancel it until you write to me that work has begun. After that I cannot cancel or return it because I change my mind. If it is faulty, not what we agreed, or later than the promised date, I can.` } })
  })
  it('makes the order also when Razorpay says nothing. The page of the order offers to try again', async () => {
    const p = await piece()
    w.rzp.mood = 'silent'
    const before = Date.now(), o = await placed(p)
    expect(o).toMatchObject({ state: 'awaiting', linkId: null })
    expect(Date.now() - before).toBeLessThan(11_500)
  }, LONG)
  it('of somebody who comes back after his time has run out goes on from the first order', async () => {
    const p = await piece(), first = await runsOut(await placed(p)), second = await runsOut(await placed(p, {}, sealed(p, { from: first.token })))
    // More than two would be too many (see below), so this one was given more time.
    await payload.db.updateOne({ collection: 'orders', id: second.id, data: { moreTime: 1 } } as never)
    const third = await placed(p, {}, sealed(p, { from: second.token }))
    expect([second.cameFrom, third.cameFrom]).toEqual([first.id, first.id])
  })
})

describe('the form comes back', () => {
  it('with everything that is wrong at once, everything that was typed, and nothing written', async () => {
    const p = await piece(), own = sealed(p), s = await refused(p, { name: '', email: 'anitha', phone: '98470', pin: '560001', pan: 'KEPT' }, own)
    expect(s).toMatchObject({ errors: { name: expect.any(String), email: expect.any(String), phone: expect.any(String), state: expect.stringContaining('do not fit') }, form: null, values: { email: 'anitha', phone: '98470', pin: '560001', pan: 'KEPT', addressLine: '12 Marine Drive' }, quote: { why: null, price: { total: 15000000 } }, n: w.clock.now.getTime() })
    expect([s.values.seal, s.values.website, await all()]).toEqual([undefined, undefined, []])
    // The next press makes the order that the page has spoken of, and the PIN code is not questioned a second time.
    const token = open(own, { mode: 'test', piece: p.id }, payload.secret)!.token
    expect(await placed(...again(p, s, { name: 'Anitha', email: 'anitha@test.invalid', phone: '9847012345' }))).toMatchObject({ token, pin: '560001', stateCode: '32' })
  })
  it('and may be sent again within a second, while a form that was never open for three seconds is not taken', async () => {
    const p = await piece(), fast = await refused(p, {}, sealed(p, { at: w.clock.now.getTime() - 2900 }))
    expect(fast).toMatchObject({ form: 'We could not accept the form. Please try once more, or call us.', errors: {} })
    w.clock.pass(100)
    expect((await placed(...again(p, fast))).state).toBe('awaiting')
  })
  it.each<[string, (p: Piece) => Typed]>([
    ['without its hidden value', () => ({ seal: undefined })], ['with one that is not ours', () => ({ seal: `v1.${'a'.repeat(40)}.-.100.1798266600000.${'0'.repeat(64)}` })],
    ['with one of the real site', (p) => ({ seal: sealed(p, { mode: 'live' }) })], ['with the field filled in that nobody sees', () => ({ website: 'https://x.invalid' })],
  ])('%s, and the next press is good', async (_, typed) => {
    const p = await piece(), s = await refused(p, typed(p))
    expect([s.form, await all()]).toEqual(['We could not accept the form. Please try once more, or call us.', []])
    expect((await placed(...again(p, s))).amount).toBe(15000000)
  })
  it('never takes a price, an address or an origin that somebody has made up', async () => {
    const p = await piece(), [v, token, from, , at, sign] = sealed(p).split('.')
    for (const own of [[v, token, from, '100', at, sign], [v, 'b'.repeat(40), from, '15000000', at, sign], [v, token, 'b'.repeat(40), '15000000', at, sign]]) expect((await refused(p, {}, own.join('.'))).form).toContain('We could not accept the form')
    // The hidden value of a cheap piece does not open a dear one.
    expect((await refused(p, {}, sealed(await piece({ price: 1000 })))).form).toContain('We could not accept the form')
  })
  it('when the price has moved: with both figures, and at the new price after one more press', async () => {
    await rate(10000)
    const p = await piece({ price: null, diamondValue: 100000, labour: 10000 }), was = (await refused(p, { name: '' })).quote!.price!.total
    const own = sealed(p, { paise: was, at: Date.now() + 1000 })
    w.clock.now = new Date(Date.now() + 10_000)
    await rate(10100)
    const s = await refused(p, {}, own), now = s.quote!.price!.total, rupees = (n: number) => `₹${(n / 100).toLocaleString('en-IN')}`
    expect(now).toBeGreaterThan(was)
    expect([s.form, s.errors]).toEqual([`The gold rate has changed since you opened this page. The price was ${rupees(was)} and is now ${rupees(now)}. You have not paid anything yet. To order at the new price, press Continue again.`, {}])
    // Whoever has mistyped something hears both at once.
    expect(await refused(p, { name: '' }, own)).toMatchObject({ form: expect.stringContaining('The gold rate has changed'), errors: { name: expect.any(String) } })
    expect(await placed(...again(p, s))).toMatchObject({ amount: now, priceCopy: { total: now, fixed: false, gold: { perGram: expect.any(Number) } } })
  })
  it('with labour in per cent of the gold both move together, and an order of yesterday keeps its own amounts, in every paper as well', async () => {
    await rate(11615)
    const p = await piece({ price: null, goldWeight: 3.457, goldPurity: '22kt', diamondValue: 1333, labour: 12.5, labourBy: 'percent', hallmarkCharge: 45, availability: 'made-to-order', promiseDays: 28 }), typed = { wishes: 'Size 14', agreeMade: 'on' }
    w.clock.now = new Date(Date.now() + 10_000)
    const at = async () => (await refused(p, { ...typed, name: '' })).quote!.price!, was = await at(), own = () => sealed(p, { paise: was.total, at: Date.now() })
    // 3.457 g at ₹11,615 are ₹40,153, and an eighth of that is ₹5,019.
    expect([was.total, was.lines.map((l) => l.paise)]).toEqual([4794700, [4015300, 133300, 501900, 4500]])
    const first = await placed(p, typed, own())
    await rate(12001)
    const s = await refused(p, { ...typed, ...OTHER }, own()), now = s.quote!.price!
    expect([s.form, now.total, now.lines.map((l) => l.paise)]).toEqual([expect.stringContaining('The price was ₹47,947 and is now ₹49,493.'), 4949300, [4148700, 133300, 518600, 4500]])
    const second = await placed(p, { ...s.values, ...typed, ...OTHER }, s.seal!), kept = (await orderNow(payload, { token: first.token }))!.order
    expect([kept, second].map((o) => [o.amount, o.priceCopy!.total, partsOf(o).map((l) => [l.label, l.paise])])).toEqual([[4794700, 4794700, was.lines.map((l) => [l.label, l.paise])], [4949300, 4949300, now.lines.map((l) => [l.label, l.paise])]])
    expect(was.lines[2].label).toBe('Labour, 12.5% of the gold')
  })
  it('when the house has changed the price, also when it has become cheaper', async () => {
    const p = await piece(), own = sealed(p)
    await payload.update({ collection: 'pieces', id: p.id, data: { price: 140000, sure: true } as never })
    const s = await refused(p, {}, own)
    expect(s.form).toBe('The price has changed since you opened this page. It was ₹1,50,000 and is now ₹1,40,000. You have not paid anything yet. To order at the new price, press Continue again.')
    expect((await placed(...again(p, s))).amount).toBe(14000000)
  })
  it('and gold is not blamed for what the house has changed: the labour of the piece, or the GST', async () => {
    await rate(10000)
    const p = await piece({ price: null, diamondValue: 100000, labour: 10000 })
    w.clock.now = new Date(Date.now() + 10_000)
    const after = async (change: () => Promise<unknown>) => { const paise = (await refused(p, { name: '' })).quote!.price!.total, own = sealed(p, { paise, at: Date.now() }); await change(); return (await refused(p, {}, own)).form }
    const says = /^The price has changed since you opened this page\. It was ₹[\d,]+ and is now ₹[\d,]+\./, gst = (gstPercent: number) => payload.updateGlobal({ slug: 'facts', data: { gstPercent } })
    expect(await after(() => payload.update({ collection: 'pieces', id: p.id, data: { labour: 12000 } }))).toMatch(says)
    try { expect(await after(() => gst(5))).toMatch(says) } finally { await gst(3) }
  })
  it('when the page was open for more than a day, also at the same price', async () => {
    const p = await piece(), day = (ms: number) => sealed(p, { at: w.clock.now.getTime() - DAY + ms }), s = await refused(p, {}, day(-1))
    expect(s.form).toBe('This page has been open for more than a day. Please look at the price once more and press Continue again. What you typed is kept.')
    expect((await placed(...again(p, s))).state).toBe('awaiting')
    expect((await placed(await piece(), OTHER, undefined)).state).toBe('awaiting')
    const q = await piece()
    expect((await placed(q, { email: 'c@test.invalid', phone: '9447022222' }, sealed(q, { at: w.clock.now.getTime() - DAY + 1000 }))).state).toBe('awaiting')
  })
})

describe('the piece cannot be bought', () => {
  it('when the house has written other terms since, also at the same price: nobody agrees to words that he has not seen', async () => {
    const p = await piece(), own = sealed(p, { terms: termsSign(TERMS.ready) }), facts = (orderTerms: string | null) => payload.updateGlobal({ slug: 'facts', data: { orderTerms } as never, context: { internal: true } })
    await facts('Other terms.')
    const s = await refused(p, {}, own)
    expect([s.form, s.errors, await all()]).toEqual(['The terms have changed since you opened this page. Please read them once more and press Continue again. What you typed is kept.', {}, []])
    expect((await placed(...again(p, s))).terms!.text).toBe('Other terms.')
    await facts(null)
  })
  it('says why, whatever else is wrong with the form', async () => {
    const said = async (x: Partial<Piece>, typed: Typed = {}) => { const s = await refused(await piece(x), typed); expect(JSON.stringify(s)).not.toMatch(/HUID/); return [s.form, s.errors] }
    expect(await said({ _status: 'draft' })).toEqual(['This piece is no longer on the site. Please ask us.', {}])
    expect(await said({ sellingMode: 'enquire' })).toEqual(['This piece is sold by enquiry. Please ask us.', {}])
    expect(await said({ huid: null }, { name: '' })).toEqual(['This piece cannot be bought online yet. Please ask us.', {}])
    expect(await said({ price: 600000 })).toEqual(['At this price we take payment at a boutique or by bank transfer. Ask us whether we can hold it for you. Until we have answered, anybody can buy it.', {}])
    const away = await piece()
    await payload.delete({ collection: 'pieces', id: away.id, trash: true } as never)
    expect([(await refused(away)).form, (await refused({ ...away, slug: 'never-was' })).form]).toEqual(Array(2).fill('This piece is no longer on the site. Please ask us.'))
    expect(await all()).toEqual([])
  })
  it('while the shop is closed, but an order that waits can still be changed', async () => {
    const p = await piece(), own = sealed(p), o = await placed(p, {}, own)
    try {
      await payload.updateGlobal({ slug: 'selling', data: { on: false }, context: { internal: true } })
      // Also for a piece that somebody has, or that is off the site: that is not the reason just now.
      for (const one of [await piece(), p, await piece({ _status: 'draft' })]) expect((await refused(one, OTHER)).form).toBe('Online buying is closed at the moment. Please ask us about this piece.')
      expect(await placed(p, { town: 'Aluva' }, own)).toMatchObject({ id: o.id, town: 'Aluva', said: 'change' })
    } finally { await payload.updateGlobal({ slug: 'selling', data: { on: true }, context: { internal: true } }) }
  })
  it('because somebody has it: sold, held for a client, or held without a time', async () => {
    const sold = await piece(), client = await piece(), over = await piece()
    await w.order(sold, { state: 'sold', holdUntil: null })
    await w.order(client, { state: 'held', holdUntil: w.at(2 * HOUR) })
    await w.order(over, { state: 'held', holdUntil: w.at(-HOUR) })
    expect(await Promise.all([sold, client, over].map(async (p) => (await refused(p)).form))).toEqual(['This piece has been sold. Ask us for one like it.', 'This piece is held for a client until 14:00. Please ask us.', 'This piece is held at the moment. Please ask us.'])
  })
})

describe('two buyers', () => {
  it('at the same moment: one of them has the piece, the other hears it, and nothing of him is left behind. Fifty times', async () => {
    for (let round = 0; round < 50; round++) {
      const p = await piece(), answers = await Promise.all([send(p), send(p, OTHER)])
      const won = answers.filter((a) => 'go' in a), lost = answers.flatMap((a) => ('state' in a ? [a.state.form] : []))
      expect([won.length, lost, (await all()).filter((o) => o.piece === p.id).length, (await w.holder(p)).length], `round ${round}`).toEqual([1, [HELD], 1, 1])
      await w.forget()
    }
  }, LONG)
  it('twenty of them at once', async () => {
    const p = await piece(), answers = await Promise.all(Array.from({ length: 20 }, (_, i) => send(p, { email: `buyer${i}@test.invalid`, phone: `98470 000${10 + i}` })))
    expect([answers.filter((a) => 'go' in a).length, answers.flatMap((a) => ('state' in a ? [a.state.form] : [])), (await all()).length]).toEqual([1, Array(19).fill(HELD), 1])
    const lines = await payload.count({ collection: 'order-events' })
    expect(lines.totalDocs).toBe(2)
  }, LONG)
  it('the second one can order as soon as the time of the first is over, and Razorpay is asked first', async () => {
    const p = await piece(), first = await placed(p)
    w.clock.pass(44 * MINUTE)
    expect((await refused(p, OTHER)).form).toContain('Someone else is buying this piece at the moment. It may become free again at 12:45.')
    w.clock.pass(2 * MINUTE)
    w.rzp.seen.length = 0
    const second = await placed(p, OTHER)
    expect([(await w.row(first.id)).state, await w.holder(p), w.rzp.seen[0].path]).toEqual(['expired', [second.id], expect.stringContaining(first.linkId!)])
  })
  it('the first one has paid in the last second: the piece is sold', async () => {
    const p = await piece(), first = await placed(p)
    w.rzp.pay(first.linkId!, 'captured')
    w.clock.pass(50 * MINUTE)
    expect((await refused(p, OTHER)).form).toBe('This piece has been sold. Ask us for one like it.')
    expect((await w.row(first.id)).state).toBe('paid')
  })
  it('nobody knows whether the first one has paid: the piece stays with him', async () => {
    const p = await piece(), first = await placed(p)
    w.clock.pass(50 * MINUTE)
    w.rzp.mood = 'silent'
    expect((await refused(p, OTHER)).form).toBe('This piece is held at the moment. Please ask us.')
    expect(await w.row(first.id)).toMatchObject({ state: 'awaiting', attempt: 'unknown', holdsPiece: `test-${p.id}` })
  })
})

describe('the same form', () => {
  it('twice at once: one order, and both presses land on it. Fifty times', async () => {
    for (let round = 0; round < 50; round++) {
      const p = await piece({ price: 246100, ...(round % 2 ? { availability: 'made-to-order' as const, promiseDays: 28 } : {}) }), own = sealed(p), typed = { ...PAN, wishes: 'Size 14', agreeMade: 'on' }, sender = connection()
      const [a, b] = await Promise.all([placed(p, typed, own, sender), placed(p, typed, own, sender)])
      expect([a.id === b.id, (await all()).length, await w.trail(a.id)], `round ${round}`).toEqual([true, 1, ['step place', 'mail waiting']])
      await w.forget()
    }
  }, LONG)
  it('sent again after going back changes the order, at its old price and with its old link', async () => {
    const p = await piece(), own = sealed(p), o = await placed(p, {}, own)
    await payload.update({ collection: 'pieces', id: p.id, data: { price: 145000, sure: true } as never })
    expect(await placed(p, {}, own)).toMatchObject({ id: o.id, said: 'place' })
    const next = await placed(p, { name: 'Anitha K Menon', delivery: 'collect', boutique: `${w.boutiques[1].id}`, ownAddress: '12 Marine Drive, Kochi' }, own)
    expect(next).toMatchObject({ id: o.id, token: o.token, said: 'change', amount: 15000000, linkId: o.linkId, buyerName: 'Anitha K Menon', delivery: 'collect', collectAt: w.boutiques[1].id, addressLine: null, pin: null, payBy: o.payBy })
    expect([await w.trail(o.id), (await all()).length]).toEqual([['step place', 'mail waiting', 'step change'], 1])
    // What is wrong with it is said here too, with the price of the order.
    expect(await refused(p, { name: '' }, own)).toMatchObject({ errors: { name: expect.any(String) }, quote: { price: { total: 15000000 }, why: null }, form: null })
  })
  it('with another e-mail address moves the order to a new secret address, and one mail goes there', async () => {
    const p = await piece(), own = sealed(p), o = await placed(p, { email: 'anita@test.invalid' }, own), next = await placed(p, {}, own)
    expect([next.id === o.id, next.token === o.token, next.said, next.buyerEmail, await orderNow(payload, { token: o.token })]).toEqual([true, false, 'moved', 'anitha@test.invalid', null])
    expect(await w.trail(o.id)).toEqual(['step place', 'mail waiting', 'step change', 'mail waiting'])
    // Pressed once more, the old form finds his order by his address and does not say where it is.
    const s = await refused(p, {}, own)
    expect([s.form, await w.trail(o.id, 'mail')]).toEqual(['You have an order for this piece that waits for payment until 12:30. The link was sent to an…@test.invalid. If that is not your address, please call us.', ['mail waiting', 'mail waiting']])
  })
  it('twice at once with another e-mail address: both land on the new address, and one mail goes there', async () => {
    for (let round = 0; round < 10; round++) {
      const p = await piece(), own = sealed(p), o = await placed(p, { email: 'anita@test.invalid' }, own), [a, b] = await Promise.all([placed(p, {}, own), placed(p, {}, own)])
      expect([a.id, b.id, a.token === b.token, await w.trail(o.id, 'mail')]).toEqual([o.id, o.id, true, ['mail waiting', 'mail waiting']])
      await w.forget()
    }
  }, LONG)
  it('keeps the PAN that is stored when the fields stay empty, and takes a new one with its check undone', async () => {
    const p = await piece({ price: 246100 }), own = sealed(p), o = await placed(p, PAN, own)
    await payload.db.updateOne({ collection: 'orders', id: o.id, data: { panProof: 'pan', panProofAt: w.at(0) } } as never)
    expect(await placed(p, { town: 'Aluva' }, own)).toMatchObject({ panSealed: o.panSealed, panTail: '234F', panProof: 'pan', town: 'Aluva' })
    expect((await refused(p, { bornDay: '5' }, own)).errors).toHaveProperty('pan')
    const next = await placed(p, { ...PAN, pan: 'ZZZPZ9999Z' }, own)
    expect([payload.decrypt(next.panSealed!), next.panTail, next.panProof]).toEqual(['ZZZPZ9999Z', '999Z', null])
  })
  it('leads to the page of the order when nothing can be changed any more: paid, under way, over', async () => {
    for (const how of ['captured', 'silent-bank', 'authorized'] as const) {
      const p = await piece(), own = sealed(p), o = await placed(p, {}, own)
      w.rzp.pay(o.linkId!, how)
      const row = await settle(w.deps, o.id, 'message')
      expect(await placed(p, { town: 'Aluva' }, own)).toMatchObject({ id: o.id, town: 'Kochi', state: row.state, said: undefined })
      // Nor does anybody hear what is wrong with a form that no longer counts.
      expect(await placed(p, { name: '' }, own)).toMatchObject({ id: o.id, said: undefined })
      await w.forget()
    }
    const p = await piece(), own = sealed(p), o = await placed(p, {}, own)
    w.clock.pass(31 * MINUTE)
    expect(await placed(p, { town: 'Aluva' }, own)).toMatchObject({ id: o.id, town: 'Kochi', said: undefined })
    expect((await all()).length).toBe(1)
  })
  it.each<[string, Partial<Order>]>([['his bank begins to pay', { attempt: 'pending' }], ['another amount than his comes in', { attempt: 'wrong' }]])('is not changed either when %s just before it is written', async (_, meanwhile) => {
    const p = await piece(), own = sealed(p), o = await placed(p, {}, own), write = payload.db.updateOne.bind(payload.db)
    const spy = vi.spyOn(payload.db, 'updateOne').mockImplementationOnce((async (x: never) => { await write({ collection: 'orders', id: o.id, data: meanwhile } as never); return write(x) }) as never)
    try { expect(await placed(p, { town: 'Aluva' }, own)).toMatchObject({ id: o.id, town: 'Kochi', said: undefined, ...meanwhile }) } finally { spy.mockRestore() }
    expect(await w.trail(o.id, 'step')).toEqual(['step place'])
  })
})

describe('limits', () => {
  it('five orders an hour from one connection. A press that comes twice is no order more', async () => {
    const own: [Piece, string][] = []
    for (let i = 0; i < 5; i++) { const p = await piece(); own.push([p, sealed(p)]); await placed(p, { email: `x${i}@test.invalid`, phone: `98470 0000${i}` }, own[i][1], 'd'.repeat(32)) }
    const next = await piece()
    expect((await refused(next, {}, undefined, 'd'.repeat(32))).form).toBe('Too many orders have come from this connection in the last hour. Please call us.')
    expect((await placed(own[4][0], { email: 'x4@test.invalid', phone: '98470 00004' }, own[4][1], 'd'.repeat(32))).said).toBe('place')
    w.clock.pass(HOUR + MINUTE)
    expect((await placed(next, {}, sealed(next), 'd'.repeat(32))).state).toBe('awaiting')
  })
  it('one order for one piece: a second page finds the first order, and its mail goes out once more, at most every ten minutes', async () => {
    const p = await piece(), o = await placed(p), says = 'You have an order for this piece that waits for payment until 12:30. The link was sent to an…@test.invalid. If that is not your address, please call us.'
    w.clock.pass(9 * MINUTE)
    expect([(await refused(p)).form, (await w.trail(o.id, 'mail')).length]).toEqual([says, 1])
    w.clock.pass(2 * MINUTE)
    // Only the number is the same: the sentence, and no mail.
    expect([(await refused(p, { email: 'x@test.invalid' })).form, (await w.trail(o.id, 'mail')).length]).toEqual([says, 1])
    expect(await Promise.all([refused(p), refused(p, { email: 'ANITHA@test.invalid' })].map(async (s) => (await s).form))).toEqual([says, says])
    expect(await w.trail(o.id, 'mail')).toEqual(['mail waiting', 'mail waiting'])
    // A piece that is made for him has no lock, and the rule is the same.
    const made = await piece({ availability: 'made-to-order', promiseDays: 28 }), typed = { wishes: '14', agreeMade: 'on' }
    await placed(made, typed)
    expect((await refused(made, typed)).form).toContain('You have an order for this piece')
  })
  it('nor more of them in one moment: one buyer, or one connection, cannot hold every piece of the house', async () => {
    const twelve = async (sender: () => string, typed: (i: number) => Typed) => {
      const pieces: Piece[] = []
      for (let i = 0; i < 12; i++) pieces.push(await piece())
      const answers = await Promise.all(pieces.map((p, i) => send(p, typed(i), sealed(p), sender())))
      const counted = [answers.filter((a) => 'go' in a).length, (await all()).length], said = new Set(answers.flatMap((a) => ('state' in a ? [a.state.form] : [])))
      await w.forget()
      return [...counted, ...said]
    }
    expect(await twelve(connection, () => ({}))).toEqual([2, 2, 'Two orders with this phone number or e-mail address are waiting for payment. Please pay or end one of them first, or call us.'])
    expect(await twelve(() => 'e'.repeat(32), (i) => ({ email: `x${i}@test.invalid`, phone: `98470 ${20_000 + i}` }))).toEqual([5, 5, 'Too many orders have come from this connection in the last hour. Please call us.'])
  }, LONG)
  it('two orders that wait are enough', async () => {
    for (const x of [{ email: 'y@test.invalid' }, { phone: '9447033333' }]) await placed(await piece(), x)
    expect((await refused(await piece())).form).toBe('Two orders with this phone number or e-mail address are waiting for payment. Please pay or end one of them first, or call us.')
    w.clock.pass(46 * MINUTE)
    expect((await placed(await piece())).state).toBe('awaiting')
  })
  it('a piece can run out twice in a week for one buyer. An order without a link, or with more time, does not count', async () => {
    const p = await piece(), says = 'The time has run out twice for this piece. Please call us, and we will see whether we can hold it for you.'
    const free = async (x: object) => payload.db.updateOne({ collection: 'orders', id: (await runsOut(await placed(p))).id, data: x } as never)
    await free({ linkId: null }); await free({ moreTime: 1 })
    for (let i = 0; i < 2; i++) await runsOut(await placed(p))
    expect([(await refused(p)).form, (await refused(p, { email: 'x@test.invalid' })).form]).toEqual([says, says])
    expect((await placed(p, OTHER)).state).toBe('awaiting')
    expect((await placed(await piece())).state).toBe('awaiting')
    w.clock.pass(7 * DAY)
    expect((await placed(p)).state).toBe('awaiting')
  })
})

describe('a client for whom the house holds the piece', () => {
  const hold = async (p: Piece, x: Partial<Order> = {}) => w.order(p, { state: 'held', buyerName: 'Anitha Menon', buyerPhone: '98470 12345', phoneClean: '919847012345', buyerEmail: null, holdUntil: w.at(2 * DAY), amount: null, ...x })
  it('orders it: the hold steps back and keeps its time, and gets the piece again when he does not pay', async () => {
    const p = await piece(), h = await hold(p), o = await placed(p, {}, sealed(p, { from: h.token }))
    expect([o.cameFrom, o.payBy, await w.holder(p)]).toEqual([h.id, w.at(30 * MINUTE), [o.id]])
    expect(await w.row(h.id)).toMatchObject({ state: 'released', holdsPiece: null, closedAt: null, holdUntil: w.at(2 * DAY) })
    await runsOut(o)
    expect([(await w.row(h.id)).state, await w.holder(p)]).toEqual(['held', [h.id]])
    // The house has promised it to him, so nobody counts how often his time runs out.
    for (let i = 0; i < 2; i++) await runsOut(await placed(p, {}, sealed(p, { from: h.token })))
    expect((await placed(p, {}, sealed(p, { from: h.token }))).cameFrom).toBe(h.id)
  })
  it('twice at once from the page of his hold: one order', async () => {
    const p = await piece(), h = await hold(p), answers = await Promise.all([1, 2].map(() => send(p, {}, sealed(p, { from: h.token }))))
    expect([answers.filter((a) => 'go' in a).length, (await all()).length, await w.holder(p)]).toEqual([1, 2, [expect.any(Number)]])
    expect(answers.flatMap((a) => ('state' in a ? [a.state.form] : []))[0]).toContain('You have an order for this piece that waits for payment until 12:30.')
  })
  it('gives no PAN when the house has seen another paper, and pays by transfer above the largest online amount', async () => {
    const p = await piece({ price: 600000 }), h = await hold(p, { panProof: 'abroad', panProofAt: w.at(-HOUR) }), o = await placed(p, {}, sealed(p, { from: h.token }))
    // 26 December is a Saturday: the next working day is Monday the 28th.
    expect(o).toMatchObject({ needsPan: true, panProof: 'abroad', panProofAt: w.at(-HOUR), panSealed: null, byTransfer: true, payBy: '2026-12-28T18:29:59.999Z', holdUntil: '2026-12-28T18:29:59.999Z', linkId: null })
    expect([await w.trail(o.id), w.rzp.seen]).toEqual([['step place', 'mail transfer'], []])
  })
  it('cannot order it online once the time is over: first somebody looks whether it is still there', async () => {
    const p = await piece(), h = await hold(p, { holdUntil: w.at(-MINUTE) })
    expect((await refused(p, {}, sealed(p, { from: h.token }))).form).toBe('This piece is held at the moment. Please ask us.')
  })
})

describe('something goes wrong', () => {
  it.each<[string, (nul: string) => { mockRestore: () => void }]>([
    ['the table refuses the order', (nul) => { const create = payload.create.bind(payload); return vi.spyOn(payload, 'create').mockImplementation(((x: { collection: string; data: object }) => create((x.collection === 'orders' ? { ...x, data: { ...x.data, reach: nul } } : x) as never)) as never) }],
    // A fault can repeat the whole question, with his number and his address in it.
    ['his other orders cannot be read', () => { const find = payload.find.bind(payload); return vi.spyOn(payload, 'find').mockImplementation((async (x: { where?: Where }) => { if (JSON.stringify(x.where ?? null).includes('buyerEmail')) throw Object.assign(new Error('Failed query: select … params: 919847012345, anitha@test.invalid'), { cause: { code: '53300' } }); return find(x as never) }) as never) }],
  ])('on our side, because %s: he hears that nothing has been ordered, what he typed is kept, and no word of him is in the log', async (_, breaks) => {
    const p = await piece(), own = sealed(p), log: unknown[] = [], spy = vi.spyOn(payload.logger, 'error').mockImplementation(((...x: unknown[]) => { log.push(x) }) as never), broken = breaks('\u0000')
    try {
      const s = await refused(p, {}, own)
      expect(s).toMatchObject({ form: 'Something went wrong on our side, and nothing has been ordered. Please try again in a few minutes, or call us.', values: { name: 'Anitha Menon' }, seal: own })
    } finally { broken.mockRestore(); spy.mockRestore() }
    expect(log.length).toBe(1)
    expect(JSON.stringify(log, (_, v) => (v instanceof Error ? { ...v, message: v.message, stack: v.stack } : v))).not.toMatch(/anitha|98470|marine|682031/i)
    expect([await all(), (await placed(p, {}, own)).state]).toEqual([[], 'awaiting'])
  })
  it('when the order is stored and only the answer of the database was lost, he is led to it, and everything goes on', async () => {
    const p = await piece(), lost = w.breaks('answer'), o = await placed(p).finally(() => lost.mockRestore())
    await w.quiet()
    expect([o.said, (await w.row(o.id)).linkId, await w.trail(o.id)]).toEqual(['place', expect.stringMatching(/^plink_/), ['step place', 'mail waiting']])
  })
  it('when nobody can say whether it is stored, nobody says that nothing was ordered. Pressed once more it leads to the one order', async () => {
    const p = await piece(), own = sealed(p), lost = w.breaks('gone')
    // He presses again while nothing can be read yet, and hears the same.
    try { for (let i = 0; i < 2; i++) expect(await refused(p, {}, own)).toMatchObject({ form: 'Something went wrong on our side, and we cannot say yet whether your order has reached us. Please press Continue again in a few minutes, or call us. Nothing is ordered twice.', values: { name: 'Anitha Menon' }, seal: own }) } finally { lost.mockRestore() }
    expect([(await placed(p, {}, own)).state, (await all()).length]).toEqual(['awaiting', 1])
  })
  it('after the order was made: it leads to the order all the same', async () => {
    const p = await piece(), deps = { ...w.deps, refresh: () => { throw new Error('made up') } }, form = new FormData()
    for (const [box, value] of Object.entries({ ...GOOD, seal: sealed(p) })) form.set(box, value)
    expect(await placeOrder(deps, { slug: p.slug!, form, sender: connection() })).toHaveProperty('go')
    await w.quiet()
  })
})
