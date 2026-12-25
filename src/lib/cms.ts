import config from '@payload-config'
import { getPayload } from 'payload'
import { draftMode, headers } from 'next/headers'
import { cache } from 'react'
import { addressesNow, PER_PAGE } from './addresses'
import type { Config } from '@/payload-types'
import { shown } from './shown'
import { type FRAMES } from './slug'
import type { SiteInfo } from './structuredData'

export const cms = cache(async () => getPayload({ config }))
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

export const settings = cache(async () => shown(await (await cms()).findGlobal({ slug: 'site-settings', depth: 1 })))
export const navigation = cache(async () => shown(await (await cms()).findGlobal({ slug: 'navigation', depth: 1 })))
export const facts = cache(async () => (await cms()).findGlobal({ slug: 'facts', depth: 0 }))
export const goldRate = cache(async () => (await cms()).findGlobal({ slug: 'gold-rate', depth: 0 }))
/** Drafts are for somebody who opened a preview from the admin and is still signed in. Everyone else sees published work. */
export const previewing = cache(async () => (await draftMode()).isEnabled && Boolean((await (await cms()).auth({ headers: await headers() })).user))
// Two steps deep like every page: the pieces chosen for it come with their pictures.
export const home = cache(async () => shown(await (await cms()).findGlobal({ slug: 'home', depth: 2 })))
export const boutiques = cache(async () => shown((await (await cms()).find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: 'name', limit: 20, depth: 1 })).docs))

export const siteInfo = cache(async (): Promise<SiteInfo> => {
  const [s, f, shops] = await Promise.all([settings(), facts(), boutiques()])
  return { url: SITE_URL, name: s.name, logo: `${SITE_URL}/logo.png`, sameAs: (s.social ?? []).map((x) => x.url), description: s.defaultDescription ?? undefined,
    foundingDate: f.foundedYear ?? undefined, email: s.email ?? undefined, phones: shops.map((b) => ({ number: b.phone, languages: b.languages })), boutiquePaths: shops.map((b) => '/' + b.slug) }
})

const published = { _status: { equals: 'published' } } as const
export { PER_PAGE }
/** Every published piece or article, for the lists that need them all (llms.txt, the feed). Only what a list shows is read. */
export const publishedPieces = cache(async () => shown((await (await cms()).find({ collection: 'pieces', where: published, sort: ['sortOrder', '-createdAt'], limit: 2000, depth: 1, pagination: false, select: { name: true, slug: true, shortDescription: true, reference: true, availability: true, images: true, featured: true, seo: { noindex: true } } })).docs))
export const publishedArticles = cache(async () => shown((await (await cms()).find({ collection: 'journal', where: published, sort: ['-publishedOn', '-createdAt'], limit: 2000, depth: 1, pagination: false, select: { title: true, slug: true, summary: true, directAnswer: true, category: true, cover: true, publishedOn: true, createdAt: true, featured: true, seo: { noindex: true } } })).docs))
const listed = <T extends { docs: unknown[] }>(found: T): T => ({ ...found, docs: shown(found.docs) })
/** One page of a list, with the count of pages. */
export const piecesPage = cache(async (page: number) => listed(await (await cms()).find({ collection: 'pieces', where: published, sort: ['sortOrder', '-createdAt'], limit: PER_PAGE.pieces, page, depth: 1, select: { name: true, slug: true, reference: true, availability: true, images: true } })))
export const articlesPage = cache(async (page: number) => listed(await (await cms()).find({ collection: 'journal', where: published, sort: ['sortOrder', '-publishedOn', '-createdAt'], limit: PER_PAGE.journal, page, depth: 1, select: { title: true, slug: true, summary: true, category: true, cover: true, publishedOn: true, sortOrder: true } })))
export const publishedCollections = cache(async () => shown((await (await cms()).find({ collection: 'collections', where: published, sort: ['sortOrder', '-createdAt'], limit: 100, depth: 1, select: { name: true, slug: true, hero: true, pieces: true, season: true } })).docs))

type Sluggable = 'pieces' | 'journal' | 'pages' | 'policies' | 'boutiques' | 'collections'
// One lookup per document per request, however many parts of the page ask for it.
const lookup = cache(async (collection: Sluggable, slug: string, draft: boolean) => {
  const res = await (await cms()).find({ collection, where: draft ? { slug: { equals: slug } } : { and: [{ slug: { equals: slug } }, published] }, limit: 1, depth: 2, draft })
  return res.docs[0] ? shown(res.docs[0], { drafts: draft }) : null
})
export async function bySlug<T extends Sluggable>(collection: T, slug: string) {
  return (await lookup(collection, slug, await previewing())) as Config['collections'][T] | null
}

/** The words somebody wrote for a page the site makes itself. Without them it carries its standard words. */
export const frame = (slug: (typeof FRAMES)[number]) => bySlug('pages', slug)
export const shopTitle = async () => (await frame('shop'))?.title ?? 'The Boutique'
export const journalTitle = async () => (await frame('journal'))?.title ?? 'The Journal'

/** Addresses that exist right now. Links to anything else are left out, so nothing ever leads to an empty page. */
export const livePaths = cache(async () => addressesNow(await cms()))
export const isLive = async (link: string) => /^(https?:|tel:|mailto:)/.test(link) || (await livePaths()).has(link.replace(/\/$/, '') || '/')
