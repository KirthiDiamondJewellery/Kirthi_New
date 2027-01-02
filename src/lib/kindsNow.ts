import type { Payload, PayloadRequest } from 'payload'
import { kindsAmong, type KindWords } from './kinds'
import type { Lock, Order, Piece } from './orders/contract'
import { takenNow } from './orders/quote'
import { lockOf } from './orders/rules'
import { modeNow } from './selling'

/** Who has which piece just now: a buyer, a client of the house, or whoever has bought it. A trial has locks of its own beside the real ones, and the real one counts first. What a lock means says `quoteOf`. */
export async function locksNow(payload: Payload, mode: Order['mode'], req?: PayloadRequest): Promise<Map<number, Lock>> {
  const held = (await payload.find({ collection: 'orders', where: { and: [{ holdsPiece: { exists: true } }, ...(mode === 'live' ? [{ mode: { equals: mode } }] : [])] }, pagination: false, depth: 0, showHiddenFields: true, overrideAccess: true, select: { mode: true, holdsPiece: true, state: true, holdUntil: true, byTransfer: true, attempt: true }, req })).docs as Order[]
  return new Map(['test', 'live'].flatMap((of) => held.filter((o) => o.mode === of).map((o): [number, Lock] => [Number(o.holdsPiece!.replace('test-', '')), lockOf(o)])))
}

/** What has to be read of a piece to know its kind and whether it is to be had. */
export const OF_KIND = { category: true, availability: true } as const
export type OfKind = { id: number; category?: string | null; availability: Piece['availability'] }
/** The kinds in the Boutique just now, or nothing as long as there is too little to choose from. Whoever has read the published pieces or the locks already brings them along. */
export async function kindsNow(payload: Payload, words?: KindWords[] | null, { req, locks, pieces }: { req?: PayloadRequest; locks?: Map<number, Lock>; pieces?: OfKind[] } = {}) {
  const [all, held] = await Promise.all([pieces ?? payload.find({ collection: 'pieces', where: { _status: { equals: 'published' } }, limit: 5000, pagination: false, depth: 0, select: OF_KIND, overrideAccess: true, req }).then((r) => r.docs), locks ?? locksNow(payload, modeNow(), req)]), now = new Date()
  return kindsAmong(all.map((p) => ({ id: p.id, category: p.category, availability: p.availability, sold: takenNow(p, held.get(p.id) ?? null, now).why === 'sold' })), words ?? [])
}
