import type { CollectionSlug, Field, Payload, SanitizedCollectionConfig } from 'payload'
import { everOrdered } from './orders/rules'
import { forgetSettled } from './plans'
import { kindOf, madeFrom } from './slug'

/** How long something can be brought back from the trash. The handbook says a month. */
export const TRASH_DAYS = 30
const HOUR = 3600_000

type Doc = Record<string, unknown>
const empty = (v: unknown): boolean => v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length)
/** Whether a text of the editor says anything, or holds a picture. */
const says = (n: unknown): boolean => {
  const node = n as { text?: string; type?: string; root?: unknown; children?: unknown[] } | null
  return Boolean(node && (node.text?.trim() || node.type === 'upload' || says(node.root ?? null) || node.children?.some(says)))
}

/** Whether somebody has put anything into one of these boxes. What the form fills in by itself does not count, nor what the site notes for itself where nobody sees it. */
export function touched(fields: Field[], doc: Doc | null | undefined): boolean {
  if (!doc) return false
  return fields.some((f): boolean => {
    if (f.type === 'tabs') return f.tabs.some((t) => touched(t.fields, 'name' in t && t.name ? (doc[t.name] as Doc) : doc))
    if (f.type === 'row' || f.type === 'collapsible') return touched(f.fields, doc)
    if (f.type === 'group') return touched(f.fields, 'name' in f && f.name ? (doc[f.name] as Doc) : doc)
    if (!('name' in f) || !f.name || f.type === 'ui' || f.type === 'join' || f.name === 'slug' || ('admin' in f && f.admin && 'hidden' in f.admin && f.admin.hidden)) return false
    const v = doc[f.name]
    if (f.type === 'richText') return says(v)
    if (empty(v)) return false
    const usual = 'defaultValue' in f && typeof f.defaultValue !== 'function' ? f.defaultValue : undefined
    return JSON.stringify(v) !== JSON.stringify(usual)
  })
}

/** An entry that was opened with “Create new” and left without a word in it. Payload saves it at once, before anybody types. */
const untouched = (c: SanitizedCollectionConfig, d: Doc) => !d.publishedSlug && (!d.slug || madeFrom(String(d.slug), '', kindOf(c.slug))) && !touched(c.fields, d)

/**
 * What the night clears away: what has been in the trash for a month, entries nobody ever wrote anything into, and
 * failed plans whose matter is settled. Each goes on its own, so that one that cannot go holds up none of the others.
 */
export async function clearAway(payload: Payload, now = new Date()) {
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR).toISOString()
  const drop = async (collection: string, id: number | string, why: string) => {
    try {
      await payload.delete({ collection: collection as CollectionSlug, id, trash: true, overrideAccess: true })
    } catch (e) {
      // The reason may name the pages that need it, and a page may be named after a client.
      payload.logger.warn({ collection, id, status: (e as { status?: number }).status ?? (e as Error).name }, `${why} could not be cleared away.`)
    }
  }
  for (const c of payload.config.collections) {
    const collection = c.slug as 'pages'
    if (c.trash) {
      const old = await payload.find({ collection, where: { deletedAt: { less_than: ago(TRASH_DAYS * 24) } }, trash: true, pagination: false, depth: 0, select: { title: true }, overrideAccess: true })
      // A piece with an order is never deleted for good (see staysWithOrders), so nobody need be told of it every night.
      const stays = c.slug === 'pieces' ? await everOrdered(payload, old.docs.map((d) => d.id)) : []
      for (const d of old.docs) if (!stays.includes(d.id)) await drop(c.slug, d.id, 'An entry that had been in the trash for a month')
    }
    if (typeof c.versions === 'object' && c.versions.drafts) {
      const drafts = await payload.find({ collection, where: { and: [{ _status: { equals: 'draft' } }, { createdAt: { less_than: ago(24) } }] }, draft: true, pagination: false, depth: 0, overrideAccess: true })
      for (const d of drafts.docs) if (untouched(c, d as unknown as Doc)) await drop(c.slug, d.id, 'An empty entry')
    }
  }
  await forgetSettled(payload)
}
