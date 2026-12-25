import type { Metadata } from 'next'
import { Blocks, visible } from '@/components/Blocks'
import { EnquiryForm } from '@/components/EnquiryForm'
import { JsonLd } from '@/components/JsonLd'
import { MainFilm, mainFilmData, PageHead } from '@/components/PageHead'
import { Places } from '@/components/Places'
import { boutiques, cms, frame, navigation, settings, siteInfo } from '@/lib/cms'
import { atTheBoutiques } from '@/lib/contact'
import { verifyTime } from '@/lib/enquiry'
import { pageMeta } from '@/lib/meta'
import { breadcrumbList } from '@/lib/structuredData'

// The form carries a fresh signed time stamp, so this page is made on request.
export const dynamic = 'force-dynamic'

const standardTitle = async () => (await navigation()).primaryActionLabel || 'Request a consultation'

export async function generateMetadata(): Promise<Metadata> {
  const [own, title, s, shops] = await Promise.all([frame('contact'), standardTitle(), settings(), boutiques()])
  return pageMeta('/contact', { title: own?.title || title, description: own?.introduction || `Ask ${s.name} for a consultation${shops.length ? ` ${atTheBoutiques(shops)}` : ''}.` }, own?.seo)
}

/** The piece somebody asks about, when the link they followed names one that is on the site. */
async function pieceOf(id?: string) {
  if (!id || !/^\d{1,9}$/.test(id)) return null
  return (await (await cms()).find({ collection: 'pieces', where: { and: [{ id: { equals: Number(id) } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 0, select: { name: true } })).docs[0] ?? null
}

/** Thanks are given only for a request that has just arrived here: the address carries a time signed by this site. */
const justSent = (stamp?: string) => { const at = verifyTime(process.env.PAYLOAD_SECRET || 'dev', stamp); return at !== null && Date.now() - at < 3600_000 }

/**
 * Contact: the request form, then both boutiques with every way to reach them. The words and sections written in Pages
 * under the address "contact" come with it; an enquiry form among those sections is the place where the form stands.
 */
export default async function Contact({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string; piece?: string }> }) {
  const [q, title, site, own, shops] = await Promise.all([searchParams, standardTitle(), siteInfo(), frame('contact'), boutiques()])
  const piece = await pieceOf(q.piece)
  const sections = visible(own?.layout), place = sections.find((b) => b.blockType === 'enquiryForm')
  const form = <EnquiryForm page="/contact" context={piece ? `Enquiry: ${piece.name}` : place?.context || 'Consultation request'} piece={piece} sent={justSent(q.sent)} errors={q.error ? q.error.split(',').slice(0, 6) : []} />
  return (
    <div data-kind="page">
      <PageHead kicker={own?.kicker} title={own?.title || title} text={own?.introduction} />
      <MainFilm page={own} />
      {place ? null : <section className="wrap" style={{ paddingTop: 0 }}>{form}</section>}
      <Blocks blocks={own?.layout} form={form} />
      {shops.length && !sections.some((b) => b.blockType === 'boutiqueCard' || b.blockType === 'map') ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">The boutiques</h2><Places shops={shops} /></section> : null}
      <JsonLd data={[mainFilmData(site, own), breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: own?.title || 'Contact', path: '/contact' }])]} />
    </div>
  )
}
