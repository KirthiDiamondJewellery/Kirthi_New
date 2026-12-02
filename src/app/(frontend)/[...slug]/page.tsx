import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Blocks } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Figure, isFilm, Media } from '@/components/Media'
import { bySlug, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import type { Boutique, Page, Policy } from '@/payload-types'
import { breadcrumbList, jewelryStore, person, videoObject } from '@/lib/structuredData'
import { absoluteUrl } from '@/lib/text'

// Built on first visit, then kept and refreshed when its content changes. Never worked out afresh for every visitor.
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string[] }> }
/* eslint-disable @typescript-eslint/no-explicit-any */
const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null)
const span = (days: string[]) => (days.length > 2 ? `${days[0]} to ${days[days.length - 1]}` : days.join(' and '))

/** Holiday exceptions that have not yet passed. The page is rebuilt regularly, so yesterday's drops away. */
function upcoming<T extends { date: string }>(list: T[]): T[] {
  const from = new Date().getTime() - 86400000
  return list.filter((e) => new Date(e.date).getTime() > from)
}

async function find(slug: string) {
  const [page, policy, boutique] = await Promise.all([bySlug('pages', slug), bySlug('policies', slug), bySlug('boutiques', slug)])
  if (page) return { kind: 'page' as const, title: page.title, description: page.introduction, seo: page.seo, doc: page }
  if (policy) return { kind: 'policy' as const, title: policy.title, description: policy.summary, seo: policy.seo, doc: policy }
  if (boutique) return { kind: 'boutique' as const, title: boutique.name, description: `${boutique.name}: ${boutique.streetAddress.replace(/\s+/g, ' ')}, ${boutique.locality}. Phone ${boutique.phone}.`, seo: boutique.seo, doc: boutique }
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
  const film = asMedia(page.mainFilm)
  const poster = asMedia(page.mainFilmPoster)?.url ?? asMedia(film?.poster)?.url
  const src = film?.url ?? page.mainFilmStreamUrl
  return (
    <div data-kind="page">
      <section className="page-head"><div className="wrap">
        {page.kicker ? <p className="mono">{page.kicker}</p> : null}
        <h1>{page.title}</h1>
        {page.introduction ? <p className="sub" style={{ margin: '12px 0 18px' }}>{page.introduction}</p> : null}
      </div></section>
      {src ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          {page.mainFilmTitle ? <h2 className="mono">{page.mainFilmTitle}</h2> : null}
          <span className="media" style={{ ['--ratio' as string]: '16 / 9', marginTop: page.mainFilmTitle ? 12 : 0 }}><video src={src} poster={poster ?? undefined} controls playsInline preload="none" aria-label={page.mainFilmTitle ?? film?.alt ?? page.title} /></span>
        </section>
      ) : null}
      <Blocks blocks={page.layout} />
      <JsonLd data={[
        src && poster ? videoObject(site, { name: page.mainFilmTitle || page.title, description: page.introduction || page.title, thumbnail: poster, uploaded: film?.createdAt ?? page.updatedAt, contentUrl: film?.url ?? undefined, embedUrl: film ? undefined : page.mainFilmStreamUrl ?? undefined }) : null,
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: page.title, path }]),
      ]} />
    </div>
  )
}

/** A policy, read on the stone ground, with the date its wording was last checked. */
function PolicyView({ policy, site, path }: { policy: Policy; site: Awaited<ReturnType<typeof siteInfo>>; path: string }) {
  return (
    <article data-ground="stone" data-kind="policy">
      <section className="page-head"><div className="wrap">
        <p className="mono">Policy</p>
        <h1>{policy.title}</h1>
        {policy.lastReviewed ? <p className="byline mono"><span>Last reviewed <time dateTime={policy.lastReviewed}>{day(policy.lastReviewed)}</time></span></p> : null}
      </div></section>
      <section className="wrap prose" style={{ paddingTop: 0 }}>
        {policy.summary ? <p className="answer">{policy.summary}</p> : null}
        <div className="richtext"><RichText data={policy.body as any} /></div>
      </section>
      <JsonLd data={breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: policy.title, path }])} />
    </article>
  )
}

/** A boutique: where it is, when it is open, how to reach it, and what it looks like. */
function BoutiqueView({ b, site, path }: { b: Boutique; site: Awaited<ReturnType<typeof siteInfo>>; path: string }) {
  const exterior = (b.exterior ?? []).filter((g) => asMedia(g.item)), interior = (b.interior ?? []).filter((g) => asMedia(g.item)), films = (b.films ?? []).filter((g) => asMedia(g.item))
  const team = (b.team ?? []).filter((t): t is Exclude<typeof t, number> => typeof t === 'object')
  const whatsapp = b.whatsapp?.replace(/[^\d]/g, '')
  const first = [...exterior, ...interior].map((g) => asMedia(g.item)).find((m) => m?.url && !isFilm(m))
  const exceptions = upcoming(b.exceptions ?? [])
  return (
    <article data-kind="boutique-page">
      <section className="page-head"><div className="wrap">
        <p className="mono">Boutique</p>
        <h1>{b.name}</h1>
        <address className="sub" style={{ margin: '12px 0 0', fontStyle: 'normal', whiteSpace: 'pre-line' }}>{b.streetAddress}{'\n'}{[b.locality, b.region].filter(Boolean).join(', ')}{b.postalCode ? ` ${b.postalCode}` : ''}</address>
        <p className="actions" style={{ margin: '18px 0' }}>
          <a className="btn primary" href={tel(b.phone)}>Call {b.phone}</a>
          {whatsapp ? <a className="btn" href={`https://wa.me/${whatsapp}`}>WhatsApp</a> : null}
          {b.directionsUrl ? <a className="btn" href={b.directionsUrl}>Directions</a> : b.mapUrl ? <a className="btn" href={b.mapUrl}>Open the map</a> : null}
        </p>
      </div></section>
      {first ? <section className="wrap" style={{ paddingTop: 0 }}><Media media={first} priority natural sizes="100vw" zoom /></section> : null}
      <section className="wrap" style={{ paddingTop: 0 }}>
        <h2 className="mono">Opening hours</h2>
        <dl className="bench" style={{ marginTop: 12 }}>
          {(b.hours ?? []).map((h, i) => <div key={h.id ?? i} className="wide"><dt className="mono">{span(h.days)}</dt><dd>{h.opens} to {h.closes}</dd></div>)}
          {exceptions.map((e, i) => <div key={e.id ?? i} className="wide"><dt className="mono">{day(e.date)}</dt><dd>{e.closed ? 'Closed' : 'Open'}{e.note ? `. ${e.note}` : ''}</dd></div>)}
        </dl>
      </section>
      {b.parking || b.landmarks || b.email ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="mono">Finding us</h2>
          <div className="rows" style={{ marginTop: 12 }}>
            {b.landmarks ? <div><span className="n">L</span><div><h3>Landmarks</h3><p>{b.landmarks}</p></div></div> : null}
            {b.parking ? <div><span className="n">P</span><div><h3>Parking</h3><p>{b.parking}</p></div></div> : null}
            {b.email ? <div><span className="n">@</span><div><h3>Email</h3><p><a href={`mailto:${b.email}`}>{b.email}</a></p></div></div> : null}
          </div>
        </section>
      ) : null}
      {(b.services ?? []).length || (b.languages ?? []).length ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="mono">At this boutique</h2>
          <dl className="bench" style={{ marginTop: 12 }}>
            {(b.services ?? []).length ? <div className="wide"><dt className="mono">Services</dt><dd>{b.services!.join(', ')}</dd></div> : null}
            {(b.languages ?? []).length ? <div className="wide"><dt className="mono">Languages</dt><dd>{b.languages!.join(', ')}</dd></div> : null}
          </dl>
        </section>
      ) : null}
      {exterior.length + interior.length > (first ? 1 : 0) ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="mono">The boutique</h2><div className="grid-gallery" style={{ marginTop: 12 }}>{[...exterior, ...interior].filter((g) => asMedia(g.item) !== first).map((g, i) => <Figure key={g.id ?? i} media={g.item} caption={g.caption} credit={g.credit} zoom />)}</div></section> : null}
      {films.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="mono">Film</h2><div style={{ marginTop: 12, display: 'grid', gap: 16 }}>{films.map((g, i) => <Figure key={g.id ?? i} media={g.item} caption={g.caption} credit={g.credit} ratio="16 / 9" />)}</div></section> : null}
      {team.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="mono">The people</h2><div className="people" style={{ marginTop: 12 }}>{team.map((t) => <figure key={t.id}>{asMedia(t.portrait) ? <Media media={t.portrait} ratio="4 / 5" sizes="(min-width: 900px) 25vw, 50vw" /> : null}<figcaption style={{ marginTop: 8 }}><h3>{t.name}</h3><p className="note">{[t.role, t.credentials].filter(Boolean).join('. ')}</p></figcaption></figure>)}</div></section> : null}
      <Blocks blocks={b.layout} />
      <section className="wrap" style={{ paddingTop: 0 }}><div className="empty cta"><h2>Visit, or ask first.</h2><p className="actions"><a className="btn primary" href="/contact" data-open="enquire" data-context={`Consultation at ${b.name}`}>Request a consultation</a></p></div></section>
      <JsonLd data={[
        jewelryStore(site, { name: b.name, path, streetAddress: b.streetAddress.replace(/\s+/g, ' '), locality: b.locality, region: b.region ?? undefined, postalCode: b.postalCode ?? undefined, country: 'IN', phone: b.phone,
          latitude: b.latitude ?? undefined, longitude: b.longitude ?? undefined, mapUrl: b.mapUrl ?? undefined, image: first?.url ? absoluteUrl(site.url, first.url) : undefined, hours: (b.hours ?? []).map((h) => ({ days: h.days, opens: h.opens, closes: h.closes })) }),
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
