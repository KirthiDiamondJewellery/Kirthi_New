import type { Where } from 'payload'
import { fault } from '../fault'
import { indiaDate } from '../india'
import { KV, siteNow } from '../selling'
import { compare } from './books'
import { CLOCK, lookNow } from './clock'
import type { Deps, Kept, Order } from './contract'
import { ERASE } from './erase'
import { mailLine, ring, sendDue } from './events'
import { dueMessages, work } from './messages'
import { atRazorpay, lookAtMoney } from './money'
import { together } from './rules'
import { settling } from './settle'
import { agreed } from './steps'

/**
 * What the host starts every ten minutes (12.3). Nothing depends on it alone: it takes up what got lost, looks at the clock,
 * and deletes. What needs no answer from outside comes first, so that a silent Razorpay never holds up a mail; and one job
 * that fails holds up none of the others.
 */
const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** The host ends the call after a minute. So long after its beginning nobody is asked any more. */
const LAST = 48 * SECOND, ASKING = 35 * SECOND
/** For so many of one kind Razorpay is asked in one run. The others come next, because whoever was asked longest ago is first. */
const AT_ONCE = 20, PAGES = 50
const SILENT = 'Razorpay does not answer', NO_KEY = 'Razorpay does not accept our key', NO_KEYS = 'Razorpay’s keys are not set', OVER = 'the time was over'

const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : (x ?? null))
const none = (box: keyof Order): Where => ({ [box]: { exists: false } })
const byRazorpay: Where = { byTransfer: { not_equals: true } }, waiting: Where = { state: { equals: 'awaiting' } }
/** The first of them by this time. Who has none was never asked, and comes before all others. */
const first = (rows: Order[], by: 'askedAt' | 'nextAskAt' | 'moneyLookedAt') => rows.sort((a, b) => Date.parse(a[by] ?? '1970-01-01') - Date.parse(b[by] ?? '1970-01-01')).slice(0, AT_ONCE)

/** Razorpay with a watch: its last answer tells whether anybody is there at all, and what is still open when the time is over is given up. */
function watched(deps: Deps, until: number) {
  const watch = { heard: false, trouble: null as string | null }, over = AbortSignal.timeout(Math.max(0, until - Date.now()))
  const fetcher: typeof fetch = async (url, init) => {
    watch.trouble = SILENT
    const got = await deps.fetcher(url, { ...init, signal: AbortSignal.any([over, ...(init?.signal ? [init.signal] : [])]) })
    watch.trouble = got.status === 401 || got.status === 403 ? NO_KEY : got.status === 429 || got.status >= 500 || !/json/i.test(got.headers.get('content-type') ?? '') ? SILENT : null
    watch.heard ||= !watch.trouble
    return got
  }
  return { watch, asking: { ...deps, fetcher } }
}

/** Pages are kept, so each step makes its own anew. Here it happens once more for every piece whose order or hold has changed or run out since the last run. */
const EVERYWHERE = ['pay', 'paid-by-transfer', 'sold', 'sold-to-client', 'back-on-sale']
async function pages({ payload, refresh }: Deps, since: string, at: string): Promise<number> {
  const all = { pagination: false, depth: 0, overrideAccess: true } as const
  const steps = (await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'step' } }, { order: { exists: true } }, { at: { greater_than_equal: since } }] }, select: { what: true, order: true }, ...all })).docs
  const orders = (await payload.find({ collection: 'orders', where: { or: [{ id: { in: [0, ...new Set(steps.map((e) => idOf(e.order)!))] } }, { and: [{ holdUntil: { greater_than_equal: since } }, { holdUntil: { less_than_equal: at } }] }] }, select: { piece: true }, ...all })).docs
  const pieces = [...new Set(orders.flatMap((o) => idOf(o.piece) ?? []))]
  if (!pieces.length) return 0
  // Tiles and lists say "Sold" as well, but nothing of a hold.
  if (pieces.length > PAGES || steps.some((e) => EVERYWHERE.includes(e.what))) refresh('site')
  else for (const { slug } of (await payload.find({ collection: 'pieces', where: { id: { in: pieces } }, select: { slug: true }, ...all })).docs) refresh({ piece: slug })
  return pieces.length
}

export async function tidy(outside: Deps, { longest = ASKING }: { longest?: number } = {}): Promise<{ done: Record<string, number>; left: string[] }> {
  // Mails are sent here, in their turn. Nobody has to come back for them.
  const deps: Deps = { ...outside, later: () => {} }, { payload } = deps, began = Date.now(), now = deps.now(), at = now.toISOString(), today = indiaDate(now), ago = (ms: number) => new Date(now.getTime() - ms).toISOString()
  const done: Record<string, number> = {}, left: string[] = [], kept: Partial<Kept['tidy']> = {}
  let whole = true
  const failed = (job: string, e: unknown) => { whole = false; payload.logger.error({ job, ...fault(e) }, 'A job of the timer for orders has failed.') }
  const job = async (name: string, work: () => Promise<number>) => { try { const n = await work(); if (n) done[name] = (done[name] ?? 0) + n } catch (e) { failed(name, e); left.push(`${name}: a fault of the site.`) } }
  /** Two runs at once may write this in the same moment. Then it stands there already. */
  const note = async (what: (was: Kept['tidy'] | null) => Kept['tidy']) => { try { await payload.kv.set(KV.tidy, what(await payload.kv.get<Kept['tidy']>(KV.tidy))) } catch (e) { payload.logger.warn(fault(e), 'The timer for orders could not note its run.') } }

  const last = await payload.kv.get<Kept['tidy']>(KV.tidy)
  await note((was) => ({ ...was, startedAt: at, wholeAt: was?.wholeAt ?? at }))
  await job('Mails sent', async () => (await sendDue(deps, 20, 10 * SECOND)).sent)
  const slow = Date.now() - began >= 10 * SECOND
  const look = lookNow(deps, await siteNow(payload, now))
  for (const [name, work] of Object.entries(CLOCK)) await job(name, () => work(look))
  await job('Pages made new', async () => { const n = await pages(deps, new Date(Date.parse(last?.pagesAt ?? ago(DAY)) - MINUTE).toISOString(), at); kept.pagesAt = at; return n })

  // ---- What asks Razorpay ----
  // Whoever was begun shall also come to an end, so nobody is begun any more shortly before the time is over.
  const until = Math.min(Date.now() + longest, began + LAST), { watch, asking } = watched(deps, until), begin = until - Math.min(10 * SECOND, longest / 3), looked = new Set<number>()
  let given = deps.keys ? null : NO_KEYS
  /** Asks about each of them. The first silence ends it for all, also for what comes after: nobody has to find it out twenty times. An answer that fits only one of them ill holds up no other. */
  const ask = <R>(name: string, rows: () => Promise<R[]>, one: (row: R) => Promise<boolean | null>) => job(name, async () => {
    const all = await rows()
    let n = 0, odd = 0
    for (; n < all.length && !given; n++) {
      if (Date.now() > begin) { given = OVER; break }
      const heard = await one(all[n]).catch((e) => { failed(name, e); return false })
      if (heard !== false) continue
      if (watch.trouble) { given = watch.trouble; break }
      odd++
    }
    if (n < all.length) { whole = false; left.push(`${name}: ${all.length - n} left, because ${given}.`) }
    if (odd) left.push(`${name}: ${odd} without a useful answer.`)
    return n - odd
  })
  const settled = async (o: Order) => (await settling(asking, o.id, 'timer', {})).heard
  /** An order can owe money and have a second payment. It is asked about once. */
  const money = async (o: Order) => looked.has(o.id) || (looked.add(o.id), (await lookAtMoney(asking, o.id)).heard)
  const paid = async (before: number, ...and: Where[]) => first((await look.orders({ or: [none('moneyLookedAt'), { moneyLookedAt: { less_than_equal: ago(before) } }] }, ...and)).filter((o) => atRazorpay(o.paymentId)), 'moneyLookedAt')

  await ask('Messages from Razorpay', () => dueMessages(deps, AT_ONCE), (e) => work(asking, e))
  await ask('Orders waiting for payment', async () => first(await look.orders(waiting, byRazorpay, { placedAt: { less_than_equal: ago(15 * MINUTE) } }), 'askedAt'), settled)
  // Somebody had agreed on a bank transfer, and it was cut off before the link was closed and the buyer heard of it.
  await ask('Bank transfers', async () => first(await look.orders(waiting, { byTransfer: { equals: true } }, { nextAskAt: { less_than_equal: at } }), 'nextAskAt'), async (o) => Boolean(await agreed(asking, o, [{ kind: 'step', what: 'by-transfer', byWhom: 'Site', at }, mailLine('transfer', 'buyer', now)])) || settled(o))
  await ask('Ended orders', async () => first(await look.orders({ state: { in: ['expired', 'cancelled'] } }, { nextAskAt: { less_than_equal: at } }), 'nextAskAt'), settled)
  await ask('Refunds', () => paid(6 * HOUR, { refundDue: { exists: true } }, none('refundedAt'), { refundBy: { greater_than_equal: ago(40 * DAY) } }), money)
  await ask('Second payments', async () => {
    const { docs } = await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'alarm' } }, { what: { equals: 'two-payments' } }, { order: { exists: true } }, { doneAt: { exists: false } }] }, pagination: false, depth: 0, select: { order: true }, overrideAccess: true })
    return docs.length ? first(await look.orders({ id: { in: docs.map((e) => idOf(e.order)) } }), 'moneyLookedAt') : []
  }, money)
  // Once a day, and a little sooner: while Razorpay is silent a look of the last day is what a piece may leave the house on.
  await ask('Paid orders', () => paid(20 * HOUR, { state: { in: ['paid', 'making', 'sent'] } }), money)
  // Without keys there is nothing to compare, and nobody misses it.
  await ask('Daily comparison', async () => (deps.keys && last?.booksOn !== today ? [7] : []), async (days) => { const { heard } = await compare(asking, days); if (heard) kept.booksOn = today; return heard })
  await job('Razorpay is silent', async () => {
    // With the first good answer that is over, whoever got it.
    if (given !== SILENT) { if (watch.heard) await together(payload, (t) => t.close({ order: null, codes: ['no-answer'] })); return 0 }
    const long = await look.orders(waiting, byRazorpay, { nextAskAt: { less_than_equal: at } })
    return long.length && (await ring(deps, 'no-answer', { fact: today })) ? 1 : 0
  })

  // A mail server that was silent a minute ago is not asked again now.
  if (!slow) await job('Mails sent', async () => (await sendDue(deps, 20, Math.min(5 * SECOND, began + LAST - Date.now()))).sent)
  for (const [name, work] of Object.entries(ERASE)) await job(name, () => work(look))
  await note((was) => ({ startedAt: at, ...was, ...kept, finishedAt: deps.now().toISOString(), left, ...(whole ? { wholeAt: at } : {}) }))
  return { done, left }
}
