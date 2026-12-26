import type { CSSProperties } from 'react'
import { asMedia, drawn, Figure, shapeOf, type Room } from '@/components/Media'
import { isWide, photoRows, ratioOf, type PhotoRow } from '@/lib/photoLayout'

type Item = { id?: string | null; item?: unknown; caption?: string | null; credit?: string | null }

/** One row, inside an element of the class "photos": a picture by itself, or two side by side at the same height. Each is whole. "room" is what a wide one has. */
export function Row({ items, wide, room = 'page', priority }: PhotoRow<Item> & { room?: Room; priority?: boolean }) {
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
            sizes={two || wide ? drawn(wide ? room : 'column', { share, phone: wide ? 100 : Math.round(100 * share) }) : `min(${Math.round(across * 700)}px, 100vw)`} />
        )
      })}
    </div>
  )
}

/** Photographs and films in rows. Each holds its place before it has loaded, and a photograph opens in the viewer. */
export const Photographs = ({ items, room, priority }: { items: Item[]; room?: Room; priority?: boolean }) =>
  photoRows(items.filter((i) => asMedia(i.item)?.url), (i) => shapeOf(i.item)).map((row, n) => <Row key={n} {...row} room={room} priority={priority && n === 0} />)
