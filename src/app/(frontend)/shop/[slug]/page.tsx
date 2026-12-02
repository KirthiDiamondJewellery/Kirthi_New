import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/JsonLd'
import { bySlug, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { breadcrumbList, product } from '@/lib/structuredData'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const piece = await bySlug('pieces', slug)
  if (!piece) return {}
  return pageMeta(`/shop/${slug}`, { title: piece.name, description: piece.shortDescription }, piece.seo)
}

export default async function PiecePage({ params }: Props) {
  const { slug } = await params
  const [piece, site] = await Promise.all([bySlug('pieces', slug), siteInfo()])
  if (!piece) notFound()
  const path = `/shop/${slug}`
  const images = (piece.images ?? []).map((i) => (typeof i.image === 'object' && i.image?.url ? site.url + i.image.url : null)).filter((u): u is string => Boolean(u))
  return (
    <article className="wrap page">
      <p className="mono">The Boutique{piece.reference ? ` · ${piece.reference}` : ''}</p>
      <h1>{piece.name}</h1>
      {piece.shortDescription ? <p className="lede">{piece.shortDescription}</p> : null}
      <JsonLd data={[
        product(site, { name: piece.name, path, description: piece.shortDescription ?? undefined, images, sku: piece.reference ?? undefined, material: [piece.metal, piece.purity].filter(Boolean).join(' ') || undefined,
          price: piece.sellingMode === 'buy' ? piece.price : null, currency: 'INR', availability: piece.availability === 'sold' ? 'OutOfStock' : piece.availability === 'made-to-order' ? 'MadeToOrder' : 'InStock' }),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Boutique', path: '/shop' }, { name: piece.name, path }]),
      ]} />
    </article>
  )
}
