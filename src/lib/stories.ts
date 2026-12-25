import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import { gist, oneLine, sentences } from './text'

type Entry = { id: number; createdAt: string; sortOrder?: number | null }

type DayOf<T> = (e: T) => string | null | undefined
const byDay = <T extends Entry>(dateOf: DayOf<T>) => (a: T, b: T) =>
  Number(!dateOf(a)) - Number(!dateOf(b)) || Date.parse(dateOf(b) || b.createdAt) - Date.parse(dateOf(a) || a.createdAt) || b.id - a.id

/** The newest first, by the day that belongs to an entry (of the wedding, of publishing). Those without such a day come after, the last one entered first. */
export const newestFirst = <T extends Entry>(entries: T[], dateOf: DayOf<T> = () => null): T[] => [...entries].sort(byDay(dateOf))

/** The order of a list: those numbered by hand first, then the newest. */
export function inOrder<T extends Entry>(entries: T[], dateOf: DayOf<T> = () => null): T[] {
  const place = (e: T) => e.sortOrder ?? Number.MAX_SAFE_INTEGER, then = byDay(dateOf)
  return [...entries].sort((a, b) => place(a) - place(b) || then(a, b))
}

/** Two lists as one: the first in its order, then whatever the second has besides. */
export const joined = <T extends { id: number }>(first: T[], then: T[]): T[] => [...first, ...then.filter((e) => first.every((f) => f.id !== e.id))]

/** The entry after this one. After the last comes the first, so every entry can be reached from another. */
export function nextAfter<T extends { id: number }>(entries: T[], id: number): T | null {
  const next = entries[(entries.findIndex((e) => e.id === id) + 1) % entries.length]
  return next && next.id !== id ? next : null
}

/** Timeline entries by the year written in them. One without a year, such as "Today", comes last. */
export function byYear<T extends { year: string }>(entries: T[]): T[] {
  const year = (e: T) => Number(e.year.match(/\d{3,4}/)?.[0] ?? 9999)
  return [...entries].sort((a, b) => year(a) - year(b))
}

type Words = { title: string; layout?: unknown[] | null }
type Story = Words & { brideName?: string | null; venue?: string | null; location?: string | null; weddingDate?: string | null; tradition?: string | null }

/** Who, where, when and in which tradition: only what the house filled in, and the month, not the day. */
export const storyFacts = (s: Story) =>
  [s.brideName, [s.venue, s.location].map(oneLine).filter(Boolean).join(', '), s.weddingDate ? new Date(s.weddingDate).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : null, s.tradition].map(oneLine).filter(Boolean)

const words = (richText: unknown) => (richText ? oneLine(convertLexicalToPlaintext({ data: richText as never })) : '')
const firstWords = (blocks: unknown[] | null | undefined) => ((blocks ?? []) as { hidden?: boolean | null; body?: unknown }[]).filter((b) => !b.hidden).map((b) => words(b.body)).find(Boolean)

/** A page in a sentence or two: its introduction, or the first words in its sections. A page without any gives nothing. */
export const pageGist = (p: { introduction?: string | null; layout?: unknown[] | null }) => oneLine(p.introduction) || gist(firstWords(p.layout) ?? '')

/** What a story holds, for search results and llms.txt: those facts and its first words, and nothing the entry does not say. */
export function storyGist(s: Story, house: string, max?: number): string {
  const line = storyFacts(s).join(', '), text = firstWords(s.layout)
  return line || text ? gist(sentences(text ? null : s.title, line, text), max) : `${s.title}, a bridal story by ${house}.`
}

/** The same for a commission: the client's brief, or the first words written about it. */
export function commissionGist(c: Words & { brief?: unknown }, house: string, max?: number): string {
  const text = words(c.brief) || firstWords(c.layout)
  return text ? gist(text, max) : `${c.title}, a custom commission by ${house}.`
}
