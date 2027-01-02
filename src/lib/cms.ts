import config from '@payload-config'
import { getPayload } from 'payload'
import { draftMode, headers } from 'next/headers'
import { cache } from 'react'
import { addressesNow, PER_PAGE, redirectsNow } from './addresses'
import { BOUTIQUES_IN_ORDER } from './contact'
import type { Collection, Config, Piece } from '@/payload-types'
import { followLinks, leadsTo, type Ways } from './links'
import type { Lock, Order } from './orders/contract'
import { takenNow } from './orders/quote'
import { lockOf } from './orders/rules'
import { modeNow, pagesOf, shopOf, siteNow } from './selling'
import { shown } from './shown'
import { siteOrigin } from './site'
import { type FRAMES } from './slug'
import { byYear, inOrder, joined } from './stories'
import type { SiteInfo } from './structuredData'
import { absoluteUrl } from './text'

export const cms = cache(async () => getPayload({ config }))
export const SITE_URL = siteOrigin() || 'http://localhost:3000'

export const settings = cache(async () => shown(await (await cms()).findGlobal({ slug: 'site-settings', depth: 1 })))
export const navigation = cache(async () => shown(await (await cms()).findGlobal({ slug: 'navigation', depth: 1 })))
export const notices = cache(async () => (await (await cms()).findGlobal({ slug: 'announcements', depth: 0 })).items)
export const facts = cache(async () => (await cms()).findGlobal({ slug: 'facts', depth: 0 }))
export const goldRate = cache(async () => (await cms()).findGlobal({ slug: 'gold-rate', depth: 0 }))
/** Drafts are for somebody who opened a preview from the admin and is still signed in. Everyone else sees published work. */
export const previewing = cache(async () => (await draftMode()).isEnabled && Boolean((await (await cms()).auth({ headers: await headers() })).user))
// Two steps deep like every page: the pieces chosen for it come with their pictures.
export const home = cache(async () => followLinks(shown(await (await cms()).findGlobal({ slug: 'home', depth: 2 })), await ways()))
export const boutiques = cache(async () => shown((await (await cms()).find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: BOUTIQUES_IN_ORDER, limit: 20, depth: 1 })).docs))

export const siteInfo = cache(async (): Promise<SiteInfo> => {
  const [s, f, shops] = await Promise.all([settings(), facts(), boutiques()])
  const logo = s.logo && typeof s.logo === 'object' ? s.logo.url : null
  return { url: SITE_URL, name: s.name, logo: absoluteUrl(SITE_URL, logo || '/logo.png'), sameAs: (s.social ?? []).map((x) => x.url), description: s.defaultDescription ?? undefined,
    foundingDate: f.foundedYear ?? undefined, email: s.email ?? undefined, phones: shops.map((b) => ({ number: b.phone, languages: b.languages })), boutiquePaths: shops.map((b) => '/' + b.slug) }
})

/** The settings of online buying, and what sentences need to know of the house beside them. */
export const selling = cache(async () => (await cms()).findGlobal({ slug: 'selling', depth: 0 }))
export const seller = cache(async () => siteNow(await cms(), new Date()))
/** Whether anything can be bought just now, and in which mode. */
export const shop = cache(async () => shopOf(await cms(), await seller()))
/** The pages that say what applies when somebody buys, as far as they are published: for the foot of every page. */
export const sellerPages = cache(async () => (await pagesOf(await cms(), await selling())).map(({ name, path }) => ({ name, path })))
/** Who has which piece just now: a buyer, a client of the house, or whoever has bought it. A trial has locks of its own beside the real ones, and the real one counts first. What a lock means says `quoteOf`. */
export const lockedPieces = cache(async (mode: Order['mode']): Promise<Map<number, Lock>> => {
  const held = (await (await cms()).find({ collection: 'orders', where: { and: [{ holdsPiece: { exists: true } }, ...(mode === 'live' ? [{ mode: { equals: mode } }] : [])] }, pagination: false, depth: 0, showHiddenFields: true, select: { mode: true, holdsPiece: true, state: true, holdUntil: true, byTransfer: true, attempt: true } })).docs as Order[]
  return new Map(['test', 'live'].flatMap((of) => held.filter((o) => o.mode === of).map((o): [number, Lock] => [Number(o.holdsPiece!.replace('test-', '')), lockOf(o)])))
})
/** Whether a piece is sold is not written on it: the orders say so. */
export const isSold = async (piece: Pick<Piece, 'id' | 'availability'>) => takenNow(piece, (await lockedPieces(modeNow())).get(piece.id) ?? null, new Date()).why === 'sold'

const published = { _status: { equals: 'published' } } as const
export { PER_PAGE }
// Pieces and articles entered in the same moment go by their number, the last first. Without it the database gives them now in one order and
// now in another, and one of them may stand on two pages of a list and another on none.
/** Every published piece or article, for the lists that need them all (llms.txt, the feed). Only what a list shows is read. The cover of an article or a collection may be a film, whose still picture lies a step deeper. */
export const publishedPieces = cache(async () => shown((await (await cms()).find({ collection: 'pieces', where: published, sort: ['sortOrder', '-createdAt', '-id'], limit: 2000, depth: 1, pagination: false, select: { name: true, slug: true, shortDescription: true, reference: true, availability: true, images: true, featured: true, sortOrder: true, createdAt: true, seo: { noindex: true } } })).docs))
export const publishedArticles = cache(async () => shown((await (await cms()).find({ collection: 'journal', where: published, sort: ['-publishedOn', '-createdAt', '-id'], limit: 2000, depth: 2, pagination: false, select: { title: true, slug: true, summary: true, directAnswer: true, category: true, tags: true, cover: true, publishedOn: true, createdAt: true, featured: true, sortOrder: true, seo: { noindex: true } } })).docs))
const listed = <T extends { docs: unknown[] }>(found: T): T => ({ ...found, docs: shown(found.docs) })
/** What a list shows of a piece. */
const tile = { name: true, slug: true, reference: true, availability: true, images: true } as const
/** One page of a list, with the count of pages. */
export const piecesPage = cache(async (page: number) => listed(await (await cms()).find({ collection: 'pieces', where: published, sort: ['sortOrder', '-createdAt', '-id'], limit: PER_PAGE.pieces, page, depth: 1, select: tile })))
export const articlesPage = cache(async (page: number) => listed(await (await cms()).find({ collection: 'journal', where: published, sort: ['sortOrder', '-publishedOn', '-createdAt', '-id'], limit: PER_PAGE.journal, page, depth: 2, select: { title: true, slug: true, summary: true, category: true, cover: true, publishedOn: true, sortOrder: true } })))

/** A piece belongs to a collection when either side says so: first those chosen in the collection, in that order, then those that name it themselves. */
export async function piecesOf(c: Pick<Collection, 'id' | 'pieces'>) {
  const naming = await (await cms()).find({ collection: 'pieces', where: { and: [published, { collection: { equals: c.id } }] }, sort: ['sortOrder', '-createdAt', '-id'], limit: 2000, depth: 1, pagination: false, select: tile })
  return joined<Pick<Piece, 'id' | keyof typeof tile>>(chosen(c), shown(naming.docs))
}
const chosen = (c: Pick<Collection, 'pieces'>) => (c.pieces ?? []).filter((p): p is Piece => typeof p === 'object' && p._status === 'published')
/** The collections, each with the number of its pieces. */
export const publishedCollections = cache(async () => {
  const [all, naming] = await Promise.all([
    (await cms()).find({ collection: 'collections', where: published, sort: ['sortOrder', '-createdAt'], limit: 100, depth: 2, select: { name: true, slug: true, hero: true, pieces: true, season: true }, populate: { pieces: { _status: true } } }),
    (await cms()).find({ collection: 'pieces', where: { and: [published, { collection: { exists: true } }] }, limit: 2000, depth: 0, pagination: false, select: { collection: true } }),
  ])
  return shown(all.docs).map((c) => ({ ...c, count: joined<{ id: number }>(chosen(c), naming.docs.filter((p) => p.collection === c.id)).length }))
})

/** Every published bridal story and commission, in the order they are shown, with what a list needs of each. */
export const publishedStories = cache(async () => inOrder(shown((await (await cms()).find({ collection: 'bridal-stories', where: published, limit: 2000, depth: 2, pagination: false, select: { title: true, slug: true, hero: true, location: true, weddingDate: true, featured: true, sortOrder: true, createdAt: true } })).docs), (s) => s.weddingDate))
export const publishedCommissions = cache(async () => inOrder(shown((await (await cms()).find({ collection: 'case-studies', where: published, limit: 2000, depth: 2, pagination: false, select: { title: true, slug: true, finished: true, cad: true, sketches: true, timeTaken: true, featured: true, sortOrder: true, createdAt: true } })).docs)))

/** The people, the dates and the techniques of the house. These lists have no drafts: what is saved is shown. */
const wholeList = async <T extends 'people' | 'timeline' | 'techniques'>(collection: T, sort: string[]) => shown((await (await cms()).find({ collection, sort, limit: 500, depth: 2, pagination: false })).docs) as Config['collections'][T][]
export const people = cache(() => wholeList('people', ['sortOrder', 'createdAt']))
export const timeline = cache(async () => byYear(await wholeList('timeline', ['createdAt'])))
export const techniques = cache(() => wholeList('techniques', ['sortOrder', 'createdAt']))

type Sluggable = 'pieces' | 'journal' | 'pages' | 'policies' | 'boutiques' | 'collections' | 'bridal-stories' | 'case-studies'
// One lookup per document per request, however many parts of the page ask for it.
const lookup = cache(async (collection: Sluggable, slug: string, draft: boolean) => {
  // A client's consent is a record for the house. It is not even read for a page, so no page can give it away.
  const select = collection === 'bridal-stories' || collection === 'case-studies' ? { consent: false } : undefined
  const res = await (await cms()).find({ collection, where: draft ? { slug: { equals: slug } } : { and: [{ slug: { equals: slug } }, published] }, limit: 1, depth: 2, draft, select: select as never })
  return res.docs[0] ? followLinks(shown(res.docs[0], { drafts: draft }), await ways()) : null
})
export async function bySlug<T extends Sluggable>(collection: T, slug: string) {
  return (await lookup(collection, slug, await previewing())) as Omit<Config['collections'][T], 'consent'> | null
}

/** The words somebody wrote for a page the site makes itself. Without them it carries its standard words. */
export const frame = (slug: (typeof FRAMES)[number]) => bySlug('pages', slug)
export const shopTitle = async () => (await frame('shop'))?.title ?? 'The Boutique'
export const journalTitle = async () => (await frame('journal'))?.title ?? 'The Journal'

/** Where the way back leads from a story or a commission: the page that lists them, once it is published, and home until then. */
export const wayBack = cache(async (slug: 'brides' | 'bespoke') => {
  const page = (await (await cms()).find({ collection: 'pages', where: { and: [{ slug: { equals: slug } }, published] }, limit: 1, depth: 0, select: { title: true } })).docs[0]
  return page ? { name: page.title, path: `/${slug}` } : { name: (await navigation()).homeLabel || 'Home', path: '/' }
})

/** Addresses that exist right now. Links to anything else are left out, in the menu, the foot, the sections and the texts. */
export const livePaths = cache(async () => addressesNow(await cms()))
export const redirects = cache(async () => redirectsNow(await cms()))
const ways = cache(async (): Promise<Ways> => { const [live, rules] = await Promise.all([livePaths(), redirects()]); return { live, rules } })
/** A list of links as it can be shown just now: each leads to where its page is, and one whose page is not there is left out. */
export const linked = async <T extends { link: string }>(items: T[] | null | undefined): Promise<T[]> => {
  const now = await ways()
  return (items ?? []).flatMap((item) => { const link = leadsTo(item.link, now); return link ? [{ ...item, link }] : [] })
}
