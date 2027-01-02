import type { Payload, PayloadRequest } from 'payload'
import { collectUploads, type Library } from './collectUploads'
import { headingOf } from './heading'

export type Usage = { area: string; id: number | string; title: string; published: boolean }
type Id = number | string

const LISTS = ['media', 'documents', 'leftovers', 'audit-log', 'problems', 'enquiries', 'orders', 'order-events', 'complaints', 'redirects', 'users', 'second-steps', 'payload-preferences', 'payload-migrations', 'payload-locked-documents', 'payload-jobs', 'payload-kv']

/** One line for each entry, under the name it has now. */
function together(all: Usage[]): Usage[] {
  const out = new Map<string, Usage>()
  for (const u of all) { const key = `${u.area}:${u.id}`; out.set(key, { ...u, published: u.published || Boolean(out.get(key)?.published) }) }
  return [...out.values()]
}

/**
 * For each of these files, every entry and settings page that refers to it. The site is small, so each is simply read and
 * searched. An entry in the trash still needs its pictures and papers, so that it can be brought back whole; another
 * author can be chosen for it then.
 *
 * A rule that asks while something is being saved hands over its request: the database may have no second connection to
 * give, and what was changed a moment ago is seen only on the first. The price is that each table read stays locked until
 * the save is over: with the sections of a page in one column about six hundred, of the 6,400 a usual server has room for.
 */
async function referring(payload: Payload, library: Library, ids: Id[], req?: PayloadRequest): Promise<Map<string, Usage[]>> {
  const trash = library === 'media' || library === 'documents'
  const out = new Map<string, Usage[]>(ids.map((i) => [String(i), []]))
  const note = (found: Id[], usage: Usage) => { for (const i of found) out.get(String(i))?.push(usage) }
  for (const c of payload.config.collections) {
    // A photograph can carry the paper in which the people shown agree.
    if (LISTS.includes(c.slug) && !(library === 'documents' && c.slug === 'media')) continue
    // Both what is on the site and the newest draft: either may show the item when the other no longer does. The row of an
    // entry that is not on the site still holds an older draft, which nobody sees any more.
    for (const draft of c.versions?.drafts ? [false, true] : [false])
      for (let page = 1; ; page++) {
        const res = await payload.find({ collection: c.slug, depth: 0, limit: 200, page, draft, trash, ...(c.versions?.drafts && !draft && { where: { _status: { not_equals: 'draft' } } }), overrideAccess: true, req })
        for (const d of res.docs as unknown as Record<string, unknown>[])
          note(collectUploads(c.fields, d, library), { area: c.slug, id: d.id as number, title: `${headingOf(d)}${d.deletedAt ? ', in the trash' : ''}`, published: !d.deletedAt && (!d._status || d._status === 'published') })
        if (!res.hasNextPage) break
      }
  }
  for (const g of payload.config.globals) {
    const d = (await payload.findGlobal({ slug: g.slug, depth: 0, draft: Boolean(g.versions?.drafts), overrideAccess: true, req })) as unknown as Record<string, unknown>
    note(collectUploads(g.fields, d, library), { area: g.slug, id: g.slug, title: String(g.label ?? g.slug), published: true })
  }
  return new Map([...out].map(([i, all]) => [i, together(all)]))
}

/** What rests on an item in the library itself: a film whose poster frame it is, a picture that was made from it, and what rests on those. */
export async function restingOn(payload: Payload, id: Id, req?: PayloadRequest) {
  const all = new Map<string, { id: number; filename: string; as: 'poster' | 'original' }>()
  for (let ask: Id[] = [id]; ask.length; ) {
    const { docs } = await payload.find({ collection: 'media', where: { or: [{ poster: { in: ask } }, { sourceOriginal: { in: ask } }] }, limit: 0, pagination: false, depth: 0, overrideAccess: true, req })
    const fresh = docs.filter((d) => !all.has(String(d.id)) && String(d.id) !== String(id))
    for (const d of fresh) all.set(String(d.id), { id: d.id, filename: d.filename ?? String(d.id), as: ask.some((a) => String(a) === String(d.poster)) ? 'poster' : 'original' })
    ask = fresh.map((d) => d.id)
  }
  return [...all.values()]
}

/** For each of these items, every entry and settings page that shows it, or shows a film or picture that rests on it. The entries are read once, however many items are asked about. */
export async function mediaUsages(payload: Payload, ids: Id[], req?: PayloadRequest): Promise<Map<string, Usage[]>> {
  const families = new Map<string, Id[]>()
  for (const id of ids) families.set(String(id), [id, ...(await restingOn(payload, id, req)).map((r) => r.id)])
  const used = await referring(payload, 'media', [...families.values()].flat(), req)
  return new Map([...families].map(([id, all]) => [id, together(all.flatMap((i) => used.get(String(i)) ?? []))]))
}
export const mediaUsage = async (payload: Payload, id: Id, req?: PayloadRequest) => (await mediaUsages(payload, [id], req)).get(String(id)) ?? []
export const paperUsage = async (payload: Payload, id: Id, req?: PayloadRequest) => (await referring(payload, 'documents', [id], req)).get(String(id)) ?? []
/** The entries and settings pages that need an author, or show a testimonial. */
export const usageOf = async (payload: Payload, library: 'authors' | 'testimonials', id: Id, req?: PayloadRequest) => (await referring(payload, library, [id], req)).get(String(id)) ?? []
