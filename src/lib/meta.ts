import type { Metadata } from 'next'
import { journalTitle, settings, SITE_URL } from './cms'
import { searchTitle } from './searchTitle'
import { absoluteUrl, clip, oneLine, safeCanonical } from './text'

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
  // A page of photographs alone, on a site without a description of its own, still says what it is and whose.
  const description = clip(oneLine(seo?.description || fallback.description || s.defaultDescription || `${title}. ${s.name}.`), 300)
  const self = SITE_URL + (path === '/' ? '' : path)
  // A canonical is honoured only when it stays on this site.
  const url = safeCanonical(SITE_URL, seo?.canonical) ?? self
  const own = seo?.image && typeof seo.image === 'object' && 'url' in seo.image && (seo.image as { url?: string }).url ? { url: (seo.image as { url: string }).url, alt: (seo.image as { alt?: string }).alt ?? title } : fallback.image
  const image = own ? { url: absoluteUrl(SITE_URL, own.url), alt: own.alt } : SHARE
  return {
    title: { absolute: searchTitle(title, s.name, path === '/' && Boolean(seo?.title?.trim())) }, description, alternates: { canonical: url, types: { 'application/rss+xml': [{ url: '/journal/feed.xml', title: `${journal}. ${s.name}` }] } }, robots: seo?.noindex ? { index: false, follow: true } : OPEN,
    openGraph: fallback.type === 'article'
      ? { title, description, url, siteName: s.name, locale: 'en_IN', images: [image], type: 'article', publishedTime: fallback.published, modifiedTime: fallback.modified }
      : { title, description, url, siteName: s.name, locale: 'en_IN', images: [image], type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
