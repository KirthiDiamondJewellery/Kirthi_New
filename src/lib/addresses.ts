import type { Payload, PayloadRequest } from 'payload'
import { listings } from './kinds'
import { kindsNow, locksNow, OF_KIND, type OfKind } from './kindsNow'
import type { RedirectRule } from './redirects'
import { madePages, modeNow } from './selling'

/** How many entries a list page shows before it continues on the next page. */
export const PER_PAGE = { pieces: 24, journal: 12 } as const
export const PREFIX = { pages: '/', policies: '/', boutiques: '/', pieces: '/shop/', journal: '/journal/', collections: '/shop/collections/', 'bridal-stories': '/brides/', 'case-studies': '/bespoke/' } as const

/** The page of an entry that came along with a text or a list, or nothing when it has none or is only a number. */
export function pathOf(collection: string, entry: unknown): string | null {
  const slug = entry && typeof entry === 'object' ? (entry as { slug?: unknown }).slug : null
  return collection in PREFIX && typeof slug === 'string' && slug ? PREFIX[collection as keyof typeof PREFIX] + slug : null
}

/** Every address of the site that leads to a page right now. Of each entry only the address is read, and of a piece what its kind is, never the document. */
export async function addressesNow(payload: Payload, req?: PayloadRequest): Promise<Set<string>> {
  const [house, s] = await Promise.all([payload.findGlobal({ slug: 'site-settings', depth: 0, select: { complaints: true }, req }), payload.findGlobal({ slug: 'selling', depth: 0, select: { legalName: true }, req })])
  let pieces: OfKind[] = []
  const out = new Set<string>(['/', '/shop', '/journal', '/contact', ...madePages(house, s)])
  const [locks] = await Promise.all([locksNow(payload, modeNow(), req), ...(Object.keys(PREFIX) as (keyof typeof PREFIX)[]).map(async (collection) => {
    const docs = (await payload.find({ collection, where: { _status: { equals: 'published' } }, limit: 5000, depth: 0, pagination: false, select: { slug: true, ...(collection === 'pieces' && OF_KIND) }, req })).docs
    if (collection === 'pieces') pieces = docs as unknown as OfKind[]
    for (const d of docs) out.add(PREFIX[collection] + d.slug)
    // Long lists continue on numbered pages.
    if (collection === 'pieces') for (let n = 2; n <= Math.ceil(docs.length / PER_PAGE.pieces); n++) out.add(`/shop/page/${n}`)
    if (collection === 'journal') for (let n = 2; n <= Math.ceil(docs.length / PER_PAGE.journal); n++) out.add(`/journal/page/${n}`)
  })])
  for (const { path, ids } of listings(await kindsNow(payload, null, { req, locks, pieces }))) for (let n = 1; n <= Math.ceil(ids.length / PER_PAGE.pieces); n++) out.add(n > 1 ? `${path}/page/${n}` : path)
  return out
}

/** Files the site itself has, which a text may lead to. */
const OWN_FILES = ['/sitemap.xml', '/robots.txt', '/llms.txt', '/journal/feed.xml', '/logo.png', '/share.png']
const IN_LIBRARY = /^\/api\/media\/file\/([^/]+)$/
/** Which of these addresses lead to a file that is there: one of the site itself, or one of the media library. */
export async function filesAmong(payload: Payload, paths: string[], req?: PayloadRequest): Promise<Set<string>> {
  const nameIn = (path: string) => { try { return decodeURIComponent(IN_LIBRARY.exec(path)?.[1] ?? '') } catch { return '' } }
  const names = paths.map(nameIn).filter(Boolean)
  const there = names.length ? (await payload.find({ collection: 'media', where: { filename: { in: names } }, pagination: false, depth: 0, select: { filename: true }, overrideAccess: true, req })).docs.map((m) => m.filename) : []
  return new Set(paths.filter((p) => OWN_FILES.includes(p) || there.includes(nameIn(p))))
}

/** Every old address the house keeps, and where it leads. */
export const redirectsNow = async (payload: Payload, req?: PayloadRequest) =>
  (await payload.find({ collection: 'redirects', limit: 0, pagination: false, depth: 0, select: { from: true, to: true, permanent: true, gone: true }, overrideAccess: true, req })).docs as RedirectRule[]

/** The entry behind an address of the site as it was saved last, published or not. */
export async function entryAt(payload: Payload, path: string, req?: PayloadRequest): Promise<Record<string, unknown> | null> {
  const lists = Object.entries(PREFIX).filter(([, before]) => path.startsWith(before)), longest = Math.max(0, ...lists.map(([, before]) => before.length))
  for (const [collection, before] of lists.filter(([, b]) => b.length === longest)) {
    const { docs } = await payload.find({ collection: collection as keyof typeof PREFIX, where: { slug: { equals: path.slice(before.length) } }, draft: true, limit: 1, depth: 0, overrideAccess: true, req })
    if (docs[0]) return docs[0] as unknown as Record<string, unknown>
  }
  return null
}
