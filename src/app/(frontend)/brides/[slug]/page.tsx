import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Blocks, hasPicture, PieceTile, StoryCard } from '@/components/Blocks'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Figure, firstStill } from '@/components/Media'
import { Photographs } from '@/components/Photographs'
import { bySlug, publishedStories, siteInfo, wayBack } from '@/lib/cms'
import { filmsIn } from '@/lib/films'
import { pageMeta } from '@/lib/meta'
import { nextAfter, storyFacts, storyGist } from '@/lib/stories'
import { article, breadcrumbList, videoObject } from '@/lib/structuredData'
import { langOf, webAddress } from '@/lib/text'

// Built on first visit, then kept and refreshed when its content changes.
export const generateStaticParams = async () => []
type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const [story, site] = await Promise.all([bySlug('bridal-stories', slug), siteInfo()])
  if (!story) return {}
  const picture = firstStill([{ item: story.hero }, ...(story.gallery ?? [])])
  return pageMeta(`/brides/${slug}`, { title: story.title, description: storyGist(story, site.name), image: picture ? { url: picture.url!, alt: picture.alt ?? story.title } : undefined, type: 'article', modified: story.updatedAt }, story.seo)
}

/**
 * A bridal story, told mostly in photographs. Only its title is certain to exist: every other part appears
 * when the house has filled it in, and the page closes up around whatever is left out.
 */
export default async function StoryPage({ params }: Props) {
  const { slug } = await params
  const [story, site, back, stories] = await Promise.all([bySlug('bridal-stories', slug), siteInfo(), wayBack('brides'), publishedStories()])
  if (!story) notFound()
  const path = `/brides/${slug}`
  const facts = storyFacts(story)
  const shown = (items: typeof story.gallery) => (items ?? []).filter((i) => asMedia(i.item)?.url)
  const hero = asMedia(story.hero)
  const sketches = shown(story.sketches)
  // If the main photograph or film is among the others too, it is shown once, at the top, with the caption it was given there.
  const isMain = (i: { item?: unknown }) => asMedia(i.item)?.id === hero?.id
  const main = hero ? ([...shown(story.gallery), ...shown(story.films)].find(isMain) ?? { item: hero }) : null
  const [photographs, films] = [story.gallery, story.films].map((items) => shown(items).filter((i) => !isMain(i))) as [typeof sketches, typeof sketches]
  const pieces = (story.pieces ?? []).filter((p) => typeof p === 'object' && p._status !== 'draft')
  const described = [...(story.piecesDescribed ?? [])].sort((a, b) => Number(!asMedia(a.image)) - Number(!asMedia(b.image)))
  const credits = story.credits ?? []
  const next = nextAfter(stories, story.id)
  return (
    <article data-kind="story">
      <nav className="wrap crumbs" aria-label="Breadcrumb"><Link className="back mono" href={back.path}><span aria-hidden="true">&larr;</span> {back.name}</Link></nav>
      <section className="wrap" style={{ paddingTop: 12 }}>
        <h1 lang={langOf(story.title)}>{story.title}</h1>
        {facts.length ? <p className="meta byline">{facts.map((f, i) => <span key={i}>{f} </span>)}</p> : null}
      </section>
      {main ? <section className="wrap photos"><Photographs items={[main]} priority /></section> : null}
      <Blocks blocks={story.layout} here={path} priority={!main} />
      {story.quote ? <section className="wrap"><blockquote lang={langOf(story.quote)}><p className="quote">{story.quote}</p></blockquote></section> : null}
      {photographs.length ? <section className="wrap photos"><h2 className="vh">Photographs</h2><Photographs items={photographs} priority={!main && !hasPicture(story.layout)} /></section> : null}
      {films.length ? <section className="wrap photos"><h2 className="vh">Film</h2><Photographs items={films} priority={!main && !hasPicture(story.layout) && !photographs.length} /></section> : null}
      {pieces.length || described.length ? (
        <section className="wrap">
          <h2 className="sec">The pieces</h2>
          <div className="tiles">
            {pieces.map((p) => <PieceTile key={(p as { id: number }).id} piece={p} />)}
            {described.map((p, i) => <div key={p.id ?? i}><Figure media={p.image} zoom plain sizes="(min-width: 900px) 22vw, 50vw" /><h3>{p.name}</h3>{p.description ? <p className="note">{p.description}</p> : null}</div>)}
          </div>
        </section>
      ) : null}
      {sketches.length ? <section className="wrap photos"><h2 className="sec">Drawings and notes</h2><Photographs items={sketches} /></section> : null}
      {story.timeTaken || credits.length ? (
        <section className="wrap">
          <h2 className="vh">Details</h2>
          <dl className="bench">
            {story.timeTaken ? <div><dt className="mono">How long it took</dt><dd>{story.timeTaken}</dd></div> : null}
            {credits.map((c, i) => { const link = webAddress(c.link); return <div key={c.id ?? i}><dt className="mono">{c.role}</dt><dd>{link ? <a href={link} rel="noopener">{c.name}</a> : c.name}</dd></div> })}
          </dl>
        </section>
      ) : null}
      {next ? <section className="wrap"><h2 className="sec">Next story</h2><div className="next"><StoryCard story={next} /></div></section> : null}
      <section className="wrap"><div className="empty cta"><h2>Start with a conversation.</h2><p className="sub">The ceremony, the tradition, what will be worn with it.</p><p className="actions"><a className="btn primary" href="/contact" data-open="enquire" data-context="Bridal consultation">Request a bridal consultation</a></p></div></section>
      <JsonLd data={[
        article(site, { title: story.title, path, description: storyGist(story, site.name), image: firstStill([{ item: hero }, ...photographs])?.url ?? undefined, modified: story.updatedAt }),
        ...filmsIn([main, story.layout, photographs, films, sketches], story).map((f) => videoObject(site, f)),
        breadcrumbList(site, [{ name: 'Home', path: '/' }, ...(back.path === '/' ? [] : [back]), { name: story.title, path }]),
      ]} />
    </article>
  )
}
