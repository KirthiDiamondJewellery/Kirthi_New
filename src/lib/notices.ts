import { dayInWords, indiaDate } from './india'

export type Notice = { text?: string | null; link?: string | null; from?: string | null; until?: string | null; hidden?: boolean | null }

/** How a notice stands by itself: its days are those of India, and the first and the last belong to it. */
export function dayOf(n: Notice, now: Date): 'none' | 'hidden' | 'over' | 'later' | 'now' {
  const today = indiaDate(now), [from, until] = [n.from, n.until].map((d) => d && indiaDate(new Date(d)))
  return !n.text?.trim() ? 'none' : n.hidden ? 'hidden' : until && until < today ? 'over' : from && from > today ? 'later' : 'now'
}

/** The one notice of this moment: the first of the list that counts today. */
export const noticeNow = <T extends Notice>(items: T[] | null | undefined, now: Date): T | null => (items ?? []).find((n) => dayOf(n, now) === 'now') ?? null

/** A notice that would end before it begins has no day at all. */
export const backwards = (from: unknown, until: unknown) => Boolean(from && until) && indiaDate(new Date(until as string)) < indiaDate(new Date(from as string))

/** What the admin says of a row: when its notice is shown, or why it is not. */
export function standing(rows: Notice[], i: number, now: Date): string {
  const n = rows[i], is = dayOf(n, now), day = n.from && dayInWords(n.from), thisYear = ` ${indiaDate(now).slice(0, 4)}`
  if (is !== 'none' && is !== 'hidden' && backwards(n.from, n.until)) return 'never, because its last day is before its first'
  if (is === 'later') return `from ${day!.endsWith(thisYear) ? day!.slice(0, -5) : day}`
  return is === 'none' ? '' : is === 'now' && noticeNow(rows, now) !== n ? 'waits, because one above it is shown' : is
}
