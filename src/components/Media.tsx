import { preload } from 'react-dom'
import type { Media as MediaDoc } from '@/payload-types'

type Size = { url?: string | null; width?: number | null; height?: number | null }
const WIDTHS = [640, 828, 1200, 1920] as const
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')

export const asMedia = (m: unknown): MediaDoc | null => (m && typeof m === 'object' && 'url' in m ? (m as MediaDoc) : null)
export const isFilm = (m: MediaDoc | null) => Boolean(m?.mimeType?.startsWith('video/'))

/** The image service makes each width on first request, in AVIF or WebP as the browser prefers, and keeps it. */
const sized = (url: string, w: number) => `/_next/image?url=${encodeURIComponent(SITE && url.startsWith(SITE + '/') ? url.slice(SITE.length) : url)}&w=${w}&q=75`
const srcset = (m: MediaDoc) => WIDTHS.filter((w, i) => i === 0 || !m.width || w <= m.width * 1.5).map((w) => `${sized(m.url!, w)} ${w}w`).join(', ')

/**
 * One photograph or film from the media library. Photographs are served in AVIF and WebP at the width the
 * screen needs, over a blurred placeholder, with their real proportions so nothing shifts as they load.
 * Film never plays with sound by itself. If there is no media, nothing is rendered at all.
 */
export function Media({ media, sizes = '(min-width: 900px) 50vw, 100vw', priority, ratio, natural, loop, className = '', zoom }: {
  media: unknown; sizes?: string; priority?: boolean; ratio?: string; natural?: boolean; loop?: boolean; className?: string; zoom?: boolean
}) {
  const m = asMedia(media)
  if (!m?.url) return null
  const blur = ((m.sizes ?? {}) as Record<string, Size>).blur?.url
  const style = { ...(ratio ? { ['--ratio' as string]: ratio } : m.width && m.height ? { ['--ratio' as string]: `${m.width} / ${m.height}` } : {}), ...(blur ? { backgroundImage: `url(${blur})` } : {}) }
  const cls = `media${natural ? ' natural' : ''}${className ? ' ' + className : ''}`
  if (isFilm(m)) {
    const poster = asMedia(m.poster)?.url ?? undefined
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
    <span className={cls} style={style} {...(zoom ? { 'data-zoom': sized(m.url, 1920), 'data-caption': m.caption ?? m.alt ?? '', tabIndex: 0, role: 'button', 'aria-label': `Enlarge: ${m.alt ?? 'photograph'}` } : {})}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sized(m.url, 1200)} srcSet={srcset(m)} sizes={sizes} alt={m.alt ?? ''} width={m.width ?? undefined} height={m.height ?? undefined} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async"
        style={m.focalX != null && m.focalY != null ? { objectPosition: `${m.focalX}% ${m.focalY}%` } : undefined} />
    </span>
  )
}

/** A photograph or film with its caption and credit, when it has them. */
export function Figure({ media, caption, credit, ...rest }: Parameters<typeof Media>[0] & { caption?: string | null; credit?: string | null }) {
  const m = asMedia(media)
  if (!m?.url) return null
  const cap = caption ?? m.caption
  const by = credit ?? m.credit
  return (
    <figure className="fig">
      <Media media={m} {...rest} />
      {cap || by ? <figcaption>{cap ? <span>{cap}</span> : null}{by ? <span className="mono">{by}</span> : null}</figcaption> : null}
    </figure>
  )
}
