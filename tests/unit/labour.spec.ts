import { execFileSync } from 'node:child_process'
import type { FlattenedField, Validate } from 'payload'
import { describe, expect, it } from 'vitest'
import type { Piece } from '@/lib/orders/contract'
import { quoteOf } from '@/lib/orders/quote'
import { gapsOf, labourDoubt, leftOut, priceOf, priceToday, type Priced } from '@/lib/pricing'
import config from '@/payload.config'
import { aPiece, aRate, aShop, NOW } from '../shop'

/** A jeweller in Kerala names the making charge as one amount, as so much for each gram of gold, or as a part of the gold in per cent. */
const rates = { rate24: 12680, rate22: 11615, rate18: 9510 }, ring: Priced = { goldWeight: 4.2, goldPurity: '18kt' }
const priced = (p: Priced) => priceOf({ ...ring, ...p }, rates, 3)
/** The line for the labour, as a client reads it. */
const line = (p: Priced) => { const all = priced(p); return all && (all.lines.filter((l) => l.label.startsWith('Labour')).map((l) => [l.label, l.amount])[0] ?? 'no line') }

describe('labour', () => {
  it('is one amount, so much for each gram of the gold that is charged, or a per cent of the line for the gold', () => {
    expect(line({ labour: 18000 })).toEqual(['Labour', 18000])
    expect(line({ labour: 18000, labourBy: null })).toEqual(['Labour', 18000])
    expect(line({ labour: 18000, labourBy: 'amount' })).toEqual(['Labour', 18000])
    expect(line({ labour: 850, labourBy: 'gram' })).toEqual(['Labour, ₹850 a gram', 3570])
    // 4.2 g at ₹9,510 are ₹39,942, and 14 per cent of that are ₹5,591.88.
    expect(line({ labour: 14, labourBy: 'percent' })).toEqual(['Labour, 14% of the gold', 5592])
  })
  it('is a whole amount of rupees, and all parts add up to the sum before GST', () => {
    expect([line({ labour: 14.5, labourBy: 'percent' }), line({ labour: 8.25, labourBy: 'percent' }), line({ labour: 850.5, labourBy: 'gram' }), line({ labour: 1250, labourBy: 'gram', goldWeight: 4.123 })]).toEqual([['Labour, 14.5% of the gold', 5792], ['Labour, 8.25% of the gold', 3295], ['Labour, ₹850.50 a gram', 3572], ['Labour, ₹1,250 a gram', 5154]])
    // Half a rupee goes up, also where a computer reckons 3892.4999999999995.
    expect([line({ labour: 900, labourBy: 'gram', goldWeight: 4.325 }), line({ labour: 50, labourBy: 'percent', goldWeight: 0.1 }), line({ labour: 1.1, labourBy: 'gram', goldWeight: 1.005 * 1000 })].map((l) => l?.[1])).toEqual([3893, 476, 1106])
    for (const by of ['gram', 'percent'] as const) for (let n = 1; n < 300; n += 7.35) for (const goldWeight of [0.853, 4.2, 17.999]) {
      const p = priced({ labour: n, labourBy: by, goldWeight, diamondValue: 1234, hallmarkCharge: 45 })!
      expect([p.lines.every((l) => Number.isInteger(l.amount)), p.lines.slice(0, -1).reduce((sum, l) => sum + l.amount, 0)]).toEqual([true, p.subtotal])
    }
  })
  it('follows the gold on a day on which the rate moves, when it is reckoned in per cent, and not otherwise', () => {
    const on = (rate18: number, p: Priced) => priceOf({ ...ring, ...p }, { ...rates, rate18 }, 3)!.lines[1].amount
    for (const [p, before, after] of [[{ labour: 14, labourBy: 'percent' }, 5592, 5880], [{ labour: 850, labourBy: 'gram' }, 3570, 3570], [{ labour: 5592 }, 5592, 5592]] as [Priced, number, number][]) expect([on(9510, p), on(10000, p)]).toEqual([before, after])
  })
  it('that is nothing has no line, in any of the three ways', () => {
    for (const labourBy of ['amount', 'gram', 'percent'] as const) expect([line({ labour: 0, labourBy }), priced({ labour: 0, labourBy })?.total]).toEqual(['no line', 41140])
  })
  it('reckoned from gold that is not there, or without its number, gives no price rather than one that is too low', () => {
    for (const labourBy of ['gram', 'percent'] as const) {
      expect(priceOf({ goldPurity: 'none', diamondValue: 250000, labour: 14, labourBy }, rates, 3)).toBeNull()
      expect([null, undefined, -1].map((labour) => priced({ labour, labourBy }))).toEqual([null, null, null])
      expect(priceOf({ ...ring, labour: 14, labourBy }, null, 3)).toBeNull()
    }
    expect([priced({ labour: 300, labourBy: 'percent' })?.total, priced({ labour: 300.5, labourBy: 'percent' })]).toEqual([164561, null])
    expect(priceOf({ goldPurity: 'none', diamondValue: 250000, labour: 18000 }, null, 3)?.total).toBe(276040)
  })
})

describe('what the house is told of it', () => {
  const whole = { huid: 'AB12CD', liesAt: 1 }, LOST = { none: 'Labour is reckoned from the gold, and there is no gold in this piece. Choose “One amount, in rupees”, and write the amount.', number: 'It is chosen how the labour is reckoned, and its number is missing. Write it, or 0 if there is none.' }
  it('what is missing keeps the piece from being bought, and not the rate of the day', () => {
    expect(gapsOf({ ...whole, ...ring, labourBy: 'percent' }, rates)).toEqual([LOST.number])
    expect(gapsOf({ ...whole, goldPurity: 'none', diamondValue: 5000, labour: 14, labourBy: 'percent' }, rates)).toEqual([LOST.none])
    expect(gapsOf({ ...whole, ...ring, labour: 14, labourBy: 'percent' }, rates)).toEqual([])
    const why = (x: Partial<Piece>) => quoteOf({ piece: aPiece(x), rate: aRate(), facts: { id: 1, gstPercent: 3 } as never, shop: aShop(), lock: null, hold: false, now: NOW })
    expect([why({ labourBy: 'percent', labour: null }).why, why({ labourBy: 'percent', labour: 14 }).why]).toEqual(['incomplete', null])
  })
  it('an order takes the words and the amounts of its day along, and the next one those of its own', () => {
    const on = (rate18: number) => quoteOf({ piece: aPiece({ labour: 14, labourBy: 'percent' }), rate: aRate({ rate18 }), facts: { id: 1, gstPercent: 3 } as never, shop: aShop(), lock: null, hold: false, now: NOW }).price!
    const before = on(9005), copy = structuredClone(before)
    expect([before.lines.at(-1), on(9100).lines.at(-1)]).toEqual([{ label: 'Labour, 14% of the gold', paise: 529500 }, { label: 'Labour, 14% of the gold', paise: 535100 }])
    expect(before).toEqual(copy)
    expect(before.lines.reduce((sum, l) => sum + l.paise, 0)).toBe(before.taxable)
  })
  it('a slip is not refused but asked about: far more than is usual, or far less', () => {
    const doubt = (p: Priced, r: typeof rates | null = rates) => labourDoubt({ ...ring, ...p }, r)
    expect(doubt({ labour: 140, labourBy: 'percent' })).toBe('Labour is 140 per cent of the gold. Is that right?')
    expect(doubt({ labour: 0.14, labourBy: 'percent' })).toBe('Labour is 0.14 per cent of the gold. Is that right?')
    expect(doubt({ labour: 11200, labourBy: 'gram' })).toBe('Labour is ₹11,200 for each gram, and a gram of this gold costs ₹9,510 today. Is that right?')
    expect(doubt({ labour: 14, labourBy: 'gram' })).toBe('Labour is ₹14 for each gram of gold. Is that right?')
    for (const p of [{ labour: 60, labourBy: 'percent' }, { labour: 1, labourBy: 'percent' }, { labour: 9510, labourBy: 'gram' }, { labour: 100, labourBy: 'gram' }, { labour: 0, labourBy: 'percent' }, { labour: null, labourBy: 'gram' }, { labour: 500000 }] as Priced[]) expect([p, doubt(p)]).toEqual([p, null])
    // Without a rate nobody knows what a gram costs. A fixed price holds no labour.
    expect([doubt({ labour: 11200, labourBy: 'gram' }, null), labourDoubt({ ...ring, labour: 140, labourBy: 'percent', price: 90000 }, rates)]).toEqual([null, null])
  })
  it('a number for one gram is asked about when it is taken for the whole piece, and so is a box that was left empty', () => {
    const asks = (p: Partial<Piece>) => [labourDoubt({ ...ring, ...p } as Priced, rates), leftOut({ ...ring, labour: 18000, ...p } as Priced)]
    // ₹850 for each gram, and then the way is changed, in the admin, for many pieces at once, or by a programme.
    for (const labourBy of ['amount', null] as const) expect(asks({ goldWeight: 24.5, labour: 850, labourBy })[0]).toMatch(/^Labour is ₹850 for the whole piece/)
    expect([asks({ goldWeight: 24.5, labour: 850 })[0], asks({ goldWeight: 8.5, labour: 850 })[0], asks({ goldPurity: 'none', goldWeight: null, labour: 100 })[0], asks({ goldWeight: 24.5, labour: 850, price: 90000 })[0]]).toEqual(['Labour is ₹850 for the whole piece, which is ₹34.69 for each gram of gold. Is that right?', null, null, null])
    const stones = [{ type: 'Round diamond' }, { type: 'Ruby' }] as Piece['stones'], left = (box: string) => `Nothing is written under ${box}, so the price leaves that out. Write the amount, or 0 if there is none.`
    expect([asks({ labour: null })[1], asks({ stones, diamondValue: 5000 })[1], asks({ stones, colouredStoneValue: 5000 })[1], asks({ stones, colouredStoneValue: 5000, labour: null })[1]]).toEqual([left('Labour'), left('Coloured stones'), left('Diamonds'), left('Diamonds and Labour')])
    // Without a price nothing is left out of one, and a fixed price is the whole of it.
    expect([asks({ labour: null, price: 90000 })[1], asks({ labour: null, goldWeight: null })[1], asks({ labour: 0 })[1], asks({ stones, diamondValue: 0, colouredStoneValue: 0 })[1], asks({ labourBy: 'percent', labour: null })[1], asks({ stones })[1]]).toEqual([null, null, null, null, null, null])
  })
  it('all of it stands beside the price in the admin', () => {
    const now = new Date('2026-12-26T06:00:00Z'), rate = { rate22: 11615, rate18: 9510, rate24: 12680, rateDate: '2026-12-26T00:00:00.000Z' }
    const says = (p: Priced & { sold?: boolean; price?: number }) => { const { shown, says } = priceToday({ ...whole, ...ring, ...p }, rate, {}, now); return [shown, ...says] }
    expect(says({ labour: 140, labourBy: 'percent' })).toEqual([98737, 'Labour is 140 per cent of the gold. Is that right?', 'Gold rate for 26 December.'])
    expect(says({ labourBy: 'percent' })).toEqual([null, LOST.number])
    expect(says({ goldPurity: 'none', goldWeight: null, diamondValue: 5000, labour: 14, labourBy: 'percent' })).toEqual([null, LOST.none])
    expect(says({ labour: 14, labourBy: 'percent', price: 90000 })[2]).toBe('A fixed price is set, so nothing is reckoned from the gold. Choose “One amount, in rupees”, or empty the fixed price.')
    expect(says({ labour: 140, labourBy: 'percent', sold: true })).not.toContain('Labour is 140 per cent of the gold. Is that right?')
  })
})

describe('the boxes in the admin', async () => {
  const boxes = (await config).collections.find((c) => c.slug === 'pieces')!.flattenedFields, box = (name: string) => boxes.find((f) => f.name === name) as FlattenedField & { validate: Validate; label: string; defaultValue: unknown; options: { label: string; value: string }[] }
  const says = (name: string, value: unknown, data: object) => box(name).validate(value, { ...box(name), data, siblingData: data, req: { t: String, payload: { config: {} } } } as never)
  it('stand beside each other, and what every piece has is one amount', () => {
    expect([box('labour').label, box('labourBy').label, box('labourBy').defaultValue]).toEqual(['Labour', 'How it is reckoned', 'amount'])
    expect(box('labourBy').options).toEqual([{ label: 'One amount, in rupees', value: 'amount' }, { label: 'Rupees for each gram of gold', value: 'gram' }, { label: 'Per cent of the gold', value: 'percent' }])
  })
  it('refuse a number that cannot be meant in the way that is chosen', () => {
    const one = 'Write the labour of the whole piece in rupees, for example 11200. For a per cent of the gold, or rupees for each gram, choose that under “How it is reckoned”.'
    for (const labourBy of [undefined, null, 'amount']) expect([0.14, 14, 99.5, -100, 0, null, undefined, 100, 11200.5].map((v) => says('labour', v, { labourBy }))).toEqual([one, one, one, one, true, true, true, true, true])
    expect([-1, 300.5, 0, 0.5, 14, 14.5, 300, null].map((v) => says('labour', v, { labourBy: 'percent' }))).toEqual([...Array(2).fill('Write the per cent of the gold as a number from 0 to 300, for example 14.'), ...Array(6).fill(true)])
    expect([-1, 0, 14, 850, 20000, null].map((v) => says('labour', v, { labourBy: 'gram' }))).toEqual(['Write the rupees for each gram of gold, for example 850.', ...Array(5).fill(true)])
  })
  it('refuse a way that needs gold, or a price of the day, where there is none, and say what to do', () => {
    for (const way of ['gram', 'percent']) {
      expect(says('labourBy', way, { goldPurity: 'none' })).toBe('Labour is reckoned from the gold, and there is no gold in this piece. Choose “One amount, in rupees”, and write the amount.')
      expect(says('labourBy', way, { goldPurity: '18kt', price: 90000 })).toBe('A fixed price is set, so nothing is reckoned from the gold. Choose “One amount, in rupees”, or empty the fixed price.')
      expect(says('labourBy', way, { goldPurity: '18kt' })).toBe(true)
    }
    expect([says('labourBy', 'amount', { goldPurity: 'none', price: 90000 }), says('labourBy', null, { goldPurity: 'none' }), says('labourBy', 'ounce', { goldPurity: '18kt' })]).toEqual([true, true, 'validation:invalidSelection'])
  })
})

it('is worked out in one place alone, and whoever reads the boxes of a piece reads both', () => {
  // The form of the admin reads its own boxes, and the spreadsheet its own cells.
  const found = execFileSync('grep', ['-rnE', '\\.labour\\b|labour: true', 'src', '--include=*.ts', '--include=*.tsx'], { encoding: 'utf8' }).trim().split('\n'), at = (l: string) => l.split(':')[0]
  expect([...new Set(found.map(at))].sort()).toEqual(['src/components/admin/LabourMeans.tsx', 'src/components/admin/PricePreview.tsx', 'src/components/admin/ShopCards.tsx', 'src/lib/firstPieces.ts', 'src/lib/pricing.ts'])
  for (const l of found.filter((l) => /labour: true|f\.labour\b/.test(l))) expect(l).toMatch(/labourBy/)
})
