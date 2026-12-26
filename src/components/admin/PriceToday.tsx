import type { UIFieldServerProps } from 'payload'
import { orderWaits } from '@/hooks/pieces'
import { isFree } from '@/lib/orders/rules'
import type { Order } from '@/lib/orders/contract'
import { modeNow } from '@/lib/selling'
import { PricePreview } from './PricePreview'

/** The price beneath the figures of a piece. The form does not know whether the piece is sold, or whether somebody is paying for it just now, so that is asked here. */
export async function PriceToday({ id, payload }: UIFieldServerProps) {
  const now = new Date(), real = modeNow() === 'live' ? [{ mode: { equals: 'live' } }] : []
  const taken = id ? (await payload.find({ collection: 'orders', where: { and: [{ piece: { equals: id } }, { or: [{ holdsPiece: { exists: true } }, { state: { equals: 'awaiting' } }] }, ...real] }, pagination: false, depth: 0, showHiddenFields: true, overrideAccess: true })).docs.filter((o) => !isFree(o as Order, now)) as Order[] : []
  return <PricePreview sold={taken.some((o) => o.state !== 'awaiting' && o.state !== 'held')} waits={taken.filter((o) => o.state === 'awaiting').map((o) => orderWaits(o, now))} />
}
export default PriceToday
