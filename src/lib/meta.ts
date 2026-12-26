import type { Metadata } from 'next'
import { stillOf } from '@/components/Media'
import { journalTitle, settings, SITE_URL } from './cms'
import { sized } from './pictures'
import { searchTitle } from './searchTitle'
import { clip, oneLine, safeCanonical, sentences } from './text'

/** Search engines may show full snippets and large image and film previews. */
export const OPEN = { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } } as const
/** The composed sharing image (see share.png/route.tsx), used when a page has no photograph of its own. */
const SHARE = { url: '/share.png', width: 1200, height: 630, alt: 'Kirthi Diamond Jewellery' }

type Seo = { title?: string | null; description?: string | null; canonical?: string | null; noindex?: boolean | null; image?: unknown } | null | undefined
type Fallback = { title: string; description?: string | null; image?: { url: string; alt: string }; type?: 'website' | 'article' | 'product'; published?: string; modified?: string }

/** Title, description, canonical and sharing tags for one address, with defaults from Site settings. */
export async function pageMeta(path: string, fallback: Fallback, seo?: Seo): Promise<Metadata> {
  const [s, journal] = await Promise.all([settings(), journalTitle()])
  const title = clip(oneLine(seo?.title || fallback.title), 110)
  // A page that says nothing itself, one of photographs alone for instance, is described by the sentence for the whole
  // site. Its own name stands before it: a search engine takes two pages with one description for the same page twice.
  const description = clip(oneLine(seo?.description || fallback.description || sentences(title, s.defaultDescription || `${s.name}.`)), 300)
  const self = SITE_URL + (path === '/' ? '' : path)
  // A canonical is honoured only when it stays on this site.
  const url = safeCanonical(SITE_URL, seo?.canonical) ?? self
  const chosen = stillOf(seo?.image), own = chosen?.url ? { url: chosen.url, alt: chosen.alt ?? title } : fallback.image
  // WhatsApp leaves out a picture that is heavier than 600 KB, and the stored one can be. This is the copy that the pages show.
  const image = own ? { url: SITE_URL + sized(own.url, 1200), alt: own.alt } : SHARE
  return {
    title: { absolute: searchTitle(title, s.name, path === '/' && Boolean(seo?.title?.trim())) }, description, alternates: { canonical: url, types: { 'application/rss+xml': [{ url: '/journal/feed.xml', title: searchTitle(journal, s.name) }] } }, robots: seo?.noindex ? { index: false, follow: true } : OPEN,
    openGraph: fallback.type === 'article'
      ? { title, description, url, siteName: s.name, locale: 'en_IN', images: [image], type: 'article', publishedTime: fallback.published, modifiedTime: fallback.modified }
      : { title, description, url, siteName: s.name, locale: 'en_IN', images: [image], type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
