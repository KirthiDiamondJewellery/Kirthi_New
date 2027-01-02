import { sql } from '@payloadcms/db-postgres/drizzle'
import { APIError, type CollectionBeforeChangeHook, type CollectionBeforeDeleteHook, type PayloadRequest, type TextFieldSingleValidation } from 'payload'
import { savesDraft } from '@/lib/draftSave'
import { idOf } from '@/lib/eachBox'
import { wasLive } from '@/lib/live'
import { everOrdered, holderOf, isFree } from '@/lib/orders/rules'
import { moment } from '@/lib/orders/words'
import { modeNow } from '@/lib/selling'
import { andList } from '@/lib/text'
import { sidesProblem } from '@/lib/turning'
import type { Order, Piece } from '@/payload-types'

/** As it is engraved: in capitals. Between two of them stand a comma and a space. */
export const tidyHuid = ({ value }: { value?: unknown }) => String(value ?? '').toUpperCase().split(/[\s,;]+/).filter(Boolean).join(', ') || null
/** The number of a certificate without the blanks that come along when it is copied from somewhere: with one of them it would seem to be another number. */
export const tidyNumber = ({ value }: { value?: unknown }) => String(value ?? '').trim().replace(/\s+/g, ' ') || null
const huidsOf = (p: Partial<Piece>) => p.huid?.split(', ') ?? []
export const isHuid: TextFieldSingleValidation = (v) =>
  !v || (!/^[A-Z0-9]{6}(, ?[A-Z0-9]{6})*$/.test(v) ? 'A HUID has six letters or digits, for example AB12CD. Between two of them stands a comma.' : new Set(v.split(/, ?/)).size === v.split(/, ?/).length || 'The same HUID stands here twice. Each part has one of its own.')

/** The letters and digits of a certificate number. With a blank or a hyphen in it, or in small letters, it is the same one. */
const signsOf = (p: Partial<Piece>) => p.certificateNumber?.toUpperCase().replace(/[^A-Z0-9]/g, '') ?? ''
/** Two laboratories may give the same number to two stones. */
const sameReport = (a: Partial<Piece>, b: Partial<Piece>) => signsOf(a) !== '' && signsOf(a) === signsOf(b) && (!a.certificateLab || !b.certificateLab || a.certificateLab === b.certificateLab)
/** One page, one thing: the number of a hallmark or of a certificate that stands on another piece of the site means that one piece has two pages, and could be sold twice. */
async function elsewhere(req: PayloadRequest, piece: Partial<Piece>) {
  const numbers = [...huidsOf(piece), signsOf(piece)].filter(Boolean).sort()
  if (!numbers.length) return []
  // Pieces that go on the site together, from the list, are asked at the same time, and none of them is there yet. So each is told of those before it.
  const several = req.context.several as { pieces?: Partial<Piece>[] } | null | undefined, before = several?.pieces ?? []
  if (several) several.pieces = [...before, piece]
  // Two people at once, or two plans for one minute: the second waits here until the first piece is on the site.
  const db = req.payload.db.sessions?.[String(await req.transactionID)]?.db as { execute: (q: unknown) => Promise<unknown> } | undefined
  for (const number of numbers) await db?.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`piece ${number}`}))`)
  const { docs } = await req.payload.find({ collection: 'pieces', where: { and: [{ _status: { equals: 'published' } }, { or: [{ huid: { exists: true } }, { certificateNumber: { exists: true } }] }] }, pagination: false, depth: 0, select: { name: true, slug: true, huid: true, certificateNumber: true, certificateLab: true }, overrideAccess: true, req })
  const others = [...before, ...docs].filter((o) => o.id !== piece.id)
  const says = (what: string, on?: Partial<Piece>) => (on ? [`This ${what} already stands on “${on.name}” (/shop/${on.slug}). One piece can have only one page.`] : [])
  return [...says('HUID', others.find((o) => huidsOf(o).some((one) => huidsOf(piece).includes(one)))), ...says('certificate number', others.find((o) => sameReport(o, piece)))]
}

/** The fixed price a piece had on the site last. One that was taken off and comes back at that price has no new one. */
async function lastPrice(req: PayloadRequest, id: number) {
  const live = wasLive(req, 'pieces', id)
  if (live) return live.price as number | null
  const { docs: [last] } = await req.payload.findVersions({ collection: 'pieces', where: { and: [{ parent: { equals: id } }, { 'version._status': { equals: 'published' } }] }, sort: '-updatedAt', limit: 1, depth: 0, trash: true, overrideAccess: true, req })
  return last?.version.price ?? null
}

/** What a piece needs before it goes on the site, besides the rules for every page. */
export async function pieceProblems(req: PayloadRequest, data: Record<string, unknown>): Promise<string[]> {
  const piece = data as Partial<Piece>
  const unsaid = (piece.stones ?? []).flatMap((s, i) => (/diamond/i.test(s.type ?? '') && !s.origin ? [`row ${i + 1}`] : []))
  // A slip of a finger is a person's. What the site saves by itself was typed by nobody.
  const round = (piece.spin ?? []).map((i) => idOf(i.item)).filter((i) => i !== null)
  const found = round.length ? (await req.payload.find({ collection: 'media', where: { id: { in: round } }, pagination: false, depth: 0, select: { width: true, height: true }, overrideAccess: true, req })).docs : []
  const uneven = sidesProblem(round.map((i) => found.find((m) => m.id === i) ?? {}))
  const typed = req.user && piece.price && piece.priceAgain !== piece.price ? piece.price : null, before = typed && piece.id ? await lastPrice(req, piece.id) : null
  const again = typed && (!before || Math.abs(typed - before) > before / 5)
  return [
    ...(await elsewhere(req, piece)),
    ...(uneven ? [uneven] : []),
    ...(unsaid.length ? [`Say of each diamond whether it is natural or laboratory-grown: Stones, ${andList(unsaid)}.`] : []),
    ...(again ? ['Please type the fixed price a second time. It is new, or differs by more than a fifth from the last one.'] : []),
  ]
}

/** The second price has done its work once the piece is on the site. Left standing, it would say yes to a later slip. */
export const priceSaidTwice: CollectionBeforeChangeHook = ({ data }) => (data._status === 'published' ? { ...data, priceAgain: null } : data)

const no = (says: string) => new APIError(says, 400, undefined, true)
/** " until 14:35 on 26 December", or nothing once that is over. */
const until = (iso: string | null | undefined, now: Date) => (iso && new Date(iso) > now ? ` until ${moment(new Date(iso))}` : '')
/** "Order 7KQ2M9XRTW is waiting for payment until 14:35 on 26 December." `at` is the address of its screen, for whoever has to end it. */
export const orderWaits = (o: Pick<Order, 'reference' | 'payBy'>, now: Date, at = '') => `Order ${o.reference}${at && ` (${at})`} is waiting for payment${until(o.payBy, now)}.`

/**
 * A piece that somebody can still pay for, or that is held for a client, stays where it is until that has ended, whoever
 * takes it down: a person, the trash or a plan. A free one is taken down on a tab of its own, because mostly it has been
 * sold, and then that has to be said. Of a piece made to order nobody asks this, and of a sold one it is known.
 */
export const staysWhileTaken: CollectionBeforeChangeHook = async ({ context, data, originalDoc, req }) => {
  const id = originalDoc?.id as number | undefined, trashed = Boolean(data.deletedAt && !originalDoc?.deletedAt), live = id ? wasLive(req, 'pieces', id) : null
  if (!id || !(trashed || (live && data._status === 'draft' && !savesDraft(req, data._status)))) return data
  const now = new Date(), holder = await holderOf(req.payload, id, modeNow(), req)
  if (isFree(holder, now)) {
    if (!trashed && req.payloadAPI !== 'local' && !context.takenOff && live!.availability !== 'made-to-order')
      throw no('Has it been sold? Then press “Sold in the boutique” on the tab “Sold or held”. If it is only to be hidden, press “Take it off the site” there.')
  } else if (holder!.state === 'awaiting') throw no(`${orderWaits(holder!, now, `/admin/collections/orders/${holder!.id}`)} End it first.`)
  else if (holder!.state === 'held') throw no(`It is held for a client${until(holder!.holdUntil, now)}. End the hold first (/admin/collections/pieces/${id}/now).`)
  return data
}
/** “Take it off the site” on that tab. Nothing is sold by it. The tab gives its own name, or a form that stands open elsewhere would take this for its own “Unpublish” and could put the piece back (see olderScreen.ts). */
export const takeOffTheSite = (req: PayloadRequest, id: number) =>
  req.payload.update({ collection: 'pieces', id, data: { _status: 'draft', savedFrom: 'Sold or held' }, depth: 0, req, user: req.user, overrideAccess: false, context: { takenOff: true } })

/** The papers of a sale name their piece for years, so it is never deleted for good while there is an order. */
export const staysWithOrders: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (!(await everOrdered(req.payload, [id], req)).length) return
  const { deletedAt } = await req.payload.findByID({ collection: 'pieces', id, depth: 0, trash: true, select: { deletedAt: true }, overrideAccess: true, req })
  throw no(deletedAt ? 'This piece has an order, so it stays in the trash.' : 'This piece has an order. Take it off the site instead.')
}
