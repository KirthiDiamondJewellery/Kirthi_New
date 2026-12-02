import type { Metadata } from 'next'
import { settings, SITE_URL } from './cms'

/** Search engines may show full snippets and large image and film previews. */
export const OPEN = { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } } as const
/** The composed sharing image (see share.png/route.tsx). A page's own sharing photograph will replace it in Phase 4. */
const SHARE = { url: '/share.png', width: 1200, height: 630, alt: 'Kirthi Diamond Jewellery' }

type Seo = { title?: string | null; description?: string | null; canonical?: string | null; noindex?: boolean | null } | null | undefined

/** Title, description, canonical and sharing tags for one address, with defaults from Site settings. */
export async function pageMeta(path: string, fallback: { title: string; description?: string | null }, seo?: Seo): Promise<Metadata> {
  const s = await settings()
  const title = seo?.title || fallback.title
  const description = seo?.description || fallback.description || s.defaultDescription || undefined
  const url = seo?.canonical || SITE_URL + (path === '/' ? '' : path)
  return {
    title, description, alternates: { canonical: url, types: { 'application/rss+xml': [{ url: '/journal/feed.xml', title: `The Journal. ${s.name}` }] } }, robots: seo?.noindex ? { index: false, follow: true } : OPEN,
    openGraph: { title, description, url, siteName: s.name, type: 'website', locale: 'en_IN', images: [SHARE] },
    twitter: { card: 'summary_large_image', title, description, images: [SHARE] },
  }
}
