/** Makes an address complete without doubling one that already is. */
export const absoluteUrl = (site: string, url: string) => (/^https?:\/\//i.test(url) ? url : site.replace(/\/$/, '') + (url.startsWith('/') ? url : '/' + url))

/** A canonical address is honoured only when it stays on this site. Anything else is ignored. */
export function safeCanonical(site: string, value?: string | null): string | null {
  const v = (value ?? '').trim()
  if (!v) return null
  const base = site.replace(/\/$/, '')
  if (/^\/(?!\/)[^\s]*$/.test(v)) return base + (v === '/' ? '' : v)
  return v.startsWith(base + '/') || v === base ? v : null
}

/** The number in the address of one page of a long list, or 0 where it is none. */
export const pageNumber = (n: string) => (/^[1-9]\d{0,3}$/.test(n) ? Number(n) : 0)
/** One clean line: control characters removed, line breaks and runs of space collapsed. */
export const oneLine = (s?: string | null) => (s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()

/** What a search result and the file for AI assistants say of a collection for which the house has written no line. */
export const collectionGist = (c: { name: string; season?: string | null }, house: string) => `${c.name}, a collection by ${house}${c.season ? `, ${c.season}` : ''}.`
export const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s)
/** "Kochi and Calicut", "gold, diamonds and rubies". */
export const andList = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : (parts[0] ?? ''))
/** Parts that were typed one by one, read as sentences: a full stop between them, unless one ends with a mark of its own. */
export const sentences = (...parts: (string | null | undefined)[]) =>
  parts.map((p) => p?.trim()).filter(Boolean).reduce<string>((said, next) => (said ? `${said}${/[.?!…]["”’)]?$/.test(said) ? '' : '.'} ${next}` : next!), '')
/** The street of a boutique, typed in several lines, on one. */
export const street = (s: string) => oneLine(s.replace(/[\s,]*\n[\s,]*/g, ', ')).replace(/^[\s,]+|[\s,]+$/g, '')
export const addressLine = (b: { streetAddress: string; locality: string; postalCode?: string | null }) => `${street(b.streetAddress)}, ${b.locality}${b.postalCode ? ` ${b.postalCode}` : ''}`

/** How many letters are held together at most. More would be longer than the line, which then breaks within a word or a number: in a text the narrowest column stands beside another on a small phone, and a title has the largest letters. */
const ROOM = { text: 16, title: 14 }
const TITLES = ['title', 'heading', 'headline', 'name']
/** Lets go of what is too long, at the best place there is: the "to" of a range, then before a number, then after one. */
const loosen = (text: string, room: number) => ([[/\u00a0(to|or|and|x|×|–)\u00a0/g, ' $1 '], [/\u00a0(?=\d)/g, ' '], [/\u00a0/g, ' ']] as const)
  .reduce<string>((s, [at, by]) => s.replace(/(?<![\S\u00a0])\u00a0*\S+(?:\u00a0+\S+)*\u00a0+\S*[\p{L}\d%]/gu, (held) => (held.length > room ? held.replace(at, by) : held)), text)
/**
 * What belongs to a number stays on its line: "2 to 4 weeks", "4.2 g", "10:00 to 19:00", a phone number, a town and its code.
 * Where that would be too long, a range breaks at its "to", and a row of sizes, or a town with a long name, before a number.
 * For words that are about to be drawn, never for what is kept or sent. Given an entry, it ties every text in it, and leaves its addresses alone.
 */
export function tie<T>(x: T, kind: keyof typeof ROOM = 'text'): T {
  if (typeof x === 'string') return (/^(\/|[a-z]+:\S)/i.test(x) ? x : loosen(x
    .replace(/(\b\d{1,4}(?:[.:,]\d+)*(?:\s?[ap]m)?) (to|or|and|x|×|–) (?=\d{1,4}(?!\d))/g, '$1\u00a0$2\u00a0')
    .replace(/(\d|₹|\b(?:Rs\.?|INR|No\.)|\S(?= [1-9]\d{5}(?!\d))) (?=\d)/g, '$1\u00a0')
    .replace(/(?<![\d.,:])(\d{1,3}(?:[.,]\d+)*) (?=[\p{L}%×])|(:\d\d) (?=[ap]\.?m\b)/gu, '$1$2\u00a0'), ROOM[kind])) as T
  if (Array.isArray(x)) return x.map((y) => tie(y, kind)) as T
  return x && typeof x === 'object' && !(x instanceof Date) ? (Object.fromEntries(Object.entries(x).map(([k, v]) => [k, tie(v, TITLES.includes(k) ? 'title' : kind)])) as T) : x
}

/** The first words of a longer text, on one line and cut after a whole word. */
export function gist(s: string, max = 160): string {
  const line = oneLine(s)
  if (line.length <= max) return line
  const cut = line.slice(0, max)
  return (cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut.slice(0, max - 1)).replace(/[\s,;:.]+$/, '') + '…'
}

/** A web address typed by hand, made complete. Anything else gives nothing, so a name is then shown without a link. */
export function webAddress(value?: string | null): string | null {
  const v = (value ?? '').trim()
  const url = /^https?:\/\//i.test(v) ? v : /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v) ? `https://${v}` : ''
  return URL.canParse(url) ? url : null
}

/** Malayalam on an English page is marked as such: a screen reader then reads it as Malayalam, and its lines get the height the letters need. */
export const langOf = (s?: string | null) => (/[\u0d00-\u0d7f]/.test(s ?? '') ? 'ml' : undefined)
