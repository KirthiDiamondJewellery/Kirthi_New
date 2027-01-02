import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload, Where } from 'payload'
import { dayBegins, indiaDate, noonOf } from '../india'
import { KV, siteNow } from '../selling'
import type { AlarmCode, Around, By, Deps, Ids, Kept, NewEvent, Order, OrderNow, Payment, Piece, Seen, T } from './contract'
import { addWorkingDays } from './days'
import { decide } from './decide'
import { alarmLines, mailLine, mailsOut, once, raise } from './events'
import { closeLink, heard, linkOf, rzpFor } from './link'
import { atRazorpay, readRefunds } from './money'
import { clashOf, financialYear, holderOf, LIMITS, lockKey, openAlarms, orderNow, sameBuyer, together } from './rules'

export { moneyIsHere, readRefunds } from './money'

/**
 * Settling (section 11): asks Razorpay what is true of an order, lets `decide` say what it means, and writes that down.
 * Everybody who wants to know whether an order is paid comes here: a message, the way back, a button, the timer. However
 * many come at once, one of them writes and the others find it written.
 */
const MINUTE = 60_000, DAY = 24 * 60 * MINUTE
const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : (x ?? null))
export const pieceOf = (o: Order): number => idOf(o.piece) ?? o.pieceCopy!.id
const after = (at: Date, ms: number) => new Date(at.getTime() + ms).toISOString()
const ended = (o: Order) => o.state === 'expired' || o.state === 'cancelled'
/** What goes from an order that ends without a sale. That a number was checked goes with it, a signed Form 97 stays good. */
export const NO_PAN = (o: Order): Partial<Order> => ({ panSealed: null, dobSealed: null, panTail: null, panName: null, ...(o.panProof === 'pan' ? { panProof: null, panProofAt: null } : {}) })

/** `lines` is what somebody who ends an order wants written: his line, his reason, his mail. Without them it was the clock, or Razorpay. `now`: asked also when somebody has asked a moment ago. */
type Extra = { end?: 'expired' | 'cancelled'; payment?: string; rzpOrder?: string /* both from a signed message */; lines?: NewEvent[]; now?: boolean }
export const settle = async (deps: Deps, orderId: number, by: By, x?: Extra): Promise<Order> => (await settling(deps, orderId, by, x)).order

// ---- Asking (11.1) ----
type Asked = Seen & { rzpOrder: string | null; then: OrderNow /* what was known when Razorpay was asked */ }
const underWay = ({ attempt }: Order) => attempt === 'pending' || attempt === 'taken'
/** Whether the order has heard of a payment since: from a message, or because somebody else has looked. */
const news = (then: OrderNow, { order, events }: OrderNow) => (underWay(order) && order.attempt !== then.order.attempt) || events.some((e) => e.ids?.payment && !then.events.some((x) => x.id === e.id))
/** All that Razorpay says about this order, or null: one answer was missing, refused or odd, and then nothing is known. */
async function ask(deps: Deps, then: OrderNow, x: Extra): Promise<Asked | null> {
  const { order: o, events } = then
  if (o.byTransfer && !o.linkId && !x.payment && !x.end) return { link: null, payments: [], rzpOrder: null, then }
  const rzp = rzpFor(deps, o), link = rzp && (await heard(deps, linkOf(rzp, o)))
  if (!link?.ok) return null
  const own = link.value?.orderId ?? o.rzpOrderId ?? null, rzpOrder = own ?? (x.rzpOrder?.startsWith('order_') ? x.rzpOrder : null)
  const list = rzpOrder ? await heard(deps, rzp!.paymentsOf(rzpOrder)) : { ok: true as const, value: [] }
  if (!list.ok) return null
  // An order that only a message has named has to carry our reference on its payments.
  const payments = new Map(list.value.filter((p) => own || !p.reference || p.reference === o.reference).map((p) => [p.id, p]))
  // The list can lag behind. What a message or an alarm has named and it lacks is asked about by its number. What it calls failed or begun as well, when the news is about that payment, or when a bank has approved one: that does not fail any more.
  const early = (p: Payment) => p.status === 'failed' || p.status === 'created', old = o.attempt === 'taken' && [...payments.values()].every(early)
  for (const id of new Set([x.payment, ...(link.value?.payments ?? []), o.paymentId, ...events.map((e) => e.ids?.payment), ...(old ? payments.keys() : [])])) {
    const listed = list.value.find((p) => p.id === id)
    if (!atRazorpay(id) || (listed && !(early(listed) && (old || id === x.payment)))) continue
    const one = await heard(deps, rzp!.readPayment(id))
    if (!one.ok) return null
    if ((own && one.value.orderId === own) || one.value.reference === o.reference) payments.set(id, one.value)
  }
  // A payment that was under way comes, or it fails, but it stays on the list. When none is left there, that is an odd answer.
  return payments.size || !underWay(o) ? { link: link.value, payments: [...payments.values()], rzpOrder, then } : null
}
/**
 * Without the payments that stand on another order: they are no money for this one. Nor those of which the house has been
 * told that they are second ones: `decide` names them before anything else, and would never come to the money that waits.
 */
async function ours({ payload }: Deps, { order: o, events }: OrderNow, seen: Asked): Promise<Asked> {
  if (!seen.payments.length) return seen
  const { docs } = await payload.find({ collection: 'orders', where: { and: [{ paymentId: { in: seen.payments.map((p) => p.id) } }, { id: { not_equals: o.id } }] }, pagination: false, depth: 0, select: { paymentId: true }, overrideAccess: true })
  const not = [...docs.map((d) => d.paymentId), ...events.flatMap((e) => (e.kind === 'alarm' && e.what === 'two-payments' ? [e.ids?.payment] : []))]
  return { ...seen, payments: seen.payments.filter((p) => p.id === o.paymentId || !not.includes(p.id)) }
}
/** Who has the piece, and whether it can still be sold. That matters only to an order that has ended: while it waits, the piece is its own. */
async function around({ payload, now }: Deps, o: Order, end: Around['end']): Promise<Around & { holder: Order | null; why: Ids['why'] }> {
  if (!ended(o)) return { now: now(), end, lock: 'free', sellable: true, holder: null, why: 'let-go' }
  const [piece, h] = await Promise.all([payload.findByID({ collection: 'pieces', id: pieceOf(o), depth: 0, overrideAccess: true, disableErrors: true }) as Promise<Piece | null>, o.madeToOrder ? null : holderOf(payload, pieceOf(o), o.mode)])
  const sellable = piece?._status === 'published' && piece.sellingMode !== 'enquire', holder = h && h.id !== o.id ? h : null
  // Another order of the same buyer gives way as long as no money has been seen on it.
  const lock = !holder ? 'free' : holder.mode !== o.mode ? 'gone' : holder.state === 'held' ? (sameBuyer(o, holder) ? 'own' : 'gone') : holder.state !== 'awaiting' ? 'gone' : sameBuyer(o, holder) && !holder.paymentId ? 'own' : 'unpaid'
  return { now: now(), end, lock, sellable, holder, why: lock === 'gone' ? (holder!.state === 'held' ? 'let-go' : 'sold') : o.state === 'expired' && !sellable ? 'off' : 'let-go' }
}

// ---- Writing (11.3) ----
/** As soon as captured money is seen it stands on the order, whatever is decided about it: no payment is ever without a trace. It came through Razorpay and goes back there, also when a transfer was agreed on after an attempt that had failed at first. */
const money = (o: Order, p: Payment, at: Date): Partial<Order> => (o.paymentId ? {} : { paymentId: p.id, paymentMethod: p.method, paidAmount: p.amount, paidAt: new Date(p.at).toISOString(), knownAt: at.toISOString(), ...(o.byTransfer ? { byTransfer: false } : {}) })
const as = (o: Order): Where => ({ paymentId: o.paymentId ? { equals: o.paymentId } : { exists: false } })
const sameTry = (o: Order): Where => ({ attempt: o.attempt ? { equals: o.attempt } : { exists: false } })
/** An order ends with the link that was closed for it, and not with one that it got a moment later. */
const sameLink = (o: Order): Where => ({ linkId: o.linkId ? { equals: o.linkId } : { exists: false } })
/** While a payment is under way an alarm can be open about it. These are over once the order says something else. */
const settledAlarms = (events: OrderNow['events'], attempt: Order['attempt']) => openAlarms(events, 'not-collected', 'bank-waiting').filter((e) => e.what !== (attempt === 'taken' ? 'not-collected' : attempt === 'pending' ? 'bank-waiting' : ''))
/** One change of this order as it was read, with its lines. Null: somebody else was faster, or has the lock or the payment, and everything has to be looked at once more. */
async function put(deps: Deps, { order: o, events }: OrderNow, data: Partial<Order>, lines: NewEvent[] = [], { and = [], more }: { and?: Where[]; more?: (t: T) => Promise<unknown> } = {}): Promise<Order | null> {
  try {
    return await together(deps.payload, async (t) => {
      const row = await t.move({ id: o.id, state: o.state, and: [as(o), ...and] }, data)
      await more?.(t)
      for (const e of lines) await t.write({ at: deps.now().toISOString(), ...e, order: o.id })
      if (data.attempt !== undefined) for (const e of settledAlarms(events, data.attempt)) await t.close({ id: e.id })
      return row
    })
  } catch (e) { if (!['holdsPiece', 'paymentId', 'linkId'].includes(clashOf(e) ?? '')) throw e; return null }
}
/** The hold from which an order came has the piece again, with the time it had. */
const backToHold = (o: Order) => async (t: T) => { const root = idOf(o.cameFrom); if (root) await t.also({ id: root, state: 'released', and: [{ closedAt: { exists: false } }] }, { state: 'held', holdsPiece: lockKey(o.mode, pieceOf(o)) }) }

/** The last number of this series: the highest in the table, or the one that somebody has typed in after a backup was restored. */
async function lastNumber(payload: Payload, series: string): Promise<number> {
  const { rows } = await (payload.db as unknown as PostgresAdapter).drizzle.execute(sql`select max(split_part(number, '-', 2)::int) as n from orders where number ~ ${`^${series}[0-9]+$`}`)
  const typed = (await payload.kv.get<Kept['number']>(KV.number)) ?? ''
  return Math.max(Number(rows[0]?.n ?? 0), typed.startsWith(series) ? Number(typed.slice(series.length)) || 0 : 0)
}
/**
 * The order is paid: through Razorpay, or by a transfer that somebody has seen in the account. `line` says which. `rival` is
 * another order or a hold of the same buyer that gives way. Null as in `put`.
 */
export async function markPaid(deps: Deps, { order: o, events }: OrderNow, paid: Partial<Order>, by: By, line: NewEvent, rival: Order | null = null): Promise<Order | null> {
  const at = deps.now(), iso = at.toISOString(), promised = noonOf(indiaDate(new Date(dayBegins(at, o.pieceCopy!.days)))), series = `${o.mode === 'test' ? 'TEST' : 'W'}${financialYear(at)}-`
  const wish = o.wishes?.trim() && !o.madeToOrder ? alarmLines('wish', undefined, at, { mail: false }) : []
  const holds = new Set([idOf(o.cameFrom), idOf(rival?.cameFrom)].filter((id): id is number => id !== null && id !== rival?.id))
  for (let tries = 1; ; tries++) {
    const number = `${series}${String((await lastNumber(deps.payload, series)) + 1).padStart(4, '0')}`
    try {
      const row = await together(deps.payload, async (t) => {
        if (rival) {
          const held = rival.state === 'held'
          await t.move({ id: rival.id, state: held ? 'held' : ['awaiting', 'expired', 'cancelled'], and: [as(rival), sameTry(rival), sameLink(rival)] }, { state: held ? 'released' : 'cancelled', holdsPiece: null, closedAt: iso, ...(held ? {} : { attempt: null, nextAskAt: rival.linkId ? after(at, 10 * MINUTE) : null, ...NO_PAN(rival) }) })
          await t.write({ order: rival.id, kind: 'step', what: 'replaced', byWhom: 'Site', at: iso })
        }
        const next = await t.move({ id: o.id, state: o.state, and: [as(o)] }, {
          ...paid, state: 'paid', number, title: `${number}, ${o.pieceCopy!.name}`, knownAt: iso, settledBy: by, promisedFirst: promised, promisedBy: promised, holdsPiece: o.madeToOrder ? null : lockKey(o.mode, pieceOf(o)),
          holdUntil: null, payBy: null, attempt: null, closedAt: null, nextAskAt: null, ...(ended(o) ? { paidLate: true } : {}),
          // The number went when the time ran out. A proof that needs no number has stayed.
          ...(o.needsPan && !o.panSealed && !['form97', 'abroad'].includes(o.panProof ?? '') ? { panWanted: true } : {}),
        })
        for (const id of holds) await t.also({ id, state: 'released', and: [{ closedAt: { exists: false } }] }, { closedAt: iso })
        for (const e of [line, mailLine('paid', 'buyer', at), mailLine('house-order', 'house', at), ...wish]) await t.write({ ...e, order: o.id, at: iso })
        for (const e of settledAlarms(events, null)) await t.close({ id: e.id })
        return next
      })
      if (row) { deps.refresh('site'); mailsOut(deps) }
      return row
    } catch (e) {
      const clash = clashOf(e)
      if (clash === 'holdsPiece' || clash === 'paymentId') return null
      // Somebody else was paid in the same moment. That number is theirs, and the next one is ours. Each round gives a number to one of them, so as many may be needed as there are payments at once.
      if (clash !== 'number' || tries === 200) throw e
      await new Promise((go) => setTimeout(go, Math.random() * 50))
    }
  }
}
/** Late money that waits for this piece can be decided as soon as somebody has bought it or let it go. */
export async function letWaiting(deps: Deps, { id, piece, mode }: { id: number; piece: number; mode: Order['mode'] }): Promise<void> {
  const { docs } = await deps.payload.find({ collection: 'orders', where: { and: [{ piece: { equals: piece } }, { mode: { equals: mode } }, { state: { in: ['expired', 'cancelled'] } }, { paymentId: { exists: true } }, { number: { exists: false } }, { refundDue: { exists: false } }, { id: { not_equals: id } }] }, sort: ['paidAt', 'id'], pagination: false, depth: 0, select: { state: true }, overrideAccess: true })
  for (const row of docs) await settling(deps, row.id, 'timer')
}

// ---- One look at everything ----
/** `again`: something is written, and there may be more to say. `shut`: the link is closed now, and what was paid until then has to be seen. `old`: there is news, and Razorpay has to be asked once more. */
type Went = 'done' | 'again' | 'lost' | 'silent' | 'shut' | 'old'
async function look(deps: Deps, now: OrderNow, asked: Asked, by: By, x: Extra, shut: string | null /* the link that was closed, empty if there was none */): Promise<Went> {
  const { order: o, events } = now, at = deps.now(), iso = at.toISOString(), seen = await ours(deps, now, asked), here = await around(deps, o, x.end ?? null), v = decide(o, seen, here)
  const learned: Partial<Order> = { ...(seen.rzpOrder && seen.rzpOrder !== o.rzpOrderId ? { rzpOrderId: seen.rzpOrder } : {}), ...(!o.linkId && seen.link ? { linkId: seen.link.id, linkUrl: seen.link.url } : {}) }
  const step = (what: string, ids?: Ids): NewEvent => ({ kind: 'step', what, byWhom: 'Site', ids, at: iso })
  const free = () => deps.refresh({ piece: o.pieceCopy!.slug })
  /** While nothing is decided the order only remembers what was seen. */
  const attempt = async (is: Order['attempt']): Promise<Went> => {
    if ((o.attempt ?? null) === is && !o.nextAskAt && !Object.keys(learned).length && !settledAlarms(events, is).length) return 'done'
    return (await put(deps, now, { attempt: is, nextAskAt: null, ...learned }, [], { and: [sameTry(o)] })) ? 'done' : 'lost'
  }
  const waits = async (p: Payment, is: Order['attempt'], code: AlarmCode, longest: number): Promise<Went> => {
    const went = await attempt(is)
    if (went === 'done' && at.getTime() - p.at >= longest) await raise(deps, code, { order: o.id, fact: p.id, ids: { payment: p.id, amount: p.amount } })
    return went
  }

  // Razorpay's answer is as old as the question. That nobody has paid is only true as long as nobody has heard of a payment since.
  if (['end', 'failed', 'open'].includes(v.do) && news(asked.then, now)) return 'old'
  switch (v.do) {
    case 'pay': {
      const { payment: p } = v, rival = v.swap ? here.holder! : null
      if (rival) {
        // First the money is written down, then his other order has to be closed for certain.
        if (!o.paymentId) return (await put(deps, now, { ...money(o, p, at), ...learned, nextAskAt: after(at, 10 * MINUTE) })) ? 'again' : 'lost'
        const closed = rival.state === 'held' ? 'closed' : await nobodyPays(deps, rival)
        if (closed === 'paid') { const { state } = await settle(deps, rival.id, 'timer'); if (state !== 'awaiting') return 'again' }
        if (closed !== 'closed') return (await put(deps, now, { nextAskAt: after(at, 10 * MINUTE) })) ? 'done' : 'lost'
      }
      if (!(await markPaid(deps, now, { ...money(o, p, at), ...learned, moneyLookedAt: iso }, by, step('pay', { payment: p.id, amount: p.amount }), rival))) return 'lost'
      if (!o.madeToOrder) await letWaiting(deps, { id: o.id, piece: pieceOf(o), mode: o.mode })
      return 'again'
    }
    case 'wait-for-lock': {
      const until = Date.parse(here.holder!.holdUntil ?? '') + MINUTE, over = !(until > at.getTime()), first = !events.some((e) => e.kind === 'step' && e.what === 'money-waits')
      const row = await put(deps, now, { ...money(o, v.payment, at), ...learned, nextAskAt: over ? after(at, 10 * MINUTE) : new Date(until).toISOString() }, first ? [step('money-waits', { payment: v.payment.id, amount: v.payment.amount }), mailLine('money-waits', 'buyer', at)] : [])
      if (!row) return 'lost'
      if (first) mailsOut(deps)
      if (over) await settling(deps, here.holder!.id, 'timer') // If that one ends, it comes back here.
      return 'done'
    }
    case 'late': {
      const { payment: p } = v, waited = o.state === 'awaiting', { boutiques } = await siteNow(deps.payload, at)
      const row = await put(deps, now, {
        ...money(o, p, at), ...learned, refundDue: p.amount, refundBy: addWorkingDays(at, LIMITS.refundWorkingDays, boutiques).toISOString(), nextAskAt: null,
        ...(waited ? { state: 'cancelled', holdsPiece: null, closedAt: iso, attempt: null, ...NO_PAN(o) } : {}),
      }, [step('late', { why: here.why, payment: p.id, amount: p.amount }), mailLine('too-late', 'buyer', at, { why: here.why }), mailLine('house-refund', 'house', at)], waited ? { more: backToHold(o) } : {})
      if (!row) return 'lost'
      if (p.refunded) await readRefunds(deps, row)
      if (waited) { free(); await letWaiting(deps, { id: o.id, piece: pieceOf(o), mode: o.mode }) }
      mailsOut(deps)
      return 'again'
    }
    case 'wrong': {
      const { id, amount, currency } = v.payment
      if (!(await put(deps, now, { ...money(o, v.payment, at), ...learned, attempt: 'wrong', nextAskAt: null }, alarmLines('wrong-amount', { payment: id, amount, currency }, at)))) return 'lost'
      mailsOut(deps)
      return 'again'
    }
    case 'second':
      for (const { id, amount, currency } of v.payments) await raise(deps, 'two-payments', { order: o.id, fact: id, ids: { payment: id, amount, currency } })
      return 'again'
    case 'taken': return waits(v.payment, 'taken', 'not-collected', LIMITS.notCollected)
    case 'wait': return waits(seen.payments.find((p) => p.status === 'created')!, 'pending', 'bank-waiting', LIMITS.bankWaiting)
    case 'failed': return attempt('failed')
    case 'open': return attempt(null)
    case 'unknown': return 'silent'
    case 'end': {
      if (shut !== (o.linkId ?? '')) return (await closeLink(deps, o)) === 'unknown' ? 'silent' : 'shut'
      const failed = seen.payments.length > 0, clock = v.as === 'expired'
      const lines = x.end && x.lines ? x.lines : [step(clock ? 'expire' : 'end'), ...(clock && failed ? [mailLine('time-over', 'buyer', at)] : [])]
      // Somebody who has paid, given more time or agreed on a transfer in this moment has been faster.
      const and: Where[] = [sameTry(o), sameLink(o), { holdUntil: { equals: o.holdUntil } }, { byTransfer: o.byTransfer ? { equals: true } : { not_equals: true } }]
      if (!(await put(deps, now, { state: v.as, holdsPiece: null, closedAt: iso, attempt: failed ? 'failed' : null, nextAskAt: seen.link ? after(at, 10 * MINUTE) : null, ...NO_PAN(o), ...learned }, lines, { and, more: backToHold(o) }))) return 'lost'
      free()
      if (lines.some((e) => e.kind === 'mail')) mailsOut(deps)
      if (!o.madeToOrder) await letWaiting(deps, { id: o.id, piece: pieceOf(o), mode: o.mode })
      return 'done'
    }
    case 'nothing': return rest()
  }
  /** Nothing to decide. What is left: whose ending it was, when to ask again, what has gone back, and a second payment that is only taken or has gone back already. */
  async function rest(): Promise<Went> {
    if (ended(o) && !o.paymentId) {
      const last = events.find((e) => e.kind === 'step')
      // Whoever ends an order closes its link first. Razorpay's message about that can be faster than he is: then he signs what the site has written.
      if (x.end && x.lines && last?.byWhom === 'Site' && ['end', 'expire'].includes(last.what)) {
        if (!(await put(deps, now, { state: x.end, closedAt: new Date(Math.max(at.getTime(), Date.parse(o.closedAt!) + 1)).toISOString() }, x.lines, { and: [{ closedAt: { equals: o.closedAt } }] }))) return 'lost'
        mailsOut(deps)
      }
      const until = Date.parse(o.closedAt!) + LIMITS.askEndedDays * DAY, wait = Math.max(10 * MINUTE, (at.getTime() - Date.parse(o.closedAt!)) / 6)
      await put(deps, now, { ...learned, nextAskAt: seen.link && at.getTime() < until ? new Date(Math.min(until, at.getTime() + wait)).toISOString() : null })
    }
    for (const p of o.paymentId ? seen.payments.filter((p) => p.id !== o.paymentId && p.status === 'authorized') : []) {
      const key = `second:${p.id}`
      await once(deps, key, (t) => t.write({ ...step('second', { payment: p.id, amount: p.amount }), order: o.id, key }))
    }
    // Somebody has sent it back in Razorpay before the site had heard of it. That rings nobody, and as soon as the money is really back it is over.
    const back = o.paymentId ? seen.payments.filter((p) => p.id !== o.paymentId && p.status === 'refunded') : []
    for (const { id, amount, currency } of back) await raise(deps, 'two-payments', { order: o.id, fact: id, ids: { payment: id, amount, currency }, mail: false })
    if (back.length || (seen.payments.find((p) => p.id === o.paymentId)?.refunded ?? 0) > (o.refundSeen ?? 0)) await readRefunds(deps, o)
    return 'done'
  }
}
/** Whether an order can be put aside: its link is closed, and nobody has paid on it. */
export async function nobodyPays(deps: Deps, o: Order): Promise<'closed' | 'paid' | 'unknown'> {
  const closed = await closeLink(deps, o), seen = closed === 'closed' ? await ask(deps, (await orderNow(deps.payload, { id: o.id }))!, {}) : null
  return !seen ? (closed === 'paid' ? 'paid' : 'unknown') : seen.payments.every((p) => p.status === 'failed') ? 'closed' : seen.payments.some((p) => p.status === 'captured') ? 'paid' : 'unknown'
}
/** Razorpay has not said what is true. Nothing is decided: the order keeps its piece, also when its time is over, and after an hour the house hears of it. */
async function silence(deps: Deps, now: OrderNow) {
  const { attempt, nextAskAt, state, byTransfer } = now.order, at = deps.now()
  if (state !== 'awaiting' || byTransfer || attempt === 'wrong') return
  if (!nextAskAt || !attempt || attempt === 'failed') await put(deps, now, { attempt: !attempt || attempt === 'failed' ? 'unknown' : attempt, nextAskAt: nextAskAt ?? after(at, LIMITS.noAnswer) }, [], { and: [sameTry(now.order)] })
  else if (Date.parse(nextAskAt) <= at.getTime()) await raise(deps, 'no-answer', { fact: indiaDate(at) })
}

/** What `settle` does. `heard` is false when Razorpay has not answered, and null when nobody asked it. */
export async function settling(deps: Deps, id: number, by: By, x: Extra = {}): Promise<{ order: Order; heard: boolean | null }> {
  const { payload } = deps, begun = await orderNow(payload, { id })
  if (!begun) throw new Error('There is no such order.')
  const { order: first } = begun
  if (['held', 'sold', 'released'].includes(first.state) || (deps.keys && !rzpFor(deps, first))) return { order: first, heard: null }
  // Whoever presses "Look again" over and over asks once in five seconds. A page does it by itself as well, and that must not stop the button beside it.
  const now = deps.now(), and: Where[] = by === 'look' && !x.end && !x.now ? [{ or: [{ askedAt: { exists: false } }, { askedAt: { less_than_equal: after(now, -5000) } }] }] : []
  if (!(await payload.db.updateOne({ collection: 'orders', data: { askedAt: now.toISOString() }, where: { and: [{ id: { equals: id } }, ...and] }, options: { atomic: true } } as never))) return { order: first, heard: null }

  let seen = await ask(deps, begun, x), shut: string | null = null
  // An order that waits has this time only from a silence before. That is over now, for all of them.
  if (seen && first.state === 'awaiting' && first.nextAskAt) await together(payload, (t) => t.close({ order: null, codes: ['no-answer'] }))
  // Whoever loses a race looks at everything again with what he knows already, at most three times. No payment is dropped because another was faster.
  for (let lost = 0, rounds = 0; seen && lost < 3 && rounds < 12; rounds++) {
    const row = (await orderNow(payload, { id }))!, promised = Boolean(row.order.byTransfer) !== Boolean(first.byTransfer)
    // Whoever wanted to end it has not seen that a colleague has agreed on a transfer in this moment.
    const went = await look(deps, row, seen, by, promised ? { ...x, end: undefined } : x, shut)
    if (went === 'done') break
    if (went === 'lost') lost++
    if (went === 'silent') seen = null
    if (went === 'shut') shut = row.order.linkId ?? ''
    if (went === 'shut' || went === 'old') seen = await ask(deps, row, x)
  }
  const last = (await orderNow(payload, { id }))!
  if (!seen) await silence(deps, last)
  return { order: seen ? last.order : (await orderNow(payload, { id }))!.order, heard: Boolean(seen) }
}
