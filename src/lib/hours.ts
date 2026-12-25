import { indiaDate } from './india'
import { andList } from './text'

/** Opening hours, in words for people and as data for search engines. In the admin the days of a line are ticked in any order. */
export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

export type Opening = { days?: string[] | null; opens: string; closes: string }
export type SpecialDay = { date: string; closed?: boolean | null; opens?: string | null; closes?: string | null; note?: string | null }

/** "Monday to Saturday", "Monday, Wednesday and Friday", "Monday to Wednesday and Saturday", "Every day". Short: "Mon to Sat". */
export function daysInWords(days: string[], short = false): string {
  const at = WEEK.map((d, i) => (days.includes(d) ? i : -1)).filter((i) => i >= 0)
  if (at.length === 7) return 'Every day'
  const name = (i: number) => (short ? WEEK[i].slice(0, 3) : WEEK[i])
  const parts: string[] = []
  for (let from = 0; from < at.length; ) {
    let to = from
    while (at[to + 1] === at[to] + 1) to++
    // Three days in a row and more are a stretch; two are named one by one.
    if (to - from >= 2) parts.push(`${name(at[from])} to ${name(at[to])}`)
    else for (let i = from; i <= to; i++) parts.push(name(at[i]))
    from = to + 1
  }
  return andList(parts)
}

/** The openings of one day, the earliest first: "10:00 to 13:00 and 15:00 to 19:00". */
const times = (openings: Pick<Opening, 'opens' | 'closes'>[]) => andList(openings.map((o) => `${o.opens} to ${o.closes}`))
const ofDay = (hours: Opening[], day: string) => hours.filter((h) => h.days?.includes(day)).sort((a, b) => a.opens.localeCompare(b.opens))

/** The week as it is read: days with the same hours on one line, in the order of the week, and at the end the days the boutique is closed. */
export function weekLines(hours: Opening[] | null | undefined, short = false): { days: string; times: string; closed: boolean }[] {
  const groups = new Map<string, string[]>()
  const closed: string[] = []
  for (const day of WEEK) {
    const open = times(ofDay(hours ?? [], day))
    if (open) groups.set(open, [...(groups.get(open) ?? []), day])
    else closed.push(day)
  }
  if (!groups.size) return []
  return [...[...groups].map(([t, days]) => ({ days: daysInWords(days, short), times: t, closed: false })), ...(closed.length ? [{ days: daysInWords(closed, short), times: 'Closed', closed: true }] : [])]
}

/** The same in one line, without the closed days: "Monday to Friday, 10:00 to 19:00; Saturday, 10:00 to 17:00". */
export const weekInWords = (hours: Opening[] | null | undefined, short = false) => weekLines(hours, short).filter((l) => !l.closed).map((l) => `${l.days}, ${l.times}`).join('; ')

/** Holidays and other special days from today on, today as it is in India, the nearest first. With a number of days, only those within that time. */
export function specialDays<T extends SpecialDay>(list: T[] | null | undefined, now: Date, within?: number): T[] {
  const day = (iso: string) => iso.slice(0, 10)
  const today = indiaDate(now), last = within === undefined ? '9999' : indiaDate(new Date(now.getTime() + within * 86_400_000))
  return (list ?? []).filter((d) => d.date && day(d.date) >= today && day(d.date) <= last).sort((a, b) => a.date.localeCompare(b.date))
}

/** What happens on a special day: "Closed", "10:00 to 14:00", or "Open" when its hours were not written. */
export const specialTimes = (d: SpecialDay) => (d.closed ? 'Closed' : d.opens && d.closes ? times([{ opens: d.opens, closes: d.closes }]) : 'Open')

/** A day as people write it: "Tuesday, 26 January 2027". */
export const longDay = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** The same for search engines. A day the boutique is closed opens and closes at midnight, as Google asks; a special day whose hours nobody wrote is left out. */
export const openingHours = (hours: Opening[] | null | undefined, special: SpecialDay[] = []) => [
  ...(hours ?? []).flatMap((h) => { const days = WEEK.filter((d) => h.days?.includes(d)); return days.length ? [{ '@type': 'OpeningHoursSpecification', dayOfWeek: days as string[], opens: h.opens, closes: h.closes }] : [] }),
  ...special.flatMap((d) => {
    const [opens, closes] = d.closed ? ['00:00', '00:00'] : [d.opens, d.closes]
    return opens && closes ? [{ '@type': 'OpeningHoursSpecification', validFrom: d.date.slice(0, 10), validThrough: d.date.slice(0, 10), opens, closes }] : []
  }),
]

/** A time as it is typed in the admin: 10:00. */
export const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

/** A day written twice with hours that overlap, in words for staff, or null. Two openings of a day that follow one another are fine. */
export function doubledDay(hours: Partial<Opening>[] | null | undefined): string | null {
  const whole = (hours ?? []).filter((h): h is Opening => isTime(h?.opens) && isTime(h.closes))
  for (const day of WEEK) {
    const open = ofDay(whole, day)
    if (open.some((o, i) => i > 0 && o.opens < open[i - 1].closes)) return `${day} stands on two lines whose hours overlap. Write each day once, or give its two openings hours that follow one another.`
  }
  return null
}
