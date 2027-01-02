import type { CollectionSlug, PayloadRequest, Where } from 'payload'
import { each, type Look } from './clock'
import type { Complaint, Enquiry, Order, OrderEvent } from './contract'
import { dueForDeletion, keepUnpaidDays, LIMITS, moveOrder, newReference, newToken } from './rules'

/**
 * What the timer deletes (14.3). `dueForDeletion` alone says what has to go. Here stands where such rows are looked for, and
 * what keeps an order although its time is over: while somebody has something to do with it, it stays.
 */
const DAY = 24 * 3600_000
type Row = Order | OrderEvent | Complaint | Enquiry
const none = (box: string): Where => ({ [box]: { exists: false } }), is = (box: string, value: unknown): Where => (value == null ? none(box) : { [box]: { equals: value } })
const before = (box: string, now: Date, days: number): Where => ({ [box]: { less_than_equal: new Date(now.getTime() - days * DAY).toISOString() } })
/** The oldest first. All of them with their secret boxes. */
const rows = async <R extends Row>({ deps }: Look, collection: CollectionSlug, sort: string, limit: number, ...and: Where[]) =>
  (await deps.payload.find({ collection, where: { and }, sort, limit, pagination: false, depth: 0, showHiddenFields: true, overrideAccess: true })).docs as unknown as R[]
const due = ({ site, now }: Look, row: Row, what: ReturnType<typeof dueForDeletion>[number]) => dueForDeletion(row, site.s, now).includes(what)

/**
 * Deletes a row with everything that belongs to it, or nothing at all. First it is written once more as it is, on condition
 * that it still is so: whoever wants to change it in this moment waits, and whoever was faster keeps it.
 */
type Within = (req: PayloadRequest) => Promise<unknown>
async function goes({ deps: { payload } }: Look, collection: 'orders' | 'complaints' | 'enquiries', row: Order | Complaint | Enquiry, as: Where[], first?: Within, then?: Within): Promise<boolean> {
  const transactionID = await payload.db.beginTransaction()
  const req = { payload, transactionID, context: {} } as unknown as PayloadRequest
  try {
    const mine = await payload.db.updateOne({ collection, data: { createdAt: row.createdAt }, where: { and: [is('id', row.id), ...as] }, options: { atomic: true }, req } as never)
    if (mine) { await first?.(req); await payload.delete({ collection, id: row.id, depth: 0, overrideAccess: true, req }); await then?.(req) }
    await payload.db.commitTransaction(transactionID!)
    return Boolean(mine)
  } catch (e) { await payload.db.rollbackTransaction(transactionID!); throw e }
}
const linesOf = ({ deps: { payload } }: Look, box: 'order' | 'complaint', id: number): Within => (req) => payload.db.deleteMany({ collection: 'order-events', where: is(box, id), req })

/** An order that has ended, or whose papers nobody has to keep any more. */
async function orderGoes(x: Look, o: Order): Promise<boolean> {
  const { payload } = x.deps, told = await rows<Complaint>(x, 'complaints', 'id', 0, is('order', o.id))
  const alarms = await payload.count({ collection: 'order-events', where: { and: [is('order', o.id), is('kind', 'alarm'), none('doneAt')] }, overrideAccess: true })
  // As long as Razorpay has not said the last word about it, nobody knows that it was never paid. And a complaint is kept for its own time.
  if (alarms.totalDocs || o.nextAskAt || told.some((c) => !due(x, { ...c, order: null }, 'all'))) return false
  return goes(x, 'orders', o, [is('state', o.state), is('closedAt', o.closedAt), is('paymentId', o.paymentId), is('holdsPiece', o.holdsPiece)], async (req) => {
    for (const c of told) { await linesOf(x, 'complaint', c.id)(req); await payload.delete({ collection: 'complaints', id: c.id, depth: 0, overrideAccess: true, req }) }
    await linesOf(x, 'order', o.id)(req)
  }, async (req) => {
    if (!o.holdsPiece || !o.piece) return
    // That a piece is sold stands nowhere but here. Without this its page would sell it a second time, so a bare row stays that says nothing else.
    const { mode, piece, holdsPiece, pieceCopy, huid } = o, reference = newReference()
    await payload.create({ collection: 'orders', depth: 0, overrideAccess: true, req, data: { mode, state: 'sold', reference, token: newToken(), title: `${reference}, ${pieceCopy?.name ?? 'a piece'}`, piece, madeToOrder: false, holdsPiece, pieceCopy, huid } as never })
  })
}

const PAN = ['panSealed', 'dobSealed', 'panTail', 'panName'] as const
export const ERASE: Record<string, (x: Look) => Promise<number>> = {
  'Traces of connections deleted': async (x) => {
    let n = 0
    for (const collection of ['orders', 'complaints'] as const) n += await each(x.deps, await rows<Order | Complaint>(x, collection, 'createdAt', 50, { sender: { exists: true } }, before('createdAt', x.now, 1)), async (row) => due(x, row, 'sender') && x.deps.payload.db.updateOne({ collection, data: { sender: null }, where: is('id', row.id), options: { atomic: true } } as never))
    return n
  },
  /** Whoever types a new number in this moment has other letters in the box. */
  'PANs and dates of birth deleted': async (x) => each(x.deps, await rows<Order>(x, 'orders', 'id', 0, { or: PAN.map((box) => ({ [box]: { exists: true } })) }), async (o) => {
    const all = due(x, o, 'pan') || due(x, o, 'all')
    return (all || due(x, o, 'birth')) && moveOrder(x.deps.payload, { id: o.id, state: o.state, and: [is('panSealed', o.panSealed), is('dobSealed', o.dobSealed)] }, Object.fromEntries((all ? PAN : ['dobSealed']).map((box) => [box, null])))
  }),
  'Orders deleted': async (x) => each(x.deps, (await rows<Order>(x, 'orders', 'createdAt', 0, { or: [
    { and: [{ state: { in: ['expired', 'cancelled', 'released'] } }, none('paymentId'), none('number'), before('closedAt', x.now, keepUnpaidDays(x.site.s, x.now))] }, before('createdAt', x.now, LIMITS.keepTaxYears * 365),
  ] })).filter((o) => due(x, o, 'all')), (o) => orderGoes(x, o)),
  'Complaints deleted': async (x) => each(x.deps, (await rows<Complaint>(x, 'complaints', 'settledAt', 0, none('order'), before('settledAt', x.now, LIMITS.keepComplaintYears * 365))).filter((c) => due(x, c, 'all')), (c) => goes(x, 'complaints', c, [none('order'), is('settledAt', c.settledAt)], linesOf(x, 'complaint', c.id))),
  /** Messages that fitted nothing, and alarms about the house itself. */
  'Lines without an order deleted': async (x) => each(x.deps, (await rows<OrderEvent>(x, 'order-events', 'at', 50, none('order'), none('complaint'), before('at', x.now, LIMITS.keepTaxYears * 365))).filter((e) => due(x, e, 'all')), (e) => x.deps.payload.db.deleteOne({ collection: 'order-events', where: { and: [is('id', e.id), none('order'), none('complaint')] } } as never)),
  /** While the house has set no time for them, they stay until the owner deletes them. */
  'Enquiries deleted': async (x) => !x.site.s.enquiryMonths ? 0 : each(x.deps, (await rows<Enquiry>(x, 'enquiries', 'updatedAt', 50, before('updatedAt', x.now, 28 * x.site.s.enquiryMonths))).filter((e) => due(x, e, 'all')), (e) => goes(x, 'enquiries', e, [is('updatedAt', e.updatedAt)])),
}
