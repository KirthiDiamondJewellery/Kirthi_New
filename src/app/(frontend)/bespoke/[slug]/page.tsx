import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Blocks, CommissionCard, commissionPicture, Compare } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Caption, isFilm, Media, shapeOf } from '@/components/Media'
import { Photographs } from '@/components/Photographs'
import { bySlug, publishedCommissions, siteInfo, wayBack } from '@/lib/cms'
import { filmsIn } from '@/lib/films'
import { pageMeta } from '@/lib/meta'
import { commissionGist, nextAfter } from '@/lib/stories'
import { article, breadcrumbList, videoObject } from '@/lib/structuredData'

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
  // The slider takes the proportions of the finished piece. The sketch is cut to match; if that loses more than a sliver, it is shown whole below as well.
  const picture = (items: typeof sketches) => items.find((i) => !isFilm(asMedia(i.item)))
  const ratio = (item: unknown) => { const s = shapeOf(item); return s?.width && s.height ? s.width / s.height : 1 }
  const sketch = picture(sketches), piece = picture(finished)
  const frame = Math.min(1.5, Math.max(0.66, ratio(piece?.item)))
  const slider = sketch && piece ? { sketch, piece } : null
  const drawings = slider ? sketches.filter((s) => s !== sketch || Math.abs(ratio(s.item) / frame - 1) > 0.1) : sketches
  // Whichever part has the first picture on the page has it fetched before anything else.
  const lead = sketches.length ? sketches : making.some((m) => asMedia(m.media)) ? making : cad.length ? cad : finished
  const next = nextAfter(commissions, commission.id)
  return (
    <article data-kind="commission">
      <nav className="wrap crumbs" aria-label="Breadcrumb"><Link className="back mono" href={back.path}><span aria-hidden="true">&larr;</span> {back.name}</Link></nav>
      <section className="wrap" style={{ paddingTop: 12 }}><h1>{commission.title}</h1></section>
      {filled(commission.brief) ? <section className="wrap"><h2 className="sec">The brief</h2><div className="richtext lede"><RichText data={commission.brief as any} /></div></section> : null}
      {sketches.length ? (
        <section className="wrap photos">
          <h2 className="sec">{slider ? 'From sketch to piece' : 'Sketches'}</h2>
          {slider ? (
            <figure className="fig alone" style={{ ['--across' as string]: frame.toFixed(3) }}>
              <Compare before={slider.sketch.item} after={slider.piece.item} ratio={frame.toFixed(3)} label="Slide between the sketch and the finished piece" priority />
              {drawings.includes(slider.sketch) ? null : <Caption media={slider.sketch.item} caption={slider.sketch.caption} credit={slider.sketch.credit} />}
            </figure>
          ) : null}
          <Photographs items={drawings} priority={!slider} />
        </section>
      ) : null}
      {filled(commission.stoneSelection) ? <section className="wrap"><h2 className="sec">The choice of stone</h2><div className="richtext"><RichText data={commission.stoneSelection as any} /></div></section> : null}
      {making.length ? (
        <section className="wrap">
          <h2 className="sec">The making</h2>
          <ol className="rows">
            {making.map((m, i) => <li key={m.id ?? i}><span className="n">{i + 1}</span><div><h3>{m.title}</h3>{m.text ? <p>{m.text}</p> : null}{asMedia(m.media) ? <div style={{ marginTop: 12 }}><Media media={m.media} zoom plain sizes="(min-width: 900px) 22vw, 100vw" priority={lead === making && m === making.find((x) => asMedia(x.media))} /></div> : null}</div></li>)}
          </ol>
        </section>
      ) : null}
      {cad.length ? <section className="wrap photos"><h2 className="sec">CAD renders from the workshop</h2><Photographs items={cad} priority={lead === cad} /></section> : null}
      {finished.length ? <section className="wrap photos"><h2 className="sec">The finished piece</h2><Photographs items={finished} priority={lead === finished} /></section> : null}
      {commission.timeTaken ? <section className="wrap"><h2 className="sec">How long it took</h2><p className="lede">{commission.timeTaken}</p></section> : null}
      {commission.clientQuote ? <section className="wrap"><blockquote><p className="quote">{commission.clientQuote}</p></blockquote></section> : null}
      <Blocks blocks={commission.layout} />
      {next ? <section className="wrap"><h2 className="sec">Next commission</h2><div className="stories"><CommissionCard commission={next} /></div></section> : null}
      <section className="wrap"><div className="empty cta"><h2>Start with a conversation.</h2><p className="sub">Bring a sketch, a photograph, an old piece, or only an idea.</p><p className="actions"><a className="btn primary" href="/contact" data-open="enquire" data-context="Custom jewellery">Request a consultation</a></p></div></section>
      <JsonLd data={[
        article(site, { title: commission.title, path, description: commissionGist(commission, site.name), image: commissionPicture(commission)?.url ?? undefined, modified: commission.updatedAt }),
        ...filmsIn([sketches, making, cad, finished, commission.layout], commission).map((f) => videoObject(site, f)),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, ...(back.path === '/' ? [] : [back]), { name: commission.title, path }]),
      ]} />
    </article>
  )
}
