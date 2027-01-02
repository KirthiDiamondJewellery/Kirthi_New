import Link from 'next/link'
import { asMedia, Film } from '@/components/Media'
import { videoObject, type SiteInfo } from '@/lib/structuredData'
import { langOf, tie } from '@/lib/text'
import type { Page } from '@/payload-types'

/** The top of a page: a short line, the title, and a few words of introduction. A page that belongs to another leads `back` to it. */
export function PageHead({ kicker, title, text, back }: { kicker?: string | null; title: string; text?: string | null; back?: { name: string; path: string } }) {
  return (
    <section className="page-head"><div className="wrap">
      {back ? <nav aria-label="Breadcrumb"><Link className="back mono" href={back.path}><span aria-hidden="true">&larr;</span> {back.name}</Link></nav> : null}
      {kicker ? <p className="meta">{tie(kicker)}</p> : null}
      <h1 lang={langOf(title)}>{tie(title, 'title')}</h1>
      {text ? <p className="sub" style={{ margin: '12px 0 18px' }}>{tie(text)}</p> : null}
    </div></section>
  )
}

const filmOf = (page: Page) => {
  const film = asMedia(page.mainFilm)
  return { film, src: film?.url ?? page.mainFilmStreamUrl, poster: asMedia(page.mainFilmPoster)?.url ?? asMedia(film?.poster)?.url }
}

/** The one film shown large at the top of a page. Without a film there is nothing. */
export function MainFilm({ page }: { page?: Page | null }) {
  const { film, src } = page ? filmOf(page) : {}
  if (!page || !src) return null
  return (
    <section className="wrap" style={{ paddingTop: 0 }}>
      {page.mainFilmTitle ? <h2 className="sec">{page.mainFilmTitle}</h2> : null}
      <div style={{ marginTop: page.mainFilmTitle ? 12 : 0 }}><Film film={film ?? { url: src }} poster={page.mainFilmPoster} name={page.mainFilmTitle || film?.alt || page.title} /></div>
    </section>
  )
}

/** The same film for search engines, which need its poster frame. */
export function mainFilmData(site: SiteInfo, page?: Page | null) {
  const { film, src, poster } = page ? filmOf(page) : {}
  if (!page || !src || !poster) return null
  return videoObject(site, { name: page.mainFilmTitle || page.title, description: page.introduction || page.title, thumbnail: poster, uploaded: film?.createdAt ?? page.updatedAt, contentUrl: film?.url ?? undefined, embedUrl: film ? undefined : page.mainFilmStreamUrl ?? undefined })
}
