import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { JsonLd } from '@/components/JsonLd'
import { seller, sellerPages, siteInfo } from '@/lib/cms'
import { tel } from '@/lib/contact'
import { pageMeta } from '@/lib/meta'
import { day } from '@/lib/orders/words'
import { formOf, madePages, officerOf, RAZORPAY_CONTACT } from '@/lib/selling'
import { breadcrumbList } from '@/lib/structuredData'
import { addressLine, street, tie } from '@/lib/text'
import { certificate } from '@/lib/whoSells'

const TITLE = 'Who you buy from'
const here = async () => { const site = await seller(); return madePages(site.house, site.s).includes('/who-you-buy-from') ? { site, s: site.s, who: officerOf(site.house)! } : notFound() }

export async function generateMetadata(): Promise<Metadata> {
  const { s, who } = await here()
  return pageMeta('/who-you-buy-from', { title: TITLE, description: `${[s.legalName!.trim(), s.headOffice?.trim() && street(s.headOffice)].filter(Boolean).join(', ')}. Complaints and personal data: ${who.name}, ${who.title}.` })
}

const Call = ({ number }: { number: string }) => <a href={tel(number)}>{tie(number)}</a>
const Write = ({ to }: { to: string }) => <a href={`mailto:${to}`}>{to}</a>

/** Who you buy from (13.8, 22.8): everything the law asks a seller to say about himself, as far as it is entered. */
export default async function WhoYouBuyFrom() {
  const [{ site, s, who }, pages, info] = await Promise.all([here(), sellerPages(), siteInfo()])
  const { house, boutiques, now } = site, checked = certificate(site), mail = s.customerEmail?.trim() || house.email, since = s.helplineSince && new Date(s.helplineSince) <= now ? day(new Date(s.helplineSince)) : null
  const rows: [string, ReactNode][] = [
    ['Legal name', s.legalName], ['Form of business', formOf(s.businessForm)], ['Company number', ['llp', 'company'].includes(s.businessForm ?? '') && s.companyNumber], ['Head office', s.headOffice && tie(street(s.headOffice))],
    ['Boutiques', boutiques.length > 0 && <ul>{boutiques.map((b) => <li key={b.id}><Link href={`/${b.slug}`}>{b.name}</Link><br />{tie(addressLine(b))}<br /><Call number={b.phone} /></li>)}</ul>],
    ['GSTIN', s.gstin], ['Hallmarking registration', s.bisNumber], ['E-mail', mail && <Write to={mail} />], ['Mobile', s.mobile && <Call number={s.mobile} />], ['Landline', s.landline && <Call number={s.landline} />],
    ['Complaints and personal data', who.email && <ul><li>{who.name}, {who.title}</li>{[who.phone, who.landline].map((n) => n && <li key={n}><Call number={n} /></li>)}<li><Write to={who.email} /></li></ul>], ['Nodal officer', who.nodalOfficer],
    // As long as nothing can be bought here, nobody takes a payment for us.
    ['Payment', s.on && RAZORPAY_CONTACT], ['National Consumer Helpline', <><a href="tel:1915">1915</a>{since ? tie(`. We have been a partner of the helpline since ${since}.`) : null}</>],
  ]
  return (
    <article className="buying" data-kind="policy" data-ground="stone">
      <div className="page-head"><div className="wrap"><h1>{TITLE}</h1></div></div>
      <section className="wrap">
        <dl className="given">{rows.map(([what, said]) => (said ? <div key={what}><dt>{what}</dt><dd>{said}</dd></div> : null))}</dl>
        <ul className="reach">{[...pages, { name: 'Complaints', path: '/complaints' }].map((p) => <li key={p.path}><Link href={p.path}>{p.name}</Link></li>)}</ul>
      </section>
      {checked ? <section className="wrap" id="check"><h2 className="sec">Yearly check</h2><p>{tie(checked)}</p></section> : null}
      <JsonLd data={breadcrumbList(info, [{ name: 'Home', path: '/' }, { name: TITLE, path: '/who-you-buy-from' }])} />
    </article>
  )
}
