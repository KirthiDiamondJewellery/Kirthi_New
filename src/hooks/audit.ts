import { APIError, type CollectionAfterChangeHook, type CollectionAfterDeleteHook, type GlobalAfterChangeHook, isolateObjectProperty } from 'payload'
import { savesDraft } from '@/lib/draftSave'
import { dayInWords } from '@/lib/india'
import { wasLive } from '@/lib/live'

// The log is never erased, so it holds no client's name: whatever may carry one is known here by its kind and number.
const NAMELESS: Record<string, string> = { enquiries: 'Enquiry', 'bridal-stories': 'Bridal story', 'case-studies': 'Commission', testimonials: 'Testimonial', documents: 'Paper', complaints: 'Complaint' }
const titleOf = (doc: Record<string, unknown>, area: string) => {
  const people = area === 'media' && doc.peopleShown ? `${String(doc.mimeType).startsWith('video/') ? 'Film' : 'Photograph'} of people` : null
  // A story that got a new address leaves its old one behind, and that is often a name.
  const old = area === 'redirects' && /^\/(brides|bespoke)\//.test(String(doc.from)) ? 'Old address' : null
  const kind = NAMELESS[area] ?? people ?? old
  return kind ? `${kind} ${doc.number ?? doc.id}` : String(doc.title ?? doc.name ?? doc.question ?? doc.filename ?? doc.email ?? doc.from ?? doc.id ?? '')
}

/**
 * The line belongs to the same step as the change. When it cannot be written the database drops both, so this must not
 * be passed over in silence: somebody would be told that their work is saved, or a visitor that their request has arrived.
 */
export async function write(req: Parameters<CollectionAfterChangeHook>[0]['req'], entry: Record<string, unknown>) {
  // The same step in the database, but its own notes: when a write ends, Payload clears away the file that is noted in the
  // request, and an uploaded photograph would be gone before the storage has it.
  const own = isolateObjectProperty(req, 'context')
  own.context = {}
  try {
    await req.payload.create({ collection: 'audit-log', data: { at: new Date().toISOString(), ...entry, user: req.user?.id ?? null, userEmail: req.user?.email ?? 'system' } as never, req: own, overrideAccess: true })
  } catch (e) {
    req.payload.logger.error({ code: (e as { cause?: { code?: string } }).cause?.code, area: entry.area }, 'The audit log could not be written, so the change was not made.')
    throw new APIError('Nothing was saved, because this change could not be written into the log. Please try again.', 500, undefined, true)
  }
}

export const auditChange: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, collection, req, context }) => {
  const trash = operation === 'update' && Boolean(doc.deletedAt) !== Boolean(previousDoc?.deletedAt) ? (doc.deletedAt ? 'put in the trash' : 'brought back from the trash') : null
  // A draft that saves itself while somebody types is not a decision, nor is what the site or its storage notes down for
  // itself. That a request calls itself automatic is not enough: whatever changes the site is recorded, and so is who goes
  // on writing in somebody else's draft.
  const typing = operation === 'update' && !trash && !context.takesOver && String(req.query?.autosave) === 'true' && savesDraft(req, doc._status)
  if (collection.slug === 'audit-log' || typing || context.ownNote || context.skipCloudStorage) return doc
  const takenDown = operation === 'update' && doc._status === 'draft' && !savesDraft(req, doc._status) && wasLive(req, collection.slug, doc.id)
  const action = context.takenBack ? 'consent taken back' : operation === 'create' ? 'created' : trash ?? (context.isRestoringVersion ? 'restored' : context.reverts ? 'draft given up' : doc._status === 'published' ? 'published' : takenDown ? 'unpublished' : 'updated')
  // The time is that of the save itself: olderScreen.ts compares it with the time a form was opened with.
  await write(req, { at: doc.updatedAt, action, area: collection.slug, document: String(doc.id), title: titleOf(doc, collection.slug) })
  return doc
}
export const auditDelete: CollectionAfterDeleteHook = async ({ doc, collection, req }) => {
  // The trail goes with its order. Of an order that was paid one line stays, with its number and nothing else.
  const nothing = collection.slug === 'audit-log' || collection.slug === 'order-events' || (collection.slug === 'orders' && !doc.number)
  if (!nothing) await write(req, { action: 'deleted', area: collection.slug, document: String(doc.id), title: collection.slug === 'orders' ? doc.number : titleOf(doc, collection.slug) })
  return doc
}
/** What a person or a reading decides about the gold rate. The rest is the site's own notes, written every hour. The address can be somebody's own, and this record is kept for ever, so it says only that it was changed. */
const RATE = { rate22: '22kt', rate18: '18kt', automatic: 'automatic reading', own18: 'own 18kt figure', keepDays: 'days a rate may be used', warnTo: 'address for warnings' }
const said = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('en-IN') : v === true ? 'on' : /^\d{4}-\d\d-\d\dT/.test(String(v)) ? dayInWords(String(v)) : v ? String(v) : typeof v === 'boolean' ? 'off' : 'nothing')

export const auditGlobal: GlobalAfterChangeHook = async ({ doc, previousDoc, global, req, context }) => {
  let title = String(global.label ?? global.slug)
  if (global.slug === 'gold-rate') {
    // That a rate goes on for another day is a person's decision, or one more reading that found nothing new.
    const names = { ...RATE, ...(req.user ? { rateDate: 'day of the rate' } : {}) }
    const changes = Object.entries(names).filter(([k]) => (doc[k] || null) !== (previousDoc?.[k] || null)).map(([k, name]) => (k === 'warnTo' ? `${name} changed` : `${name} ${said(previousDoc?.[k])} to ${said(doc[k])}`))
    if (!changes.length) return doc
    title = `${title}: ${changes.join(', ')}`
  }
  await write(req, { at: doc.updatedAt, action: context.isRestoringVersion ? 'restored' : 'updated', area: global.slug, document: global.slug, title })
  return doc
}
