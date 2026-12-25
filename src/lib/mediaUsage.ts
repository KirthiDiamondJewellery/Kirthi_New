import type { Payload } from 'payload'
import { collectUploads, type Library } from './collectUploads'

export type Usage = { area: string; id: number | string; title: string; published: boolean }
type Id = number | string

const LISTS = ['media', 'documents', 'audit-log', 'problems', 'enquiries', 'redirects', 'users', 'payload-preferences', 'payload-migrations', 'payload-locked-documents', 'payload-jobs', 'payload-kv']

/** Every entry and settings page that refers to one of these files. The site is small, so each is simply read and searched. */
async function referring(payload: Payload, library: Library, ids: Id[]): Promise<Usage[]> {
  const out: Usage[] = [], wanted = new Set(ids.map(String))
  const hit = (found: Id[]) => found.some((i) => wanted.has(String(i)))
  for (const c of payload.config.collections) {
    if (LISTS.includes(c.slug)) continue
    // Both what is on the site and the newest draft: either may show the item when the other no longer does.
    const found = new Map<unknown, Usage>()
    for (const draft of c.versions?.drafts ? [false, true] : [false])
      for (let page = 1; ; page++) {
        const res = await payload.find({ collection: c.slug, depth: 0, limit: 200, page, draft, overrideAccess: true })
        for (const d of res.docs as unknown as Record<string, unknown>[])
          if (hit(collectUploads(c.fields, d, library))) found.set(d.id, { area: c.slug, id: d.id as number, title: String(d.title ?? d.name ?? d.question ?? d.source ?? d.id), published: found.get(d.id)?.published || !d._status || d._status === 'published' })
        if (!res.hasNextPage) break
      }
    out.push(...found.values())
  }
  for (const g of payload.config.globals) {
    const d = (await payload.findGlobal({ slug: g.slug, depth: 0, draft: Boolean(g.versions?.drafts), overrideAccess: true })) as unknown as Record<string, unknown>
    if (hit(collectUploads(g.fields, d, library))) out.push({ area: g.slug, id: g.slug, title: String(g.label ?? g.slug), published: true })
  }
  return out
}

/** What rests on an item in the library itself: a film whose poster frame it is, a picture that was made from it, and what rests on those. */
export async function restingOn(payload: Payload, id: Id) {
  const all = new Map<string, { id: number; filename: string; as: 'poster' | 'original' }>()
  for (let ask: Id[] = [id]; ask.length; ) {
    const { docs } = await payload.find({ collection: 'media', where: { or: [{ poster: { in: ask } }, { sourceOriginal: { in: ask } }] }, limit: 0, pagination: false, depth: 0, overrideAccess: true })
    const fresh = docs.filter((d) => !all.has(String(d.id)) && String(d.id) !== String(id))
    for (const d of fresh) all.set(String(d.id), { id: d.id, filename: d.filename ?? String(d.id), as: ask.some((a) => String(a) === String(d.poster)) ? 'poster' : 'original' })
    ask = fresh.map((d) => d.id)
  }
  return [...all.values()]
}

/** Every entry and settings page that shows an item, or shows a film or picture that rests on it. */
export async function mediaUsage(payload: Payload, id: Id): Promise<Usage[]> {
  return referring(payload, 'media', [id, ...(await restingOn(payload, id)).map((r) => r.id)])
}
export const paperUsage = (payload: Payload, id: Id) => referring(payload, 'documents', [id])
