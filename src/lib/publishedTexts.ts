import type { Field, Payload } from 'payload'
import { scanDocument } from './bannedVocabulary'
import { isLeftOver } from './placeOf'

export type Found = { area: string; id: number | string; title: string; words: string[]; link: string }

/** Lists that never reach a page: the site's own notes, and what only staff read. */
const STAFF_ONLY = ['audit-log', 'problems', 'leftovers', 'enquiries', 'orders', 'order-events', 'complaints', 'redirects', 'users', 'second-steps', 'documents', 'payload-preferences', 'payload-migrations', 'payload-locked-documents', 'payload-jobs', 'payload-kv']
const NOTES = ['peopleShown', 'usageRights', 'aiNote', 'aiTool', 'source', 'album']

/** The texts visitors can read that hold one of these words. A word is often banned long after it was written. */
export async function bannedInPublished(payload: Payload, words: string[]): Promise<Found[]> {
  const out: Found[] = []
  if (!words.length) return out
  const look = (area: string, fields: Field[], d: Record<string, unknown>, title: string, link: string) => {
    const hits = [...new Set(scanDocument(Object.fromEntries(Object.entries(d).filter(([k]) => !NOTES.includes(k) && !(k === 'tags' && area === 'media'))), words).filter((h) => !isLeftOver(fields, d, h.path)).map((h) => h.term))]
    if (hits.length) out.push({ area, id: (d.id as number) ?? area, title, words: hits, link })
  }
  for (const c of payload.config.collections) {
    if (STAFF_ONLY.includes(c.slug)) continue
    for (let page = 1; ; page++) {
      const res = await payload.find({ collection: c.slug, where: c.versions?.drafts ? { _status: { equals: 'published' } } : {}, depth: 0, limit: 200, page, overrideAccess: true })
      for (const d of res.docs as unknown as Record<string, unknown>[]) look(c.slug, c.fields, d, String(d.title ?? d.name ?? d.question ?? d.filename ?? d.source ?? d.id), `/admin/collections/${c.slug}/${d.id}`)
      if (!res.hasNextPage) break
    }
  }
  for (const g of payload.config.globals) {
    if (['banned-vocabulary', 'verification', 'gold-rate'].includes(g.slug)) continue
    look(g.slug, g.fields, (await payload.findGlobal({ slug: g.slug, depth: 0, overrideAccess: true })) as unknown as Record<string, unknown>, String(g.label ?? g.slug), `/admin/globals/${g.slug}`)
  }
  return out
}
