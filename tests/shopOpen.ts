import type { Payload } from 'payload'
import { vi } from 'vitest'
import { ensureLink } from '@/lib/orders/link'
import type { Boutique, Deps, NewEvent, Order, OrderEvent, Piece, Selling } from '@/lib/orders/contract'
import { lockKey, orderNow, together } from '@/lib/orders/rules'
import { settle } from '@/lib/orders/settle'
import { keysOf } from '@/lib/selling'
import { standIn } from './razorpay/standIn'
import { NOW, orderFor } from './shop'

/** Keys that nobody has given out. With them the shop is open as a trial, and Razorpay is the stand-in. */
export const TRIAL = { VERCEL_ENV: 'preview', RAZORPAY_KEY_ID: 'rzp_test_made_up', RAZORPAY_KEY_SECRET: 'made-up-secret', RAZORPAY_WEBHOOK_SECRET: 'made-up-webhook' }
const HOURS = [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' }]
const COURIER = { courierName: 'Test Courier', courierContract: 'C 1', courierLimit: 1000000, courierInsurer: 'Test Insurer', bankDetails: 'Test Bank, account 1', legalName: 'Test House LLP', enquiryMonths: 13 }
export const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR

/**
 * A house with two boutiques whose shop is open as a trial, with everything a step needs. Its clock stands still until a
 * test moves it. What is put off until the answer is out is begun at once; `quiet` waits until all of it is done, and it is
 * there that a fault of it is told: nobody listens in between, and the run would end with a fault that belongs to no test.
 */
export async function shopOpen(payload: Payload, settings: Partial<Selling> = {}) {
  for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v)
  await payload.updateGlobal({ slug: 'selling', data: { on: true, ...COURIER, ...settings } as never, context: { internal: true } })
  const boutiques = await Promise.all((['Kochi', 'Calicut'] as const).map(async (locality, i) => (await payload.find({ collection: 'boutiques', where: { slug: { equals: locality.toLowerCase() } }, depth: 0 })).docs[0]
    ?? (await payload.create({ collection: 'boutiques', data: { name: `Test House ${locality}`, slug: locality.toLowerCase(), locality, streetAddress: 'A street', phone: `+91 98000 0000${i + 1}`, hours: HOURS, _status: 'published' } as never })))) as Boutique[]
  const clock = { now: new Date(NOW), pass: (ms: number) => { clock.now = new Date(clock.now.getTime() + ms) }, set: (iso: string) => { clock.now = new Date(iso) } }
  const rzp = standIn({ now: () => clock.now, keyId: TRIAL.RAZORPAY_KEY_ID, keySecret: TRIAL.RAZORPAY_KEY_SECRET, webhookSecret: TRIAL.RAZORPAY_WEBHOOK_SECRET })
  const refreshed: string[] = [], put: Promise<unknown>[] = []
  const deps: Deps = { payload, now: () => clock.now, keys: keysOf(), fetcher: rzp.fetch, refresh: (what) => { refreshed.push(what === 'site' ? 'site' : what.piece) }, later: (work) => { const done = work(); done.catch(() => {}); put.push(done) } }
  const quiet = async () => { while (put.length) await Promise.all(put.splice(0)) }

  let n = 0
  const at = (ms: number) => new Date(clock.now.getTime() + ms).toISOString()
  const read = async (id: number) => (await orderNow(payload, { id }))!
  const world = {
    payload, clock, rzp, deps, refreshed, quiet, boutiques, at,
    /** A ready ring with a fixed price that lacks nothing. */
    piece: async (x: Partial<Piece> = {}) => { const own = String(++n).padStart(2, '0'); return (await payload.create({ collection: 'pieces', data: { name: `Lotus ring ${own}`, slug: `lotus-ring-${own}`, price: 246100, goldPurity: '18kt', goldWeight: 4.2, huid: `AA${own.padStart(4, '0')}`, isRing: true, sizes: '12', ringInside: 16.5, liesAt: boutiques[0].id, _status: 'published', ...x } as never, depth: 0 })) as Piece },
    /** A waiting order for it, as it is just after the form was sent; or in another state, as it is when everything went well. */
    order: async (piece: Piece, x: Partial<Order> = {}, events: NewEvent[] = []) => {
      const waits = (x.state ?? 'awaiting') === 'awaiting', { linkId: _, ...row } = orderFor(piece.id, { mode: 'test', ...x })
      const copy = { id: piece.id, name: piece.name, slug: piece.slug, reference: null, category: null, image: null, metal: null, purity: '18 carat (750)', goldWeight: 4.2, netWeight: null, grossWeight: null, dimensions: null, size: '12', ringInside: 16.5, stones: [], certificate: null, hallmark: 'huid' as const, days: 14, madeToOrder: Boolean(x.madeToOrder), liesAt: x.madeToOrder ? null : boutiques[0].id }
      const own = { pieceCopy: copy, placedAt: at(0), ...(waits ? { payBy: at(30 * MINUTE), holdUntil: at(45 * MINUTE) } : {}), ...(x.state === 'held' ? { holdUntil: at(2 * DAY) } : {}) }
      return (await together(payload, async (t) => { const o = await t.make({ ...row, ...own, ...x, piece: piece.id }); for (const e of events) await t.write({ at: at(0), ...e, order: o.id }); return o }))!
    },
    /** The same, with its payment link. */
    linked: async (piece: Piece, x: Partial<Order> = {}) => ensureLink(deps, await world.order(piece, x)),
    /** One that was paid on Razorpay's page, as settling has left it. `since` is what stands in its row by now. */
    bought: async (piece: Piece, x: Partial<Order> = {}, since: Partial<Order> = {}) => {
      const o = await world.linked(piece, x)
      rzp.pay(o.linkId!, 'captured')
      await settle(deps, o.id, 'message'); await quiet()
      return world.write(o.id, since)
    },
    /** Writes into a row what no step would write: what time and other people have done to it. */
    write: async (id: number, data: Partial<Order>) => { if (Object.keys(data).length) await payload.db.updateOne({ collection: 'orders', id, data } as never); return world.row(id) },
    row: async (id: number) => (await read(id)).order,
    events: async (id: number): Promise<OrderEvent[]> => (await read(id)).events.reverse(),
    /** Its trail in short, the oldest line first: "step pay", "mail paid", "alarm wish". */
    trail: async (id: number, ...kinds: OrderEvent['kind'][]) => (await world.events(id)).filter((e) => !kinds.length || kinds.includes(e.kind)).map((e) => `${e.kind} ${e.what}${e.kind === 'alarm' && e.doneAt ? ', ended' : ''}`),
    /** The open alarms that belong to no order. */
    houseAlarms: async () => (await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'alarm' } }, { order: { exists: false } }, { doneAt: { exists: false } }] }, sort: 'id', pagination: false, depth: 0 })).docs as OrderEvent[],
    /** Who has the lock of this piece, as the state of the row. */
    holder: async (piece: Piece) => ((await payload.find({ collection: 'orders', where: { holdsPiece: { equals: lockKey('test', piece.id) } }, depth: 0, showHiddenFields: true })).docs as Order[]).map((o) => o.id),
    /**
     * The next thing that is written is written, and then the connection breaks. `answer`: whoever wrote it hears nothing but a
     * fault. `gone`: and from then on nothing can be read either. `read`: he hears that it is written, and what he reads next fails.
     */
    breaks: (how: 'answer' | 'gone' | 'read') => {
      const db = (payload.db as unknown as { drizzle: { transaction: (...x: unknown[]) => Promise<unknown> } }).drizzle, real = db.transaction.bind(db), find = payload.find.bind(payload)
      let broken = false
      const fails = () => Object.assign(new Error('Failed query: … params: Anitha Menon'), { cause: { code: '08006' } })
      const all = [vi.spyOn(payload.logger, 'error').mockImplementation((() => {}) as never), vi.spyOn(payload, 'find').mockImplementation((async (x: object) => { if (broken && how !== 'answer') { broken = how === 'gone'; throw fails() } return find(x as never) }) as never),
        vi.spyOn(db, 'transaction').mockImplementationOnce(async (...x) => { const row = await real(...x); broken = true; if (how !== 'read') throw fails(); return row })]
      return { mockRestore: () => { for (const x of all) x.mockRestore() } }
    },
    /** What was written to nobody: every order, line and alarm goes, the house stays. */
    forget: async () => { await quiet(); await payload.db.deleteMany({ collection: 'order-events', where: {} }); await payload.db.deleteMany({ collection: 'orders', where: {} }); for (const key of await payload.kv.keys()) await payload.kv.delete(key); refreshed.length = 0; rzp.forget(); clock.now = new Date(NOW) },
  }
  return world
}
export type World = Awaited<ReturnType<typeof shopOpen>>
