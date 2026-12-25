import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decideRate, readKeralaGold, ratesFrom22 } from '@/lib/goldRate'
import { priceOf, priceToday } from '@/lib/pricing'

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
  it('is gold at today’s rate, plus diamonds, coloured stones and labour, plus GST', () => {
    const p = priceOf({ goldWeight: 4.2, goldPurity: '18kt', diamondValue: 250000, colouredStoneValue: 12000, labour: 18000 }, rates, 3)!
    expect(p.gold).toBe(39942)
    expect(p.subtotal).toBe(319942)
    expect(p.gst).toBe(9598)
    expect(p.total).toBe(329540)
    expect(p.lines.map((l) => l.label)).toEqual(['Gold, 4.2 g of 18kt', 'Diamonds', 'Coloured stones', 'Labour', 'GST at 3%'])
  })
  it('leaves out lines that are nothing', () => {
    const p = priceOf({ goldWeight: 10, goldPurity: '22kt', labour: 5000 }, rates, 3)!
    expect(p.lines.map((l) => l.label)).toEqual(['Gold, 10 g of 22kt', 'Labour', 'GST at 3%'])
    expect(p.total).toBe(124785)
  })
  it('gives no price when there is nothing to price, or gold with no rate', () => {
    expect(priceOf({}, rates, 3)).toBeNull()
    expect(priceOf({ goldWeight: 4, goldPurity: '18kt' }, null, 3)).toBeNull()
  })
})

describe('what stands beneath the figures of a piece in the admin', () => {
  const now = new Date('2026-12-26T06:00:00Z'), rate = { rate22: 11615, rate18: 9510, rate24: 12680, rateDate: '2026-12-26T00:00:00.000Z' }
  const says = (piece: Parameters<typeof priceToday>[0], r: Parameters<typeof priceToday>[1] = rate, facts = {}) => { const { shown, says } = priceToday(piece, r, facts, now); return [shown, ...says] }
  const ring = { goldWeight: 10, goldPurity: '22kt', labour: 5000 }
  it('is the price of the page, with the day of the rate and the tax the house has set', () => {
    expect(says(ring)).toEqual([124785, 'Gold rate for 26 December.'])
    expect(says(ring, rate, { gstPercent: 0 })[0]).toBe(121150)
  })
  it('names the limit the house has set for a PAN, for a fixed price as well', () => {
    expect(says(ring, rate, { idThreshold: 100000 })).toContain('Above ₹1,00,000: the buyer’s PAN or another ID is taken at purchase.')
    expect(says({ price: 250000 })).toEqual([250000, 'A fixed price is set, so the site shows ₹2,50,000.', 'Above ₹2,00,000: the buyer’s PAN or another ID is taken at purchase.'])
    expect(says({ ...ring, price: 99000 })).toEqual([99000, 'A fixed price is set, so the site shows ₹99,000 and the figures above are for your reference.'])
  })
  it('says why there is no price, and says nothing of a rate it has not heard of yet', () => {
    expect(says({ goldPurity: '18kt' })).toEqual([null, 'Enter a gold weight, or a value for stones or labour, to see the price.'])
    expect(says({ goldWeight: 4 })).toEqual([null, 'Choose the purity of the gold to see the price.'])
    expect(says(ring, null)).toEqual([null])
    expect(says(ring, {})[1]).toMatch(/^No gold rate has been read yet/)
    expect(says(ring, { ...rate, rateDate: '2026-12-20T00:00:00.000Z' })[1]).toMatch(/^The last gold rate is too old/)
    expect(says({ ...ring, availability: 'sold' })).toContain('The piece is sold, so its page shows no price.')
  })
})
