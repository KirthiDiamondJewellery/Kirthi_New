import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/JsonLd'
import { bySlug, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { blogPosting, breadcrumbList } from '@/lib/structuredData'

// Built on first visit, then kept and refreshed when its content changes. Never worked out afresh for every visitor.
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const a = await bySlug('journal', slug)
  if (!a) return {}
  const cover = typeof a.cover === 'object' && a.cover?.url && !a.cover.mimeType?.startsWith('video/') ? { url: a.cover.url, alt: a.cover.alt ?? a.title } : undefined
  return pageMeta(`/journal/${slug}`, { title: a.title, description: a.summary, image: cover, type: 'article', published: a.publishedOn ?? a.createdAt, modified: a.updatedOn ?? a.updatedAt }, a.seo)
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params
  const [a, site] = await Promise.all([bySlug('journal', slug), siteInfo()])
  if (!a) notFound()
  const path = `/journal/${slug}`
  const author = typeof a.author === 'object' ? a.author : null
  return (
    <article className="wrap page reading">
      <p className="mono">The Journal</p>
      <h1>{a.title}</h1>
      <p className="lede">{a.directAnswer}</p>
      {author ? <p className="mono">{author.name}, {author.credentials}</p> : null}
      <JsonLd data={[
        blogPosting(site, { title: a.title, path, description: a.summary, author: author ? { name: author.name } : undefined, published: a.publishedOn ?? a.createdAt, modified: a.updatedOn ?? a.updatedAt }),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Journal', path: '/journal' }, { name: a.title, path }]),
      ]} />
    </article>
  )
}
