import { asMedia } from '@/components/Media'
import { ratioOf } from '@/lib/photoLayout'
import { sized } from '@/lib/pictures'

/** What the image service makes: its own small widths, and those of photographs (next.config.ts). */
const WIDTHS = [32, 48, 64, 96, 128, 256, 384, 640, 828]

/**
 * A logo from the media library, drawn small: as high as its place asks for, and a very wide one no wider than "most". It keeps its
 * proportions, and its ground stays clear when it has none. No more of it is fetched than is shown. "narrow" is its place on a phone.
 */
export function Sign({ media, alt, className, high, most, narrow, late }: { media: unknown; alt: string; className: string; high: number; most: number; narrow?: string; late?: boolean }) {
  const m = asMedia(media)
  if (!m?.url) return null
  const wide = Math.ceil(Math.min(high * ratioOf(m), most)), sizes = narrow ? `(min-width: 900px) ${wide}px, min(${wide}px, ${narrow})` : `${wide}px`
  const widths = WIDTHS.filter((w, i) => w <= wide * 3 || (WIDTHS[i - 1] ?? 0) < wide * 3)
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={sized(m.url, widths.find((w) => w >= wide * 2) ?? widths.at(-1)!)} srcSet={widths.map((w) => `${sized(m.url!, w)} ${w}w`).join(', ')} sizes={sizes} alt={alt} width={m.width ?? undefined} height={m.height ?? undefined} loading={late ? 'lazy' : undefined} decoding="async" />
}
