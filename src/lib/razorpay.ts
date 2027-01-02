import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Answer, Dispute, Ids, Keys, Link, Order, Payment, Razorpay, Refund } from './orders/contract'

/**
 * Talking to Razorpay (section 10); nothing else on the site knows its words. An answer that is missing, refused or odd is
 * never a "no": whatever is not complete and well formed counts as silence, and then nothing is decided.
 */
type Raw = Record<string, unknown>
type Reader<V> = (raw: unknown) => V | null // null: this is not what it should be
const LONGEST = 10_000, PAGE = 100
const silent = { ok: false, why: 'silent' } as const

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const whole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0
const oneOf = <S extends string>(v: unknown, all: readonly S[]): v is S => all.includes(v as S)
const isId = (v: unknown, kind: string): v is string => typeof v === 'string' && v.startsWith(`${kind}_`) && /^[A-Za-z]+_[A-Za-z0-9]{1,40}$/.test(v)
/** A time there is in seconds, here in milliseconds. What is empty comes as nothing, as 0 or as null. */
const time = (v: unknown) => (whole(v) && v > 0 ? v * 1000 : null)
const web = (v: unknown): v is string => typeof v === 'string' && /^https?:\/\/[^\s]+$/.test(v)

const readLink: Reader<Link & { reference: string }> = (raw) => {
  if (!isRaw(raw)) return null
  const { id, status, amount, short_url: url, order_id: order, payments, reference_id: reference } = raw, paid = payments ?? []
  if (!isId(id, 'plink') || !oneOf(status, ['created', 'partially_paid', 'paid', 'expired', 'cancelled'] as const) || !whole(amount) || !web(url) || typeof reference !== 'string') return null
  if ((order && !isId(order, 'order')) || !Array.isArray(paid) || !paid.every((p) => isRaw(p) && isId(p.payment_id, 'pay'))) return null
  return { id, url, status, amount, orderId: order ? (order as string) : null, payments: paid.map((p) => p.payment_id), expireBy: time(raw.expire_by) ?? 0, reference }
}
const readPayment: Reader<Payment> = (raw) => {
  if (!isRaw(raw)) return null
  const { id, order_id: order, amount, currency, status, method, amount_refunded: refunded, notes } = raw, at = time(raw.created_at)
  if (!isId(id, 'pay') || (order && !isId(order, 'order')) || !whole(amount) || typeof currency !== 'string' || !at || (refunded && !whole(refunded))) return null
  if (!oneOf(status, ['created', 'authorized', 'captured', 'refunded', 'failed'] as const)) return null
  return { id, orderId: order ? (order as string) : null, amount, currency, status, method: typeof method === 'string' ? method : null, refunded: whole(refunded) ? refunded : 0, reference: isRaw(notes) && typeof notes.order === 'string' ? notes.order : null, at }
}
const readRefund: Reader<Refund & { payment: unknown }> = (raw) => {
  if (!isRaw(raw)) return null
  const { id, amount, status } = raw, at = time(raw.created_at)
  return isId(id, 'rfnd') && whole(amount) && at && oneOf(status, ['pending', 'processed', 'failed'] as const) ? { id, amount, status, at, payment: raw.payment_id } : null
}
const readDispute: Reader<Dispute> = (raw) => {
  if (!isRaw(raw)) return null
  const { id, payment_id: paymentId, amount, amount_deducted: deducted, status, phase } = raw
  if (!isId(id, 'disp') || !isId(paymentId, 'pay') || !whole(amount) || (deducted && !whole(deducted)) || !oneOf(status, ['open', 'under_review', 'won', 'lost', 'closed'] as const)) return null
  return { id, paymentId, amount, deducted: whole(deducted) ? deducted : 0, status, phase: typeof phase === 'string' ? phase : '', respondBy: time(raw.respond_by) }
}
/** All of them or none: a list in which one line cannot be read says nothing about the others either. */
const all = <V>(rows: unknown, read: Reader<V>, fits: (v: V) => boolean): V[] | null => {
  const found = Array.isArray(rows) ? rows.map(read) : [null]
  return found.every((v) => v !== null && fits(v)) ? (found as V[]) : null
}
/** The number of the order stays readable however long the name of the piece is. */
const describe = (o: Order) => {
  const end = `. Order ${o.reference}`, about = [o.pieceCopy?.name ?? 'A piece', o.pieceCopy?.reference && `ref. ${o.pieceCopy.reference}`].filter(Boolean).join(', ')
  return `${about.slice(0, 200 - end.length)}${end}`
}

export function razorpay(fetcher: typeof fetch, keys: Keys): Razorpay {
  const authorization = `Basic ${Buffer.from(`${keys.id}:${keys.secret}`).toString('base64')}`
  const once = async <V>(method: 'GET' | 'POST' | 'PATCH', path: string, read: Reader<V>, body?: Raw): Promise<Answer<V>> => {
    let status: number, text: string
    try {
      const got = await fetcher(`${keys.api}/v1${path}`, { method, headers: { authorization, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(LONGEST), redirect: 'error', cache: 'no-store' })
      status = got.status
      text = await got.text()
    } catch { return silent }
    let raw: unknown = null
    try { raw = JSON.parse(text) } catch { /* a page of HTML, or nothing at all */ }
    const said = isRaw(raw) && isRaw(raw.error) && typeof raw.error.description === 'string' ? { code: String(raw.error.code ?? '').slice(0, 60), text: raw.error.description.slice(0, 200) } : null
    if (status === 401 || status === 403) return { ok: false, why: 'key', ...said }
    // What Razorpay itself has given us is there, unless the key belongs to somebody else's account.
    if (status >= 400 && status < 500 && status !== 429 && said) return { ok: false, why: /does not exist/i.test(said.text) ? 'key' : 'refused', ...said }
    const value = status === 200 ? read(raw) : null
    return value === null ? silent : { ok: true, value }
  }
  /** To read twice does no harm; to write twice might. */
  const get = async <V>(path: string, read: Reader<V>): Promise<Answer<V>> => {
    const first = await once('GET', path, read)
    if (first.ok || first.why !== 'silent') return first
    await new Promise((go) => setTimeout(go, 500 + Math.random() * 1000))
    return once('GET', path, read)
  }
  /** Turns the pages until one is not full. What comes in meanwhile moves the others on, so each counts once. A full page with nothing new on it is no answer to the question. */
  const list = async <V extends { id: string }>(path: string, read: Reader<V>, fits: (v: V) => boolean = () => true): Promise<Answer<V[]>> => {
    const found = new Map<string, V>()
    for (let skip = 0; ; skip += PAGE) {
      const page = await get(`${path}${path.includes('?') ? '&' : '?'}count=${PAGE}&skip=${skip}`, (raw) => (isRaw(raw) ? all(raw.items, read, fits) : null))
      if (!page.ok) return page
      const had = found.size
      for (const v of page.value) found.set(v.id, v)
      if (page.value.length < PAGE) return { ok: true, value: [...found.values()] }
      if (found.size === had) return silent
    }
  }
  /** It has to be the one that was asked about. */
  const the = <V extends { id: string }>(id: string, read: Reader<V>): Reader<V> => (raw) => { const v = read(raw); return v?.id === id ? v : null }
  const bare = ({ reference: _, ...link }: Link & { reference: string }): Link => link
  const theLink = (id: string): Reader<Link> => (raw) => { const v = the(id, readLink)(raw); return v && bare(v) }
  const seconds = (d: Date) => Math.floor(d.getTime() / 1000)

  return {
    makeLink: (o, site) => once('POST', '/payment_links/', (raw) => { const v = readLink(raw); return v && v.reference === o.reference && v.amount === o.amount ? bare(v) : null }, {
      amount: o.amount, currency: 'INR', accept_partial: false, reference_id: o.reference, description: describe(o), expire_by: seconds(new Date(o.payBy!)),
      notify: { sms: false, email: false }, reminder_enable: false, notes: { order: o.reference, mode: o.mode }, callback_url: `${site}/order/return`, callback_method: 'get',
    }),
    // Only an empty list means that there is none. Links of others would mean that the question was not understood.
    findLink: async (reference) => {
      const found = await get(`/payment_links/?reference_id=${encodeURIComponent(reference)}`, (raw) => (isRaw(raw) ? all(raw.payment_links, readLink, (l) => l.reference === reference) : null))
      return !found.ok ? found : found.value.length > 1 ? silent : { ok: true, value: found.value[0] ? bare(found.value[0]) : null }
    },
    readLink: (id) => get(`/payment_links/${id}`, theLink(id)),
    extendLink: (id, until) => once('PATCH', `/payment_links/${id}`, theLink(id), { expire_by: seconds(until) }),
    cancelLink: (id) => once('POST', `/payment_links/${id}/cancel`, theLink(id)),
    paymentsOf: (order) => get(`/orders/${order}/payments`, (raw) => (isRaw(raw) ? all(raw.items, readPayment, (p) => p.orderId === order) : null)),
    readPayment: (id) => get(`/payments/${id}`, the(id, readPayment)),
    paymentsBetween: (from, to) => list(`/payments?from=${seconds(from)}&to=${seconds(to)}`, readPayment),
    refundsOf: async (id) => {
      const found = await list(`/payments/${id}/refunds`, readRefund, (r) => r.payment === id)
      return found.ok ? { ok: true, value: found.value.map(({ payment: _, ...r }) => r) } : found
    },
    readDispute: (id) => get(`/disputes/${id}`, the(id, readDispute)),
    disputesSince: (from) => list(`/disputes?from=${seconds(from)}`, readDispute),
  }
}

const same = (text: string, secret: string, signature: string | null) => {
  if (!secret || !signature) return false
  const ours = Buffer.from(createHmac('sha256', secret).update(text).digest('hex')), theirs = Buffer.from(signature)
  return ours.length === theirs.length && timingSafeEqual(ours, theirs)
}
/** What a buyer brings back from Razorpay, if its signature is right. It proves which link was paid, never how much. */
export function checkReturn(query: URLSearchParams, secret: string): { linkId: string; paymentId: string } | null {
  const [linkId, reference, status, paymentId] = ['link_id', 'link_reference_id', 'link_status', 'id'].map((name) => query.get(`razorpay_payment_${name}`) ?? '')
  return isId(linkId, 'plink') && isId(paymentId, 'pay') && same([linkId, reference, status, paymentId].join('|'), secret, query.get('razorpay_signature')) ? { linkId, paymentId } : null
}
/** Whether Razorpay itself wrote this message. It is signed as it came, character by character, before anybody has read it. */
export const checkMessage = (raw: string, signature: string | null, secret: string): boolean => same(raw, secret, signature)

/** Our own number, and nothing else that somebody may have typed there: on a link made by hand it can be a name. */
const isOurs = (v: unknown): v is string => typeof v === 'string' && /^[0-9A-Z]{10}$/.test(v)
/**
 * What a message is about: its name, and the ids, amounts and states in it. The telephone, the e-mail address and the card
 * that stand there as well are left where they are. `references` are our numbers, the surest first; `about` is the link that
 * a payment names in its description. Null: this is no message.
 */
export function readMessage(raw: string): { what: string; ids: Ids } | null {
  let said: unknown
  try { said = JSON.parse(raw) } catch { return null }
  if (!isRaw(said) || typeof said.event !== 'string' || !/^[a-z_.]{3,60}$/.test(said.event)) return null
  const all = isRaw(said.payload) ? said.payload : {}, part = (name: string): Raw => { const p = all[name]; return isRaw(p) && isRaw(p.entity) ? p.entity : {} }
  const [link, order, payment, refund, dispute] = ['payment_link', 'order', 'payment', 'refund', 'dispute'].map(part), noted = ({ notes }: Raw) => (isRaw(notes) ? notes.order : null)
  const references = [...new Set([link.reference_id, order.receipt, noted(order), noted(payment)].filter(isOurs))], about = typeof payment.description === 'string' ? payment.description.replace(/^#/, 'plink_') : null
  const id = (name: keyof Ids, v: unknown, kind: string): Ids => (isId(v, kind) ? { [name]: v } : {}), paid = readPayment(payment), questioned = readDispute(dispute)
  return { what: said.event, ids: {
    ...id('link', link.id, 'plink'), ...id('about', about, 'plink'), ...(references.length ? { references } : {}), ...id('payment', payment.id ?? refund.payment_id ?? dispute.payment_id, 'pay'), ...id('refund', refund.id, 'rfnd'),
    // In Razorpay's example of `payment_link.paid` the number of its order stands without its beginning, so only the payment names it.
    ...id('order', payment.order_id, 'order'), ...(paid ? { amount: paid.amount, currency: paid.currency, status: paid.status } : {}),
    ...(questioned ? { dispute: questioned.id, payment: questioned.paymentId, amount: questioned.amount, deducted: questioned.deducted, status: questioned.status, phase: questioned.phase, respondBy: questioned.respondBy } : {}),
  } }
}
