import type { Metadata } from 'next'
import { headers } from 'next/headers'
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

/**
 * The piece somebody asks about, when it is on the site. The link names it by its number. The button in the bar is the same
 * on every page and says only "here": then it is the piece whose page the visitor comes from.
 */
async function pieceOf(link?: string) {
  const here = link === 'here' ? (await headers()).get('referer')?.match(/^[^?#]+\/shop\/([a-z0-9-]+)(?:[?#]|$)/)?.[1] : undefined
  if (!here && !/^\d{1,9}$/.test(link ?? '')) return null
  return (await (await cms()).find({ collection: 'pieces', where: { and: [here ? { slug: { equals: here } } : { id: { equals: Number(link) } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 0, select: { name: true } })).docs[0] ?? null
}

/** Thanks are given only for a request that has just arrived here: the address carries a time signed by this site. */
const justSent = (stamp?: string) => { const at = verifyTime(process.env.PAYLOAD_SECRET || 'dev', stamp); return at !== null && Date.now() - at < 3600_000 }

/** A word from the address. Anybody can write one, also twice, and then it arrives as a list. */
const word = (v?: string | string[]) => String(v ?? '')

/**
 * Contact: the request form, then both boutiques with every way to reach them. The words and sections written in Pages
 * under the address "contact" come with it; an enquiry form among those sections is the place where the form stands.
 */
export default async function Contact({ searchParams }: { searchParams: Promise<Partial<Record<'sent' | 'error' | 'piece' | 'boutique', string | string[]>>> }) {
  const [q, title, site, own, shops] = await Promise.all([searchParams, standardTitle(), siteInfo(), frame('contact'), boutiques()])
  const piece = await pieceOf(word(q.piece)), shop = shops.find((b) => b.slug === q.boutique)
  const sections = visible(own?.layout), place = sections.find((b) => b.blockType === 'enquiryForm')
  const form = <EnquiryForm page="/contact" context={piece ? `Enquiry: ${piece.name}` : shop ? `Consultation at ${shop.name}` : place?.context || 'Consultation request'} piece={piece} boutique={shop?.slug} sent={justSent(word(q.sent))} errors={word(q.error).split(',')} />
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
