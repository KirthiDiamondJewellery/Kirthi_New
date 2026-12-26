/** Words the house never uses, and what it says instead. The live list is edited in the admin (Banned vocabulary). */
export const DEFAULT_WORDS = ['concierge', 'private viewing', 'private appointment', 'private consultation'].map((term) => ({ term, useInstead: 'consultation, or bespoke consultation' }))
export const DEFAULT_BANNED = DEFAULT_WORDS.map((w) => w.term)
/** What the rules on fair trade do not allow a shop to say about refunds and delivery. The house cannot change this list, so it stands apart from its own. */
export const UNLAWFUL = ['no refund', 'not refundable', 'non-refundable', 'will not be taken back', 'at no extra charge', 'free delivery', 'free shipping']

/** What an entry holds that nobody wrote, or that no visitor reads. */
export const NOT_TEXT = new Set(['id', '_status', 'createdAt', 'updatedAt', 'deletedAt', 'publishedSlug', 'savedBy', 'savedFrom', 'prepared', 'consent', 'blockType', 'blockName', 'url', 'filename', 'mimeType', 'email', 'hash', 'salt'])

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Undoes the usual disguises: look-alike letters, invisible characters, hyphens, markup and character codes. */
function plain(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .normalize('NFKC')
    .replace(/[\p{Cf}\u00ad]/gu, '')
    .replace(/[\u2010-\u2015_-]+/g, ' ')
}

/** Returns each banned term present in the text, matched on word boundaries and across any whitespace. */
export function findBanned(text: string, list: string[]): string[] {
  const hits: string[] = []
  text = plain(text)
  for (const raw of list) {
    const term = raw.trim().toLowerCase()
    if (!term) continue
    const pattern = plain(term).trim().split(/\s+/).map(escape).join('\\s+')
    // A simple plural is the same word.
    if (new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?:e?s)?(?![\\p{L}\\p{N}])`, 'iu').test(text)) hits.push(term)
  }
  return hits
}

export type BannedHit = { path: string; term: string }

/** Walks any document (including rich text JSON) and reports where banned terms appear. */
export function scanDocument(value: unknown, list: string[], path = ''): BannedHit[] {
  if (typeof value === 'string') return findBanned(value, list).map((term) => ({ path, term }))
  if (Array.isArray(value)) return value.flatMap((v, i) => scanDocument(v, list, path ? `${path}.${i}` : String(i)))
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
      NOT_TEXT.has(k) ? [] : scanDocument(v, list, path ? `${path}.${k}` : k),
    )
  }
  return []
}
