import type { CSSProperties } from 'react'
import { Elsewhere } from '@/components/Elsewhere'
import { Loop } from '@/components/Loop'
import { begun, filmThere, KNOWS, type There } from '@/lib/elsewhere'
import { ratioOf } from '@/lib/photoLayout'
import { sized } from '@/lib/pictures'
import { langOf, tie } from '@/lib/text'
import type { Media as MediaDoc } from '@/payload-types'

type Size = { url?: string | null; width?: number | null; height?: number | null }
/** 1200 is what most phones ask for, 1440 the largest of them and a column on a sharp screen. next.config.ts names the same widths: others are refused. */
const WIDTHS = [640, 828, 1200, 1440, 1920] as const

export const asMedia = (m: unknown): MediaDoc | null => (m && typeof m === 'object' && 'url' in m ? (m as MediaDoc) : null)
const uploaded = (m: MediaDoc | null) => Boolean(m?.mimeType?.startsWith('video/'))
/** A film that was uploaded, or a photograph whose film is on YouTube or Vimeo. */
export const isFilm = (m: MediaDoc | null) => uploaded(m) || Boolean(filmThere(m?.filmLink))
/** What a photograph shows, or the poster frame of a film: for a list, a sharing image, or anywhere nothing should play. Of a film on another website the photograph itself is the frame, and a frame is never a film again. */
export const stillOf = (m: unknown): MediaDoc | null => { const x = asMedia(m), still = uploaded(x) ? asMedia(x!.poster) : x; return still?.filmLink ? { ...still, filmLink: null } : still }
export const firstStill = (items: { item?: unknown }[] | null | undefined) => (items ?? []).map((i) => stillOf(i.item)).find((m) => m?.url) ?? null
/** The picture a piece is known by: its first photograph. */
export const piecePicture = (p: { images?: { image?: unknown }[] | null }) => firstStill((p.images ?? []).map((i) => ({ item: i.image })))
/** The proportions of a photograph. A film has those of its poster frame, which is a real frame of it. The players of other websites know two: lying, and upright for a film taken with a phone. */
export const shapeOf = (m: unknown): Size | null => {
  const x = asMedia(m), still = stillOf(m)
  return !isFilm(x) || (still && uploaded(x)) ? still : ratioOf(still) < 1 ? { width: 9, height: 16 } : { width: 16, height: 9 }
}

const srcset = (m: MediaDoc) => WIDTHS.filter((w, i) => i === 0 || !m.width || w <= m.width * 1.5).map((w) => `${sized(m.url!, w)} ${w}w`).join(', ')

/**
 * A film, whole and in its own proportions: those of its poster frame, which is a real frame of it. Without one it stands
 * whole in the shape its place has. Nothing plays with sound by itself: a loop is silent, and can be stopped. What is said
 * in a film stands on it, when the library has the words.
 */
export function Film({ film, poster, name, ratio = '16 / 9', loop, className = '', sizes, priority }: { film: MediaDoc; poster?: unknown; name?: string | null; ratio?: string; loop?: boolean | null; className?: string; sizes?: string; priority?: boolean }) {
  const there = filmThere(film.filmLink), its = shapeOf(film)
  if (there) return <Beyond there={there} picture={poster ?? film} press="Play the film" name={name || film.alt || undefined} ratio={`${its!.width} / ${its!.height}`} className={className} sizes={sizes} priority={priority} />
  const frame = asMedia(poster) ?? asMedia(film.poster), shape = asMedia(film.poster) ?? frame
  const box = { className: `media film${className ? ' ' + className : ''}`, style: { '--ratio': shape?.width && shape.height ? `${shape.width} / ${shape.height}` : ratio } as CSSProperties }
  const own = { src: film.url!, poster: frame?.url ? sized(frame.url, 1200) : undefined }, says = name || film.alt || undefined
  // The time of the last change stands in the address, because a browser keeps the words for some hours.
  const words = film.captions ? <track kind="captions" src={`/api/media/captions/${film.id}?of=${Date.parse(film.updatedAt!)}`} srcLang={langOf(film.captions) ?? 'en'} label="Captions" default /> : null
  if (loop) return <Loop frame={box} name={says} {...own}>{words}</Loop>
  return <span {...box}><video aria-label={says} controls playsInline preload="none" {...own}>{words}</video></span>
}

/** What stands on another website: a picture of the house in its place, until somebody taps on it. */
export function Beyond({ there, picture, press, name, ratio = '16 / 9', className = '', sizes, priority }: { there: There; picture?: unknown; press: string; name?: string; ratio?: string; className?: string; sizes?: string; priority?: boolean }) {
  return (
    <Elsewhere frame={{ className: `media film${className ? ' ' + className : ''}`, style: { '--ratio': ratio } as CSSProperties }} page={there.page} player={begun(there)} press={press} name={name} knows={KNOWS[there.of]}>
      <Media media={stillOf(picture)} ratio={ratio} sizes={sizes} priority={priority} />
    </Elsewhere>
  )
}

/** Room on a wide screen, in hundredths of the window and at most in pixels: the window, the page between its margins, the column beside the headings ("--margin" and "section.wrap" in styles.css). */
const ROOM = { window: [100, 0], page: [88, 1360], column: [64, 972] } as const
export type Room = keyof typeof ROOM

/**
 * How wide a photograph is drawn, so that a copy of that width is fetched (the attribute "sizes"). On a wide screen: its share of
 * the room it stands in, and no taller than "high" hundredths of the window. On a phone and on a tablet: so many hundredths of the
 * window, or whatever measure is given. "asLargeAsShown" in scripts/verify/look.ts measures whether it is true.
 */
export function drawn(room: Room, { share = 1, high, tablet, phone = 100 }: { share?: number; high?: number; tablet?: number; phone?: number | string } = {}) {
  const [vw, px] = ROOM[room], most = [`${Math.round(vw * share)}vw`, px && `${Math.round(px * share)}px`, high && `${Math.round(high)}vh`].filter(Boolean)
  return [`(min-width: 900px) ${most.length > 1 ? `min(${most.join(', ')})` : most[0]}`, tablet && `(min-width: 600px) ${tablet}vw`, typeof phone === 'string' ? phone : `${phone}vw`].filter(Boolean).join(', ')
}
/** A photograph by itself is seen whole: as wide as its column, and no taller than the window. */
export const alone = (m: unknown) => drawn('column', { high: 86 * ratioOf(shapeOf(m)) })

/**
 * In a frame narrower than the photograph its sides are cut off, and they are fetched all the same: the copy has to be wider than
 * the frame, or what is seen of it is soft. On a phone only by a fifth. Its points are small, and the first picture has to come soon.
 * A tablet shows it as large as a phone does, and has it whole.
 */
function cut(sizes: string, m: Size, ratio?: string) {
  const [w, h = 1] = (ratio ?? '').split('/').map(Number), more = w ? (ratioOf(m) * h) / w : 1
  if (more <= 1) return sizes
  // One place after the other: "(min-width: 900px) min(64vw, 972px)", "100vw". What is asked of the window stays as it is.
  const times = (place: string, by: number) => place.replace(/(\d+)(vw|vh|px)(?!\) )/g, (_, n, unit) => `${Math.round(n * by)}${unit}`)
  const wider = sizes.split(/, (?![^(]*\))/), phone = wider.pop()!
  if (more > 1.2 && !sizes.includes('(min-width: 600px)')) wider.push(`(min-width: 600px) ${phone}`)
  return [...wider.map((place) => times(place, more)), times(phone, Math.min(more, 1.2))].join(', ')
}

/**
 * One photograph or film from the media library. Photographs are served in AVIF and WebP at the width the
 * screen needs, over a blurred placeholder, with their real proportions so nothing shifts as they load.
 * If there is no media, nothing is rendered at all.
 * "plain" leaves the placeholder out: browsers fetch every one of them at once, which a page of sixty photographs cannot afford.
 */
export function Media({ media, sizes = drawn('column'), priority, ratio, natural, loop, className = '', zoom, caption, credit, plain }: {
  media: unknown; sizes?: string; priority?: boolean; ratio?: string; natural?: boolean; loop?: boolean; className?: string; zoom?: boolean; caption?: string | null; credit?: string | null; plain?: boolean
}) {
  const m = asMedia(media)
  if (!m?.url) return null
  if (isFilm(m)) return <Film film={m} ratio={ratio} loop={loop} className={className} sizes={sizes} priority={priority} />
  const blur = plain ? null : ((m.sizes ?? {}) as Record<string, Size>).blur?.url
  const style = { ...(ratio ? { ['--ratio' as string]: ratio } : m.width && m.height ? { ['--ratio' as string]: `${m.width} / ${m.height}` } : {}), ...(blur ? { backgroundImage: `url("${blur}")` } : {}) }
  const cls = `media${natural ? ' natural' : ''}${className ? ' ' + className : ''}`
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={sized(m.url, 1200)} srcSet={srcset(m)} sizes={cut(sizes, m, ratio)} alt={m.alt ?? ''} width={m.width ?? undefined} height={m.height ?? undefined} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async"
    style={m.focalX != null && m.focalY != null ? { objectPosition: `${m.focalX}% ${m.focalY}%` } : undefined} />
  return (
    <span className={cls} style={style} {...(zoom ? { 'data-zoom': sized(m.url, 1920, 90), 'data-caption': caption ?? m.caption ?? m.alt ?? '', 'data-credit': credit ?? m.credit ?? undefined, tabIndex: 0, role: 'button', 'aria-label': `Enlarge: ${m.alt ?? 'photograph'}` } : {})}>
      {/* React announces every picture that is not lazy, also for the pages that links lead to, and a phone would load the first picture of each. It leaves out what stands in a picture element. */}
      {priority ? <picture style={{ display: 'contents' }}>{img}</picture> : img}
    </span>
  )
}

type Credited = { media: unknown; caption?: string | null; credit?: string | null }

/** The words beneath a picture: those given where it is used, or else those kept with it in the library. */
export function Caption({ media, caption, credit }: Credited) {
  const m = asMedia(media)
  const cap = caption ?? m?.caption, by = credit ?? m?.credit
  return cap || by ? <figcaption>{cap ? <span>{tie(cap)}</span> : null}{cap && by ? ' ' : null}{by ? <span>{by}</span> : null}</figcaption> : null
}

/** A photograph or film with its caption and credit, when it has them. */
export function Figure({ media, caption, credit, ...rest }: Parameters<typeof Media>[0] & Credited) {
  if (!asMedia(media)?.url) return null
  return (
    <figure className="fig">
      <Media media={media} caption={caption} credit={credit} {...rest} />
      <Caption media={media} caption={caption} credit={credit} />
    </figure>
  )
}
