import type { Payload } from 'payload'
import { collectUploads, type Library } from './collectUploads'

export type Usage = { area: string; id: number | string; title: string; published: boolean }

/** Every document and settings page that uses a file. The site is small, so each is simply read and searched. */
async function inContent(payload: Payload, fileId: number | string, library: Library): Promise<Usage[]> {
  const out: Usage[] = []
  const same = (ids: (number | string)[]) => ids.some((i) => String(i) === String(fileId))
  for (const c of payload.config.collections) {
    if (['media', 'documents', 'audit-log', 'enquiries', 'redirects', 'users', 'payload-preferences', 'payload-migrations', 'payload-locked-documents', 'payload-jobs', 'payload-kv'].includes(c.slug)) continue
    // Both what is on the site and the newest draft: either may show the item when the other no longer does.
    const found = new Map<unknown, Usage>()
    for (const draft of c.versions?.drafts ? [false, true] : [false])
      for (let page = 1; ; page++) {
        const res = await payload.find({ collection: c.slug, depth: 0, limit: 200, page, draft, overrideAccess: true })
        for (const d of res.docs as unknown as Record<string, unknown>[])
          if (same(collectUploads(c.fields, d, library))) found.set(d.id, { area: c.slug, id: d.id as number, title: String(d.title ?? d.name ?? d.question ?? d.source ?? d.id), published: found.get(d.id)?.published || !d._status || d._status === 'published' })
        if (!res.hasNextPage) break
      }
    out.push(...found.values())
  }
  for (const g of payload.config.globals) {
    const d = (await payload.findGlobal({ slug: g.slug, depth: 0, draft: Boolean(g.versions?.drafts), overrideAccess: true })) as unknown as Record<string, unknown>
    if (same(collectUploads(g.fields, d, library))) out.push({ area: g.slug, id: g.slug, title: String(g.label ?? g.slug), published: true })
  }
  return out
}

/** Where a photograph or film appears. The still picture of a film appears wherever the film does. */
export async function mediaUsage(payload: Payload, mediaId: number | string): Promise<Usage[]> {
  const out = await inContent(payload, mediaId, 'media')
  const films = await payload.find({ collection: 'media', where: { poster: { equals: mediaId } }, limit: 100, depth: 0, overrideAccess: true })
  for (const film of films.docs) out.push({ area: 'media', id: film.id, title: film.title || film.filename || String(film.id), published: (await inContent(payload, film.id, 'media')).some((u) => u.published) })
  return out
}

/** The entries a paper belongs to: a certificate to its piece, a signed consent to its story or commission. */
export const paperUsage = (payload: Payload, paperId: number | string) => inContent(payload, paperId, 'documents')
