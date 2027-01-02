import { asMedia, drawn, Film, stillOf } from '@/components/Media'
import { filmThere } from '@/lib/elsewhere'
import { videoObject, type SiteInfo } from '@/lib/structuredData'
import { langOf, tie } from '@/lib/text'
import type { Page } from '@/payload-types'

/** The top of a page: a short line, the title, and a few words of introduction. */
export function PageHead({ kicker, title, text }: { kicker?: string | null; title: string; text?: string | null }) {
  return (
    <section className="page-head"><div className="wrap">
      {kicker ? <p className="meta">{tie(kicker)}</p> : null}
      <h1 lang={langOf(title)}>{tie(title, 'title')}</h1>
      {text ? <p className="sub" style={{ margin: '12px 0 18px' }}>{tie(text)}</p> : null}
    </div></section>
  )
}

const filmOf = (page: Page) => {
  const film = asMedia(page.mainFilm)
  return { film: film?.url ? film : null, poster: asMedia(page.mainFilmPoster)?.url ?? stillOf(film)?.url }
}

/** The one film shown large at the top of a page. Without a film there is nothing. */
export function MainFilm({ page }: { page?: Page | null }) {
  const { film } = page ? filmOf(page) : {}
  if (!page || !film) return null
  return (
    <section className="wrap" style={{ paddingTop: 0 }}>
      {page.mainFilmTitle ? <h2 className="sec">{page.mainFilmTitle}</h2> : null}
      <div style={{ marginTop: page.mainFilmTitle ? 12 : 0 }}><Film film={film} poster={page.mainFilmPoster} name={page.mainFilmTitle || film.alt || page.title} sizes={drawn('column')} priority /></div>
    </section>
  )
}

/** The same film for search engines, which need its poster frame. */
export function mainFilmData(site: SiteInfo, page?: Page | null) {
  const { film, poster } = page ? filmOf(page) : {}
  if (!page || !film || !poster) return null
  const there = filmThere(film.filmLink)
  return videoObject(site, { name: page.mainFilmTitle || page.title, description: page.introduction || page.title, thumbnail: poster, uploaded: film.createdAt, ...(there ? { embedUrl: there.player } : { contentUrl: film.url! }) })
}
