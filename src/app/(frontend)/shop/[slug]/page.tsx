import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Blocks, Compare, GalleryMeta, PieceTile } from '@/components/Blocks'
import { Certificate, hasCertificate } from '@/components/Certificate'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, drawn, Media, piecePicture, stillOf } from '@/components/Media'
import { hasText, Rich } from '@/components/Rich'
import { Reach } from '@/components/shop/AskUs'
import { Turntable } from '@/components/Turntable'
import { PriceParts } from '@/components/shop/PriceParts'
import { NO_ENTRY } from '@/lib/ahead'
import { boutiques, bySlug, facts, goldRate, lockedPieces, seller, settings, shop, shopTitle, siteInfo } from '@/lib/cms'
import { askAbout, atTheBoutiques, chats } from '@/lib/contact'
import { dayInWords, indiaDate } from '@/lib/india'
import { purityInWords } from '@/lib/pricing'
import { pageMeta } from '@/lib/meta'
import { ORIGIN, pieceCopyOf, quoteOf } from '@/lib/orders/quote'
import { either, termsFor, text } from '@/lib/orders/texts'
import { sized } from '@/lib/pictures'
import { sidesProblem } from '@/lib/turning'
import { moment, money } from '@/lib/orders/words'
import { entries } from '@/lib/shown'
import { breadcrumbList, product } from '@/lib/structuredData'
import { absoluteUrl, langOf, sentences, tie } from '@/lib/text'

// Built on first visit, then kept and refreshed when its content changes. Never worked out afresh for every visitor.
export const generateStaticParams = async () => [{ slug: NO_ENTRY }]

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
 * and the page closes up around whatever is left out.
 */
export default async function PiecePage({ params }: Props) {
  const { slug } = await params
  const [piece, site, rate, f, s, shops, title, house, open] = await Promise.all([bySlug('pieces', slug), siteInfo(), goldRate(), facts(), settings(), boutiques(), shopTitle(), seller(), shop()])
  if (!piece) notFound()
  const path = `/shop/${slug}`
  // Whether it can be bought, and for how much, is decided in one place, here as on the form. `free` is what would still stand in the way if nobody had it.
  const lock = (await lockedPieces(open.mode)).get(piece.id) ?? null, asked = { piece, rate, facts: f, shop: open, hold: false, now: house.now }
  const { price, why, until, ways, needsPan } = quoteOf({ ...asked, lock }), free = quoteOf({ ...asked, lock: null }).why
  const sold = why === 'sold', made = piece.availability === 'made-to-order', copy = pieceCopyOf(piece, open), sells = !sold && (free === null || free === 'rate-held')
  const certificate = { lab: piece.certificateLab, number: piece.certificateNumber, file: piece.certificateFile }
  const images = (piece.images ?? []).filter((i) => asMedia(i.image))
  const sketch = images.find((i) => i.role === 'sketch')
  const hero = images.find((i) => i.role === 'hero') ?? images.find((i) => i.role !== 'sketch')
  const film = asMedia(piece.film)
  // All round the piece. One photograph that may no longer be shown is left out. When too few are left, there is no such view.
  const round = (piece.spin ?? []).map((i) => asMedia(i.item)).filter((m) => m !== null), sides = round.length && !sidesProblem(round) ? round : null
  const stones = piece.stones ?? []
  const collection = typeof piece.collection === 'object' ? piece.collection : null
  const related = entries(piece.relatedPieces).filter((p) => p.id !== piece.id), stories = entries(piece.bridalStories)
  // The purity is chosen beforehand in the admin. Only beside a weight of gold has somebody meant it.
  const purity = (piece.goldWeight ?? 0) > 0 ? purityInWords(piece.goldPurity) : null
  const later = made && Boolean(purity) && copy.hallmark === 'before-delivery'
  const hallmark = piece.huid ? 'Hallmarked, with HUID' : piece.hallmarkExempt ? EXEMPT[piece.hallmarkExempt] : later ? 'Will be hallmarked before delivery' : null
  const weight = [piece.grossWeight ? `${piece.grossWeight} g gross` : null, piece.netWeight ? `${piece.netWeight} g net` : null].filter(Boolean).join(', ')
  const availability = made ? 'Made to order' : sold ? 'Sold' : why === 'held' ? 'Held' : 'Available'
  // That a piece is sold stands beside its reference, also where nothing else is known of it and "The details" are missing.
  const about = [piece.category, piece.reference ? `ref. ${piece.reference}` : null, sold ? 'sold' : null].filter(Boolean).join(', ')
  // The page is kept for some minutes, so a time on it always has its day.
  const says = why === 'held' ? (!until ? 'This piece is held at the moment. Please ask us.' : lock?.state === 'held' ? `This piece is held for a client until ${moment(until)}.` : `This piece is held for a buyer until ${moment(until)}. It may become free again then. If you are that buyer, the link to your order is in your e-mail.`)
    : why === 'rate-held' ? `The gold rate has moved${rate.heldDate?.slice(0, 10) === indiaDate(house.now) ? ' today' : ''}. We confirm the new price before anyone buys.`
    : why === 'above-limit' ? `At this price we take payment at a boutique${open.s.bankDetails?.trim() ? ' or by bank transfer' : ''}. ${text('hold', house, null)}` : null
  const within = `within ${copy.days} days of payment`, places = either([...new Set(shops.map((b) => b.locality))])
  /** What applies when somebody buys it, in the order in which it matters to him. */
  const applies = why !== null ? [] : [
    `${made ? 'Made to order. ' : ''}${ways.includes('courier') ? `Delivered ${within}, by insured courier and against signature, or collected at a boutique.` : `Ready to collect${places ? ` at ${places}` : ''} ${within}.`}${later ? ' It will be hallmarked before delivery.' : ''}`,
    piece.isRing && !made ? `${[/size/i.test(piece.sizes ?? '') ? piece.sizes : `Size ${piece.sizes}`, `inner diameter ${piece.ringInside} mm`].join(', ')}. It comes in this size. If it does not fit, you can return it within 7 days. Ask us before you order whether its size can be changed.` : null,
    needsPan ? text('pan', house, null) : null,
  ].filter((x) => x !== null)
  const cells: [string, string | null | undefined, boolean?][] = [
    ['Metal', [piece.metal, purity].filter(Boolean).join(', ')], ['Hallmark', hallmark], ['Weight', weight],
    ['Size', sentences(piece.dimensions, piece.sizes, piece.isRing && piece.ringInside ? `Inner diameter ${piece.ringInside} mm` : null)],
    ['Availability', availability], ['Lead time', sells ? null : piece.leadTime], ['Made to order', piece.customisable, true], ['Care', piece.care, true],
  ]
  const bench = cells.filter(([, v]) => v)
  // What a chat about this piece begins with, here and in the enquiry sheet.
  const ask = askAbout(piece.name, site.url + path)
  const absolute = images.flatMap((i) => stillOf(i.image)?.url ?? []).map((url) => absoluteUrl(site.url, url))

  return (
    <article data-kind="piece" data-piece-name={piece.name} data-piece-id={piece.id} data-ask={ask}>
      <nav className="wrap crumbs" aria-label="Breadcrumb"><Link className="back mono" href="/shop"><span aria-hidden="true">&larr;</span> {title}</Link>{collection ? <Link className="back mono" href={`/shop/collections/${collection.slug}`}>{collection.name}</Link> : null}</nav>
      <div className={images.length || sides || film ? 'piece-top' : undefined}>
        {images.length || sides || film ? (
          <div className="gallery wrap">
            <div className="gallery-track">
              {images.map((i, n) => <Media key={i.id ?? n} media={i.image} zoom priority={n === 0} ratio="4 / 5" sizes={drawn('page', { share: 0.5 })} />)}
              {sides ? <Turntable frames={sides.map((m) => sized(m.url!, 828))} name={piece.name}><Media media={{ ...sides[0], filmLink: null }} plain sizes={drawn('page', { share: 0.5 })} /></Turntable> : null}
              {film ? <Media media={film} ratio="4 / 5" /> : null}
            </div>
            <GalleryMeta count={images.length + (sides ? 1 : 0) + (film ? 1 : 0)} />
          </div>
        ) : null}
        <section className="wrap piece-info" style={{ paddingTop: 26 }}>
          <h1 lang={langOf(piece.name)}>{tie(piece.name, 'title')}</h1>
          {about ? <p className="meta">{about.replace(/^./, (c) => c.toUpperCase())}</p> : null}
          {piece.shortDescription ? <p className="lede" style={{ marginTop: 12 }}>{tie(piece.shortDescription)}</p> : null}
          {price && !sold ? (
            <div className="pricing" style={{ marginTop: 18 }}>
              {/* A space stands between them, for whoever copies the price or has it read out. With the margin it is as wide as 10 px. */}
              <p className="price">{money(price.total)} <span className="note" style={{ marginLeft: 3.4, fontWeight: 400, letterSpacing: 0 }}>including GST{piece.priceNote ? `, ${piece.priceNote}` : ''}</span></p>
              <PriceParts price={price} ways={sells ? ways : []} />
              {price.gold ? <p className="note">Price for {dayInWords(price.gold.rateDate)}, at that day&rsquo;s gold rate. It changes as the rate changes.</p> : null}
            </div>
          ) : !sold && (piece.goldWeight ?? 0) > 0 ? <p className="price" style={{ marginTop: 18 }}>Price on request</p> : null}
          {says ? <p className="says">{tie(says)}</p> : null}
          {applies.map((x) => <p key={x} className="applies">{tie(x)}</p>)}
          {why === null ? (
            <div className="buy" id="buy">
              <p className="actions"><Link className="btn primary" href={`/buy/${slug}`} rel="nofollow" prefetch={false}>Buy this piece</Link></p>
              <p className="note">{tie(text('ways', house, null, { paise: `${price!.total}` }))} {text('seller', house, null)}</p>
              <Reach />
            </div>
          ) : null}
          <p className="actions" style={{ marginTop: 18 }}>
            <a className={why === null ? 'btn' : 'btn primary'} href={`/contact?piece=${piece.id}`} rel="nofollow" data-open="enquire" data-context="piece">{sold ? 'Ask for one like it' : 'Enquire about this piece'}</a>{' '}
            {chats(shops, s.whatsapp, ask).flatMap((c) => [<a key={c.key} className="btn" href={c.href}>{c.label}</a>, ' '])}
          </p>
          {why === null ? <p className="applies">Would you like time to think? {text('hold', house, null)}</p> : null}
          <Rich data={piece.description} style={{ marginTop: 22 }} />
        </section>
      </div>

      {why === null ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">The terms</h2><p className="terms">{tie(termsFor(piece, ways, f))}</p></section> : null}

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

      {hasCertificate(certificate) ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">Certificate</h2>
          <Certificate {...certificate} />
          {why === null || f.certification ? <p className="sub" style={{ fontSize: 15, marginTop: 4 }}>{why === null ? `The grading report belongs to this piece and comes with it.${piece.certificateFile ? '' : ' Ask us if you would like to see it before you buy.'}` : tie(f.certification)}</p> : null}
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
          // A page, its form and its data say the same. For a piece that is made to order Google's list has no word that is true.
          price: price && !sold && why !== 'rate-held' ? price.total / 100 : null, currency: 'INR', availability: why === null ? (made ? null : 'InStock') : why === 'held' ? 'OutOfStock' : 'InStoreOnly' }),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: title, path: '/shop' }, ...(collection ? [{ name: collection.name, path: `/shop/collections/${collection.slug}` }] : []), { name: piece.name, path }]),
      ]} />
    </article>
  )
}
