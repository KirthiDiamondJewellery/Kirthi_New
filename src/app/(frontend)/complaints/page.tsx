import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/JsonLd'
import { AskUs } from '@/components/shop/AskUs'
import { ComplaintForm } from '@/components/shop/ComplaintForm'
import { seller, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { officerOf } from '@/lib/selling'
import { breadcrumbList } from '@/lib/structuredData'
import { tie } from '@/lib/text'
import { keeper } from '@/lib/whoSells'
import { complain } from './action'

export const dynamic = 'force-dynamic'
/** Who answers, and what he promises. While nobody is named there is no such page. */
const here = async () => { const site = await seller(), who = officerOf(site.house); return who ? { site, says: `Tell us what went wrong. ${who.name}, ${who.title}, confirms every complaint within 48 hours and settles it within one month.` } : notFound() }

export const generateMetadata = async (): Promise<Metadata> => ({ ...await pageMeta('/complaints', { title: 'Complaints', description: (await here()).says }), formatDetection: { telephone: false } })

/** Complaints (13.8): also while nothing can be bought online. */
export default async function Complaints() {
  const [{ site, says }, info] = await Promise.all([here(), siteInfo()])
  return (
    <article className="buying" data-ground="stone">
      <div className="page-head"><div className="wrap"><h1>Complaints</h1></div></div>
      <ComplaintForm action={complain} first={{ values: {}, errors: {}, form: null, kept: null, n: 0 }} lead={<p>{tie(says)}</p>}
        notice={`We use your name and number only to deal with your complaint. ${keeper(site)} keeps it for 3 years.`} />
      <AskUs />
      <JsonLd data={breadcrumbList(info, [{ name: 'Home', path: '/' }, { name: 'Complaints', path: '/complaints' }])} />
    </article>
  )
}
