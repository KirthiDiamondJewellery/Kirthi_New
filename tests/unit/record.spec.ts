import { expect, it } from 'vitest'
import { monthsBefore } from '@/lib/record'

it('so many months ago is the same day of the month in India, or the last one it has', () => {
  for (const [now, months, day] of [
    ['2027-06-15T12:00:00+05:30', 13, '2026-05-15'], ['2027-03-31T12:00:00+05:30', 13, '2026-02-28'], ['2028-03-31T12:00:00+05:30', 13, '2027-02-28'], ['2029-03-30T12:00:00+05:30', 13, '2028-02-29'],
    ['2027-01-31T00:01:00+05:30', 12, '2026-01-31'], ['2027-01-31T23:59:00+05:30', 13, '2025-12-31'], ['2028-02-29T12:00:00+05:30', 12, '2027-02-28'], ['2027-05-01T03:00:00+05:30', 120, '2017-05-01'],
  ] as const) expect(monthsBefore(new Date(now), months), now).toBe(new Date(`${day}T00:00:00+05:30`).toISOString())
})
