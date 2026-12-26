import type { CollectionBeforeChangeHook, PayloadRequest, TextFieldSingleValidation, Where } from 'payload'
import { wasLive } from '@/lib/live'
import { andList } from '@/lib/text'
import type { Piece } from '@/payload-types'

/** As it is engraved: in capitals. Between two of them stand a comma and a space. */
export const tidyHuid = ({ value }: { value?: unknown }) => String(value ?? '').toUpperCase().split(/[\s,;]+/).filter(Boolean).join(', ') || null
export const isHuid: TextFieldSingleValidation = (v) => !v || /^[A-Z0-9]{6}(, ?[A-Z0-9]{6})*$/.test(v) || 'A HUID has six letters or digits, for example AB12CD. Between two of them stands a comma.'

/** One page, one thing: the number of a hallmark or of a certificate that stands on another piece of the site means that one piece has two pages, and could be sold twice. */
async function elsewhere(req: PayloadRequest, piece: Partial<Piece>) {
  const { id, huid, certificateNumber: number, certificateLab: lab } = piece
  const other = async (where: Where) => (await req.payload.find({ collection: 'pieces', where: { and: [{ _status: { equals: 'published' } }, ...(id ? [{ id: { not_equals: id } }] : []), where] }, limit: 1, depth: 0, select: { name: true, slug: true }, overrideAccess: true, req })).docs[0]
  const says = (what: string, on?: Pick<Piece, 'name' | 'slug'>) => (on ? [`This ${what} already stands on “${on.name}” (/shop/${on.slug}). One piece can have only one page.`] : [])
  return [
    ...(huid ? says('HUID', await other({ or: huid.split(', ').map((one) => ({ huid: { contains: one } })) })) : []),
    // Two laboratories may give the same number to two stones.
    ...(number?.trim() ? says('certificate number', await other({ and: [{ certificateNumber: { equals: number } }, ...(lab ? [{ or: [{ certificateLab: { equals: lab } }, { certificateLab: { exists: false } }] }] : [])] })) : []),
  ]
}

/** What a piece needs before it goes on the site, besides the rules for every page. */
export async function pieceProblems(req: PayloadRequest, data: Record<string, unknown>): Promise<string[]> {
  const piece = data as Partial<Piece>, before = piece.id ? (wasLive(req, 'pieces', piece.id)?.price as number | null) : null
  const unsaid = (piece.stones ?? []).flatMap((s, i) => (/diamond/i.test(s.type ?? '') && !s.origin ? [`row ${i + 1}`] : []))
  // A slip of a finger is a person's. What the site saves by itself was typed by nobody.
  const again = req.user && piece.price && piece.priceAgain !== piece.price && (!before || Math.abs(piece.price - before) > before / 5)
  return [
    ...(await elsewhere(req, piece)),
    ...(unsaid.length ? [`Say of each diamond whether it is natural or laboratory-grown: Stones, ${andList(unsaid)}.`] : []),
    ...(again ? ['Please type the fixed price a second time. It is new, or differs by more than a fifth from the last one.'] : []),
  ]
}

/** The second price has done its work once the piece is on the site. Left standing, it would say yes to a later slip. */
export const priceSaidTwice: CollectionBeforeChangeHook = ({ data }) => (data._status === 'published' ? { ...data, priceAgain: null } : data)
