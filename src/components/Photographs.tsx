import { asMedia, Figure, shapeOf } from '@/components/Media'
import { photoRows } from '@/lib/photoLayout'

type Item = { id?: string | null; item: unknown; caption?: string | null; credit?: string | null }

/**
 * Photographs and films in rows, inside an element of the class "photos": a wide one across the page, two upright
 * ones side by side at the same height, one left over at its own size. Each is whole, holds its place before it
 * has loaded, and a photograph opens in the viewer.
 */
export function Photographs({ items, priority }: { items: Item[]; priority?: boolean }) {
  return photoRows(items.filter((i) => asMedia(i.item)?.url), (i) => shapeOf(i.item)).map((row, n) => {
    const across = row.items.reduce((sum, i) => sum + i.ratio, 0)
    const first = priority && n === 0
    return (
      <div key={n} className={row.wide ? 'wide' : row.items.length > 1 ? 'pair' : 'alone'}
        style={row.wide ? undefined : { ['--across' as string]: across.toFixed(3), gridTemplateColumns: row.items.map((i) => `minmax(0, ${Math.round(i.ratio * 1000)}fr)`).join(' ') }}>
        {row.items.map(({ item, ratio }, i) => (
          <Figure key={item.id ?? i} media={item.item} caption={item.caption} credit={item.credit} natural zoom plain={!first} priority={first && i === 0}
            sizes={row.wide ? '(min-width: 900px) 88vw, 100vw' : row.items.length > 1 ? `(min-width: 900px) ${Math.round((64 * ratio) / across)}vw, ${Math.round((100 * ratio) / across)}vw` : `min(${Math.round(ratio * 700)}px, 100vw)`} />
        ))}
      </div>
    )
  })
}
