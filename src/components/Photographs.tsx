import type { CSSProperties } from 'react'
import { asMedia, Figure, shapeOf } from '@/components/Media'
import { isWide, photoRows, ratioOf, type PhotoRow } from '@/lib/photoLayout'

type Item = { id?: string | null; item?: unknown; caption?: string | null; credit?: string | null }

/** One row, inside an element of the class "photos": a picture by itself, or two side by side at the same height. Each is whole. */
export function Row({ items, wide, priority }: PhotoRow<Item> & { priority?: boolean }) {
  const ratios = items.map((i) => ratioOf(shapeOf(i.item)))
  const across = ratios.reduce((sum, r) => sum + r, 0)
  const two = items.length > 1
  return (
    <div className={[wide && 'wide', two && 'pair', !wide && !two && 'alone', !two && !isWide(shapeOf(items[0]!.item)) && 'upright'].filter(Boolean).join(' ')}
      style={{ '--across': across.toFixed(3), '--cols': ratios.map((r) => `minmax(0, ${Math.round(r * 1000)}fr)`).join(' ') } as CSSProperties}>
      {items.map((i, n) => {
        const share = ratios[n]! / across
        return (
          <Figure key={i.id ?? n} media={i.item} caption={i.caption} credit={i.credit} natural zoom plain={!priority} priority={priority && n === 0}
            sizes={two || wide ? `(min-width: 900px) ${Math.round((wide ? 88 : 64) * share)}vw, ${wide ? 100 : Math.round(100 * share)}vw` : `min(${Math.round(across * 700)}px, 100vw)`} />
        )
      })}
    </div>
  )
}

/** Photographs and films in rows. Each holds its place before it has loaded, and a photograph opens in the viewer. */
export const Photographs = ({ items, priority }: { items: Item[]; priority?: boolean }) =>
  photoRows(items.filter((i) => asMedia(i.item)?.url), (i) => shapeOf(i.item)).map((row, n) => <Row key={n} {...row} priority={priority && n === 0} />)
