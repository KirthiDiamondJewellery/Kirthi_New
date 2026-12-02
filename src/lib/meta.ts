import type { Metadata } from 'next'
import { settings, SITE_URL } from './cms'

type Seo = { title?: string | null; description?: string | null; canonical?: string | null; noindex?: boolean | null } | null | undefined

/** Title, description, canonical and sharing tags for one address, with defaults from Site settings. */
export async function pageMeta(path: string, fallback: { title: string; description?: string | null }, seo?: Seo): Promise<Metadata> {
  const s = await settings()
  const title = seo?.title || fallback.title
  const description = seo?.description || fallback.description || s.defaultDescription || undefined
  const url = seo?.canonical || SITE_URL + (path === '/' ? '' : path)
  return {
    title, description, alternates: { canonical: url }, robots: seo?.noindex ? { index: false, follow: true } : undefined,
    openGraph: { title, description, url, siteName: s.name, type: 'website', locale: 'en_IN' },
    twitter: { card: 'summary_large_image', title, description },
  }
}
