import type { Metadata } from 'next'
import Link from 'next/link'
import { JsonLd } from '@/components/JsonLd'
import { publishedArticles, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { breadcrumbList, collectionPage } from '@/lib/structuredData'

export const generateMetadata = (): Promise<Metadata> => pageMeta('/journal', { title: 'The Journal', description: 'Articles on diamonds and craft from Kirthi Diamond Jewellery.' })

export default async function JournalIndex() {
  const [articles, site] = await Promise.all([publishedArticles(), siteInfo()])
  return (
    <section className="wrap page">
      <p className="mono">The Journal</p>
      <h1>The Journal</h1>
      {articles.length === 0 ? (
        <div className="empty" data-empty="journal"><h2>The first articles are being prepared.</h2><p>Writing on diamonds, certificates and the making of a piece appears here as the house publishes it.</p></div>
      ) : (
        <ul className="pieces">{articles.map((a) => (<li key={a.id}><Link href={`/journal/${a.slug}`}><span className="t">{a.title}</span><span className="d">{a.summary}</span></Link></li>))}</ul>
      )}
      <JsonLd data={[breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Journal', path: '/journal' }]), collectionPage(site, { name: 'The Journal', path: '/journal' }, articles.map((a) => ({ name: a.title, path: `/journal/${a.slug}` })))]} />
    </section>
  )
}
