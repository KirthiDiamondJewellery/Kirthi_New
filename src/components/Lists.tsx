import Link from 'next/link'
import { ArticleCard, Blocks, PieceTile } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { drawn, Media, stillOf } from '@/components/Media'
import { MainFilm, mainFilmData, PageHead } from '@/components/PageHead'
import { articlesPage, boutiques, frame, journalTitle, kinds, navigation, piecesAmong, piecesPage, publishedCollections, shop, shopTitle, siteInfo } from '@/lib/cms'
import { atTheBoutiques } from '@/lib/contact'
import type { Kinds, Listing } from '@/lib/kinds'
import { breadcrumbList, collectionPage } from '@/lib/structuredData'
import { langOf, tie } from '@/lib/text'
import type { Page } from '@/payload-types'

/** The pages before and after this one of a long list. Plain links, so every page can be reached and read. A list may be put in order by hand, so nothing here speaks of older or newer. */
export function Pager({ base, page, pages }: { base: string; page: number; pages: number }) {
  if (pages <= 1) return null
  const href = (n: number) => (n === 1 ? base : `${base}/page/${n}`)
  return (
    <nav className="pager" aria-label="Pages of this list">
      {page > 1 ? <Link className="btn" href={href(page - 1)} rel="prev">Previous page</Link> : <span />}{' '}
      <span className="mono">Page {page} of {pages}</span>{' '}
      {page < pages ? <Link className="btn" href={href(page + 1)} rel="next">Next page</Link> : <span />}
    </nav>
  )
}

/** A list with nothing in it. It says so, and nothing it does not know: neither why, nor when that will change. It offers the two ways on that always lead somewhere. */
async function Empty({ list, words, title, text }: { list: 'boutique' | 'journal'; words: Page['whenEmpty']; title: string; text: string }) {
  const nav = await navigation()
  return (
    <section className="wrap" style={{ paddingTop: 8 }}>
      <div className="empty" data-empty={list}>
        <h2>{tie(words?.title || title)}</h2>
        <p className="sub">{tie(words?.text || text)}</p>
        <p className="actions">
          <a className="btn primary" href="/contact" data-open="enquire" data-context="Consultation request">{nav.primaryActionLabel || 'Request a consultation'}</a>{' '}
          <Link className="btn" href="/contact">Contact</Link>
        </p>
      </div>
    </section>
  )
}

/**
 * The heading over a list of pieces, and beside it the button that lets somebody choose a kind. The sheet is that of the
 * enquiry, with plain links in it. Until the script has come the button leads to its address, and the links then stand in
 * the page (styles.css), as with the menu.
 */
function Head({ name, count, all, here }: { name: string; count: number; all: Kinds | null; here: string }) {
  const head = <h2 className="sec">{name} <span className="count">{count}</span></h2>
  if (!all) return head
  const entry = ({ path, name, ids: { length } }: { path: string; name: string; ids: { length: number } }) => <li key={path}><Link href={path} aria-current={path === here ? 'page' : undefined}><span lang={langOf(name)}>{name}</span>{' '}<span className="count">{length}</span></Link></li>
  return (
    <>
      <div className="sec-row">{head}{' '}<a className="btn" href="#kinds" data-open="kinds" role="button" aria-haspopup="dialog">Choose a kind</a></div>
      <dialog className="sheet kinds" id="kinds" aria-labelledby="kinds-title">
        <div className="panel">
          <button className="sheet-grip" data-close aria-label="Close"><span>Close</span></button>
          <nav className="sheet-body" aria-labelledby="kinds-title">
            <h2 id="kinds-title">Choose a kind</h2>
            <ul>{entry({ path: '/shop', name: 'All pieces', ids: { length: all.total } })}{all.kinds.map(entry)}</ul>
            {all.ready ? <ul>{entry(all.ready)}</ul> : null}
          </nav>
        </div>
      </dialog>
    </>
  )
}

/** The pieces of one kind, or those that can be taken home today: the list of the Boutique, with fewer pieces in it. */
export async function KindList({ of, all, page }: { of: Listing; all: Kinds; page: number }) {
  const [list, site, title, sells] = await Promise.all([piecesAmong(of.ids, page), siteInfo(), shopTitle(), shop()]), { name } = of
  const path = page > 1 ? `${of.path}/page/${page}` : of.path, one = of.ids.length === 1
  const count = `${one ? 'One piece' : `${of.ids.length} pieces`}. ${sells.state === 'closed' ? 'Ask' : `Buy ${one ? 'it ' : ''}online, or ask`} us about ${one ? 'it' : 'any piece'}.`
  return (
    <div data-kind="boutique">
      <PageHead title={name} text={(page === 1 && of.words?.text?.trim()) || count} back={{ name: 'All pieces', path: '/shop' }} />
      <section className="wrap" style={{ paddingTop: 0 }}>
        <Head name="Pieces" count={of.ids.length} all={all} here={of.path} />
        <div className="tiles">{list.docs.map((p, i) => <PieceTile key={p.id} piece={p} priority={i < 2} />)}</div>
        <Pager base={of.path} page={page} pages={list.totalPages} />
      </section>
      <JsonLd data={[
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: title, path: '/shop' }, { name, path: of.path }, ...(page > 1 ? [{ name: `Page ${page}`, path }] : [])]),
        collectionPage(site, { name, path }, list.docs.map((p) => ({ name: p.name, path: `/shop/${p.slug}` }))),
      ]} />
    </div>
  )
}

/**
 * The Boutique: collections, then every piece, a page at a time. With nothing published it says so plainly.
 * The first page carries the words written for it in Pages, under the address "shop"; its sections follow the list.
 */
export async function BoutiqueList({ page }: { page: number }) {
  const first = page === 1
  const [list, all, collections, site, shops, own, title, sells] = await Promise.all([piecesPage(page), kinds(), first ? publishedCollections() : Promise.resolve([]), siteInfo(), boutiques(), first ? frame('shop') : null, shopTitle(), shop()])
  if (!first && list.docs.length === 0) return null
  const path = first ? '/shop' : `/shop/page/${page}`
  // Whichever picture a visitor sees first is the one fetched first.
  const firstPictured = collections.findIndex((c) => stillOf(c.hero))
  const one = list.totalDocs === 1, asks = `${sells.state === 'closed' ? 'Ask' : `Buy ${one ? 'it ' : ''}online, or ask`} us about ${one ? 'it' : 'any piece'}.`
  const count = list.totalDocs === 0 ? null : `${one ? 'One piece' : `${list.totalDocs} pieces`}. ${asks}`
  return (
    <div data-kind="boutique">
      <PageHead kicker={own?.kicker} title={title} text={own?.introduction || count} />
      <MainFilm page={own} />
      {/* Nothing else leads to a collection, so it stands here also while no piece does. */}
      {collections.length > 0 && (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">Collections <span className="count">{collections.length}</span></h2>
          <div className="strip">
            {collections.map((c, i) => (
              <Link key={c.id} href={`/shop/collections/${c.slug}`}>
                {stillOf(c.hero) ? <Media media={stillOf(c.hero)} ratio="5 / 4" sizes={drawn('column', { share: 1 / Math.min(4, Math.max(2, collections.length)), phone: 72 })} priority={i === firstPictured} /> : null}
                <h3 lang={langOf(c.name)}>{tie(c.name, 'title')}</h3>
                <p className="meta">{tie([c.season, c.count ? `${c.count} ${c.count === 1 ? 'piece' : 'pieces'}` : null].filter(Boolean).join(', '))}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
      {list.totalDocs === 0 ? (
        <Empty list="boutique" words={own?.whenEmpty} title={collections.length ? 'No piece is listed here yet.' : 'Nothing is listed here yet.'} text={`Ask ${atTheBoutiques(shops) || 'us'}, or have a piece made for you.`} />
      ) : (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <Head name="Pieces" count={list.totalDocs} all={all} here={first ? '/shop' : ''} />
          <div className="tiles">{list.docs.map((p, i) => <PieceTile key={p.id} piece={p} priority={i < 2 && firstPictured < 0} />)}</div>
          <Pager base="/shop" page={page} pages={list.totalPages} />
        </section>
      )}
      <Blocks blocks={own?.layout} />
      <JsonLd data={[
        mainFilmData(site, own),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: title, path: '/shop' }, ...(first ? [] : [{ name: `Page ${page}`, path }])]),
        collectionPage(site, { name: title, path }, list.docs.map((p) => ({ name: p.name, path: `/shop/${p.slug}` }))),
      ]} />
    </div>
  )
}

/** The Journal: the first article large, the rest as a list, a page at a time. Its words are written in Pages, under the address "journal". */
export async function JournalList({ page }: { page: number }) {
  const first = page === 1
  const [list, site, shops, own, title] = await Promise.all([articlesPage(page), siteInfo(), boutiques(), first ? frame('journal') : null, journalTitle()])
  if (!first && list.docs.length === 0) return null
  const path = first ? '/journal' : `/journal/page/${page}`
  // An article with a number of its own stands before the others, so the list is then no longer in the order of the dates.
  const count = list.totalDocs === 0 ? null : list.totalDocs === 1 ? 'One article.' : list.docs[0]?.sortOrder != null ? `${list.totalDocs} articles.` : `${list.totalDocs} articles, the newest first.`
  return (
    <div data-kind="journal">
      <PageHead kicker={own?.kicker} title={title} text={own?.introduction || count} />
      <MainFilm page={own} />
      {list.totalDocs === 0 ? (
        <Empty list="journal" words={own?.whenEmpty} title="No article is listed yet." text={`A question about a diamond or a piece? Ask ${atTheBoutiques(shops) || 'us'}.`} />
      ) : (
        <section className="wrap" style={{ paddingTop: 8 }}>
          <h2 className="vh">Articles</h2>
          <div className="journal-list">{list.docs.map((a, i) => <ArticleCard key={a.id} article={a} lead={first && i === 0} priority={i === 0} />)}</div>
          <Pager base="/journal" page={page} pages={list.totalPages} />
        </section>
      )}
      <Blocks blocks={own?.layout} />
      <JsonLd data={[
        mainFilmData(site, own),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: title, path: '/journal' }, ...(first ? [] : [{ name: `Page ${page}`, path }])]),
        collectionPage(site, { name: title, path }, list.docs.map((a) => ({ name: a.title, path: `/journal/${a.slug}` }))),
      ]} />
    </div>
  )
}
