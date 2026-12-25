import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'
import { savesDraft } from '@/lib/draftSave'
import { wasLive } from '@/lib/live'

const titleOf = (doc: Record<string, unknown>) => String(doc.title ?? doc.name ?? doc.question ?? doc.filename ?? doc.email ?? doc.from ?? doc.id ?? '')

async function write(req: Parameters<CollectionAfterChangeHook>[0]['req'], entry: Record<string, unknown>) {
  try {
    await req.payload.create({ collection: 'audit-log', data: { ...entry, user: req.user?.id ?? null, userEmail: req.user?.email ?? 'system', at: new Date().toISOString() } as never, req, overrideAccess: true })
  } catch (e) {
    req.payload.logger.error({ err: e }, 'audit log write failed')
  }
}

export const auditChange: CollectionAfterChangeHook = async ({ doc, operation, collection, req }) => {
  // Autosaves are not decisions; only deliberate saves are recorded.
  if (collection.slug === 'audit-log' || String(req.query?.autosave) === 'true') return doc
  const takenDown = operation === 'update' && doc._status === 'draft' && !savesDraft(req, doc._status) && wasLive(req, collection.slug, doc.id)
  const action = operation === 'create' ? 'created' : doc._status === 'published' ? 'published' : takenDown ? 'unpublished' : 'updated'
  await write(req, { action, area: collection.slug, document: String(doc.id), title: titleOf(doc) })
  return doc
}
export const auditDelete: CollectionAfterDeleteHook = async ({ doc, collection, req }) => {
  if (collection.slug !== 'audit-log') await write(req, { action: 'deleted', area: collection.slug, document: String(doc.id), title: titleOf(doc) })
  return doc
}
export const auditGlobal: GlobalAfterChangeHook = async ({ doc, global, req }) => {
  await write(req, { action: 'updated', area: global.slug, document: global.slug, title: String(global.label ?? global.slug) })
  return doc
}
