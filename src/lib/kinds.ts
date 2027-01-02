import { createHash } from 'node:crypto'
import { slugify } from './slug'

/**
 * The kinds of pieces in the Boutique: rings, pendants and so on, as the word in the box “Kind of piece” says it. With few
 * pieces nobody needs them. They come by themselves when there is enough to choose from, and go again in the same way.
 */
const PLURAL = { Ring: 'Rings', Earrings: 'Earrings', Necklace: 'Necklaces', Pendant: 'Pendants', Bangle: 'Bangles', Bracelet: 'Bracelets', 'Nose pin': 'Nose pins', Mangalsutra: 'Mangalsutras', Chain: 'Chains', 'Bridal set': 'Bridal sets', Choker: 'Chokers', Brooch: 'Brooches', Cufflinks: 'Cufflinks', Set: 'Sets' }
/** What the box offers before the house has written a word of its own, in the admin and in the spreadsheet for the first pieces. */
export const FIRST_KINDS = Object.keys(PLURAL)
/** The name of the list of what nobody has to wait for. */
export const READY = 'Ready to take home'
/** So many pieces that can be had, and two kinds with so many of them. */
const ENOUGH = 12, OF_ONE = 3

export type KindPiece = { id: number; category?: string | null; availability?: string | null; sold: boolean }
export type KindWords = { kind?: string | null; name?: string | null; text?: string | null; seoTitle?: string | null; seoDescription?: string | null }
/** `ids`: what its page lists. `listed`: whether search engines and assistants hear of the page. With one piece or two it opens and is not listed, nor when it shows what another one shows. */
export type Listing = { path: string; name: string; ids: number[]; listed: boolean; words?: KindWords }
/** `all`: the words of a link to it. */
export type Kind = Listing & { key: string; slug: string; all: string }
export type Kinds = { total: number; kinds: Kind[]; ready: Listing | null }

const singular = (s: string) => s.replace(/(?<=ch|sh|x)es$|(?<!s)s$/, '')
/** “Ring and band” is “Ring & band”. */
const unjoined = (word: string) => word.replace(/(?<=\s)and(?=\s)/gi, '&')
/** One key for “ring”, “Rings ” and “Ring”. Only letters and figures count, so a blank or a sign makes no other kind. */
export const kindKey = (word?: string | null) => singular(unjoined(word ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ''))
const KNOWN = new Map(FIRST_KINDS.map((k) => [kindKey(k), k as keyof typeof PLURAL]))
/** The word of the first list that is meant, or the word as it was written. */
export const knownKind = (word: string) => KNOWN.get(kindKey(word)) ?? word

/** An address out of letters that an address cannot have, always the same one for the same kind. */
const coded = (key: string) => `kind-${parseInt(createHash('sha256').update(key).digest('hex').slice(0, 10), 16).toString(36).padStart(6, '0')}`
/** The word that most of them use, and of two that are used as often the one that is not all capitals, and then the first in the alphabet. */
const most = (words: string[]) => [...new Set(words)].sort((a, b) => words.filter((w) => w === b).length - words.filter((w) => w === a).length || Number(a === a.toUpperCase()) - Number(b === b.toUpperCase()) || (a < b ? -1 : 1))[0]

export function kindsAmong(pieces: KindPiece[], words: KindWords[] = []): Kinds | null {
  const there = pieces.filter((p) => !p.sold), by = new Map<string, KindPiece[]>()
  for (const p of pieces) { const key = kindKey(p.category); if (key) by.set(key, [...(by.get(key) ?? []), p]) }
  if (there.length < ENOUGH || [...by.values()].filter((of) => of.filter((p) => !p.sold).length >= OF_ONE).length < 2) return null
  // Two kinds can differ in signs that an address does not have. Which of them keeps the plain one must not depend on the order of the pieces.
  const plain = (key: string) => { const known = KNOWN.get(key); return slugify(known ? PLURAL[known] : singular(slugify(unjoined(most(by.get(key)!.map((p) => p.category!.trim()))), 200))) }
  const keys = [...by.keys()].sort(), slugs = new Map(keys.map((key) => [key, plain(key)])), taken = (key: string) => keys.find((k) => slugs.get(k) === slugs.get(key)) !== key
  const at = (key: string) => { const i = FIRST_KINDS.findIndex((k) => kindKey(k) === key); return i < 0 ? FIRST_KINDS.length : i }
  const kinds = [...by].map(([key, of]): Kind => {
    const own = words.find((w) => kindKey(w.kind) === key), known = KNOWN.get(key), name = own?.name?.trim() || (known ? PLURAL[known] : most(of.map((p) => p.category!.trim()))), slug = !slugs.get(key) || taken(key) ? coded(key) : slugs.get(key)!
    return { key, slug, path: `/shop/kinds/${slug}`, name, ids: of.map((p) => p.id), listed: of.length >= OF_ONE, all: known && name === PLURAL[known] ? `All ${of.length} ${name.toLowerCase()}` : `${name}: all ${of.length}`, words: own }
  }).sort((a, b) => at(a.key) - at(b.key) || a.name.localeCompare(b.name, 'en'))
  const ready = there.filter((p) => p.availability !== 'made-to-order'), again = kinds.some((k) => k.ids.length === ready.length && ready.every((p) => k.ids.includes(p.id)))
  return { total: pieces.length, kinds, ready: ready.length && ready.length < there.length ? { path: '/shop/ready', name: READY, ids: ready.map((p) => p.id), listed: ready.length >= OF_ONE && !again } : null }
}
/** Every list there is beside that of all pieces. */
export const listings = (all: Kinds | null): Listing[] => [...(all?.kinds ?? []), ...(all?.ready ? [all.ready] : [])]
export const kindOfPiece = (all: Kinds | null, piece: { category?: string | null }) => all?.kinds.find((k) => k.key === kindKey(piece.category))
