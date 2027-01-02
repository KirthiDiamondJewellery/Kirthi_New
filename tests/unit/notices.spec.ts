import { describe, expect, it } from 'vitest'
import { noticeNow, standing } from '@/lib/notices'

/** A day as the admin keeps it. */
const day = (d: string) => `${d}T12:00:00.000Z`
const now = new Date('2026-04-14T06:00:00Z')
const vishu = { text: 'Closed for Vishu.', from: day('2026-04-13'), until: day('2026-04-14') }

describe('a notice', () => {
  it('stands from its first day to its last, both included, as the days are in India', () => {
    const at = (moment: string) => Boolean(noticeNow([vishu], new Date(moment)))
    // In India a day begins at 18:30 of the day before, by world time.
    expect([at('2026-04-12T18:29:00Z'), at('2026-04-12T18:31:00Z'), at('2026-04-14T18:29:00Z'), at('2026-04-14T18:31:00Z')]).toEqual([false, true, true, false])
  })
  it('is the first of the list that counts today, and one at most', () => {
    const second = { text: 'Second.' }
    expect(noticeNow([{ text: 'Over.', until: day('2026-04-13') }, { text: 'Later.', from: day('2026-04-15') }, { ...vishu, hidden: true }, { text: '  ' }, second, vishu], now)).toBe(second)
    expect([noticeNow([], now), noticeNow(null, now)]).toEqual([null, null])
  })
  it('whose last day is before its first is never shown, and its row says so', () => {
    const wrong = { text: 'Wrong.', from: day('2026-04-20'), until: day('2026-04-18') }
    for (const at of ['2026-04-14', '2026-04-18', '2026-04-19', '2026-04-20', '2026-04-25']) { expect(noticeNow([wrong], new Date(day(at)))).toBeNull(); expect(standing([wrong], 0, new Date(day(at)))).toBe('never, because its last day is before its first') }
    expect(standing([{ ...wrong, until: wrong.from }], 0, now)).toBe('from 20 April')
  })
  it('says in its row when it is shown', () => {
    const rows = [{ text: 'Over.', until: day('2026-04-13') }, { text: 'Later.', from: day('2026-05-01') }, { ...vishu, hidden: true }, vishu, { text: 'Without days.' }, { text: 'Next year.', from: day('2027-01-02') }, { text: '' }]
    expect(rows.map((_, i) => standing(rows, i, now))).toEqual(['over', 'from 1 May', 'hidden', 'now', 'waits, because one above it is shown', 'from 2 January 2027', ''])
  })
})
