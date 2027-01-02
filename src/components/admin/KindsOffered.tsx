import type { Payload } from 'payload'
import { FIRST_KINDS, kindKey } from '@/lib/kinds'
import { Offers } from './Offers'

/** Beneath the box for the kind of a piece: the words that are in use, and the first list, each kind once. What is typed is completed from it, and any other word stays as it is. */
export async function KindsOffered({ payload }: { payload: Payload }) {
  const { docs } = await payload.find({ collection: 'pieces', draft: true, limit: 2000, pagination: false, depth: 0, select: { category: true }, overrideAccess: true })
  const all = [...FIRST_KINDS, ...docs.map((d) => d.category?.trim() ?? '').filter(Boolean).sort((a, b) => a.localeCompare(b, 'en'))]
  return <Offers words={all.filter((w, i) => kindKey(w) && all.findIndex((o) => kindKey(o) === kindKey(w)) === i)} />
}
export default KindsOffered
