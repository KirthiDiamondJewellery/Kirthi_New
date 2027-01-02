import type { Where } from 'payload'
import { fault } from '../fault'
import { indiaDate } from '../india'
import { sendMail } from '../mailFoot'
import { siteNow } from '../selling'
import type { AlarmCode, Complaint, Deps, Ids, MailContext, MailKind, NewEvent, OrderEvent } from './contract'
import { mailFor, toHouse } from './mails'
import { clashOf, moveOrder, openAlarms, openOrders, orderNow, together } from './rules'

/** Alarms (12.4) and the queue of mails (14.1): both are lines of the trail. */
const MINUTE = 60_000
/** After this many minutes a mail that was not taken is tried again, and so is a message to which Razorpay did not answer; then every twelve hours. The tenth try comes in the third day, and is the last. */
const AGAIN = [10, 30, 120, 360], HALF_A_DAY = 720, TRIES = 10
/** When that is, or null: it was tried for the last time. */
export const nextTry = (now: Date, tries: number) => (tries < TRIES ? new Date(now.getTime() + (AGAIN[tries - 1] ?? HALF_A_DAY) * MINUTE).toISOString() : null)

/** Mails leave once the answer is out. */
export const mailsOut = (deps: Deps) => deps.later(async () => { await sendDue(deps) })

/** Writes a line that may be there only once, and what belongs to it. False: it was there already, and nothing was written. */
export async function once(deps: Deps, key: string, write: Parameters<typeof together<void>>[1]): Promise<boolean> {
  if ((await deps.payload.count({ collection: 'order-events', where: { key: { equals: key } }, overrideAccess: true })).totalDocs) return false
  try { return (await together(deps.payload, async (t) => { await write(t); return true })) ?? false } catch (e) { if (clashOf(e) !== 'key') throw e; return false }
}
/** An alarm and its mail to the house, as lines. One that comes with a step is written in its transaction, and only if none of its kind is open. */
export const alarmLines = (code: AlarmCode, ids: Ids | undefined, at: Date, { key, mail = true }: { key?: string; mail?: boolean } = {}): NewEvent[] => {
  const now = at.toISOString()
  return [{ kind: 'alarm', what: code, ids, key, at: now }, ...(mail ? [mailLine('house-alarm', 'house', at, { ...ids, alarm: code })] : [])]
}
export const mailLine = (what: MailKind, to: 'buyer' | 'house', at: Date, ids?: Ids): NewEvent => ({ kind: 'mail', what, to, ids, at: at.toISOString(), dueAt: at.toISOString() })
type Fact = { order?: number; fact: string; ids?: Ids; mail?: boolean }
/** Rings once for each fact, with its mail to the house. `ids` say what the sentence of the alarm needs besides the order. */
export async function raise(deps: Deps, code: AlarmCode, about: Fact): Promise<void> { await ring(deps, code, about) }
/** The same for whoever counts. False: it has rung before. */
export async function ring(deps: Deps, code: AlarmCode, { order, fact, ids, mail = true }: Fact): Promise<boolean> {
  const key = `alarm:${code}:${fact}`
  const rung = await once(deps, key, async (t) => { for (const e of alarmLines(code, ids, deps.now(), { key, mail })) await t.write({ ...e, order }) })
  if (rung && mail) mailsOut(deps)
  return rung
}
/** An alarm about the house itself that rings at most once a day. When it does, the one of an earlier day is over, so that no list says the same thing twice. */
export async function ringDaily(deps: Deps, code: AlarmCode, ids?: Ids, day = indiaDate(deps.now())): Promise<boolean> {
  const { payload } = deps, rung = await payload.count({ collection: 'order-events', where: { key: { equals: `alarm:${code}:${day}` } }, overrideAccess: true })
  if (rung.totalDocs) return false
  await together(payload, (t) => t.close({ order: null, codes: [code] }))
  return ring(deps, code, { fact: day, ids })
}

/** The alarm about this fact is over, if it was open. */
export async function endAlarm({ payload }: Deps, code: AlarmCode, fact: string): Promise<void> {
  const { docs: [e] } = await payload.find({ collection: 'order-events', where: { and: [{ key: { equals: `alarm:${code}:${fact}` } }, { doneAt: { exists: false } }] }, limit: 1, depth: 0, select: { what: true }, overrideAccess: true })
  if (e) await together(payload, (t) => t.close({ id: e.id }))
}

/** Changes a line only if it is still as expected. Null: somebody else was faster. */
export const change = async ({ payload }: Deps, id: number, data: Partial<OrderEvent>, and: Where[] = []) =>
  (await payload.db.updateOne({ collection: 'order-events', data, where: { and: [{ id: { equals: id } }, ...and] }, options: { atomic: true } } as never)) as OrderEvent | null
const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : (x ?? null))

/** Everything the words of a mail are made from, as it is at this moment. */
async function about(deps: Deps, event: OrderEvent): Promise<MailContext> {
  const { payload } = deps, order = idOf(event.order), complaint = idOf(event.complaint)
  const [site, now, told] = await Promise.all([siteNow(payload, deps.now()), order ? orderNow(payload, { id: order }) : null, complaint ? (payload.findByID({ collection: 'complaints', id: complaint, depth: 0, overrideAccess: true, disableErrors: true }) as Promise<Complaint | null>) : null])
  return { ...site, event, ...(now ? { order: now.order, open: openAlarms(now.events) } : {}), ...(told ? { complaint: told } : {}), ...(event.what === 'house-daily' ? { orders: await openOrders(payload) } : {}) }
}
const NOWHERE = 'There is no address to send it to.', NO_SERVER = 'No mail server is set.'
/** Makes the mail and hands it to the mail server. Null: it has left. Otherwise why not. */
async function send(deps: Deps, e: OrderEvent, address?: string): Promise<string | null> {
  try {
    const c = await about(deps, e), mail = mailFor(e.what as MailKind, c)
    if (!mail) return 'Not needed any more.'
    const to = address ?? (e.to === 'house' ? toHouse(e.what as MailKind, c).join(', ') : (c.order?.buyerEmail ?? c.complaint?.email)?.trim()), answers = c.s.customerEmail?.trim() || c.house.email
    if (!to) return NOWHERE
    await sendMail(deps.payload, { to, ...mail, ...(answers ? { replyTo: { name: c.house.name, address: answers } } : {}) })
    return null
  } catch (x) {
    // The message of such a fault can repeat the address, and that of the database every value.
    deps.payload.logger.error({ event: e.id, ...fault(x) }, 'A mail about an order did not go out.')
    return `The mail server did not take it (${fault(x).code ?? fault(x).kind}).`
  }
}
/** What is true from the moment a mail has left. */
async function told({ payload }: Deps, e: OrderEvent, now: string) {
  const order = idOf(e.order), complaint = idOf(e.complaint), empty = (name: string): Where => ({ [name]: { exists: false } })
  if (order && e.what === 'work-begun') await moveOrder(payload, { id: order, state: 'making', and: [empty('workToldAt')] }, { workToldAt: now })
  if (complaint && e.what === 'complaint') await payload.db.updateOne({ collection: 'complaints', data: { copySentAt: now, copySentBy: 'email' }, where: { and: [{ id: { equals: complaint } }, empty('copySentAt')] }, options: { atomic: true } } as never)
}

/**
 * Sends the mails whose time has come, the oldest first. Whoever has put off the next try sends, so one mail never goes
 * out twice because two of us were at it. If the server stops between sending and writing it does: better than never.
 * `longest`: after so many milliseconds no other one is begun, because a silent mail server costs half a minute for each.
 */
export async function sendDue(deps: Deps, limit = 20, longest = Infinity): Promise<{ sent: number; waiting: number }> {
  const { payload } = deps, began = Date.now(), open: Where[] = [{ kind: { equals: 'mail' } }, { doneAt: { exists: false } }], due: Where = { dueAt: { less_than_equal: deps.now().toISOString() } }
  let sent = 0
  if (!process.env.SMTP_HOST) {
    // Nothing is counted as tried, so that they leave as soon as there is a server.
    await payload.db.updateOne({ collection: 'order-events', data: { problem: NO_SERVER }, where: { and: [...open, due, { problem: { not_equals: NO_SERVER } }] }, options: { atomic: true } } as never)
  } else for (const e of (await payload.find({ collection: 'order-events', where: { and: [...open, due] }, sort: ['dueAt', 'id'], limit, pagination: false, depth: 0, overrideAccess: true })).docs as OrderEvent[]) {
    if (Date.now() - began >= longest) break
    const now = deps.now(), tries = (e.tries ?? 0) + 1, dueAt = nextTry(now, tries)
    // The first try is counted when something has come of it: whoever comes back from paying opens his page at this moment, and would read that no mail has gone out.
    if (!(await change(deps, e.id, e.dueAt === e.at ? { dueAt } : { tries, dueAt }, [open[1], due]))) continue
    const problem = await send(deps, e), over = !problem || problem === 'Not needed any more.'
    await change(deps, e.id, { tries, problem, ...(over ? { doneAt: now.toISOString(), dueAt: null } : {}) })
    if (!problem) { sent++; await told(deps, e, now.toISOString()) }
  }
  return { sent, waiting: (await payload.count({ collection: 'order-events', where: { and: open }, overrideAccess: true })).totalDocs }
}

/** The one mail that goes to an address which no longer stands in the order: that its details were changed. It leaves now or not at all, and whoever pressed the button hears which. */
export async function sendToOld(deps: Deps, order: number, address: string): Promise<boolean> {
  const { docs: [e] } = await deps.payload.find({ collection: 'order-events', where: { and: [{ order: { equals: order } }, { what: { equals: 'details-changed' } }, { doneAt: { exists: false } }] }, sort: '-id', limit: 1, depth: 0, overrideAccess: true })
  if (!e) return false
  const problem = process.env.SMTP_HOST ? await send(deps, e as OrderEvent, address) : NO_SERVER
  await change(deps, e.id, { tries: 1, doneAt: deps.now().toISOString(), dueAt: null, problem })
  return !problem
}
