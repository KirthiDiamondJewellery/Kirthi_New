import { type Opening, WEEK, weekInWords } from '../hours'
import { dayBegins, indiaDate, noonOf } from '../india'
import type { Boutique } from './contract'
import { weekday } from './words'

/**
 * The working days of the house: a day on which at least one boutique is open, with the special days that are entered there.
 * What is promised to a buyer ("We start the refund by …", "We will call you tomorrow") is counted with them.
 */
type Shop = Pick<Boutique, 'hours' | 'exceptions'>
const HOUR = 3600_000
/** What is assumed while no boutique has its hours on the site yet. Online buying cannot open then. */
const USUAL: Opening[] = [{ days: WEEK.slice(0, 6), opens: '10:00', closes: '19:00' }]
const plus = (day: string, n: number) => indiaDate(new Date(Date.parse(noonOf(day)) + n * 24 * HOUR))
const weekOf = (shops: Shop[]) => { const own = shops.filter((b) => b.hours?.length); return own.length ? own : [{ hours: USUAL, exceptions: [] }] }

/** When the house is open on a day, the earliest opening first. A special day counts instead of the week. */
function openings(day: string, shops: Shop[]): { opens: Date; closes: Date }[] {
  const name = WEEK[(new Date(day).getUTCDay() + 6) % 7]
  return weekOf(shops).flatMap(({ hours, exceptions }) => {
    const week = (hours ?? []).filter((h) => h.days?.includes(name as never)), special = exceptions?.find((e) => e.date?.slice(0, 10) === day)
    if (!special) return week
    if (special.closed) return []
    // "Open", and nobody has written how long: as on this day of the week, or as on any other.
    return special.opens && special.closes ? [{ opens: special.opens, closes: special.closes }] : week.length ? week : (hours ?? []).slice(0, 1)
  }).map(({ opens, closes }) => ({ opens: new Date(`${day}T${opens}:00+05:30`), closes: new Date(`${day}T${closes}:00+05:30`) })).sort((a, b) => a.opens.getTime() - b.opens.getTime())
}

/** `day` as 2026-12-28. */
export const workingDay = (day: string, b: Shop[]) => openings(day, b).length > 0
/** The next working days after this one, as far as anybody has to look: a house that is closed for longer has other sentences on its pages. */
const following = (from: Date, b: Shop[]) => { const today = indiaDate(from); return Array.from({ length: 400 }, (_, i) => plus(today, i + 1)).filter((d) => workingDay(d, b)) }
/** The end of the nth working day after this one, in India. The day itself does not count. */
export function addWorkingDays(from: Date, n: number, b: Shop[]): Date {
  const day = n > 0 ? (following(from, b)[n - 1] ?? plus(indiaDate(from), n)) : indiaDate(from)
  return new Date(Date.parse(dayBegins(new Date(noonOf(day)), 1)) - 1)
}
export const endOfNextWorkingDay = (from: Date, b: Shop[]) => addWorkingDays(from, 1, b)

/** The moment at which somebody can be reached: now while a boutique is open, or when the next one opens. */
export function opensAt(from: Date, b: Shop[]): Date {
  const today = openings(indiaDate(from), b).filter((o) => o.closes > from)
  if (today.length) return today[0].opens < from ? from : today[0].opens
  const next = following(from, b)[0]
  return next ? openings(next, b)[0].opens : from
}
/** The moment at which the house has been open for so many hours since then. */
export function afterOpening(from: Date, hours: number, b: Shop[]): Date {
  let at = from.getTime(), left = hours * HOUR
  for (const day of [indiaDate(from), ...following(from, b)]) for (const { opens, closes } of openings(day, b)) {
    const start = Math.max(opens.getTime(), at), room = closes.getTime() - start
    if (room >= left) return new Date(start + left)
    // Two boutiques that are open at the same time do not make two hours of one.
    if (room > 0) { left -= room; at = closes.getTime() }
  }
  return new Date(from.getTime() + hours * HOUR)
}
/** For "We will call you …": "today" until an hour before the last boutique closes, then "tomorrow", "on Monday", or a day with its date when it is a week away. */
export function callDay(from: Date, b: Shop[]): string {
  if (openings(indiaDate(from), b).some((o) => o.closes.getTime() - HOUR >= from.getTime())) return 'today'
  const next = following(from, b)[0]
  if (!next || next === plus(indiaDate(from), 1)) return 'tomorrow'
  const at = new Date(noonOf(next))
  return next < plus(indiaDate(from), 7) ? `on ${weekday(at).split(',')[0]}` : `on ${weekday(at)}`
}

/** "Open Monday to Saturday, 10:00 to 19:00, India time.", or each boutique with its own hours when they differ. Empty while none are entered. */
export function openWhen(shops: Pick<Boutique, 'hours' | 'locality'>[]): string {
  const own = shops.map((b) => ({ place: b.locality, week: weekInWords(b.hours as Opening[]) })).filter((b) => b.week)
  if (!own.length) return ''
  return own.every((b) => b.week === own[0].week) ? `Open ${own[0].week}, India time.` : `Open in ${own.map((b) => `${b.place}: ${b.week}`).join('. In ')}. All times are India time.`
}
