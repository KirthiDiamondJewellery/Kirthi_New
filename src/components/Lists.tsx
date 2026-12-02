import Link from 'next/link'
import { ArticleCard, PieceTile } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Media } from '@/components/Media'
import { articlesPage, piecesPage, publishedCollections, siteInfo } from '@/lib/cms'
import { breadcrumbList, collectionPage } from '@/lib/structuredData'

/** Earlier and later pages of a long list. Plain links, so every page of the list can be reached and read. */
export function Pager({ base, page, pages, what }: { base: string; page: number; pages: number; what: string }) {
  if (pages <= 1) return null
  const href = (n: number) => (n === 1 ? base : `${base}/page/${n}`)
  return (
    <nav className="pager" aria-label="Pages of this list">
      {page > 1 ? <Link className="btn" href={href(page - 1)} rel="prev">Earlier {what}</Link> : <span />}
      <span className="mono">Page {page} of {pages}</span>
      {page < pages ? <Link className="btn" href={href(page + 1)} rel="next">More {what}</Link> : <span />}
    </nav>
  )
}

/** The Boutique: collections, then every piece, a page at a time. With nothing published it says so plainly and shows nothing else. */
export async function BoutiqueList({ page }: { page: number }) {
  const [list, collections, site] = await Promise.all([piecesPage(page), page === 1 ? publishedCollections() : Promise.resolve([]), siteInfo()])
  if (page > 1 && list.docs.length === 0) return null
  const path = page === 1 ? '/shop' : `/shop/page/${page}`
  // Whichever picture a visitor sees first is the one fetched first.
  const firstPictured = collections.findIndex((c) => asMedia(c.hero))
  return (
    <div data-kind="boutique">
      <section className="page-head"><div className="wrap">
        <p className="mono">The Boutique{page > 1 ? ` · Page ${page}` : ''}</p>
        <h1>The Boutique</h1>
        {list.totalDocs > 0 ? <p className="sub" style={{ margin: '12px 0 18px' }}>{list.totalDocs === 1 ? 'One piece' : `${list.totalDocs} pieces`}, each made by the house. Buy online, or enquire.</p> : null}
      </div></section>
      {list.totalDocs === 0 ? (
        <section className="wrap" style={{ paddingTop: 8 }}>
          <div className="empty" data-empty="boutique">
            <h2>The first pieces are being photographed.</h2>
            <p className="sub">Each piece is shown here once the house has photographed it and written its details. Until then, every piece can be seen at the boutiques, or made for you.</p>
            <a className="btn primary" href="/contact" data-open="enquire" data-context="Consultation request">Request a consultation</a>
          </div>
        </section>
      ) : (
        <>
          {collections.length > 0 && (
            <section className="wrap" style={{ paddingTop: 0 }}>
              <h2 className="mono">Collections <span className="count">{collections.length}</span></h2>
              <div className="strip">
                {collections.map((c, i) => (
                  <Link key={c.id} href={`/shop/collections/${c.slug}`}>
                    {asMedia(c.hero) ? <Media media={c.hero} ratio="5 / 4" sizes="(min-width: 900px) 33vw, 72vw" priority={i === firstPictured} /> : null}
                    <h3>{c.name}</h3>
                    <p className="mono">{[c.season, (c.pieces ?? []).length ? `${(c.pieces ?? []).length} ${(c.pieces ?? []).length === 1 ? 'piece' : 'pieces'}` : null].filter(Boolean).join(' · ')}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
          <section className="wrap" style={{ paddingTop: 0 }}>
            <h2 className="mono">Pieces <span className="count">{list.totalDocs}</span></h2>
            <div className="tiles">{list.docs.map((p, i) => <PieceTile key={p.id} piece={p} priority={i < 2 && firstPictured < 0} />)}</div>
            <Pager base="/shop" page={page} pages={list.totalPages} what="pieces" />
          </section>
        </>
      )}
      <JsonLd data={[
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Boutique', path: '/shop' }, ...(page > 1 ? [{ name: `Page ${page}`, path }] : [])]),
        collectionPage(site, { name: 'The Boutique', path }, list.docs.map((p) => ({ name: p.name, path: `/shop/${p.slug}` }))),
      ]} />
    </div>
  )
}

/** The Journal: the newest article large, the rest as a list, a page at a time. */
export async function JournalList({ page }: { page: number }) {
  const [list, site] = await Promise.all([articlesPage(page), siteInfo()])
  if (page > 1 && list.docs.length === 0) return null
  const path = page === 1 ? '/journal' : `/journal/page/${page}`
  return (
    <div data-kind="journal">
      <section className="page-head"><div className="wrap">
        <p className="mono">The Journal{page > 1 ? ` · Page ${page}` : ''}</p>
        <h1>The Journal</h1>
        {list.totalDocs > 0 ? <p className="sub" style={{ margin: '12px 0 18px' }}>{list.totalDocs === 1 ? 'One article' : `${list.totalDocs} articles`} on diamonds, certificates and the making of a piece.</p> : null}
      </div></section>
      <section className="wrap" style={{ paddingTop: 8 }}>
        {list.totalDocs === 0 ? (
          <div className="empty" data-empty="journal"><h2>The first articles are being prepared.</h2><p className="sub">Writing on diamonds, certificates and the making of a piece appears here as the house publishes it.</p></div>
        ) : (
          <>
            <h2 className="vh">Articles</h2>
            <div className="journal-list">{list.docs.map((a, i) => <ArticleCard key={a.id} article={a} lead={page === 1 && i === 0} priority={i === 0} />)}</div>
            <Pager base="/journal" page={page} pages={list.totalPages} what="articles" />
          </>
        )}
      </section>
      <JsonLd data={[
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Journal', path: '/journal' }, ...(page > 1 ? [{ name: `Page ${page}`, path }] : [])]),
        collectionPage(site, { name: 'The Journal', path }, list.docs.map((a) => ({ name: a.title, path: `/journal/${a.slug}` }))),
      ]} />
    </div>
  )
}
