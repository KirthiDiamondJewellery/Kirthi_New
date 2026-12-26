import type { Where } from 'payload'
import { fault } from '../fault'
import { dayBegins, indiaDate } from '../india'
import { modeNow, place, shopOf } from '../selling'
import type { Deps, MailKind, Mode, NewEvent, Order, Site } from './contract'
import { addWorkingDays, afterOpening, opensAt, workingDay } from './days'
import { mailLine, once, ring, ringDaily } from './events'
import { isLate, LIMITS, openOrders, pieceIsBack, together } from './rules'

/**
 * What becomes true although nobody does anything: the alarms that depend on the time (12.4), and the mails of the clock
 * (14.1). The timer looks for them. Each has its key, so however often it looks, everybody hears of each once.
 */
const HOUR = 3600_000
/** Two hours of opening are enough to find a piece in a showcase. More than five pieces are held without a payment only when something is wrong. */
const TO_TAKE = 2, MANY = 5
/** What a job looks at. `orders` are those of this shop: a trial alarms nobody about a real order, and writes to no real buyer. */
export type Look = { deps: Deps; now: Date; site: Site; mode: Mode; orders: (...and: Where[]) => Promise<Order[]> }
export const lookNow = (deps: Deps, site: Site): Look => ({
  deps, now: site.now, site, mode: modeNow(),
  orders: async (...and) => (await deps.payload.find({ collection: 'orders', where: { and: [{ mode: { equals: modeNow() } }, ...and] }, sort: 'id', pagination: false, depth: 0, showHiddenFields: true, overrideAccess: true })).docs as Order[],
})
const there = (box: string, is = true): Where => ({ [box]: { exists: is } })
const inState = (...states: Order['state'][]): Where => ({ state: { in: states } })
const lastOf = (...isos: (string | null | undefined)[]) => new Date(Math.max(...isos.flatMap((x) => (x ? [Date.parse(x)] : []))))

/** Does it for each of them, and says for how many something was written, at most for fifty at a time. One that fails holds up none of the others, but it is told in the end. */
export async function each<R extends { id: number | string }>({ payload }: Deps, rows: R[], one: (row: R) => Promise<unknown>, most = 50): Promise<number> {
  const faults: unknown[] = []
  let n = 0
  for (const row of rows) if (n < most) try { if (await one(row)) n++ } catch (e) { faults.push(e); payload.logger.error({ id: row.id, ...fault(e) }, 'The timer for orders could not do this.') }
  if (faults.length) throw faults[0]
  return n
}
const mailOnce = (deps: Deps, key: string, what: MailKind, to: 'buyer' | 'house', x: Partial<NewEvent> = {}) => once(deps, key, (t) => t.write({ ...mailLine(what, to, deps.now()), ...x, key }))
/** Sent so many days ago, counted as people count them. */
const sentBefore = (now: Date, days: number): Where[] => [inState('sent'), { delivery: { equals: 'courier' } }, { sentAt: { less_than: dayBegins(now, 1 - days) } }]

export const CLOCK: Record<string, (x: Look) => Promise<number>> = {
  /** A buyer has paid, and the piece still lies where somebody else can see it. Who comes to work in the morning is told at once, and again when he has not looked. */
  'Pieces sold and not taken': async ({ deps, now, site, orders }) => each(deps, await orders(inState('paid'), { madeToOrder: { not_equals: true } }, there('handler', false), there('packingAt', false)), async (o) => {
    const own = site.boutiques.filter((b) => b.id === o.pieceCopy?.liesAt), shops = own.length ? own : site.boutiques, known = lastOf(o.paidAt, o.knownAt), opens = opensAt(known, shops), shut = opens > known
    const { docs: [first] } = await deps.payload.find({ collection: 'order-events', where: { key: { equals: `alarm:not-taken:${o.id}` } }, limit: 1, depth: 0, select: { at: true }, overrideAccess: true })
    if (!first) return now >= (shut ? opens : afterOpening(known, TO_TAKE, shops)) && ring(deps, 'not-taken', { order: o.id, fact: String(o.id) })
    return shut && now >= afterOpening(new Date(first.at), TO_TAKE, shops) && mailOnce(deps, `mail:not-taken:${o.id}`, 'house-alarm', 'house', { order: o.id, ids: { alarm: 'not-taken' } })
  }),
  'Refunds not started': async ({ deps, now, site, orders }) => each(deps, await orders(there('refundDue'), there('refundStartedAt', false)), async (o) =>
    pieceIsBack(o) && !['open', 'lost'].includes(o.dispute ?? '') && now > addWorkingDays(lastOf(o.closedAt, o.knownAt, o.pieceHereAt), LIMITS.refundAlarmWorkingDays, site.boutiques) && ring(deps, 'refund-late', { order: o.id, fact: `${o.id}:${o.closedAt}` })),
  'Parcels missing': async ({ deps, now, site, orders }) => each(deps, await orders(...sentBefore(now, site.s.courierMissing)), (o) => ring(deps, 'parcel-missing', { order: o.id, fact: `${o.id}:${o.sentAt}` })),
  /** What a colleague has agreed on is not counted: a transfer takes its time. */
  'Pieces held by unpaid orders': async ({ deps, orders }) => { const n = (await orders(inState('awaiting'), there('holdsPiece'), { byTransfer: { not_equals: true } })).length; return n > MANY && (await ringDaily(deps, 'many-holds', { count: n })) ? 1 : 0 },
  /** It is switched on, and nobody can buy. In a trial what is missing closes nothing. */
  'The shop has closed itself': async ({ deps, site }) => {
    const { state, missing, pause } = await shopOf(deps.payload, site)
    if (site.s.on && state === 'closed') return (await ringDaily(deps, 'closed-itself', { missing: [...(place(process.env) === 'test' ? [] : missing), ...(pause ? [`Razorpay refused to make payment links: ${pause.text}`] : [])] })) ? 1 : 0
    await together(deps.payload, (t) => t.close({ order: null, codes: ['closed-itself'] }))
    return 0
  },
  /** Money that came late is found by the timer anyway, and of a transfer Razorpay knows nothing. */
  'Messages from Razorpay missing': async ({ deps, now, mode }) => {
    const { docs } = await deps.payload.find({ collection: 'orders', where: { and: [{ mode: { equals: mode } }, there('number'), { paymentId: { like: 'pay_' } }, { paidLate: { not_equals: true } }] }, sort: '-knownAt', limit: 2, depth: 0, select: { settledBy: true, knownAt: true }, overrideAccess: true })
    const last = new Date(docs[0]?.knownAt ?? 0)
    return docs.length === 2 && docs.every((o) => o.settledBy === 'timer') && now.getTime() - last.getTime() < 24 * HOUR && (await ringDaily(deps, 'messages-off', undefined, indiaDate(last))) ? 1 : 0
  },
  /** A payment that fitted nothing when its message came may have found its order since. */
  'Unknown money that has found its order': async ({ deps }) => {
    const { payload } = deps, { docs } = await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'alarm' } }, { what: { equals: 'unknown-money' } }, there('doneAt', false)] }, pagination: false, depth: 0, select: { ids: true }, overrideAccess: true })
    return each(deps, docs, async (e) => (await payload.count({ collection: 'orders', where: { paymentId: { equals: e.ids?.payment } }, overrideAccess: true })).totalDocs > 0 && together(payload, (t) => t.close({ id: e.id })))
  },
  'Mails about a late date': async ({ deps, now, orders }) => each(deps, await orders(inState('paid', 'making', 'sent'), { promisedFirst: { less_than: now.toISOString() } }), async (o) => isLate(o, now) && mailOnce(deps, `mail:late:${o.id}`, 'late', 'buyer', { order: o.id })),
  'Mails that ask whether it has arrived': async ({ deps, now, orders }) => each(deps, await orders(...sentBefore(now, LIMITS.hasItArrivedDays)), (o) => mailOnce(deps, `mail:arrived:${o.id}`, 'arrived-ask', 'buyer', { order: o.id })),
  'Daily mail to the house': async ({ deps, now, site, mode }) => {
    const today = indiaDate(now)
    if (now < new Date(`${today}T09:30:00+05:30`) || !workingDay(today, site.boutiques)) return 0
    return (await openOrders(deps.payload)).some((x) => x.order.mode === mode) && (await mailOnce(deps, `mail:daily:${today}`, 'house-daily', 'house')) ? 1 : 0
  },
}
