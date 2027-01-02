import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Blocks } from '@/components/Blocks'
import { Invitation } from '@/components/Invitation'
import { JsonLd } from '@/components/JsonLd'
import { alone, asMedia, drawn, Figure, isFilm, Media, stillOf } from '@/components/Media'
import { MapHere } from '@/components/MapHere'
import { MainFilm, mainFilmData, PageHead } from '@/components/PageHead'
import { Rich } from '@/components/Rich'
import { NO_ENTRY } from '@/lib/ahead'
import { bySlug, navigation, siteInfo } from '@/lib/cms'
import { tel, whatsapp } from '@/lib/contact'
import { longDay, specialDays, specialTimes, weekLines } from '@/lib/hours'
import { mapThere } from '@/lib/elsewhere'
import { dayInWords } from '@/lib/india'
import { pageMeta } from '@/lib/meta'
import { pageGist } from '@/lib/stories'
import { breadcrumbList, jewelryStore, person } from '@/lib/structuredData'
import { absoluteUrl, sentences, street, tie } from '@/lib/text'
import type { Boutique, Page, Policy } from '@/payload-types'

// Built on first visit, then kept and refreshed when its content changes. Never worked out afresh for every visitor.
export const generateStaticParams = async () => [{ slug: [NO_ENTRY] }]

type Props = { params: Promise<{ slug: string[] }> }

async function find(slug: string) {
  const [page, policy, boutique] = await Promise.all([bySlug('pages', slug), bySlug('policies', slug), bySlug('boutiques', slug)])
  if (page) return { kind: 'page' as const, title: page.title, description: pageGist(page), seo: page.seo, doc: page }
  if (policy) return { kind: 'policy' as const, title: policy.title, description: policy.summary, seo: policy.seo, doc: policy }
  if (boutique) return { kind: 'boutique' as const, title: boutique.name, description: `${boutique.name}: ${street(boutique.streetAddress)}, ${boutique.locality}. Phone ${boutique.phone}.`, seo: boutique.seo, doc: boutique }
  return null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug.join('/')
  const found = await find(slug)
  if (!found) return {}
  const first = found.kind === 'boutique' ? [...(found.doc.exterior ?? []), ...(found.doc.interior ?? [])].map((g) => asMedia(g.item)).find((m) => m?.url && !isFilm(m)) : null
  return pageMeta('/' + slug, { ...found, image: first ? { url: first.url!, alt: first.alt ?? found.title } : undefined }, found.seo)
}

/** A page built from blocks: Heritage, Methodology, Maison, Custom Jewellery and the rest. */
function PageView({ page, site, path }: { page: Page; site: Awaited<ReturnType<typeof siteInfo>>; path: string }) {
  return (
    <div data-kind="page">
      <PageHead kicker={page.kicker} title={page.title} text={page.introduction} />
      <MainFilm page={page} />
      <Blocks blocks={page.layout} />
      <JsonLd data={[mainFilmData(site, page), breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: page.title, path }])]} />
    </div>
  )
}

/** A policy, read on the stone ground, with the date its wording was last checked. */
function PolicyView({ policy, site, path }: { policy: Policy; site: Awaited<ReturnType<typeof siteInfo>>; path: string }) {
  return (
    <article data-ground="stone" data-kind="policy">
      <section className="page-head"><div className="wrap">
        <h1>{tie(policy.title, 'title')}</h1>
        {policy.lastReviewed ? <p className="byline mono"><span>Last reviewed <time dateTime={policy.lastReviewed}>{dayInWords(policy.lastReviewed)}</time></span></p> : null}
      </div></section>
      <section className="wrap prose" style={{ paddingTop: 0 }}>
        {policy.summary ? <p className="answer">{tie(policy.summary)}</p> : null}
        <Rich data={policy.body} />
      </section>
      <JsonLd data={breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: policy.title, path }])} />
    </article>
  )
}

/** A boutique: where it is, when it is open, how to reach it, and what it looks like. */
async function BoutiqueView({ b, site, path }: { b: Boutique; site: Awaited<ReturnType<typeof siteInfo>>; path: string }) {
  const nav = await navigation()
  const exterior = (b.exterior ?? []).filter((g) => asMedia(g.item)), interior = (b.interior ?? []).filter((g) => asMedia(g.item)), films = (b.films ?? []).filter((g) => asMedia(g.item))
  const team = (b.team ?? []).filter((t): t is Exclude<typeof t, number> => typeof t === 'object')
  const chat = whatsapp(b.whatsapp), map = Boolean(mapThere(b.mapEmbed))
  const first = [...exterior, ...interior].map((g) => asMedia(g.item)).find((m) => m?.url && !isFilm(m))
  // The page is made again every few minutes, so yesterday's holiday drops away by itself.
  const special = specialDays(b.exceptions, new Date())
  return (
    <article data-kind="boutique-page" data-boutique={b.slug}>
      <section className="page-head"><div className="wrap">
        <h1>{b.name}</h1>
        <address className="sub" style={{ margin: '12px 0 0', fontStyle: 'normal', whiteSpace: 'pre-line' }}>
          {tie(`${b.streetAddress}\n${[b.locality, b.region].filter(Boolean).join(', ')}${b.postalCode ? ` ${b.postalCode}` : ''}`)}{' '}
          {b.email ? <a href={`mailto:${b.email}`}>{b.email}</a> : null}
        </address>
        <p className="actions" style={{ margin: '18px 0' }}>
          <a className="btn primary" href={tel(b.phone)}>Call {tie(b.phone)}</a>{' '}
          {chat ? <a className="btn" href={chat}>WhatsApp</a> : null}{' '}
          {b.directionsUrl ? <a className="btn" href={b.directionsUrl}>Directions</a> : b.mapUrl && !map ? <a className="btn" href={b.mapUrl}>Open the map</a> : null}
        </p>
        {map ? <div style={{ margin: '-8px 0 18px' }}><MapHere shop={b} /></div> : null}
        {b.introduction ? <p className="sub" style={{ margin: '0 0 18px' }}>{tie(b.introduction)}</p> : null}
      </div></section>
      {first ? <section className="wrap" style={{ paddingTop: 0 }}><Media media={first} priority natural sizes={alone(first)} zoom /></section> : null}
      <section className="wrap" style={{ paddingTop: 0 }}>
        <h2 className="sec">Opening hours</h2>
        <dl className="bench" style={{ marginTop: 12 }}>
          {weekLines(b.hours).map((l) => <div key={l.days} className="wide"><dt className="mono">{l.days}</dt><dd>{tie(l.times)}</dd></div>)}
          {special.map((d, i) => <div key={d.id ?? i} className="wide"><dt className="mono">{tie(longDay(d.date))}</dt><dd>{tie(specialTimes(d))}{d.note ? `. ${tie(d.note)}` : ''}</dd></div>)}
        </dl>
      </section>
      {b.parking || b.landmarks ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">Finding us</h2>
          <div className="rows" style={{ marginTop: 12 }}>
            {b.landmarks ? <div><div><h3>Landmarks</h3><p>{tie(b.landmarks)}</p></div></div> : null}
            {b.parking ? <div><div><h3>Parking</h3><p>{tie(b.parking)}</p></div></div> : null}
          </div>
        </section>
      ) : null}
      {(b.services ?? []).length || (b.languages ?? []).length ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">At this boutique</h2>
          <dl className="bench" style={{ marginTop: 12 }}>
            {(b.services ?? []).length ? <div className="wide"><dt className="mono">Services</dt><dd>{b.services!.join(', ')}</dd></div> : null}
            {(b.languages ?? []).length ? <div className="wide"><dt className="mono">Languages</dt><dd>{b.languages!.join(', ')}</dd></div> : null}
          </dl>
        </section>
      ) : null}
      {exterior.length + interior.length > (first ? 1 : 0) ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">The boutique</h2><div className="grid-gallery" style={{ marginTop: 12 }}>{[...exterior, ...interior].filter((g) => asMedia(g.item) !== first).map((g, i) => <Figure key={g.id ?? i} media={g.item} caption={g.caption} credit={g.credit} zoom sizes={drawn('column', { share: 1 / 3, phone: 45 })} />)}</div></section> : null}
      {films.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Film</h2><div style={{ marginTop: 12, display: 'grid', gap: 16 }}>{films.map((g, i) => <Figure key={g.id ?? i} media={g.item} caption={g.caption} credit={g.credit} ratio="16 / 9" />)}</div></section> : null}
      {team.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">The people</h2><div className="people" style={{ marginTop: 12 }}>{team.map((t) => <figure key={t.id}>{stillOf(t.portrait) ? <Media media={stillOf(t.portrait)} ratio="4 / 5" sizes={drawn('column', { share: 1 / 4, phone: 45 })} /> : null}<figcaption style={{ marginTop: 8 }}><h3>{t.name}</h3><p className="note">{sentences(t.role, t.credentials)}</p></figcaption></figure>)}</div></section> : null}
      <Blocks blocks={b.layout} />
      <Invitation words={nav.endOfBoutique} context={`Consultation at ${b.name}`} label={nav.primaryActionLabel} boutique={b.slug} />
      <JsonLd data={[
        jewelryStore(site, { name: b.name, path, streetAddress: street(b.streetAddress), locality: b.locality, region: b.region ?? undefined, postalCode: b.postalCode ?? undefined, country: 'IN', phone: b.phone,
          latitude: b.latitude ?? undefined, longitude: b.longitude ?? undefined, mapUrl: b.mapUrl ?? undefined, image: first?.url ? absoluteUrl(site.url, first.url) : undefined, hours: b.hours, special }),
        ...team.map((t) => person(site, { name: t.name, role: t.role, credentials: t.credentials ?? undefined })),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: b.name, path }]),
      ]} />
    </article>
  )
}

export default async function AnyPage({ params }: Props) {
  const slug = (await params).slug.join('/')
  const [found, site] = await Promise.all([find(slug), siteInfo()])
  if (!found) notFound()
  const path = '/' + slug
  if (found.kind === 'page') return <PageView page={found.doc} site={site} path={path} />
  if (found.kind === 'policy') return <PolicyView policy={found.doc} site={site} path={path} />
  return <BoutiqueView b={found.doc} site={site} path={path} />
}
