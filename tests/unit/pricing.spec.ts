import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decideRate, readKeralaGold, ratesFrom22 } from '@/lib/goldRate'
import { priceOf } from '@/lib/pricing'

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
  it('says when a purchase needs the buyer’s PAN or ID', () => {
    expect(priceOf({ diamondValue: 250000 }, rates, 3)!.needsId).toBe(true)
    expect(priceOf({ diamondValue: 150000 }, rates, 3)!.needsId).toBe(false)
  })
})
