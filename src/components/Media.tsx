import { preload } from 'react-dom'
import { sourceOf } from '@/lib/pictures'
import { tie } from '@/lib/text'
import type { Media as MediaDoc } from '@/payload-types'

type Size = { url?: string | null; width?: number | null; height?: number | null }
const WIDTHS = [640, 828, 1200, 1920] as const

export const asMedia = (m: unknown): MediaDoc | null => (m && typeof m === 'object' && 'url' in m ? (m as MediaDoc) : null)
export const isFilm = (m: MediaDoc | null) => Boolean(m?.mimeType?.startsWith('video/'))
/** What a photograph shows, or the poster frame of a film: for a list, a sharing image, or anywhere nothing should play. */
export const stillOf = (m: unknown): MediaDoc | null => { const x = asMedia(m); return isFilm(x) ? asMedia(x!.poster) : x }
export const firstStill = (items: { item?: unknown }[] | null | undefined) => (items ?? []).map((i) => stillOf(i.item)).find((m) => m?.url) ?? null
/** The proportions of a photograph. A film has those of its poster frame, which is a real frame of it. */
export const shapeOf = (m: unknown): Size | null => stillOf(m) ?? (isFilm(asMedia(m)) ? { width: 16, height: 9 } : null)

/** The image service makes each width on first request, in AVIF or WebP as the browser prefers, and keeps it. */
const sized = (url: string, w: number) => `/_next/image?url=${encodeURIComponent(sourceOf(url))}&w=${w}&q=75`
const srcset = (m: MediaDoc) => WIDTHS.filter((w, i) => i === 0 || !m.width || w <= m.width * 1.5).map((w) => `${sized(m.url!, w)} ${w}w`).join(', ')

/**
 * One photograph or film from the media library. Photographs are served in AVIF and WebP at the width the
 * screen needs, over a blurred placeholder, with their real proportions so nothing shifts as they load.
 * Film never plays with sound by itself. If there is no media, nothing is rendered at all.
 * "plain" leaves the placeholder out: browsers fetch every one of them at once, which a page of sixty photographs cannot afford.
 */
export function Media({ media, sizes = '(min-width: 900px) 50vw, 100vw', priority, ratio, natural, loop, className = '', zoom, caption, credit, plain }: {
  media: unknown; sizes?: string; priority?: boolean; ratio?: string; natural?: boolean; loop?: boolean; className?: string; zoom?: boolean; caption?: string | null; credit?: string | null; plain?: boolean
}) {
  const m = asMedia(media)
  if (!m?.url) return null
  const blur = plain ? null : ((m.sizes ?? {}) as Record<string, Size>).blur?.url
  const shape = shapeOf(m)
  const style = { ...(ratio ? { ['--ratio' as string]: ratio } : shape?.width && shape.height ? { ['--ratio' as string]: `${shape.width} / ${shape.height}` } : {}), ...(blur ? { backgroundImage: `url("${blur}")` } : {}) }
  const cls = `media${natural && !isFilm(m) ? ' natural' : ''}${className ? ' ' + className : ''}`
  if (isFilm(m)) {
    const still = stillOf(m)?.url
    const poster = still ? sized(still, 1200) : undefined
    if (priority && poster) preload(poster, { as: 'image', fetchPriority: 'high' })
    return (
      <span className={cls} style={style}>
        {loop
          ? <video src={m.url} poster={poster} muted loop playsInline autoPlay preload="metadata" aria-label={m.alt ?? undefined} />
          : <video src={m.url} poster={poster} controls playsInline preload="none" aria-label={m.alt ?? undefined} />}
      </span>
    )
  }
  // The first picture on a page is announced in the page head, so the browser fetches it before anything else it finds.
  if (priority) preload(sized(m.url, 1200), { as: 'image', imageSrcSet: srcset(m), imageSizes: sizes, fetchPriority: 'high' })
  return (
    <span className={cls} style={style} {...(zoom ? { 'data-zoom': sized(m.url, 1920), 'data-caption': caption ?? m.caption ?? m.alt ?? '', 'data-credit': credit ?? m.credit ?? undefined, tabIndex: 0, role: 'button', 'aria-label': `Enlarge: ${m.alt ?? 'photograph'}` } : {})}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sized(m.url, 1200)} srcSet={srcset(m)} sizes={sizes} alt={m.alt ?? ''} width={m.width ?? undefined} height={m.height ?? undefined} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async"
        style={m.focalX != null && m.focalY != null ? { objectPosition: `${m.focalX}% ${m.focalY}%` } : undefined} />
    </span>
  )
}

type Credited = { media: unknown; caption?: string | null; credit?: string | null }

/** The words beneath a picture: those given where it is used, or else those kept with it in the library. */
export function Caption({ media, caption, credit }: Credited) {
  const m = asMedia(media)
  const cap = caption ?? m?.caption, by = credit ?? m?.credit
  return cap || by ? <figcaption>{cap ? <span>{tie(cap)}</span> : null}{by ? <span>{by}</span> : null}</figcaption> : null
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
