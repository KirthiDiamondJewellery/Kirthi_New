import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Blocks, PieceTile } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Figure, isFilm, Media } from '@/components/Media'
import { bySlug, siteInfo } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { breadcrumbList, collectionPage } from '@/lib/structuredData'

export const generateStaticParams = async () => []
type Props = { params: Promise<{ slug: string }> }
/* eslint-disable @typescript-eslint/no-explicit-any */
const filled = (v: any) => Boolean(v?.root?.children?.some((c: any) => c.children?.length))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const c = await bySlug('collections', slug)
  if (!c) return {}
  const hero = asMedia(c.hero)
  return pageMeta(`/shop/collections/${slug}`, { title: c.name, description: `${c.name}, a collection by Kirthi Diamond Jewellery${c.season ? `, ${c.season}` : ''}.`, image: hero?.url && !isFilm(hero) ? { url: hero.url, alt: hero.alt ?? c.name } : undefined }, c.seo)
}

/** A collection: its idea, its film and photographs, and its pieces in the order the house chose. */
export default async function CollectionPage({ params }: Props) {
  const { slug } = await params
  const [c, site] = await Promise.all([bySlug('collections', slug), siteInfo()])
  if (!c) notFound()
  const path = `/shop/collections/${slug}`
  const pieces = (c.pieces ?? []).filter((p): p is Exclude<typeof p, number> => typeof p === 'object' && (p as any)._status !== 'draft')
  const films = (c.films ?? []).filter((f) => asMedia(f.item))
  return (
    <article data-kind="collection">
      <nav className="wrap crumbs" aria-label="Breadcrumb"><Link className="back mono" href="/shop"><span aria-hidden="true">&larr;</span> The Boutique</Link></nav>
      <section className="wrap" style={{ paddingTop: 12 }}>
        <p className="mono">{['Collection', c.season].filter(Boolean).join(' · ')}</p>
        <h1 style={{ marginTop: 8 }}>{c.name}</h1>
        {filled(c.concept) ? <div className="richtext lede" style={{ marginTop: 14 }}><RichText data={c.concept as any} /></div> : null}
      </section>
      {asMedia(c.hero) ? <section className="wrap" style={{ paddingTop: 0 }}><Media media={c.hero} priority natural={!isFilm(asMedia(c.hero))} ratio={isFilm(asMedia(c.hero)) ? '16 / 9' : undefined} sizes="100vw" zoom={!isFilm(asMedia(c.hero))} /></section> : null}
      {films.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="mono">Film</h2><div className={films.length > 1 ? 'pair' : undefined} style={{ marginTop: 12 }}>{films.map((f, i) => <Figure key={f.id ?? i} media={f.item} caption={f.caption} credit={f.credit} ratio="16 / 9" />)}</div></section> : null}
      {pieces.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="mono">Pieces <span className="count">{pieces.length}</span></h2><div className="tiles">{pieces.map((p) => <PieceTile key={p.id} piece={p} />)}</div></section> : null}
      <Blocks blocks={c.layout} />
      <JsonLd data={[
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Boutique', path: '/shop' }, { name: c.name, path }]),
        collectionPage(site, { name: c.name, path }, pieces.map((p) => ({ name: p.name, path: `/shop/${p.slug}` }))),
      ]} />
    </article>
  )
}
