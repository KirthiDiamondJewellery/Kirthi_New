import { indiaDate } from '../india'
import { razorpay } from '../razorpay'
import { KV, pauseShop, siteNow } from '../selling'
import type { Answer, Deps, Kept, Link, NewEvent, Order, Razorpay } from './contract'
import { raise } from './events'
import { LIMITS, moveOrder, orderNow, together } from './rules'

/** The payment link of an order (10.2, 10.3): one for each, made once, and closed for certain before its order ends. */
const MINUTE = 60_000
/** Razorpay refuses a link that lives for less than a quarter of an hour. */
const SHORTEST = 16 * MINUTE

/** Razorpay with our keys, or null without any. */
export const ourRzp = ({ keys, fetcher }: Deps): Razorpay | null => keys && razorpay(fetcher, keys)
/** The same for one order. Null for an order of the other kind: a trial knows nothing of a real order, and the other way round. */
export const rzpFor = (deps: Deps, { mode }: Pick<Order, 'mode'>): Razorpay | null => (deps.keys?.id.startsWith('rzp_test_') === (mode === 'test') ? ourRzp(deps) : null)
/** Passes an answer on. That our key is not accepted is an alarm at once, whatever was asked. */
export async function heard<V>(deps: Deps, asked: Promise<Answer<V>>): Promise<Answer<V>> {
  const said = await asked
  if (!said.ok && said.why === 'key') await raise(deps, 'key-refused', { fact: indiaDate(deps.now()) })
  return said
}
/** By its number, or by our own reference while the order knows of none. */
export const linkOf = (rzp: Razorpay, o: Order): Promise<Answer<Link | null>> => (o.linkId ? rzp.readLink(o.linkId) : rzp.findLink(o.reference))

/** An answer that got lost, and a number that was used already, both mean: look first whether the link is there. */
async function makeOnce(rzp: Razorpay, o: Order, url: string): Promise<Answer<Link>> {
  const made = await rzp.makeLink(o, url)
  if (made.ok || (made.why !== 'silent' && !/already attempted/i.test(made.text ?? ''))) return made
  const found = await rzp.findLink(o.reference)
  return !found.ok ? found : found.value && found.value.amount === o.amount ? { ok: true, value: found.value } : { ok: false, why: 'silent' }
}
/** A refusal does not pass by itself, so the house hears of the first one. At the second in a row nobody can pay any more, and the shop closes itself. */
async function refused(deps: Deps, said: Extract<Answer<Link>, { ok: false }>) {
  const { payload } = deps, today = indiaDate(deps.now()), n = ((await payload.kv.get<Kept['refusals']>(KV.refusals))?.n ?? 0) + 1
  await payload.kv.set(KV.refusals, { n })
  if (said.why === 'refused') {
    if (n === 2) await together(payload, (t) => t.close({ order: null, codes: ['no-links'] })) // The next line says the same, and more.
    await raise(deps, 'no-links', { fact: n > 1 ? `${today}:closed` : today, ids: { code: said.code, text: said.text, count: n } })
  }
  if (n === 2) await pauseShop(payload, said.text || 'Razorpay does not make payment links.')
}

/** The order as it is afterwards. While it has no link, its page says that payment is not available at the moment. */
export async function ensureLink(deps: Deps, order: Order): Promise<Order> {
  const { payload } = deps, rzp = rzpFor(deps, order)
  if (!rzp || order.linkId || order.byTransfer || order.state !== 'awaiting') return order
  const site = await siteNow(payload, deps.now()), now = site.now.getTime(), whole = Math.max(site.s.payMinutes * MINUTE, SHORTEST), had = Date.parse(order.payBy ?? '')
  // When Razorpay did not answer at first, the whole time begins with the link.
  const wanted = had >= now + Math.max(whole - MINUTE, SHORTEST) ? had : now + whole
  const made = await heard(deps, makeOnce(rzp, { ...order, payBy: new Date(wanted).toISOString() }, site.url))
  if (!made.ok) { if (made.why !== 'silent') await refused(deps, made); return order }
  await payload.kv.delete(KV.refusals)
  let link = made.value
  // One that was made before and only found now ends earlier.
  const short = () => Boolean(link.expireBy) && link.expireBy < wanted - 1000
  if (short() && link.status === 'created') { const longer = await rzp.extendLink(link.id, new Date(wanted)); if (longer.ok) link = longer.value }
  const payBy = short() ? link.expireBy : wanted
  const stored = await moveOrder(payload, { id: order.id, state: 'awaiting', and: [{ linkId: { exists: false } }, { byTransfer: { not_equals: true } }] },
    { linkId: link.id, linkUrl: link.url, payBy: new Date(payBy).toISOString(), holdUntil: new Date(payBy + LIMITS.extraHold).toISOString() })
  if (stored) return stored
  const since = (await orderNow(payload, { id: order.id }))?.order ?? order
  // Somebody else has stored the same one. Or the order has ended meanwhile: then nobody may pay on its link.
  if (since.linkId !== link.id) await closeLink(deps, { ...since, linkId: link.id })
  return since
}

/** The order with its new times, or null when Razorpay has not said yes. Razorpay comes first: a time that stands only with us would let a buyer run into a closed page. `lines` are written with it. */
export async function moreTime(deps: Deps, order: Order, lines: NewEvent[] = []): Promise<Order | null> {
  const { payload } = deps, rzp = rzpFor(deps, order), n = order.moreTime ?? 0
  if (!rzp) return null
  if (!order.linkId) { const linked = await ensureLink(deps, order); return linked.linkId ? linked : null }
  const payBy = Date.parse(order.payBy!) + LIMITS.moreTime, longer = await heard(deps, rzp.extendLink(order.linkId, new Date(payBy)))
  if (!longer.ok || longer.value.expireBy < payBy - 1000) return null
  const row = await moveOrder(payload, { id: order.id, state: 'awaiting', and: [{ moreTime: { equals: n } }, { byTransfer: { not_equals: true } }] }, { payBy: new Date(payBy).toISOString(), holdUntil: new Date(payBy + LIMITS.extraHold).toISOString(), moreTime: n + 1 }, lines)
  if (row) return row
  // Pressed twice at once: it was given once. If somebody else has given even more meanwhile, the link has to have that too.
  const since = (await orderNow(payload, { id: order.id }))?.order
  if (since?.state !== 'awaiting' || (since.moreTime ?? 0) <= n) return null
  if (Date.parse(since.payBy!) > payBy) await rzp.extendLink(order.linkId, new Date(since.payBy!))
  return since
}

/** Only `closed` ends an order. `paid`: somebody has just paid. Everything else that Razorpay may answer means that nobody knows. */
export async function closeLink(deps: Deps, order: Order): Promise<'closed' | 'paid' | 'unknown'> {
  const rzp = rzpFor(deps, order), first = rzp && (await heard(deps, linkOf(rzp, order)))
  if (!first?.ok) return 'unknown'
  if (!first.value) return 'closed'
  for (let link = first.value, tries = 2; ; tries--) {
    if (link.status === 'paid' || link.status === 'partially_paid') return 'paid'
    if (link.status !== 'created') return 'closed'
    if (!tries) return 'unknown'
    const said = await heard(deps, rzp!.cancelLink(link.id))
    if (tries === 2 && !said.ok && /in progress/i.test(said.text ?? '')) await new Promise((go) => setTimeout(go, 3000))
    // Whatever it answered to that: only what it says of the link afterwards counts.
    const now = await heard(deps, rzp!.readLink(link.id))
    if (!now.ok) return 'unknown'
    link = now.value
  }
}
