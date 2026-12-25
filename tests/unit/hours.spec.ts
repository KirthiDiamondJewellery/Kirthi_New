import { describe, expect, it } from 'vitest'
import { daysInWords, doubledDay, longDay, openingHours, specialDays, specialTimes, weekInWords, weekLines } from '@/lib/hours'

const six = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const day = (days: string[], opens = '10:00', closes = '19:00') => ({ days, opens, closes })

describe('the days of a line', () => {
  it('names a stretch by its ends and never calls single days a stretch', () => {
    expect(daysInWords(six)).toBe('Monday to Saturday')
    expect(daysInWords(['Monday', 'Wednesday', 'Friday'])).toBe('Monday, Wednesday and Friday')
    expect(daysInWords(['Monday', 'Tuesday', 'Wednesday', 'Saturday'])).toBe('Monday to Wednesday and Saturday')
    expect(daysInWords(['Saturday', 'Sunday'])).toBe('Saturday and Sunday')
    expect(daysInWords(['Monday'])).toBe('Monday')
    expect(daysInWords([...six, 'Sunday'])).toBe('Every day')
    expect(daysInWords([])).toBe('')
  })
  it('puts days that were ticked in any order into the order of the week', () => {
    expect(daysInWords(['Friday', 'Monday', 'Wednesday'])).toBe('Monday, Wednesday and Friday')
    expect(daysInWords([...six].reverse())).toBe('Monday to Saturday')
  })
  it('is shorter on a card', () => {
    expect(daysInWords(six, true)).toBe('Mon to Sat')
    expect(daysInWords(['Monday', 'Wednesday', 'Friday'], true)).toBe('Mon, Wed and Fri')
  })
})

describe('the week', () => {
  it('says when the boutique is open and when it is closed', () => {
    expect(weekLines([day(six)])).toEqual([{ days: 'Monday to Saturday', times: '10:00 to 19:00', closed: false }, { days: 'Sunday', times: 'Closed', closed: true }])
    expect(weekLines([day([...six, 'Sunday'])])).toEqual([{ days: 'Every day', times: '10:00 to 19:00', closed: false }])
  })
  it('joins days with the same hours, wherever they were written', () => {
    expect(weekLines([day(['Monday']), day(['Saturday'], '10:00', '17:00'), day(['Tuesday', 'Wednesday', 'Thursday', 'Friday'])]).map((l) => `${l.days}: ${l.times}`))
      .toEqual(['Monday to Friday: 10:00 to 19:00', 'Saturday: 10:00 to 17:00', 'Sunday: Closed'])
  })
  it('keeps both openings of a day, the earlier first', () => {
    expect(weekInWords([day(['Monday'], '15:00', '19:00'), day(['Monday'], '10:00', '13:00')])).toBe('Monday, 10:00 to 13:00 and 15:00 to 19:00')
    expect(weekInWords([day(six), day(['Sunday'], '11:00', '14:00')], true)).toBe('Mon to Sat, 10:00 to 19:00; Sun, 11:00 to 14:00')
  })
  it('says nothing when no hours are known', () => {
    expect(weekLines([])).toEqual([])
    expect(weekLines(null)).toEqual([])
    expect(weekInWords(undefined)).toBe('')
  })
})

describe('special days', () => {
  const list = [
    { date: '2027-01-26T12:00:00.000Z', closed: true, note: 'Republic Day' },
    { date: '2026-12-25T12:00:00.000Z', closed: true, note: 'Christmas' },
    { date: '2026-12-24T12:00:00.000Z', opens: '10:00', closes: '15:00' },
  ]
  const names = (now: string, within?: number) => specialDays(list, new Date(now), within).map((d) => d.date.slice(5, 10))
  it('begins with today, as the day is in India, and forgets yesterday', () => {
    expect(names('2026-12-25T06:00:00Z')).toEqual(['12-25', '01-26'])
    expect(names('2026-12-25T18:29:00Z')).toEqual(['12-25', '01-26'])
    // Half past midnight on the 26th in Kerala, still the 25th in London.
    expect(names('2026-12-25T19:00:00Z')).toEqual(['01-26'])
    expect(names('2026-12-01T06:00:00Z')).toEqual(['12-24', '12-25', '01-26'])
  })
  it('gives only those within some days when asked', () => {
    expect(names('2026-12-20T06:00:00Z', 14)).toEqual(['12-24', '12-25'])
    expect(specialDays(null, new Date())).toEqual([])
  })
  it('says what happens on them', () => {
    expect(list.map(specialTimes)).toEqual(['Closed', 'Closed', '10:00 to 15:00'])
    expect(specialTimes({ date: '2027-01-01' })).toBe('Open')
    expect(longDay('2027-01-26T12:00:00.000Z')).toBe('Tuesday, 26 January 2027')
  })
})

describe('for search engines', () => {
  it('gives the week, and a closed day as one that opens and closes at midnight', () => {
    expect(openingHours([day(['Saturday', 'Monday'])], [{ date: '2027-01-26T12:00:00.000Z', closed: true }, { date: '2027-02-01T12:00:00.000Z', opens: '10:00', closes: '14:00' }, { date: '2027-02-02T12:00:00.000Z' }])).toEqual([
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Saturday'], opens: '10:00', closes: '19:00' },
      { '@type': 'OpeningHoursSpecification', validFrom: '2027-01-26', validThrough: '2027-01-26', opens: '00:00', closes: '00:00' },
      { '@type': 'OpeningHoursSpecification', validFrom: '2027-02-01', validThrough: '2027-02-01', opens: '10:00', closes: '14:00' },
    ])
  })
})

describe('a day written twice', () => {
  it('is noticed when its hours overlap, and only then', () => {
    expect(doubledDay([day(six), day(['Sunday'], '11:00', '14:00')])).toBeNull()
    expect(doubledDay([day(['Monday'], '10:00', '13:00'), day(['Monday'], '13:00', '19:00')])).toBeNull()
    expect(doubledDay([day(six), day(['Saturday'], '10:00', '17:00')])).toMatch(/^Saturday stands on two lines/)
    // A line that is not finished yet has messages of its own.
    expect(doubledDay([day(['Monday']), { days: ['Monday'], opens: '10:00' }])).toBeNull()
    expect(doubledDay(null)).toBeNull()
  })
})
