import type { CollectionAfterOperationHook, CollectionSlug, Payload, PayloadRequest } from 'payload'
import { dayBegins, indiaDate } from './india'
import { afterwards } from './problems'

/** Lines that tell of something without anything having been changed that stands in a form. Nobody's save is held up by them. */
export const ONLY_NOTED = ['opened', 'list opened', 'signed in', 'new password by link', 'wrong code refused', 'lock lifted', 'second step set up', 'second step taken off', 'new spare codes']

type Line = { area?: string | null; document?: string | null; title?: string | null; about?: string }

/**
 * The record keeps the list and the number of an entry, never what it is called, because that can be somebody's name and the
 * record outlives the entry. The title is looked up while the owner reads: the one the entry has now, and when it is gone its
 * kind and number. What a line says of its own stays: changes of the gold rate, the kind of a device, lines of an earlier time.
 */
export const nameTheEntries: CollectionAfterOperationHook = async ({ args, operation, req, result }) => {
  if ((operation !== 'find' && operation !== 'findByID') || (args as { overrideAccess?: boolean }).overrideAccess || !result) return result
  const lines = (result as { docs?: Line[] }).docs ?? [result as Line], titles = new Map<string, string>()
  const { collections, globals } = req.payload.config
  for (const area of new Set(lines.filter((l) => !l.title).map((l) => l.area))) {
    const list = collections.find((c) => c.slug === area), setting = globals.find((g) => g.slug === area)
    if (setting) titles.set(`${area} ${area}`, String(setting.label))
    if (!list) continue
    const ids = [...new Set(lines.filter((l) => l.area === area && !l.title).map((l) => Number(l.document)))], named = list.admin.useAsTitle ?? 'id'
    try {
      const { docs } = await req.payload.find({ collection: list.slug as CollectionSlug, where: { id: { in: ids } }, draft: true, trash: true, depth: 0, pagination: false, select: { [named]: true } as never, req })
      for (const d of docs as unknown as Record<string, unknown>[]) if (d[named]) titles.set(`${area} ${d.id}`, String(d[named]))
    } catch { /* The line is worth reading without it too. */ }
    for (const id of ids) if (!titles.has(`${area} ${id}`)) titles.set(`${area} ${id}`, `${list.labels.singular} ${id}`)
  }
  for (const l of lines) l.about = l.title ||= titles.get(`${l.area} ${l.document}`) ?? `${l.area} ${l.document}`
  return result
}

/**
 * Whoever opens a request, an order or a complaint sees somebody's name and number, so that is written down: one line for
 * each person, entry and day. The list shows names and numbers too, and every entry can be read by asking for it as a list of one. So who has read the
 * list stands there as well, once a day. A look for a person has a line of its own each time.
 */
export const noteOpened: CollectionAfterOperationHook = ({ args, collection, operation, req, result }) => {
  const { payload, user } = req, { id, docs } = (result ?? {}) as { id?: number; docs?: unknown[] }
  if (user && !req.context.ownLine && !(args as { overrideAccess?: boolean }).overrideAccess) {
    if (operation === 'findByID' && id) afterwards(() => opened(payload, user, collection, String(id)))
    if (operation === 'find' && docs?.length) afterwards(() => opened(payload, user, collection))
  }
  return result
}
/** Done after the answer has gone, so nobody waits for it, and a request can be read although this cannot be written. */
async function opened(payload: Payload, user: NonNullable<PayloadRequest['user']>, { slug: area, labels }: Parameters<CollectionAfterOperationHook>[0]['collection'], document?: string) {
  const now = new Date(), once = `${area} ${document ?? 'list'} ${user.id} ${indiaDate(now)}`
  try {
    if (await payload.db.findOne({ collection: 'audit-log', where: { once: { equals: once } } })) return
    await payload.db.create({ collection: 'audit-log', data: { at: now.toISOString(), user: user.id, userEmail: user.email, area, ...(document ? { action: 'opened', document } : { action: 'list opened', title: String(labels.plural) }), once } })
  } catch (e) {
    // Of several in the same moment the database takes one.
    if ((e as Error).name !== 'ValidationError') payload.logger.error({ code: (e as { cause?: { code?: string } }).cause?.code, area, entry: document ?? 'the list' }, 'That an entry was opened could not be written into the record of changes.')
  }
}

/** The day so many months ago. Where that month is too short, it is its last day. */
export function monthsBefore(now: Date, months: number): string {
  const [y, m, d] = indiaDate(now).split('-').map(Number), last = new Date(Date.UTC(y, m - months, 0)).getUTCDate()
  return dayBegins(new Date(Date.UTC(y, m - 1 - months, Math.min(d, last), 12)))
}
/** Not half a month, and not so many that no calendar has the day: the nightly round would stop there every night. */
export const wholeMonths = (n?: number | null) => n == null || (Number.isInteger(n) && n >= 12 && n <= 120) || 'Give a whole number between 12 and 120, or leave the box empty and the lines stay.'
/** Lines that are older than the owner has set go. While the box is empty they all stay. */
export async function forgetOldLines(payload: Payload, now = new Date()) {
  const { recordMonths } = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
  if (recordMonths) await payload.db.deleteMany({ collection: 'audit-log', where: { at: { less_than: monthsBefore(now, recordMonths) } } })
}
