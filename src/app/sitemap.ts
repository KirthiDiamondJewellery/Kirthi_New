import type { MetadataRoute } from 'next'
import { cms, PER_PAGE, SITE_URL } from '@/lib/cms'

export const revalidate = 300

/** Built from the CMS. Only published documents appear, each with the date it last changed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const p = await cms()
  const out: MetadataRoute.Sitemap = [{ url: SITE_URL }, { url: `${SITE_URL}/shop` }, { url: `${SITE_URL}/journal` }, { url: `${SITE_URL}/contact` }]
  const prefix = { pieces: '/shop/', collections: '/shop/collections/', journal: '/journal/', 'bridal-stories': '/brides/', 'case-studies': '/bespoke/', pages: '/', policies: '/', boutiques: '/' } as const
  for (const collection of Object.keys(prefix) as (keyof typeof prefix)[]) {
    const docs = (await p.find({ collection, where: { _status: { equals: 'published' } }, limit: 2000, depth: 0, select: { slug: true, updatedAt: true, seo: { noindex: true } } as never })).docs as { slug: string; updatedAt: string; seo?: { noindex?: boolean } }[]
    for (const d of docs) if (!d.seo?.noindex) out.push({ url: SITE_URL + prefix[collection] + d.slug, lastModified: d.updatedAt })
  }
  // Long lists continue on numbered pages, which are listed too so that nothing on them is an orphan.
  const count = async (collection: 'pieces' | 'journal') => (await p.count({ collection, where: { _status: { equals: 'published' } } })).totalDocs
  for (let n = 2; n <= Math.ceil((await count('pieces')) / PER_PAGE.pieces); n++) out.push({ url: `${SITE_URL}/shop/page/${n}` })
  for (let n = 2; n <= Math.ceil((await count('journal')) / PER_PAGE.journal); n++) out.push({ url: `${SITE_URL}/journal/page/${n}` })
  return out
}
