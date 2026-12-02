import config from '@payload-config'
import { getPayload } from 'payload'
import { draftMode } from 'next/headers'
import { cache } from 'react'
import type { SiteInfo } from './structuredData'

export const cms = cache(async () => getPayload({ config }))
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

export const settings = cache(async () => (await cms()).findGlobal({ slug: 'site-settings', depth: 1 }))
export const navigation = cache(async () => (await cms()).findGlobal({ slug: 'navigation', depth: 1 }))
export const facts = cache(async () => (await cms()).findGlobal({ slug: 'facts', depth: 0 }))
/** True only for someone who opened a preview from the admin. Everyone else sees published work. */
export const previewing = async () => (await draftMode()).isEnabled
export const home = cache(async () => (await cms()).findGlobal({ slug: 'home', depth: 1, draft: await previewing() }))
export const boutiques = cache(async () => (await (await cms()).find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: 'name', limit: 20, depth: 1 })).docs)

export const siteInfo = cache(async (): Promise<SiteInfo> => {
  const [s, f, shops] = await Promise.all([settings(), facts(), boutiques()])
  return { url: SITE_URL, name: s.name, logo: `${SITE_URL}/logo.png`, sameAs: (s.social ?? []).map((x) => x.url), description: s.defaultDescription ?? undefined,
    foundingDate: f.foundedYear ?? undefined, email: s.email ?? undefined, phones: shops.map((b) => b.phone), boutiquePaths: shops.map((b) => '/' + b.slug) }
})

const published = { _status: { equals: 'published' } } as const
export const publishedPieces = cache(async () => (await (await cms()).find({ collection: 'pieces', where: published, sort: 'sortOrder', limit: 500, depth: 1 })).docs)
export const publishedArticles = cache(async () => (await (await cms()).find({ collection: 'journal', where: published, sort: '-publishedOn', limit: 500, depth: 1 })).docs)

export async function bySlug<T extends 'pieces' | 'journal' | 'pages' | 'policies' | 'boutiques'>(collection: T, slug: string) {
  const draft = await previewing()
  const res = await (await cms()).find({ collection, where: draft ? { slug: { equals: slug } } : { and: [{ slug: { equals: slug } }, published] }, limit: 1, depth: 2, draft })
  return res.docs[0] ?? null
}

/** Addresses that exist right now. Links to anything else are left out, so nothing ever leads to an empty page. */
export const livePaths = cache(async () => {
  const p = await cms()
  const out = new Set<string>(['/', '/shop', '/journal', '/contact'])
  for (const collection of ['pages', 'policies', 'boutiques'] as const)
    for (const d of (await p.find({ collection, where: published, limit: 500, depth: 0, select: { slug: true } })).docs) out.add('/' + d.slug)
  for (const d of await publishedPieces()) out.add('/shop/' + d.slug)
  for (const d of await publishedArticles()) out.add('/journal/' + d.slug)
  return out
})
export const isLive = async (link: string) => /^(https?:|tel:|mailto:)/.test(link) || (await livePaths()).has(link.replace(/\/$/, '') || '/')
