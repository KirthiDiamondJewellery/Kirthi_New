import type { MetadataRoute } from 'next'
import { cms, SITE_URL } from '@/lib/cms'

export const revalidate = 300

/** Built from the CMS. Only published documents appear, each with the date it last changed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const p = await cms()
  const out: MetadataRoute.Sitemap = [{ url: SITE_URL }, { url: `${SITE_URL}/shop` }, { url: `${SITE_URL}/journal` }, { url: `${SITE_URL}/contact` }]
  const prefix = { pieces: '/shop/', journal: '/journal/', pages: '/', policies: '/', boutiques: '/' } as const
  for (const collection of Object.keys(prefix) as (keyof typeof prefix)[]) {
    const docs = (await p.find({ collection, where: { _status: { equals: 'published' } }, limit: 2000, depth: 0, select: { slug: true, updatedAt: true, seo: { noindex: true } } as never })).docs as { slug: string; updatedAt: string; seo?: { noindex?: boolean } }[]
    for (const d of docs) if (!d.seo?.noindex) out.push({ url: SITE_URL + prefix[collection] + d.slug, lastModified: d.updatedAt })
  }
  return out
}
