import { describe, expect, it } from 'vitest'
import { decideRate, rateAge, ratesToday, warningAbout } from '@/lib/goldRate'

const on = (clock: string) => new Date(`2026-12-${clock}:00+05:30`)
const rate = { rate22: 11665, rate18: 9550, rate24: 12735, rateDate: '2026-12-21T00:00:00.000Z', automatic: true }

describe('how long a gold rate may make prices', () => {
  it('counts days by the calendar in India, not by the server’s clock', () => {
    expect(rateAge(rate, on('21T23:59'))).toBe(0)
    expect(rateAge(rate, on('22T00:01'))).toBe(1) // still 21 December in Greenwich
    expect(rateAge({ rateDate: null }, on('22T00:01'))).toBeNull()
  })
  it('works for three days unless the house says otherwise, and then stops', () => {
    expect(ratesToday(rate, on('24T23:00'))).toEqual({ rate22: 11665, rate18: 9550, rate24: 12735 })
    expect(ratesToday(rate, on('25T00:30'))).toBeNull()
    expect(ratesToday({ ...rate, keepDays: 6 }, on('25T00:30'))).not.toBeNull()
    expect(ratesToday({ ...rate, keepDays: 0 }, on('22T09:00'))).toBeNull()
  })
  it('makes no price from a rate without a day, or from a day without a rate', () => {
    expect(ratesToday({ ...rate, rateDate: null }, on('21T12:00'))).toBeNull()
    expect(ratesToday({ rateDate: rate.rateDate }, on('21T12:00'))).toBeNull()
  })
})

describe('what the house is told about the rate', () => {
  it('nothing on an ordinary day, and nothing while the day’s rate may still come', () => {
    expect(warningAbout(rate, on('21T16:00'))).toBeNull()
    expect(warningAbout(rate, on('22T10:00'))).toBeNull()
    expect(warningAbout({ ...rate, problem: 'The rate page answered 503.' }, on('22T12:15'))).toBeNull()
  })
  it('a day without a reading, once that day is well past noon, with the last day on which prices are shown', () => {
    const w = warningAbout({ ...rate, problem: 'The rate page answered 503.' }, on('22T15:15'))!
    expect(w.text).toContain('Rs 11,665')
    expect(w.text).toContain('after 24 December')
    expect(warningAbout({ ...rate, problem: 'The rate page answered 503.' }, on('22T18:15'))!.key).toBe(w.key) // one mail a day
    expect(warningAbout({ ...rate, problem: 'The rate page answered 503.' }, on('23T15:15'))!.key).not.toBe(w.key)
  })
  it('a missing reading even when the timed call itself has stopped and left no problem behind', () => {
    expect(warningAbout(rate, on('23T09:00'))?.text).toContain('21 December')
  })
  it('a reading that waits for a yes, with both figures', () => {
    const w = warningAbout({ ...rate, heldRate22: 12400 }, on('21T10:15'))!
    expect(w.title).toMatch(/waiting/)
    expect(w.text).toContain('Rs 12,400')
    expect(w.text).toContain('Rs 11,665')
  })
  it('that prices have gone from the site, in place of everything else', () => {
    for (const more of [{}, { problem: 'x' }, { automatic: false }]) {
      const w = warningAbout({ ...rate, ...more }, on('25T09:00'))!
      expect(w.title).toMatch(/not shown/)
    }
    expect(warningAbout({ ...rate, heldRate22: 12400 }, on('25T09:00'))!.title).toMatch(/not shown/)
  })
  it('a rate kept by hand: a word on its last day, not before', () => {
    expect(warningAbout({ ...rate, automatic: false }, on('23T18:00'))).toBeNull()
    expect(warningAbout({ ...rate, automatic: false }, on('24T09:00'))?.title).toMatch(/last day/)
  })
  it('the year of a day that is not in this one, which is a slip somebody has to see', () => {
    expect(warningAbout({ ...rate, rateDate: '2025-12-21T00:00:00.000Z' }, on('22T09:00'))!.text).toContain('for 21 December 2025, Rs 11,665')
    expect(warningAbout(rate, on('25T09:00'))!.text).toContain('for 21 December, Rs 11,665')
    expect(warningAbout({ ...rate, rateDate: '2026-12-30T00:00:00.000Z' }, new Date('2027-01-01T09:00:00+05:30'))!.text).toMatch(/for 30 December 2026.*after 2 January\./)
  })
  it('no yes is asked for to a reading that could make no price any more', () => {
    const w = (heldDate: string) => warningAbout({ ...rate, heldRate22: 12400, heldDate }, on('28T09:00'))!.text
    expect([w('2026-12-26T00:00:00.000Z'), w('2026-12-22T00:00:00.000Z')]).toEqual([expect.stringContaining('Say that it is right'), expect.not.stringContaining('Say that it is right')])
    expect(w('2026-12-22T00:00:00.000Z')).toContain('Type today\'s rate')
  })
  it('nothing about a rate that was never set', () => expect(warningAbout({}, on('24T09:00'))).toBeNull())
})

describe('the guard', () => {
  it('lets three in a hundred through, up and down, and not a rupee more', () => {
    for (const [from, to, apply] of [[10000, 10300, true], [10000, 10301, false], [10000, 9700, true], [10000, 9699, false], [11700, 11700, true]] as const) expect(decideRate(from, to).apply, `${from} to ${to}`).toBe(apply)
    expect(decideRate(13400, 14500).reason).toBe('The rate moved 8.2% in one step, from Rs 13,400 to Rs 14,500. Prices stay as they are until you say that it is right.')
  })
})
