import type { Boutique } from '@/payload-types'
import { KNOWS, mapThere } from '@/lib/elsewhere'
import { Elsewhere } from './Elsewhere'

/** The map of a boutique: a button, and beneath it, once somebody has tapped, the map of Google. There is no picture before that, so until then it takes no room. */
export function MapHere({ shop }: { shop: Pick<Boutique, 'mapEmbed' | 'mapUrl' | 'name'> }) {
  const there = mapThere(shop.mapEmbed)
  return there ? <Elsewhere folded frame={{ className: 'media film', style: { '--ratio': '4 / 3' } as React.CSSProperties }} page={shop.mapUrl || there.page} player={there.player} press="Show the map" name={shop.name} title={`Map: ${shop.name}`} knows={KNOWS.Google} /> : null
}
