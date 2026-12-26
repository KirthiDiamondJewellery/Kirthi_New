import { asMedia } from '@/components/Media'
import { videoObject, type SiteInfo } from '@/lib/structuredData'
import { tie } from '@/lib/text'
import type { Page } from '@/payload-types'

/** The top of a page: a short line, the title, and a few words of introduction. */
export function PageHead({ kicker, title, text }: { kicker?: string | null; title: string; text?: string | null }) {
  return (
    <section className="page-head"><div className="wrap">
      {kicker ? <p className="meta">{tie(kicker)}</p> : null}
      <h1>{tie(title, 'title')}</h1>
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
  const { film, src, poster } = page ? filmOf(page) : {}
  if (!page || !src) return null
  return (
    <section className="wrap" style={{ paddingTop: 0 }}>
      {page.mainFilmTitle ? <h2 className="sec">{page.mainFilmTitle}</h2> : null}
      <span className="media" style={{ ['--ratio' as string]: '16 / 9', marginTop: page.mainFilmTitle ? 12 : 0 }}><video src={src} poster={poster ?? undefined} controls playsInline preload="none" aria-label={page.mainFilmTitle ?? film?.alt ?? page.title} /></span>
    </section>
  )
}

/** The same film for search engines, which need its poster frame. */
export function mainFilmData(site: SiteInfo, page?: Page | null) {
  const { film, src, poster } = page ? filmOf(page) : {}
  if (!page || !src || !poster) return null
  return videoObject(site, { name: page.mainFilmTitle || page.title, description: page.introduction || page.title, thumbnail: poster, uploaded: film?.createdAt ?? page.updatedAt, contentUrl: film?.url ?? undefined, embedUrl: film ? undefined : page.mainFilmStreamUrl ?? undefined })
}
