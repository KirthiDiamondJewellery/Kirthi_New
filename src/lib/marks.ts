import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionAfterDeleteHook, type CollectionBeforeChangeHook, type CollectionBeforeOperationHook, type DateFieldValidation, type Field, type Payload, type Where } from 'payload'
import { date } from 'payload/shared'
import { isEditorOrOwner } from '@/access'
import { notOverTheLog } from '@/hooks/olderScreen'
import type { Enquiry } from '@/payload-types'
import { fullNumber, numberProblem } from './contact'
import { dayBegins, dayInWords } from './india'

/**
 * What staff may write beside a request: the right name and number where the visitor's were wrong, and that it is not used
 * any more, because the person has asked for that. What was sent stays as it was. Such a request asks nobody for a reply,
 * and when its day comes the night deletes it.
 */
export const IN_USE: Where = { doNotUse: { not_equals: true } }
const MONTH = 30 * 86_400_000
/** Not used for a month, and nobody has said when it goes. The first screen asks, so that it is not forgotten. Written the way the lists of the admin take a filter. */
export const undated = (now = Date.now()): Where => ({ or: [{ and: [{ doNotUse: { equals: true } }, { goesOn: { exists: false } }, { markedOn: { less_than: new Date(now - MONTH).toISOString() } }] }] })
/** Its day has passed, a whole night came after it, and it is still here. One that was marked in the evening for that same day goes in the night that follows. */
export const overdue = (now = new Date()): Where => ({ or: [{ and: [{ doNotUse: { equals: true } }, { goesOn: { less_than: dayBegins(now, -1) } }] }] })
const due = (now: Date): Where[] => [{ doNotUse: { equals: true } }, { goesOn: { less_than: dayBegins(now, 1) } }]

/** A day that has passed is refused when it is entered. One that was entered in time stands in the way of nothing when it has come: the open form does not know which it is, so this is asked only of what is sent. */
const notPast: DateFieldValidation = (v, options) =>
  v && options.event === 'submit' && String(v) !== String(options.previousValue ?? '') && new Date(v) < new Date(dayBegins(new Date())) ? 'This day has passed. Choose a later one.' : date(v, options)

const MARKED = ['doNotUse', 'goesOn', 'rightName', 'rightPhone'] as const
export const RIGHT: Field[] = [
  { name: 'rightName', label: 'Right name', type: 'text', maxLength: 120, admin: { width: '50%', disableBulkEdit: true, description: 'Only where the name above is wrong. What was sent stays as it was.' } },
  { name: 'rightPhone', label: 'Right number', type: 'text', validate: numberProblem, admin: { width: '50%', disableBulkEdit: true, description: 'Only where the number above is wrong. The buttons at the top then use this one.' } },
]
export const MARKS: Field[] = [
  { name: 'doNotUse', label: 'Do not use this any more', type: 'checkbox', index: true, admin: { position: 'sidebar', description: 'For somebody who has asked for that. Nobody is asked to reply any more, and no mail goes out about it.' } },
  { name: 'goesOn', label: 'Deleted on', type: 'date', validate: notPast, admin: { position: 'sidebar', components: { Field: '@/components/admin/NotUsed#Day' }, description: 'In the early hours of this day the site deletes the request for good. Empty means that it stays, and that the first screen asks about it after a month.' } },
  // Written below, whatever is sent. The sentence at the top of the page says it, and the list can show it and be narrowed by it.
  { name: 'markedOn', label: 'Not used since', type: 'date', admin: { position: 'sidebar', disableBulkEdit: true, components: { Field: '@/components/admin/Nothing#Nothing' } } },
]

/**
 * One save of a request after the other. Each writes the whole request as it found it, so the note that the mail has gone and
 * a tick of that very moment would each put back what the other has just written. Nobody waits here who may not change a
 * request: how long the answer takes would tell them something.
 */
export const oneAfterTheOther: CollectionBeforeOperationHook = async ({ args, operation, overrideAccess, req }) => {
  if (operation !== 'update' || !(overrideAccess || isEditorOrOwner({ req }))) return args
  const { id, where } = args as { id?: number | string; where?: Where }
  const ids = (id ? [Number(id)] : where ? (await req.payload.find({ collection: 'enquiries', where, pagination: false, depth: 0, select: {}, overrideAccess: true, req })).docs.map((d) => d.id) : []).filter(Number.isSafeInteger)
  const at = req.payload.db.sessions?.[String(await req.transactionID)]?.db as { execute: (q: unknown) => Promise<unknown> } | undefined
  if (at && ids.length) await at.execute(sql`SELECT 1 FROM enquiries WHERE id IN ${ids} ORDER BY id FOR UPDATE`)
  return args
}

/** Tidies what was typed, and keeps what belongs to the tick together with it. A mail that has not gone out by then does not go out. */
export const tidyMarks: CollectionBeforeChangeHook<Enquiry> = async ({ data, originalDoc, req }) => {
  // What a page does not know that was opened before, it would take back without a word. Here the same person's own page counts as well: a tick that is lost is a person who is called although they asked for the opposite.
  if (originalDoc && MARKED.some((box) => originalDoc[box] && originalDoc[box] !== data[box])) await notOverTheLog(req, 'enquiries', originalDoc.id, data, false)
  const number = fullNumber(data.rightPhone), marked = data.doNotUse === true
  // Where several are changed at once the day can be chosen alone. Without the tick it would be dropped, and the admin would say that all went well.
  if (data.goesOn && !marked && req.data?.doNotUse === undefined) throw new APIError('A day counts only together with the tick “Do not use this any more”. Choose both boxes.', 400, undefined, true)
  return {
    ...data, rightName: data.rightName?.replace(/\s+/g, ' ').trim() || null, rightPhone: number ? `+${number}` : data.rightPhone || null,
    goesOn: marked ? data.goesOn : null, markedOn: marked ? ((originalDoc?.doNotUse && originalDoc.markedOn) || new Date().toISOString()) : null,
    mail: marked && ['waiting', 'failed'].includes(data.mail ?? '') ? 'marked' : data.mail,
  }
}

/** What became of the tick, for the record of changes, or nothing. It brings about a deletion, so “updated” would say too little. */
export function markInWords(now: Partial<Enquiry>, before?: Partial<Enquiry> | null): string | null {
  if (Boolean(now.doNotUse) === Boolean(before?.doNotUse) && (now.goesOn ?? null) === (before?.goesOn ?? null)) return null
  return now.doNotUse ? `not to be used any more, ${now.goesOn ? `deleted on ${dayInWords(now.goesOn)}` : 'no day set'}` : 'to be used again'
}

/** A mail about a request that is gone waits for nobody. One that is being sent at this moment ends by itself. */
export const withItsMails: CollectionAfterDeleteHook = async ({ id, req }) => {
  await req.payload.delete({ collection: 'payload-jobs', where: { and: [{ 'input.enquiry': { equals: id } }, { processing: { not_equals: true } }] }, req, overrideAccess: true })
}

/** Every night: the requests whose day has come, and those of a night that was missed. Each goes on its own, so that one that cannot go holds up none of the others. */
export async function deleteMarked(payload: Payload, now = new Date()) {
  const { docs } = await payload.find({ collection: 'enquiries', where: { and: due(now) }, pagination: false, depth: 0, overrideAccess: true })
  for (const { id } of docs)
    try {
      // Somebody may have taken the tick away while the others went.
      if ((await payload.count({ collection: 'enquiries', where: { and: [{ id: { equals: id } }, ...due(now)] }, overrideAccess: true })).totalDocs) await payload.delete({ collection: 'enquiries', id, overrideAccess: true })
    } catch (e) {
      payload.logger.warn({ enquiry: id, status: (e as { status?: number }).status ?? (e as Error).name }, 'A request whose day has come could not be deleted. It is tried again every night.')
    }
}
