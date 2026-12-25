import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Blocks, CommissionCard, commissionPicture, Compare } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Caption, isFilm, Media, shapeOf } from '@/components/Media'
import { Photographs, Row } from '@/components/Photographs'
import { bySlug, publishedCommissions, siteInfo, wayBack } from '@/lib/cms'
import { filmsIn } from '@/lib/films'
import { pageMeta } from '@/lib/meta'
import { isWide, ratioOf } from '@/lib/photoLayout'
import { commissionGist, nextAfter } from '@/lib/stories'
import { article, breadcrumbList, videoObject } from '@/lib/structuredData'
import { langOf } from '@/lib/text'

// Built on first visit, then kept and refreshed when its content changes.
export const generateStaticParams = async () => []
type Props = { params: Promise<{ slug: string }> }
/* eslint-disable @typescript-eslint/no-explicit-any */
const filled = (v: any) => Boolean(v?.root?.children?.some((c: any) => c.children?.length))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const [commission, site] = await Promise.all([bySlug('case-studies', slug), siteInfo()])
  if (!commission) return {}
  const picture = commissionPicture(commission)
  return pageMeta(`/bespoke/${slug}`, { title: commission.title, description: commissionGist(commission, site.name), image: picture ? { url: picture.url!, alt: picture.alt ?? commission.title } : undefined, type: 'article', modified: commission.updatedAt }, commission.seo)
}

/**
 * A custom commission, from the client's brief to the finished piece. Only its title is certain to exist: every
 * other part appears when the house has filled it in, and the page closes up around whatever is left out.
 */
export default async function CommissionPage({ params }: Props) {
  const { slug } = await params
  const [commission, site, back, commissions] = await Promise.all([bySlug('case-studies', slug), siteInfo(), wayBack('bespoke'), publishedCommissions()])
  if (!commission) notFound()
  const path = `/bespoke/${slug}`
  const shown = (items: typeof commission.sketches) => (items ?? []).filter((i) => asMedia(i.item)?.url)
  const sketches = shown(commission.sketches), cad = shown(commission.cad), finished = shown(commission.finished)
  const making = commission.making ?? []
  // The first sketch and the first photograph of the finished piece: one over the other on a slider when they have the same shape, otherwise side by side.
  const picture = (items: typeof sketches) => items.find((i) => !isFilm(asMedia(i.item)))
  const sketch = picture(sketches), piece = picture(finished)
  const both = sketch && piece ? { sketch, piece } : null
  const frame = ratioOf(shapeOf(piece?.item))
  const slider = Math.abs(ratioOf(shapeOf(sketch?.item)) / frame - 1) <= 0.1
  // The only photograph of the piece is not shown a second time when it already stands whole beside the sketch.
  const end = both && !slider && finished.length === 1 ? [] : finished
  // Whichever part has the first picture on the page has it fetched before anything else.
  const lead = [sketches, cad, making.filter((m) => asMedia(m.media)?.url), finished].find((part) => part.length)
  const next = nextAfter(commissions, commission.id)
  return (
    <article data-kind="commission">
      <nav className="wrap crumbs" aria-label="Breadcrumb"><Link className="back mono" href={back.path}><span aria-hidden="true">&larr;</span> {back.name}</Link></nav>
      <section className="wrap" style={{ paddingTop: 12 }}><h1 lang={langOf(commission.title)}>{commission.title}</h1></section>
      {filled(commission.brief) ? <section className="wrap"><h2 className="sec">The brief</h2><div className="richtext lede"><RichText data={commission.brief as any} /></div></section> : null}
      {sketches.length ? (
        <section className="wrap photos">
          <h2 className="sec">{both ? 'From sketch to piece' : 'Sketches'}</h2>
          {both && slider ? (
            <figure className="fig alone" style={{ ['--across' as string]: frame.toFixed(3) }}>
              <Compare before={both.sketch.item} after={both.piece.item} ratio={frame.toFixed(3)} label="Slide between the sketch and the finished piece" priority />
              <Caption media={both.sketch.item} caption={both.sketch.caption} credit={both.sketch.credit} />
            </figure>
          ) : null}
          {both && !slider ? <Row items={[both.sketch, both.piece]} wide={[both.sketch, both.piece].some((i) => isWide(shapeOf(i.item)))} priority /> : null}
          <Photographs items={both ? sketches.filter((s) => s !== both.sketch) : sketches} priority={!both} />
        </section>
      ) : null}
      {filled(commission.stoneSelection) ? <section className="wrap"><h2 className="sec">The choice of stone</h2><div className="richtext"><RichText data={commission.stoneSelection as any} /></div></section> : null}
      {cad.length ? <section className="wrap photos"><h2 className="sec">The computer model</h2><Photographs items={cad} priority={lead === cad} /></section> : null}
      {making.length ? (
        <section className="wrap">
          <h2 className="sec">The making</h2>
          <ol className="rows making">
            {making.map((m, i) => (
              <li key={m.id ?? i}>
                <span className="n">{i + 1}</span>
                <div><h3>{m.title}</h3>{m.text ? <p>{m.text}</p> : null}</div>
                {asMedia(m.media) ? <Media media={m.media} zoom plain sizes="(min-width: 900px) 32vw, 100vw" priority={m === lead?.[0]} /> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {end.length ? <section className="wrap photos"><h2 className="sec">The finished piece</h2><Photographs items={end} priority={lead === finished} /></section> : null}
      {commission.timeTaken ? <section className="wrap"><h2 className="sec">How long it took</h2><p className="lede">{commission.timeTaken}</p></section> : null}
      {commission.clientQuote ? <section className="wrap"><blockquote lang={langOf(commission.clientQuote)}><p className="quote">{commission.clientQuote}</p></blockquote></section> : null}
      <Blocks blocks={commission.layout} here={path} priority={!lead} />
      {next ? <section className="wrap"><h2 className="sec">Next commission</h2><div className="next"><CommissionCard commission={next} /></div></section> : null}
      <section className="wrap"><div className="empty cta"><h2>Start with a conversation.</h2><p className="sub">Bring a sketch, a photograph, an old piece, or only an idea.</p><p className="actions"><a className="btn primary" href="/contact" data-open="enquire" data-context="Custom jewellery">Request a consultation</a></p></div></section>
      <JsonLd data={[
        article(site, { title: commission.title, path, description: commissionGist(commission, site.name), image: commissionPicture(commission)?.url ?? undefined, modified: commission.updatedAt }),
        ...filmsIn([sketches, cad, making, finished, commission.layout], commission).map((f) => videoObject(site, f)),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, ...(back.path === '/' ? [] : [back]), { name: commission.title, path }]),
      ]} />
    </article>
  )
}
