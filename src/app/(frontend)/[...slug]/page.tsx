import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/JsonLd'
import { bySlug, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { breadcrumbList, jewelryStore } from '@/lib/structuredData'

// Built on first visit, then kept and refreshed when its content changes. Never worked out afresh for every visitor.
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string[] }> }

async function find(slug: string) {
  const [page, policy, boutique] = await Promise.all([bySlug('pages', slug), bySlug('policies', slug), bySlug('boutiques', slug)])
  if (page) return { kind: 'page' as const, title: page.title, description: page.introduction, seo: page.seo, doc: page }
  if (policy) return { kind: 'policy' as const, title: policy.title, description: policy.summary, seo: policy.seo, doc: policy }
  if (boutique) return { kind: 'boutique' as const, title: boutique.name, description: `${boutique.streetAddress.replace(/\s+/g, ' ')}, ${boutique.locality}`, seo: boutique.seo, doc: boutique }
  return null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug.join('/')
  const found = await find(slug)
  return found ? pageMeta('/' + slug, found, found.seo) : {}
}

export default async function AnyPage({ params }: Props) {
  const slug = (await params).slug.join('/')
  const [found, site] = await Promise.all([find(slug), siteInfo()])
  if (!found) notFound()
  const path = '/' + slug
  const b = found.kind === 'boutique' ? found.doc : null
  return (
    <article className="wrap page">
      <h1>{found.title}</h1>
      {found.description ? <p className="lede">{found.description}</p> : null}
      {b ? <p><a href={`tel:${b.phone.replace(/\s/g, '')}`}>{b.phone}</a></p> : null}
      <JsonLd data={[
        b ? jewelryStore(site, { name: b.name, path, streetAddress: b.streetAddress, locality: b.locality, region: b.region ?? undefined, postalCode: b.postalCode ?? undefined, country: 'IN', phone: b.phone,
          latitude: b.latitude ?? undefined, longitude: b.longitude ?? undefined, mapUrl: b.mapUrl ?? undefined, hours: (b.hours ?? []).map((h) => ({ days: h.days, opens: h.opens, closes: h.closes })) }) : null,
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: found.title, path }]),
      ]} />
    </article>
  )
}
