import type { MetadataRoute } from 'next'
import { PREFIX } from '@/lib/addresses'
import { cms, home, kinds, PER_PAGE, selling, settings, SITE_URL } from '@/lib/cms'
import { listings } from '@/lib/kinds'
import { madePages } from '@/lib/selling'
import { isFrame } from '@/lib/slug'

export const revalidate = 300

type Entry = { id: number; slug: string; updatedAt: string; seo?: { noindex?: boolean | null } | null }
const newest = (...dates: (string | undefined)[]) => dates.filter((d): d is string => Boolean(d)).sort().at(-1)

/** Built from the CMS. Only published documents appear, each with the date it last changed; a list has the date of its newest entry. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const p = await cms()
  const out: MetadataRoute.Sitemap = []
  const add = (path: string, lastModified?: string) => { out.push({ url: SITE_URL + path, ...(lastModified ? { lastModified } : {}) }) }
  const names = Object.keys(PREFIX) as (keyof typeof PREFIX)[]
  const found = Object.fromEntries(await Promise.all(names.map(async (collection) => [collection, (await p.find({ collection, where: { _status: { equals: 'published' } }, limit: 2000, depth: 0, select: { slug: true, updatedAt: true, seo: { noindex: true } } as never })).docs]))) as unknown as Record<keyof typeof PREFIX, Entry[]>

  add('', (await home()).updatedAt ?? undefined)
  // The pages the site makes itself. An entry in Pages may hold their words, and may hide them from search engines.
  const itself = (slug: string, entries: Entry[], perPage?: number) => {
    const words = found.pages.find((d) => d.slug === slug)
    if (words?.seo?.noindex) return
    add(`/${slug}`, newest(words?.updatedAt, ...entries.map((d) => d.updatedAt)))
    // Long lists continue on numbered pages, which are listed too so that nothing on them is an orphan.
    if (perPage) for (let n = 2; n <= Math.ceil(entries.length / perPage); n++) add(`/${slug}/page/${n}`)
  }
  itself('shop', found.pieces, PER_PAGE.pieces)
  // So do the kinds of pieces, while there are any.
  if (!found.pages.find((d) => d.slug === 'shop')?.seo?.noindex) for (const { path, ids, listed } of listings(await kinds())) if (listed) {
    add(path, newest(...found.pieces.filter((p) => ids.includes(p.id)).map((p) => p.updatedAt)))
    for (let n = 2; n <= Math.ceil(ids.length / PER_PAGE.pieces); n++) add(`${path}/page/${n}`)
  }
  itself('journal', found.journal, PER_PAGE.journal)
  itself('contact', found.boutiques)
  const house = await settings(), s = await selling()
  for (const path of madePages(house, s)) add(path, newest(house.updatedAt ?? undefined, s.updatedAt ?? undefined))
  for (const collection of names) for (const d of found[collection]) if (!d.seo?.noindex && !(collection === 'pages' && isFrame(d.slug))) add(PREFIX[collection] + d.slug, d.updatedAt)
  return out
}
