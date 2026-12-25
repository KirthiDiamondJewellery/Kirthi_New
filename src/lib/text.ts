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
const BELONGS = new RegExp([
  String.raw`\+\d[\d ]{6,16}\d`,
  String.raw`\d{1,2}:\d{2} to \d{1,2}:\d{2}`,
  String.raw`₹ (?=\d)`,
  String.raw`\b(?:\d[\d.,]* to )?\d[\d.,]* (?:g|kg|mg|ct|kt|mm|cm|m|km|grams?|carats?|cents?|crore|lakh|minutes?|hours?|days?|weeks?|months?|years?)\b`,
  String.raw`\b\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December)\b`,
  String.raw`\p{Lu}\p{L}+ \d{6}\b`,
].join('|'), 'gu')
/** Running text in which a line does not end between a number and what belongs to it: a telephone number, opening hours, a weight, a length of time, a day, a town and its PIN code. */
export const together = (s: string) => s.replace(BELONGS, (m) => m.replaceAll(' ', '\u00a0'))
/** The street of a boutique, typed in several lines, on one. */
export const street = (s: string) => oneLine(s.replace(/[\s,]*\n[\s,]*/g, ', ')).replace(/^[\s,]+|[\s,]+$/g, '')
export const addressLine = (b: { streetAddress: string; locality: string; postalCode?: string | null }) => `${street(b.streetAddress)}, ${b.locality}${b.postalCode ? ` ${b.postalCode}` : ''}`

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
