import { describe, expect, it } from 'vitest'
import { TERMS, termsFor } from '@/lib/orders/texts'
import type { Lock, Order, Piece, Quote } from '@/lib/orders/contract'
import { inTheWay, lockSays, pieceCopyOf, quoteOf, waysOf } from '@/lib/orders/quote'
import { aPiece, aRate, aSelling, aShop, COLLECT, later, NOW } from '../shop'

type Asked = Parameters<typeof quoteOf>[0]
const quote = (x: Partial<Asked> = {}) => quoteOf({ piece: aPiece(), rate: aRate(), facts: { id: 1, gstPercent: 3, idThreshold: 200000 } as Asked['facts'], shop: aShop(), lock: null, hold: false, now: NOW, ...x })
const lock = (x: Partial<Lock> = {}): Lock => ({ order: 100, state: 'awaiting', until: new Date(later(20)), byTransfer: false, attempt: null, ...x })
/** A ring at exactly this fixed price, whose gold is worth less. */
const priced = (price: number, x: Partial<Piece> = {}) => aPiece({ price, ...x })
const adds = ({ price }: Quote) => [price!.taxable + price!.gst === price!.total, price!.lines.reduce((sum, l) => sum + l.paise, 0) === price!.taxable, [price!.total, price!.taxable, price!.gst, ...price!.lines.map((l) => l.paise)].every(Number.isInteger)]

describe('the price of an order', () => {
  it('is the one of the page, taken apart to the paisa, with the gold it was worked out with', () => {
    const q = quote()
    expect(q).toMatchObject({ why: null, gaps: [], needsPan: true, ways: ['courier', 'collect'], byTransfer: false, until: null })
    // 4.2 g × ₹9,005 = ₹37,821; with the rest ₹2,38,931; GST ₹7,168.
    expect(q.price).toEqual({
      total: 24609900, taxable: 23893100, gst: 716800, gstPercent: 3, fixed: false,
      lines: [{ label: 'Gold, 4.2 g of 18 carat (750)', paise: 3782100 }, { label: 'Diamonds', paise: 18000000 }, { label: 'Labour', paise: 2111000 }],
      gold: { weight: 4.2, purity: '18 carat (750)', perGram: 900500, rateDate: '2026-12-26T00:00:00.000Z', readAt: '2026-12-26T04:42:00.000Z', source: expect.stringMatching(/^https:\/\//) },
    })
    expect(adds(q)).toEqual([true, true, true])
  })
  it('is what the house has typed, with the GST taken out of it, and always adds up', () => {
    expect(quote({ piece: priced(246100) }).price).toEqual({ total: 24610000, taxable: 23893200, gst: 716800, gstPercent: 3, fixed: true, gold: null, lines: [{ label: 'Price before GST', paise: 23893200 }] })
    for (let price = 38000; price < 700000; price += 1237) expect([price, ...adds(quote({ piece: priced(price) }))]).toEqual([price, true, true, true])
    for (const labour of [1, 7, 33.5, 21110, 199999]) expect([labour, ...adds(quote({ piece: aPiece({ labour }) }))]).toEqual([labour, true, true, true])
  })
  it('does not name a page as the source of a rate that somebody in the house typed', () => {
    const source = (rate: object, piece = aPiece()) => { const g = quote({ piece, rate: aRate(rate) }).price!.gold!; return [g.source, g.readAt] }
    for (const typed of [{ automatic: false }, { overruled: true }, { readAt: null }, { own18: 9100 }]) expect(source(typed as never)).toEqual([null, null])
    // The figure of the house for 18 carat says nothing about gold of 22.
    expect(source({ own18: 9100 } as never, aPiece({ goldPurity: '22kt' }))[0]).toMatch(/^https/)
  })
  it('asks for the PAN above ₹2,00,000, not at it, and at the figure the house has entered', () => {
    expect([200000, 200001].map((p) => quote({ piece: priced(p) }).needsPan)).toEqual([false, true])
    expect([100000, 100001].map((p) => quote({ piece: priced(p), facts: { id: 1, gstPercent: 3, idThreshold: 100000 } as Asked['facts'] }).needsPan)).toEqual([false, true])
  })
})

describe('why a piece cannot be bought', () => {
  it('each reason, and always the first of them in the order of the document', () => {
    // From the last reason to the first: whatever else is wrong, the new one is the one that is said.
    const steps: [string, Partial<Asked>][] = [
      ['above-limit', { piece: aPiece({ diamondValue: 600000 }) }],
      ['incomplete', { piece: aPiece({ diamondValue: 600000, huid: null }) }],
      ['rate-held', { rate: aRate({ heldRate22: 12000 }) }],
      ['no-rate', { rate: aRate({ heldRate22: 12000, rateDate: '2026-12-20T00:00:00.000Z' }) }],
      ['enquiry', { piece: aPiece({ diamondValue: 600000, huid: null, sellingMode: 'enquire' }) }],
      ['closed', { shop: aShop({}, { state: 'closed' }) }],
      ['held', { lock: lock() }],
      ['sold', { lock: lock({ state: 'paid' }) }],
    ]
    let all: Partial<Asked> = {}
    expect(steps.map(([, x]) => { all = { ...all, ...x }; return quote(all).why })).toEqual(steps.map(([why]) => why))
    expect(quote().why).toBeNull()
  })
  it('the price stands there all the same, and what is missing is told before the shop opens', () => {
    const q = quote({ shop: aShop({}, { state: 'closed' }), piece: aPiece({ huid: null, liesAt: null }), lock: lock({ state: 'sold' }) })
    expect([q.why, q.price?.total, q.gaps]).toEqual(['sold', 24609900, ['The HUID is missing.', 'It is not said which boutique has it.']])
  })
  it('every gap', () => {
    const gaps = (x: Partial<Piece>) => { const q = quote({ piece: aPiece(x) }); return [q.why, ...q.gaps] }
    expect(gaps({ huid: null })).toEqual(['incomplete', 'The HUID is missing.'])
    expect(gaps({ goldWeight: null })).toEqual(['incomplete', 'The gold weight is missing. Without it the price would be too low, so no price is shown.'])
    expect(gaps({ goldPurity: '14kt' })).toEqual(['incomplete', 'There is no price.'])
    expect(gaps({ goldPurity: 'none', goldWeight: null, diamondValue: null, labour: null })).toEqual(['incomplete', 'There is no price.'])
    expect(gaps({ liesAt: null })).toEqual(['incomplete', 'It is not said which boutique has it.'])
    expect([gaps({ sizes: ' ' }), gaps({ ringInside: null })]).toEqual(Array(2).fill(['incomplete', 'The ring size or the inner diameter is missing.']))
    expect([gaps({ huid: null, hallmarkExempt: 'under-2-grams' }), gaps({ goldPurity: 'none', goldWeight: null, huid: null }), gaps({ isRing: false, sizes: null, ringInside: null }), gaps({ goldPurity: '14kt', price: 90000 })]).toEqual(Array(4).fill([null]))
  })
  it('no price, typed or worked out, for gold of which nobody has said how fine it is, or whose weight is entered beside “No gold”', () => {
    const gaps = (x: Partial<Piece>) => { const q = quote({ piece: aPiece(x) }); return [q.why, ...q.gaps] }
    const both = 'A gold weight is entered, and the purity says that there is no gold in this piece. Correct one of the two.'
    for (const price of [null, 90000]) expect([price, gaps({ goldPurity: 'none', price }), gaps({ goldPurity: null, price })]).toEqual([price, ['incomplete', both], ['incomplete', 'The purity of the gold is missing.']])
  })
  it('stones without a value: the gold and the labour alone are not the price of the piece', () => {
    const gaps = (x: Partial<Piece>) => { const q = quote({ piece: aPiece({ stones: [{ type: 'Ruby' }], diamondValue: null, ...x }) }); return [q.why, ...q.gaps] }
    expect(gaps({})).toEqual(['incomplete', 'The value of the stones is missing. Without it the price would be too low, so none is shown. If the stones are in the labour charge, enter 0.'])
    expect([gaps({ colouredStoneValue: 500 }), gaps({ diamondValue: 500 }), gaps({ price: 90000 }), gaps({ stones: [] }), gaps({ colouredStoneValue: 0 }), gaps({ diamondValue: 0 })]).toEqual(Array(6).fill([null]))
    // Nobody reads a price that is too low either.
    expect(quote({ piece: aPiece({ stones: [{ type: 'Ruby' }], diamondValue: null }) }).price).toBeNull()
    expect(quote({ piece: aPiece({ stones: [{ type: 'Ruby' }], diamondValue: null, goldPurity: 'none', goldWeight: null }) })).toMatchObject({ price: null, gaps: [expect.stringMatching(/^The value of the stones/)] })
  })
  it('a piece made to order needs its days, and neither a hallmark nor a place yet', () => {
    const made = (x: Partial<Piece> = {}) => { const q = quote({ piece: aPiece({ availability: 'made-to-order', huid: null, liesAt: null, sizes: null, ...x }) }); return [q.why, ...q.gaps] }
    expect([made({ promiseDays: 45 }), made()]).toEqual([[null], ['incomplete', 'The number of days is missing: from payment to delivery.']])
  })
  it('a fixed price below the value of its gold: a slip in typing, at any purity', () => {
    // 10 g of 22 carat are worth ₹1,10,000 today.
    const at = (price: number, x: Partial<Piece> = {}) => quote({ piece: priced(price, { goldWeight: 10, goldPurity: '22kt', ...x }) }).gaps
    expect([at(110000), at(109999)]).toEqual([[], ['The fixed price is lower than the value of its gold today (₹1,10,000).']])
    expect(at(9000, { goldPurity: '14kt' })).toEqual(['The fixed price is lower than the value of its gold today (₹70,251).'])
    // Without a rate of today nobody can tell, and the price does not depend on it.
    expect(quote({ piece: priced(109999, { goldWeight: 10, goldPurity: '22kt' }), rate: aRate({ rateDate: '2026-12-20T00:00:00.000Z' }) })).toMatchObject({ why: null, gaps: [] })
  })
  it('a rate that is missing or held says nothing about a price that does not follow it', () => {
    const rate = aRate({ heldRate22: 12000, rateDate: null })
    expect([priced(246100), aPiece({ goldPurity: 'none', goldWeight: null })].map((piece) => quote({ piece, rate }).why)).toEqual([null, null])
    expect(quote({ rate: aRate({ rate22: null, rate18: null, rate24: null }) }).why).toBe('no-rate')
  })
  it('above the limit a client of the house can order from his hold, by transfer', () => {
    const dear = { piece: priced(500001) }
    expect([500000, 500001].map((p) => quote({ piece: priced(p) }).why)).toEqual([null, 'above-limit'])
    expect(quote({ ...dear, hold: true })).toMatchObject({ why: null, byTransfer: true })
    expect(quote({ ...dear, hold: true, shop: aShop({ bankDetails: ' ' }) })).toMatchObject({ why: 'above-limit', byTransfer: false })
    expect(quote({ hold: true })).toMatchObject({ why: null, byTransfer: false })
  })
})

describe('what a lock means', () => {
  const over = new Date(later(-1)), says = (x: Partial<Lock>) => { const { why, until } = quote({ lock: lock(x) }); return [why, until] }
  it('an unpaid order holds the piece until its time is over, and longer only while a payment is under way', () => {
    expect(says({})).toEqual(['held', new Date(later(20))])
    expect([says({ until: over }), says({ until: over, attempt: 'failed' }), says({ until: NOW })]).toEqual(Array(3).fill([null, null]))
    for (const attempt of ['pending', 'taken', 'unknown', 'wrong'] as const) expect([attempt, ...says({ until: over, attempt })]).toEqual([attempt, 'held', null])
  })
  it('what a person has promised, a person ends', () => {
    expect([says({ byTransfer: true }), says({ state: 'held' })]).toEqual(Array(2).fill(['held', new Date(later(20))]))
    expect([says({ byTransfer: true, until: over }), says({ state: 'held', until: over })]).toEqual(Array(2).fill(['held', null]))
  })
  it('everything else is sold, also what came back, until staff put it on sale again', () => {
    for (const state of ['paid', 'making', 'sent', 'delivered', 'returned', 'cancelled', 'sold'] as const) expect([state, ...says({ state, until: over })]).toEqual([state, 'sold', null])
    expect(lockSays(null, NOW)).toEqual({ why: null, until: null })
  })
  it('a page that is now made to order offers it to everybody, whoever has the one that stood there before', () => {
    const made = aPiece({ availability: 'made-to-order', promiseDays: 40 })
    expect([lock(), lock({ state: 'sold' })].map((l) => quote({ piece: made, lock: l }).why)).toEqual([null, null])
  })
  it('the buyer’s own order does not stand in his way, nor his hold until its time is over', () => {
    const own = (state: Order['state'], id = 100) => ({ id, state }) as Order, held = lock({ state: 'held' })
    expect([inTheWay(lock(), own('awaiting'), NOW), inTheWay(held, own('held'), NOW), inTheWay(null, own('held'), NOW)]).toEqual([null, null, null])
    expect(inTheWay({ ...held, until: over }, own('held'), NOW)).toEqual({ ...held, until: over })
    expect([inTheWay(lock(), own('awaiting', 101), NOW), inTheWay(lock(), null, NOW)]).toEqual([lock(), lock()])
  })
})

describe('how a piece reaches the buyer', () => {
  it('by courier only when everything about the courier is entered, and up to what a parcel is insured for', () => {
    const ways = (paise: number, s = {}) => waysOf(paise, aSelling(s)).join(' ')
    expect([ways(100000000), ways(100000001)]).toEqual(['courier collect', 'collect'])
    for (const missing of [{ courierName: ' ' }, { courierContract: null }, { courierInsurer: '' }, { courierLimit: null }]) expect([missing, ways(100, missing), ways(0, missing)]).toEqual([missing, 'collect', 'collect'])
  })
  it('while they can only be collected, the terms do not speak of a courier; the owner’s own words stand as they are', () => {
    const facts = { orderTerms: TERMS.ready, madeToOrderTerms: TERMS.made }
    for (const availability of ['available', 'made-to-order'] as const) {
      const only = quote({ shop: aShop(COLLECT), piece: aPiece({ availability, promiseDays: 45 }) }).ways
      expect(only).toEqual(['collect'])
      expect(termsFor({ availability }, only, facts)).not.toMatch(/courier|parcel|insured delivery|deliver/i)
      expect(termsFor({ availability }, only, facts)).toMatch(/^The price includes GST\. You collect the piece at a boutique\./)
      expect(termsFor({ availability }, ['courier', 'collect'], facts)).toBe(availability === 'available' ? TERMS.ready : TERMS.made)
      expect(termsFor({ availability }, only, { orderTerms: 'Our own.', madeToOrderTerms: 'Our own.' })).toBe('Our own.')
      // A line break the admin adds does not make them somebody's own.
      expect(termsFor({ availability }, only, { orderTerms: `${TERMS.ready}\n`, madeToOrderTerms: ` ${TERMS.made}` })).toBe(termsFor({ availability }, only, facts))
    }
  })
})

it('an order keeps the piece as the buyer saw it', () => {
  const media = { id: 3, url: '/m/ring.webp', alt: 'A ring of yellow gold', width: 1200, height: 1500, mimeType: 'image/webp' }, film = { id: 4, url: '/m/ring.mp4', mimeType: 'video/mp4', poster: media }
  const full = aPiece({ reference: 'KD-0301', category: 'Ring', metal: 'Yellow gold', netWeight: 4.2, grossWeight: 4.5, dimensions: '18 mm', certificateLab: 'GIA', certificateNumber: '123', images: [{ image: film }, { image: media }] as never, liesAt: { id: 2 } as never,
    stones: [{ count: 12, shape: 'round', type: 'diamond', carat: 1.2, origin: 'natural', colour: 'F', clarity: 'VVS1' }, { count: 1, type: 'ruby', treatment: 'heated', setting: 'Bezel' }] as never })
  expect(pieceCopyOf(full, aShop())).toEqual({
    id: 7, name: 'Lotus ring', slug: 'lotus-ring', reference: 'KD-0301', category: 'Ring', image: { url: '/m/ring.webp', alt: 'A ring of yellow gold', width: 1200, height: 1500 }, metal: 'Yellow gold', purity: '18 carat (750)', goldWeight: 4.2, netWeight: 4.2, grossWeight: 4.5,
    dimensions: '18 mm', size: '12', ringInside: 16.5, stones: ['12 × round diamond, 1.2 ct, natural, colour F, clarity VVS1', 'ruby, heated, Bezel setting'], certificate: 'GIA 123', hallmark: 'huid', days: 14, madeToOrder: false, liesAt: 2,
  })
  // Neither the number of the hallmark nor a purity that nobody has meant.
  expect(JSON.stringify(pieceCopyOf(full, aShop()))).not.toContain('AB12CD')
  expect(pieceCopyOf(aPiece({ goldWeight: null, huid: null, availability: 'made-to-order', promiseDays: 45, isRing: false }), aShop())).toMatchObject({ purity: null, hallmark: 'before-delivery', days: 45, madeToOrder: true, liesAt: null, ringInside: null, image: null, certificate: null, stones: [] })
  expect([{ huid: null, hallmarkExempt: 'under-2-grams' as const }, { huid: null, goldPurity: 'none' as const }, { certificateLab: 'Other' as const, certificateNumber: 'SGL 9' }].map((x) => { const c = pieceCopyOf(aPiece(x), aShop()); return c.certificate ?? c.hallmark })).toEqual(['exempt', 'no-gold', 'SGL 9'])
})
