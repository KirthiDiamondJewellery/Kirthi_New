import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArticleCard, Blocks, PieceTile } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Figure, isFilm } from '@/components/Media'
import { bySlug, journalTitle, publishedArticles, siteInfo } from '@/lib/cms'
import { dayInWords } from '@/lib/india'
import { pageMeta } from '@/lib/meta'
import { blogPosting, breadcrumbList, faqPage, person } from '@/lib/structuredData'
import { absoluteUrl, tie } from '@/lib/text'

// Built on first visit, then kept and refreshed when its content changes. Never worked out afresh for every visitor.
export const generateStaticParams = async () => []

type Props = { params: Promise<{ slug: string }> }
/* eslint-disable @typescript-eslint/no-explicit-any */

/** The dates a reader sees are the ones search engines are told. A correction counts from the day somebody enters as "Updated", not from every save. */
function dates(a: { publishedOn?: string | null; createdAt: string; updatedOn?: string | null }) {
  const published = a.publishedOn ?? a.createdAt
  const updated = a.updatedOn && a.updatedOn.slice(0, 10) > published.slice(0, 10) ? a.updatedOn : null
  return { published, updated, modified: updated ?? published }
}

/** Words in the article, counted through its blocks, for the reading time. */
function countWords(v: unknown): number {
  if (typeof v === 'string') return v.trim() ? v.trim().split(/\s+/).length : 0
  if (Array.isArray(v)) return v.reduce((n: number, x) => n + countWords(x), 0)
  if (v && typeof v === 'object') return Object.entries(v as Record<string, unknown>).reduce((n, [k, x]) => (['id', 'blockType', 'type', 'format', 'mode', 'style', 'direction', 'url', 'filename', 'mimeType', 'slug'].includes(k) ? n : n + countWords(x)), 0)
  return 0
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const a = await bySlug('journal', slug)
  if (!a) return {}
  const cover = asMedia(a.cover), { published, modified } = dates(a)
  return pageMeta(`/journal/${slug}`, { title: a.title, description: a.summary, image: cover?.url && !isFilm(cover) ? { url: cover.url, alt: cover.alt ?? a.title } : undefined, type: 'article', published, modified }, a.seo)
}

/**
 * An article, read on the stone ground. It opens with the direct answer, so a reader, a search engine or an
 * assistant has the point at once; the detail, the sources and the questions follow.
 */
export default async function ArticlePage({ params }: Props) {
  const { slug } = await params
  const [a, site, journal] = await Promise.all([bySlug('journal', slug), siteInfo(), journalTitle()])
  if (!a) notFound()
  const path = `/journal/${slug}`
  const author = typeof a.author === 'object' ? a.author : null
  const cover = asMedia(a.cover)
  const films = (a.films ?? []).filter((f) => asMedia(f.item))
  const { published, updated, modified } = dates(a)
  const minutes = a.readingTime || Math.max(1, Math.round((countWords(a.layout) + countWords(a.directAnswer)) / 220))
  const faqs = (a.faqs ?? []).filter((f): f is Exclude<typeof f, number> => typeof f === 'object' && (f as any)._status !== 'draft')
  const pieces = (a.relatedPieces ?? []).filter((p): p is Exclude<typeof p, number> => typeof p === 'object' && (p as any)._status !== 'draft')
  const chosen = (a.relatedArticles ?? []).filter((r): r is Exclude<typeof r, number> => typeof r === 'object' && (r as any)._status !== 'draft' && r.id !== a.id)
  // Related articles are chosen by hand, or else are the most recent in the same category, then the most recent of all.
  const others = chosen.length ? chosen : (await publishedArticles()).filter((x) => x.id !== a.id).sort((x, y) => Number(y.category === a.category) - Number(x.category === a.category)).slice(0, 3)

  return (
    <article data-ground="stone" data-kind="article">
      <section className="page-head"><div className="wrap">
        <Link className="back mono" href="/journal"><span aria-hidden="true">&larr;</span> {journal}</Link>
        <h1>{tie(a.title, 'title')}</h1>
        {a.subtitle ? <p className="sub" style={{ marginTop: 10, fontSize: 19 }}>{tie(a.subtitle)}</p> : null}
        <p className="byline mono">
          {a.category ? <span>{a.category}</span> : null}
          {author ? <span>{author.name}</span> : null}
          <time dateTime={published}>{dayInWords(published)}</time>
          {updated ? <span>Updated <time dateTime={updated}>{dayInWords(updated)}</time></span> : null}
          <span>{minutes} min</span>
        </p>
      </div></section>
      {cover ? <section className="wrap" style={{ paddingTop: 0 }}><Figure media={cover} priority natural={!isFilm(cover)} ratio={isFilm(cover) ? '16 / 9' : undefined} sizes="(min-width: 900px) 800px, 100vw" zoom={!isFilm(cover)} /></section> : null}
      <div className="told">
        <section className="wrap"><p className="answer">{tie(a.directAnswer)}</p></section>
        <Blocks blocks={a.layout} here={path} />
      </div>
      {films.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Film</h2><div style={{ marginTop: 12, display: 'grid', gap: 16 }}>{films.map((f, i) => <Figure key={f.id ?? i} media={f.item} caption={f.caption} credit={f.credit} ratio="16 / 9" />)}</div></section> : null}
      {(a.takeaways ?? []).length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">In short</h2><ol className="rows" style={{ marginTop: 12 }}>{a.takeaways!.map((t, i) => <li key={t.id ?? i}><div><p style={{ color: 'inherit', fontSize: 'inherit' }}>{tie(t.text)}</p></div></li>)}</ol></section> : null}
      {faqs.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Questions</h2><div className="rows" style={{ marginTop: 12 }}>{faqs.map((f) => <div key={f.id}><div><h3>{tie(f.question)}</h3><p>{tie(f.answer)}</p></div></div>)}</div></section> : null}
      {(a.sources ?? []).length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Sources</h2><ol className="sources">{a.sources!.map((s, i) => <li key={s.id ?? i} id={`source-${i + 1}`}>{s.url ? <a href={s.url} rel="noopener">{tie(s.title)}</a> : tie(s.title)}</li>)}</ol></section> : null}
      {author ? (
        <section className="wrap" style={{ paddingTop: 0 }}>
          <h2 className="sec">Written by</h2>
          <div className="author">
            {asMedia(author.portrait) ? <Figure media={author.portrait} ratio="1" sizes="96px" /> : null}
            <div><h3>{author.name}</h3><p className="sub">{author.credentials}</p>{author.biography ? <p className="sub" style={{ marginTop: 6 }}>{tie(author.biography)}</p> : null}</div>
          </div>
        </section>
      ) : null}
      {pieces.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Pieces in this article</h2><div className="tiles">{pieces.map((p) => <PieceTile key={p.id} piece={p} />)}</div></section> : null}
      {others.length ? <section className="wrap" style={{ paddingTop: 0 }}><h2 className="sec">Read next</h2><div className="journal-list">{others.map((r) => <ArticleCard key={r.id} article={r} />)}</div></section> : null}
      <JsonLd data={[
        blogPosting(site, { title: a.title, path, description: a.summary, image: cover?.url && !isFilm(cover) ? absoluteUrl(site.url, cover.url) : undefined, author: author ? { name: author.name } : undefined, published, modified }),
        author ? person(site, { name: author.name, credentials: author.credentials, image: asMedia(author.portrait)?.url ? absoluteUrl(site.url, asMedia(author.portrait)!.url!) : undefined }) : null,
        faqPage(faqs.map((f) => ({ question: f.question, answer: f.answer }))),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: journal, path: '/journal' }, { name: a.title, path }]),
      ]} />
    </article>
  )
}
