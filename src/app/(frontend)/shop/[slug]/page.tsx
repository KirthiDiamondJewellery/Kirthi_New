import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Blocks, Compare, GalleryMeta, PieceTile } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Media, piecePicture, stillOf } from '@/components/Media'
import { hasText, Rich } from '@/components/Rich'
import { boutiques, bySlug, facts, goldRate, isSold, settings, shopTitle, siteInfo } from '@/lib/cms'
import { askAbout, atTheBoutiques, chats } from '@/lib/contact'
import { dayInWords } from '@/lib/india'
import { ratesToday } from '@/lib/goldRate'
import { inr, priceOf, purityInWords } from '@/lib/pricing'
import { pageMeta } from '@/lib/meta'
import { ORIGIN } from '@/lib/orders/quote'
import { entries } from '@/lib/shown'
import { breadcrumbList, product } from '@/lib/structuredData'
import { absoluteUrl, sentences, tie } from '@/lib/text'

// Built on first visit, then kept and refreshed when its content changes. Never worked out afresh for every visitor.
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string }> }

/** The number of the hallmark itself is not told here: on a public page anybody could copy it. */
const EXEMPT = { 'under-2-grams': 'Exempt: under 2 grams', 'kundan-polki-jadau': 'Exempt: Kundan, Polki or Jadau work' }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const piece = await bySlug('pieces', slug)
  if (!piece) return {}
  const [s, shops] = await Promise.all([settings(), boutiques()])
  const first = piecePicture(piece)
  return pageMeta(`/shop/${slug}`, { title: piece.name, description: piece.shortDescription || `${piece.name}${piece.category ? `, ${piece.category.toLowerCase()}` : ''}, from ${s.name}.${shops.length ? ` Enquire ${atTheBoutiques(shops)}.` : ''}`, image: first ? { url: first.url!, alt: first.alt ?? piece.name } : undefined, type: 'product' }, piece.seo)
}

/**
 * A piece. Only its name is certain to exist: every other part appears when the house has filled it in,
 * and the page closes up around whatever is left out. Not shown yet: the file of the certificate and the 360-degree frames.
 */
export default async function PiecePage({ params }: Props) {
  const { slug } = await params
  const [piece, site, rate, f, s, shops, shop] = await Promise.all([bySlug('pieces', slug), siteInfo(), goldRate(), facts(), settings(), boutiques(), shopTitle()])
  if (!piece) notFound()
  const path = `/shop/${slug}`, sold = await isSold(piece)
  const images = (piece.images ?? []).filter((i) => asMedia(i.image))
  const sketch = images.find((i) => i.role === 'sketch')
  const hero = images.find((i) => i.role === 'hero') ?? images.find((i) => i.role !== 'sketch')
  const film = asMedia(piece.film)
  const stones = piece.stones ?? []
  const collection = typeof piece.collection === 'object' ? piece.collection : null
  const related = entries(piece.relatedPieces).filter((p) => p.id !== piece.id), stories = entries(piece.bridalStories)
  // The purity is chosen beforehand in the admin. Only beside a weight of gold has somebody meant it.
  const purity = (piece.goldWeight ?? 0) > 0 ? purityInWords(piece.goldPurity) : null
  const hallmark = piece.huid ? 'Hallmarked, with HUID' : piece.hallmarkExempt ? EXEMPT[piece.hallmarkExempt] : null
  const weight = [piece.grossWeight ? `${piece.grossWeight} g gross` : null, piece.netWeight ? `${piece.netWeight} g net` : null].filter(Boolean).join(', ')
  const availability = piece.availability === 'made-to-order' ? 'Made to order' : sold ? 'Sold' : 'Available'
  // That a piece is sold stands beside its reference, also where nothing else is known of it and "The details" are missing.
  const about = [piece.category, piece.reference ? `ref. ${piece.reference}` : null, sold ? 'sold' : null].filter(Boolean).join(', ')
  // The price: a fixed one if the house set it, otherwise worked out from the gold rate and what the piece holds.
  // A rate that has not been renewed for days makes no price: the piece then says that its price is given on request.
  const worked = priceOf(piece, ratesToday(rate), f.gstPercent ?? 3)
  const fixed = piece.price != null && piece.price > 0 ? piece.price : null
  const total = fixed ?? worked?.total ?? null
  const showPrice = total !== null && !sold
  const onRequest = !showPrice && !sold && (piece.goldWeight ?? 0) > 0
  // Nothing can be paid for on the site yet, so the page speaks only of asking, and its data says that a piece is sold in the boutiques.
  const priced = showPrice && piece.sellingMode !== 'enquire'
  const rateDay = rate.rateDate ? dayInWords(rate.rateDate) : null
  const cells: [string, string | null | undefined, boolean?][] = [
    ['Metal', [piece.metal, purity].filter(Boolean).join(', ')], ['Hallmark', hallmark], ['Weight', weight],
    ['Size', sentences(piece.dimensions, piece.sizes, piece.isRing && piece.ringInside ? `Inner diameter ${piece.ringInside} mm` : null)],
    ['Availability', availability], ['Lead time', piece.leadTime], ['Made to order', piece.customisable, true], ['Care', piece.care, true],
  ]
  const bench = cells.filter(([, v]) => v)
  // What a chat about this piece begins with, here and in the enquiry sheet.
  const ask = askAbout(piece.name, site.url + path)
  const absolute = images.flatMap((i) => stillOf(i.image)?.url ?? []).map((url) => absoluteUrl(site.url, url))

  return (
    <article data-kind="piece" data-piece-name={piece.name} data-piece-id={piece.id} data-ask={ask}>
      <nav className="wrap crumbs" aria-label="Breadcrumb"><Link className="back mono" href="/shop"><span aria-hidden="true">&larr;</span> {shop}</Link>{collection ? <Link className="back mono" href={`/shop/collections/${collection.slug}`}>{collection.name}</Link> : null}</nav>
      <div className={images.length || film ? 'piece-top' : undefined}>
        {images.length || film ? (
          <div className="gallery wrap">
            <div className="gallery-track">
              {images.map((i, n) => <Media key={i.id ?? n} media={i.image} zoom priority={n === 0} ratio="4 / 5" sizes="(min-width: 900px) 50vw, 100vw" />)}
              {film ? <Media media={film} ratio="4 / 5" /> : null}
            </div>
            <GalleryMeta count={images.length + (film ? 1 : 0)} />
          </div>
        ) : null}
        <section className="wrap piece-info" style={{ paddingTop: 26 }}>
          <h1>{tie(piece.name, 'title')}</h1>
          {about ? <p className="meta">{about.replace(/^./, (c) => c.toUpperCase())}</p> : null}
          {piece.shortDescription ? <p className="lede" style={{ marginTop: 12 }}>{tie(piece.shortDescription)}</p> : null}
          {showPrice ? (
            <div className="pricing" style={{ marginTop: 18 }}>
              {/* A space stands between them, for whoever copies the price or has it read out. With the margin it is as wide as 10 px. */}
              <p className="price">{inr(total!)} <span className="note" style={{ marginLeft: 3.4, fontWeight: 400, letterSpacing: 0 }}>including GST{piece.priceNote ? `, ${piece.priceNote}` : ''}</span></p>
              {!fixed && worked ? (
                <table className="breakdown">
                  <caption className="vh">How this price is made up</caption>
                  <tbody>
                    {worked.lines.map((l) => <tr key={l.label}><th scope="row">{l.label}</th><td>{inr(l.amount)}</td></tr>)}
                    <tr className="sum"><th scope="row">Total</th><td>{inr(worked.total)}</td></tr>
                  </tbody>
                </table>
              ) : null}
              {!fixed && rateDay ? <p className="note">Price for {rateDay}, at that day&rsquo;s gold rate. It changes as the rate changes.</p> : null}
              {(total ?? 0) > (f.idThreshold ?? 200000) ? <p className="note">For a purchase of this value, your PAN or another ID is taken at the time of purchase.</p> : null}
            </div>
          ) : onRequest ? <p className="price" style={{ marginTop: 18 }}>Price on request</p> : null}
          <p className="actions" style={{ marginTop: 18 }}>
            <a className="btn primary" href={`/contact?piece=${piece.id}`} rel="nofollow" data-open="enquire" data-context="piece">{sold ? 'Ask for one like it' : 'Enquire about this piece'}</a>{' '}
            {chats(shops, s.whatsapp, ask).flatMap((c) => [<a key={c.key} className="btn" href={c.href}>{c.label}</a>, ' '])}
          </p>
          <Rich data={piece.description} style={{ marginTop: 22 }} />
        </section>
      </div>

      {bench.length > 1 || stones.length ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">The details</h2>
          <dl className="bench">{bench.map(([k, v, wide]) => <div key={k} className={wide ? 'wide' : undefined}><dt className="mono">{k}</dt><dd>{tie(v)}</dd></div>)}</dl>
          {stones.length ? (
            <ul className="stones" style={{ marginTop: 18 }}>
              {stones.map((s, i) => {
                const known = [s.origin && ORIGIN[s.origin], s.treatment, s.colour && `Colour ${s.colour}`, s.clarity && `Clarity ${s.clarity}`, s.cut && `Cut ${s.cut}`, s.setting && `${s.setting} setting`].filter(Boolean).join(', ')
                return <li key={s.id ?? i}>
                  <h3>{tie([s.count && s.count > 1 ? `${s.count} ×` : null, s.shape, s.type].filter(Boolean).join(' '))}</h3>
                  {s.carat ? <span className="mono">{tie(`${s.carat} ct`)}</span> : <span />}
                  {known ? <p>{known}</p> : null}
                </li>
              })}
            </ul>
          ) : null}
        </section>
      ) : null}

      {piece.certificateLab || piece.certificateNumber ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">Certificate</h2>
          <h3>{[piece.certificateLab ? `${piece.certificateLab} report` : 'Report', piece.certificateNumber].filter(Boolean).join(' ')}</h3>
          {f.certification ? <p className="sub" style={{ fontSize: 15, marginTop: 4 }}>{tie(f.certification)}</p> : null}
        </section>
      ) : null}

      {sketch && hero ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">From sketch to piece</h2>
          <Compare before={sketch.image} after={hero.image} names={['Sketch', 'Finished piece']} />
        </section>
      ) : null}

      {hasText(piece.designStory) ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">The design</h2><Rich data={piece.designStory} /></section> : null}

      <Blocks blocks={piece.layout} here={path} />

      {stories.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Worn by</h2><div className="rows" style={{ marginTop: 12 }}>{stories.map((s) => <Link key={s.id} href={`/brides/${s.slug}`}><h3>{s.title}</h3></Link>)}</div></section> : null}
      {related.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Related pieces</h2><div className="tiles">{related.map((p) => <PieceTile key={p.id} piece={p} />)}</div></section> : null}

      <JsonLd data={[
        product(site, { name: piece.name, path, description: piece.shortDescription ?? undefined, images: absolute, sku: piece.reference ?? undefined, material: [piece.metal, purity].filter(Boolean).join(' ') || undefined,
          price: priced ? total : null, currency: 'INR', availability: 'InStoreOnly' }),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: shop, path: '/shop' }, ...(collection ? [{ name: collection.name, path: `/shop/collections/${collection.slug}` }] : []), { name: piece.name, path }]),
      ]} />
    </article>
  )
}
