import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/JsonLd'
import { bySlug, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { blogPosting, breadcrumbList } from '@/lib/structuredData'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const a = await bySlug('journal', slug)
  return a ? pageMeta(`/journal/${slug}`, { title: a.title, description: a.summary }, a.seo) : {}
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
