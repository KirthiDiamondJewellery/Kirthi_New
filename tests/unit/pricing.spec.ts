import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decideRate, readKeralaGold, ratesFrom22 } from '@/lib/goldRate'
import { fixedParts, goldValue, inWords, priceOf, priceToday, PURITIES, purityInWords } from '@/lib/pricing'

const page = fs.readFileSync('tests/fixtures/keralagold-table.html', 'utf8')
const month = fs.readFileSync('tests/fixtures/keralagold-table-month.html', 'utf8')

describe('reading the Kerala gold rate', () => {
  it('takes the latest of today’s readings for 22-carat gold', () => {
    expect(readKeralaGold(page, new Date('2026-12-02T10:00:00+05:30'))).toEqual({ rate22: 11615, date: '2026-12-02', session: 'Afternoon' })
  })
  it('returns nothing when today has no row yet, rather than yesterday’s rate', () => {
    expect(readKeralaGold(page, new Date('2026-12-03T08:00:00+05:30'))).toBeNull()
  })
  it('returns nothing for a page it does not recognise', () => {
    expect(readKeralaGold('<html><body>Service unavailable</body></html>', new Date('2026-12-02T10:00:00+05:30'))).toBeNull()
    expect(readKeralaGold('<td>2-Dec-26</td><td>Today » (Morning)</td><td>Rs. 12</td>', new Date('2026-12-02T10:00:00+05:30'))).toBeNull()
  })
  it('reads a day with a single reading, which the page gives without a word for the time of day', () => {
    expect(readKeralaGold(month, new Date('2026-12-25T10:00:00+05:30'))).toEqual({ rate22: 11665, date: '2026-12-25', session: null })
  })
  it('finds a rate for every day of the month so far, and never one day’s for another', () => {
    const last: Record<number, number> = { 1: 11670, 2: 11615, 3: 11910, 4: 11655, 5: 12100, 6: 12100, 7: 11995, 8: 12010, 9: 12010, 10: 12025, 11: 11780, 12: 11865, 13: 11865, 14: 11775, 15: 11725, 16: 11710, 17: 11700, 18: 11675, 19: 11685, 20: 11685, 21: 11645, 22: 11540, 23: 11560, 24: 11640, 25: 11665 }
    for (const [d, rate] of Object.entries(last)) expect([d, readKeralaGold(month, new Date(`2026-12-${d.padStart(2, '0')}T18:00:00+05:30`))?.rate22]).toEqual([d, rate])
    expect(readKeralaGold(month, new Date('2026-12-26T09:00:00+05:30'))).toBeNull()
  })
  it('works out the other purities from the 22-carat rate', () => {
    expect(ratesFrom22(11615)).toEqual({ rate24: 12680, rate22: 11615, rate18: 9510 })
  })
})

describe('the guard on a new rate', () => {
  it('applies a normal daily move', () => expect(decideRate(11490, 11615)).toEqual({ apply: true }))
  it('applies the first rate ever read', () => expect(decideRate(null, 11615)).toEqual({ apply: true }))
  it('holds a move of more than 3% for the owner to confirm', () => {
    const d = decideRate(11490, 12000)
    expect(d.apply).toBe(false)
    expect(d.reason).toMatch(/4\.4%/)
  })
  it('holds an impossible reading', () => expect(decideRate(11490, 0).apply).toBe(false))
})

describe('the price of a piece', () => {
  const rates = { rate24: 12680, rate22: 11615, rate18: 9510 }
  it('is gold at today’s rate, plus diamonds, coloured stones, labour and hallmarking, plus GST', () => {
    const p = priceOf({ goldWeight: 4.2, goldPurity: '18kt', diamondValue: 250000, colouredStoneValue: 12000, labour: 18000, hallmarkCharge: 45 }, rates, 3)!
    expect([p.gold, p.subtotal, p.gst, p.total]).toEqual([39942, 319987, 9600, 329587])
    expect(p.lines).toEqual([
      { label: 'Gold, 4.2 g of 18 carat (750)', amount: 39942 }, { label: 'Diamonds', amount: 250000 }, { label: 'Coloured stones', amount: 12000 },
      { label: 'Labour', amount: 18000 }, { label: 'Hallmarking', amount: 45 }, { label: 'GST at 3%', amount: 9600 },
    ])
  })
  it('leaves out lines that are nothing', () => {
    const p = priceOf({ goldWeight: 10, goldPurity: '22kt', labour: 5000 }, rates, 3)!
    expect(p.lines.map((l) => l.label)).toEqual(['Gold, 10 g of 22 carat (916)', 'Labour', 'GST at 3%'])
    expect(p.total).toBe(124785)
  })
  it('gives no price when there is nothing to price, or gold with no rate', () => {
    expect(priceOf({}, rates, 3)).toBeNull()
    expect(priceOf({ goldWeight: 4, goldPurity: '18kt' }, null, 3)).toBeNull()
  })
  it('follows the rate in the three purities that have one, and is none in the other four', () => {
    expect(PURITIES.map((p) => [purityInWords(p), priceOf({ goldWeight: 10, goldPurity: p }, rates, 0)?.total ?? null])).toEqual([
      ['9 carat (375)', null], ['14 carat (585)', null], ['18 carat (750)', 95100], ['20 carat (833)', null], ['22 carat (916)', 116150], ['23 carat (958)', null], ['24 carat (995)', 126800],
    ])
  })
  it('is none while the weight of the gold is missing, because it would be too low, unless there is no gold in the piece', () => {
    const rest = { diamondValue: 250000, labour: 18000 }
    expect(['18kt', '22kt', null].map((goldPurity) => priceOf({ ...rest, goldPurity }, rates, 3))).toEqual([null, null, null])
    expect(priceOf({ ...rest, goldPurity: 'none' }, rates, 3)?.total).toBe(276040)
    expect(priceOf({ ...rest, goldPurity: 'none' }, null, 3)?.total).toBe(276040)
    // Gold that is weighed and said not to be there is a slip in one of the two boxes.
    expect(priceOf({ ...rest, goldPurity: 'none', goldWeight: 4 }, rates, 3)).toBeNull()
  })
})

describe('a fixed price', () => {
  it('is taken apart into what it is before GST and the GST in it, and the two always make up the price', () => {
    expect(fixedParts(246100, 3)).toEqual({ taxable: 238932, gst: 7168 })
    expect(fixedParts(99000, 0)).toEqual({ taxable: 99000, gst: 0 })
    // Rounded up to a whole rupee, the part before GST would be more than the price, and the GST less than nothing.
    expect(fixedParts(99000.5, 0)).toEqual({ taxable: 99000.5, gst: 0 })
    for (let total = 1; total < 600000; total += 397) {
      const { taxable, gst } = fixedParts(total, 3)
      expect([taxable + gst, Number.isInteger(taxable), Math.abs(gst - taxable * 0.03) < 1]).toEqual([total, true, true])
    }
  })
  it('can be read in words, so that a figure too many is noticed', () => {
    expect([246100, 100000, 1, 1005, 99000, 12345678, 2500000000, 99.5].map(inWords)).toEqual([
      'Two lakh forty-six thousand one hundred rupees', 'One lakh rupees', 'One rupee', 'One thousand and five rupees', 'Ninety-nine thousand rupees',
      'One crore twenty-three lakh forty-five thousand six hundred and seventy-eight rupees', 'Two hundred and fifty crore rupees', 'Ninety-nine rupees and fifty paise',
    ])
  })
})

it('the gold in a piece has its value of the day, also in a purity without a rate of its own', () => {
  const rates = { rate24: 12680, rate22: 11615, rate18: 9510 }, worth = (goldPurity: string | null, goldWeight: number | null = 10) => goldValue({ goldPurity, goldWeight }, rates)
  expect([worth('22kt'), worth('18kt'), worth('14kt'), worth('9kt')]).toEqual([116150, 95100, 74179, 47550])
  expect([worth('none'), worth(null), worth('22kt', null), goldValue({ goldPurity: '22kt', goldWeight: 10 }, null)]).toEqual([null, null, null, null])
})

describe('what stands beneath the figures of a piece in the admin', () => {
  const now = new Date('2026-12-26T06:00:00Z'), rate = { rate22: 11615, rate18: 9510, rate24: 12680, rateDate: '2026-12-26T00:00:00.000Z' }
  const says = (piece: Parameters<typeof priceToday>[0], r: Parameters<typeof priceToday>[1] = rate, facts = {}) => { const { shown, says } = priceToday({ huid: 'AB12CD', liesAt: 1, ...piece }, r, facts, now); return [shown, ...says] }
  const ring = { goldWeight: 10, goldPurity: '22kt', labour: 5000 }
  it('is the price of the page, with the day of the rate and the tax the house has set', () => {
    expect(says(ring)).toEqual([124785, 'Gold rate for 26 December.'])
    expect(says(ring, rate, { gstPercent: 0 })[0]).toBe(121150)
  })
  it('names the limit the house has set for a PAN, for a fixed price as well', () => {
    expect(says(ring, rate, { idThreshold: 100000 })).toContain('Above ₹1,00,000: the buyer’s PAN or another ID is taken at purchase.')
    expect(says({ price: 250000 })).toEqual([250000, 'A fixed price is set, so the site shows ₹2,50,000.', 'Above ₹2,00,000: the buyer’s PAN or another ID is taken at purchase.'])
    expect(says({ ...ring, price: 130000 })).toEqual([130000, 'A fixed price is set, so the site shows ₹1,30,000 and the figures above are for your reference.'])
  })
  it('says why there is no price, and says nothing of a rate it has not heard of yet', () => {
    expect(says({ goldPurity: '18kt' })).toEqual([null, 'Enter the gold weight to see the price. Without it the price would be too low, so none is shown.'])
    expect(says({ goldPurity: 'none' })).toEqual([null, 'Enter a value for stones or labour to see the price.'])
    expect(says({ goldPurity: 'none', goldWeight: 4 })).toEqual([null, 'A gold weight is entered, and the purity says that there is no gold in this piece. Correct one of the two.'])
    expect(says({ goldPurity: '14kt', goldWeight: 4 })).toEqual([null, 'There is no rate of the day for 14 carat (585). Enter a fixed price.'])
    expect(says({ goldWeight: 4 })).toEqual([null, 'Choose the purity of the gold to see the price.'])
    expect(says(ring, null)).toEqual([null])
    expect(says(ring, {})[1]).toMatch(/^No gold rate has been read yet/)
    expect(says(ring, { ...rate, rateDate: '2026-12-20T00:00:00.000Z' })[1]).toMatch(/^The last gold rate is too old/)
  })
  it('says what the orders know: that it is sold, or that somebody is paying at a price of his own', () => {
    // Of a sold piece nobody has to hear what keeps it from being bought.
    expect(says({ ...ring, huid: null, sold: true })).toEqual([124785, 'The piece is sold, so its page shows no price.', 'Gold rate for 26 December.'])
    expect(says({ ...ring, waits: ['Order A is waiting.'] })).toEqual([124785, 'Order A is waiting. It keeps its own copy of the piece, and its price.', 'Gold rate for 26 December.'])
    expect(says({ ...ring, waits: ['Order A is waiting.', 'Order B is waiting.'] })[1]).toBe('Order A is waiting. Order B is waiting. They keep their own copies of the piece, and their prices.')
  })
  it('names what keeps the piece from being bought online, once, and not of a piece that is sold by enquiry only', () => {
    const lacks = { ...ring, huid: null, liesAt: null }, but = 'This piece can be seen, but not bought online: '
    expect(says(lacks)).toEqual([124785, 'Gold rate for 26 December.', `${but}the HUID is missing. It is not said which boutique has it.`])
    expect(says({ ...lacks, sellingMode: 'enquire' })).toEqual([124785, 'Gold rate for 26 December.'])
    expect(says({ ...ring, isRing: true, sizes: '12' }).at(-1)).toBe(`${but}the ring size or the inner diameter is missing.`)
    expect(says({ ...ring, price: 110000 }).at(-1)).toBe(`${but}the fixed price is lower than the value of its gold today (₹1,16,150).`)
    expect(says({ ...ring, price: 130000, goldPurity: 'none' }).at(-1)).toBe(`${but}a gold weight is entered, and the purity says that there is no gold in this piece. Correct one of the two.`)
    expect(says({ ...ring, price: 130000, goldPurity: '' }).at(-1)).toBe(`${but}the purity of the gold is missing.`)
    // Without the value of its stones it has no price at all. A typed 0 is an answer.
    expect(says({ ...ring, stones: [{ type: 'Ruby' }] })).toEqual([null, 'The value of the stones is missing. Without it the price would be too low, so none is shown. If the stones are in the labour charge, enter 0.'])
    expect(says({ ...ring, stones: [{ type: 'Ruby' }], colouredStoneValue: 0 })).toEqual([124785, 'Gold rate for 26 December.'])
    expect(says({ ...ring, stones: [{ type: 'Ruby' }], price: 130000 })[0]).toBe(130000)
    // The missing weight has its own sentence already.
    expect(says({ goldPurity: '18kt', huid: null })).toEqual([null, 'Enter the gold weight to see the price. Without it the price would be too low, so none is shown.', `${but}the HUID is missing.`])
  })
})
