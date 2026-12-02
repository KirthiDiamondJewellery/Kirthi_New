import type { Metadata } from 'next'
import { EnquiryForm } from '@/components/EnquiryForm'
import { JsonLd } from '@/components/JsonLd'
import { navigation, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { breadcrumbList } from '@/lib/structuredData'

// The form carries a fresh signed time stamp, so this page is made on request.
export const dynamic = 'force-dynamic'
export const generateMetadata = (): Promise<Metadata> => pageMeta('/contact', { title: 'Request a consultation', description: 'Ask Kirthi Diamond Jewellery for a consultation at the Kochi or Calicut boutique.' })

export default async function Contact({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const [q, nav, site] = await Promise.all([searchParams, navigation(), siteInfo()])
  return (
    <section className="wrap page">
      <p className="mono">Contact</p>
      <h1>{nav.primaryActionLabel || 'Request a consultation'}</h1>
      <EnquiryForm page="/contact" context="Consultation request" sent={q.sent === '1'} errors={q.error ? q.error.split(',').slice(0, 6) : []} />
      <JsonLd data={breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'Contact', path: '/contact' }])} />
    </section>
  )
}
