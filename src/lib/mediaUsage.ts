import type { Payload } from 'payload'
import { collectUploads } from './collectUploads'

export type Usage = { area: string; id: number | string; title: string; published: boolean }

/** Every document and settings page that shows a media item. The site is small, so each is simply read and searched. */
export async function mediaUsage(payload: Payload, mediaId: number | string): Promise<Usage[]> {
  const out: Usage[] = []
  const same = (ids: (number | string)[]) => ids.some((i) => String(i) === String(mediaId))
  for (const c of payload.config.collections) {
    if (['media', 'documents', 'audit-log', 'enquiries', 'redirects', 'users', 'payload-preferences', 'payload-migrations', 'payload-locked-documents', 'payload-jobs', 'payload-kv'].includes(c.slug)) continue
    for (let page = 1; ; page++) {
      const res = await payload.find({ collection: c.slug, depth: 0, limit: 200, page, draft: Boolean(c.versions?.drafts), overrideAccess: true })
      for (const d of res.docs as unknown as Record<string, unknown>[])
        if (same(collectUploads(c.fields, d))) out.push({ area: c.slug, id: d.id as number, title: String(d.title ?? d.name ?? d.question ?? d.source ?? d.id), published: d._status ? d._status === 'published' : true })
      if (!res.hasNextPage) break
    }
  }
  for (const g of payload.config.globals) {
    const d = (await payload.findGlobal({ slug: g.slug, depth: 0, draft: Boolean(g.versions?.drafts), overrideAccess: true })) as unknown as Record<string, unknown>
    if (same(collectUploads(g.fields, d))) out.push({ area: g.slug, id: g.slug, title: String(g.label ?? g.slug), published: true })
  }
  return out
}
