import config from '@payload-config'
import { getPayload } from 'payload'
import { draftMode, headers } from 'next/headers'
import { cache } from 'react'
import type { Config } from '@/payload-types'
import type { SiteInfo } from './structuredData'

export const cms = cache(async () => getPayload({ config }))
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

export const settings = cache(async () => (await cms()).findGlobal({ slug: 'site-settings', depth: 1 }))
export const navigation = cache(async () => (await cms()).findGlobal({ slug: 'navigation', depth: 1 }))
export const facts = cache(async () => (await cms()).findGlobal({ slug: 'facts', depth: 0 }))
export const goldRate = cache(async () => (await cms()).findGlobal({ slug: 'gold-rate', depth: 0 }))
/** True only for someone who opened a preview from the admin. Everyone else sees published work. */
/** Drafts are for somebody who opened the preview and is still signed in. Once they sign out, this browser sees the public site again. */
export const previewing = cache(async () => (await draftMode()).isEnabled && Boolean((await (await cms()).auth({ headers: await headers() })).user))
export const home = cache(async () => (await cms()).findGlobal({ slug: 'home', depth: 1 }))
export const boutiques = cache(async () => (await (await cms()).find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: 'name', limit: 20, depth: 1 })).docs)

export const siteInfo = cache(async (): Promise<SiteInfo> => {
  const [s, f, shops] = await Promise.all([settings(), facts(), boutiques()])
  return { url: SITE_URL, name: s.name, logo: `${SITE_URL}/logo.png`, sameAs: (s.social ?? []).map((x) => x.url), description: s.defaultDescription ?? undefined,
    foundingDate: f.foundedYear ?? undefined, email: s.email ?? undefined, phones: shops.map((b) => b.phone), boutiquePaths: shops.map((b) => '/' + b.slug) }
})

const published = { _status: { equals: 'published' } } as const
/** How many entries a list page shows before it continues on the next page. */
export const PER_PAGE = { pieces: 24, journal: 12 } as const
/** Every published piece or article, for the lists that need them all (llms.txt, the feed). Only what a list shows is read. */
export const publishedPieces = cache(async () => (await (await cms()).find({ collection: 'pieces', where: published, sort: ['sortOrder', '-createdAt'], limit: 2000, depth: 1, pagination: false, select: { name: true, slug: true, shortDescription: true, reference: true, availability: true, images: true, featured: true } })).docs)
export const publishedArticles = cache(async () => (await (await cms()).find({ collection: 'journal', where: published, sort: ['-publishedOn', '-createdAt'], limit: 2000, depth: 1, pagination: false, select: { title: true, slug: true, summary: true, directAnswer: true, category: true, cover: true, publishedOn: true, createdAt: true, featured: true } })).docs)
/** One page of a list, with the count of pages. */
export const piecesPage = cache(async (page: number) => (await cms()).find({ collection: 'pieces', where: published, sort: ['sortOrder', '-createdAt'], limit: PER_PAGE.pieces, page, depth: 1, select: { name: true, slug: true, reference: true, availability: true, images: true } }))
export const articlesPage = cache(async (page: number) => (await cms()).find({ collection: 'journal', where: published, sort: ['-publishedOn', '-createdAt'], limit: PER_PAGE.journal, page, depth: 1, select: { title: true, slug: true, summary: true, category: true, cover: true, publishedOn: true } }))
export const publishedCollections = cache(async () => (await (await cms()).find({ collection: 'collections', where: published, sort: ['sortOrder', '-createdAt'], limit: 100, depth: 1, select: { name: true, slug: true, hero: true, pieces: true, season: true } })).docs)

type Sluggable = 'pieces' | 'journal' | 'pages' | 'policies' | 'boutiques' | 'collections'
// One lookup per document per request, however many parts of the page ask for it.
const lookup = cache(async (collection: Sluggable, slug: string, draft: boolean) => {
  const res = await (await cms()).find({ collection, where: draft ? { slug: { equals: slug } } : { and: [{ slug: { equals: slug } }, published] }, limit: 1, depth: 2, draft })
  return res.docs[0] ?? null
})
export async function bySlug<T extends Sluggable>(collection: T, slug: string) {
  return (await lookup(collection, slug, await previewing())) as Config['collections'][T] | null
}

/** Addresses that exist right now. Links to anything else are left out, so nothing ever leads to an empty page. */
export const livePaths = cache(async () => {
  const p = await cms()
  const out = new Set<string>(['/', '/shop', '/journal', '/contact'])
  // Only the addresses are read, never the documents.
  const prefix = { pages: '/', policies: '/', boutiques: '/', pieces: '/shop/', journal: '/journal/', collections: '/shop/collections/' } as const
  await Promise.all((Object.keys(prefix) as (keyof typeof prefix)[]).map(async (collection) => {
    const docs = (await p.find({ collection, where: published, limit: 5000, depth: 0, pagination: false, select: { slug: true } })).docs
    for (const d of docs) out.add(prefix[collection] + d.slug)
    // Long lists continue on numbered pages.
    if (collection === 'pieces') for (let n = 2; n <= Math.ceil(docs.length / PER_PAGE.pieces); n++) out.add(`/shop/page/${n}`)
    if (collection === 'journal') for (let n = 2; n <= Math.ceil(docs.length / PER_PAGE.journal); n++) out.add(`/journal/page/${n}`)
  }))
  return out
})
export const isLive = async (link: string) => /^(https?:|tel:|mailto:)/.test(link) || (await livePaths()).has(link.replace(/\/$/, '') || '/')
