import type { Metadata } from 'next'
import Link from 'next/link'
import { JsonLd } from '@/components/JsonLd'
import { publishedPieces, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { breadcrumbList, collectionPage } from '@/lib/structuredData'

export const generateMetadata = (): Promise<Metadata> => pageMeta('/shop', { title: 'The Boutique', description: 'Pieces from Kirthi Diamond Jewellery, to buy or to enquire about.' })

export default async function Boutique() {
  const [pieces, site] = await Promise.all([publishedPieces(), siteInfo()])
  return (
    <section className="wrap page">
      <p className="mono">The Boutique</p>
      <h1>The Boutique</h1>
      {pieces.length === 0 ? (
        <div className="empty" data-empty="boutique">
          <h2>The first pieces are being photographed.</h2>
          <p>Each piece is shown here once the house has photographed it and written its details. Until then, every piece can be seen at the boutiques, or made for you.</p>
        </div>
      ) : (
        <ul className="pieces">
          {pieces.map((p) => (<li key={p.id}><Link href={`/shop/${p.slug}`}><span className="t">{p.name}</span>{p.shortDescription ? <span className="d">{p.shortDescription}</span> : null}</Link></li>))}
        </ul>
      )}
      <JsonLd data={[breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Boutique', path: '/shop' }]), collectionPage(site, { name: 'The Boutique', path: '/shop' }, pieces.map((p) => ({ name: p.name, path: `/shop/${p.slug}` })))]} />
    </section>
  )
}
