import { createHmac, randomInt } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'

import type { Payment } from '@/lib/orders/contract'

/** How Razorpay behaves for the moment. `list-behind`: the list of an order shows each payment as it was before the last thing that happened to it. */
export type Mood = 'well' | 'silent' | 'busy' | 'answer-lost' | 'unknown-error' | 'wrong-key' | 'other-account' | 'html-200' | 'paid-but-list-empty' | 'list-behind' | 'change-in-progress' | 'refuses-links'
/** A message as it is posted to the site: the exact characters that were signed, and the headers. */
export type Message = { body: string; headers: Record<string, string> }
type How = 'captured' | 'failed' | 'silent-bank' | 'authorized' | 'failed-then-good' | 'twice' | { amount: number } | { currency: string }
export type StandIn = {
  fetch: typeof fetch; listen: (port: number) => Promise<{ url: string; close: () => Promise<void> }>
  /** A buyer pays on the page of a link. With the number of an earlier payment the bank answers about that one after all, also when the link has ended meanwhile. */
  pay: (linkId: string, how: How, earlier?: string) => Payment
  returnAddress: (linkId: string) => string // the signed way back
  /** `late`: nothing comes now, all of it with the next delivery. `missing`: it never comes. `forged`: somebody else writes them, and the real ones still wait. What the site does not take is sent again next time, as Razorpay does. */
  deliver: (post: (m: Message) => Promise<Response>, plan: 'normal' | 'late' | 'doubled' | 'shuffled' | 'missing' | 'forged') => Promise<Response[]>
  /** `processed` and `failed` go on with a refund of this amount that is still `pending`. */
  refund: (paymentId: string, amount: number, status: 'pending' | 'processed' | 'failed') => void
  dispute: (paymentId: string, x: { status: string; phase?: string; respondBy?: number | null; deducted?: number }) => void
  mood: Mood; seen: { method: string; path: string; body: unknown }[]
  forget: () => void // every link and payment, and what was not sent yet
}

type Notes = Record<string, string>
type LinkRow = { id: string; state: 'created' | 'paid' | 'partially_paid' | 'cancelled'; amount: number; paid: number; reference: string; description: string; expireBy: number; notes: Notes; back: string; order: string | null; at: number; changed: number; told: boolean }
type PaymentRow = { id: string; link: LinkRow; order: string; amount: number; currency: string; status: Payment['status']; was: Payment['status'] | null; refunded: number; at: number }
type RefundRow = { id: string; payment: PaymentRow; amount: number; status: 'pending' | 'processed' | 'failed'; at: number }
type DisputeRow = { id: string; payment: PaymentRow; amount: number; deducted: number; status: string; phase: string; respondBy: number | null; at: number }
type Reply = { status: number; body: unknown } | null // null: no answer comes

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const some = (n: number) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('')
const signed = (text: string, key: string) => createHmac('sha256', key).update(text).digest('hex')
const refusal = (description: string, status = 400, code = 'BAD_REQUEST_ERROR') => ({ status, body: { error: { code, description, source: 'NA', step: 'NA', reason: 'NA', metadata: {} } } })
const FIELDS = ['amount', 'currency', 'accept_partial', 'first_min_partial_amount', 'reference_id', 'description', 'customer', 'expire_by', 'notify', 'reminder_enable', 'notes', 'callback_url', 'callback_method', 'options', 'upi_link']
const CHANGES = ['reference_id', 'expire_by', 'notes', 'accept_partial', 'reminder_enable']
const HALF_A_YEAR = 184 * 86_400
const UNKNOWN_ID = 'The id provided does not exist'

/**
 * Stands in for Razorpay in tests and in `verify` (27.1). It answers as the documentation of Razorpay says, refuses what
 * Razorpay refuses, and mixes the forms in which something is empty there. What it cannot prove is what Razorpay does where
 * its documentation is silent: that is the first trial (20.1).
 */
export function standIn({ now, keyId, keySecret, webhookSecret }: { now: () => Date; keyId: string; keySecret: string; webhookSecret: string }): StandIn {
  const links = new Map<string, LinkRow>(), payments = new Map<string, PaymentRow>(), refunds: RefundRow[] = [], disputes = new Map<string, DisputeRow>()
  const outbox: { id: string; body: string }[] = []
  let base = 'https://pages.invalid', turn = 0
  const at = () => Math.floor(now().getTime() / 1000)
  /** What is empty comes in another form each time. */
  const empty = <T>(...forms: T[]): T => forms[turn++ % forms.length]

  // ---- The things as Razorpay writes them ----
  const stateOf = (l: LinkRow) => (l.state === 'created' && l.expireBy <= at() ? 'expired' : l.state)
  const paidOn = (l: LinkRow) => [...payments.values()].filter((p) => p.link === l && (p.status === 'captured' || p.status === 'refunded'))
  const linkOf = (l: LinkRow) => {
    const paid = self.mood === 'paid-but-list-empty' ? [] : paidOn(l)
    return {
      accept_partial: false, amount: l.amount, amount_paid: l.paid, callback_method: 'get', callback_url: l.back, cancelled_at: l.state === 'cancelled' ? l.changed : empty<number | null>(0, null), created_at: l.at, currency: 'INR',
      customer: empty<unknown>([], null, {}), description: l.description, expire_by: l.expireBy, expired_at: 0, first_min_partial_amount: 0, id: l.id, notes: l.notes, notify: { email: false, sms: false, whatsapp: false },
      ...(l.order ? { order_id: l.order } : {}), payments: paid.length ? paid.map((p) => ({ amount: p.amount, created_at: p.at, method: 'upi', payment_id: p.id, plink_id: l.id, status: 'captured', updated_at: p.at })) : null,
      reference_id: l.reference, reminder_enable: false, reminders: [], short_url: `${base}/l/${l.id}`, status: stateOf(l), updated_at: l.changed, upi_link: false, user_id: empty('', 'HD1JAKCCPGDfRx'),
    }
  }
  const paymentOf = (p: PaymentRow) => ({
    id: p.id, entity: 'payment', amount: p.amount, currency: p.currency, status: p.status, order_id: p.order, invoice_id: null, international: false, method: 'upi', amount_refunded: p.refunded,
    refund_status: p.refunded ? (p.refunded >= p.amount ? 'full' : 'partial') : null, captured: p.status === 'captured' || p.status === 'refunded', description: `#${p.link.id.slice('plink_'.length)}`, card_id: null, bank: null, wallet: null, vpa: 'buyer@upi',
    email: 'buyer@pages.invalid', contact: '+919000000000', notes: p.link.notes, fee: empty<number | null>(0, null), tax: empty<number | null>(0, null),
    ...(p.status === 'failed' ? { error_code: 'BAD_REQUEST_ERROR', error_description: 'The bank has declined the payment.', error_source: 'bank', error_step: 'payment_authorization', error_reason: 'payment_failed' }
      : { error_code: null, error_description: null, error_source: empty<string | null>(null, 'NA'), error_step: null, error_reason: null }),
    acquirer_data: empty<unknown>({}, [], { rrn: '000000000000' }), created_at: p.at,
  })
  const orderOf = (l: LinkRow) => ({ id: l.order, entity: 'order', amount: l.amount, amount_paid: l.paid, amount_due: Math.max(0, l.amount - l.paid), currency: 'INR', receipt: l.reference, offer_id: null, status: l.paid ? 'paid' : 'attempted', attempts: 1, notes: l.notes, created_at: l.at })
  const refundOf = (r: RefundRow) => ({ id: r.id, entity: 'refund', amount: r.amount, currency: r.payment.currency, payment_id: r.payment.id, notes: empty<unknown>([], null, {}), receipt: null, acquirer_data: { arn: null }, created_at: r.at, batch_id: null, status: r.status, speed_processed: 'normal', speed_requested: 'normal' })
  const disputeOf = (d: DisputeRow) => ({ id: d.id, entity: 'dispute', payment_id: d.payment.id, amount: d.amount, currency: d.payment.currency, amount_deducted: d.deducted, reason_code: 'goods_not_received', respond_by: d.respondBy, status: d.status, phase: d.phase, created_at: d.at })
  const forSite = (p: PaymentRow): Payment => ({ id: p.id, orderId: p.order, amount: p.amount, currency: p.currency, status: p.status, method: 'upi', refunded: p.refunded, reference: p.link.notes.order ?? null, at: p.at * 1000 })

  // ---- Messages ----
  const say = (event: string, payload: Record<string, unknown>) => {
    outbox.push({ id: some(14), body: JSON.stringify({ entity: 'event', account_id: 'acc_StandInStandIn', event, contains: Object.keys(payload), payload: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, { entity: v }])), created_at: at() }) })
  }
  /** One payment that has come through: four messages, and in the last one the number of the order stands without its beginning. */
  const sayPaid = (p: PaymentRow, wasOpen: boolean) => {
    say('payment.captured', { payment: paymentOf(p) })
    say('order.paid', { payment: paymentOf(p), order: orderOf(p.link) })
    if (wasOpen) say('payment_link.paid', { payment_link: linkOf(p.link), order: { ...orderOf(p.link), id: p.link.order!.slice('order_'.length), product_id: p.link.id.slice('plink_'.length), product_type: 'payment_link_v2' }, payment: paymentOf(p) })
  }
  const sayWhatTheClockDid = () => { for (const l of links.values()) if (!l.told && stateOf(l) === 'expired') { l.told = true; say('payment_link.expired', { payment_link: linkOf(l) }) } }

  // ---- What a buyer, the house and a bank do ----
  const capture = (p: PaymentRow) => {
    const l = p.link, wasOpen = l.state === 'created' && stateOf(l) === 'created'
    p.status = 'captured'
    l.paid += p.amount
    if (wasOpen) Object.assign(l, { state: p.amount < l.amount ? 'partially_paid' : 'paid', changed: at() })
    sayPaid(p, wasOpen)
  }
  const pay: StandIn['pay'] = (linkId, how, earlier) => {
    const l = links.get(linkId)
    if (!l) throw new Error(`There is no link ${linkId}.`)
    const known = earlier ? payments.get(earlier) : undefined
    if (earlier && known?.link !== l) throw new Error(`The payment ${earlier} does not belong to ${linkId}.`)
    if (!known && stateOf(l) !== 'created') throw new Error(`The page of ${linkId} cannot be opened: ${stateOf(l)}.`)
    l.order ??= `order_${some(14)}`
    const fresh = (): PaymentRow => { const p: PaymentRow = { id: `pay_${some(14)}`, link: l, order: l.order!, amount: l.amount, currency: 'INR', status: 'created', was: null, refunded: 0, at: at() }; payments.set(p.id, p); return p }
    const p = known ?? fresh()
    if (known) known.was = known.status
    if (typeof how === 'object') Object.assign(p, how)
    if (how === 'silent-bank') return forSite(p)
    if (how === 'failed' || how === 'failed-then-good') { p.status = 'failed'; say('payment.failed', { payment: paymentOf(p) }) }
    if (how === 'failed') return forSite(p)
    if (p.status !== 'authorized') { p.status = 'authorized'; say('payment.authorized', { payment: paymentOf(p) }) }
    if (how === 'authorized') return forSite(p)
    const second = how === 'twice' ? fresh() : null // begun while the page was still open
    capture(p)
    if (second) { say('payment.authorized', { payment: paymentOf(second) }); capture(second) }
    return forSite(second ?? p)
  }
  const refund: StandIn['refund'] = (paymentId, amount, status) => {
    const payment = payments.get(paymentId)
    if (!payment) throw new Error(`There is no payment ${paymentId}.`)
    let r = status === 'pending' ? undefined : refunds.find((x) => x.payment === payment && x.amount === amount && x.status === 'pending')
    if (r) r.status = status
    else { r = { id: `rfnd_${some(14)}`, payment, amount, status, at: at() }; refunds.push(r); say('refund.created', { refund: refundOf(r), payment: paymentOf(payment) }) }
    payment.was = payment.status
    payment.refunded = refunds.filter((x) => x.payment === payment && x.status !== 'failed').reduce((sum, x) => sum + x.amount, 0)
    payment.status = payment.refunded >= payment.amount ? 'refunded' : 'captured'
    if (status !== 'pending') say(`refund.${status}`, { refund: refundOf(r), payment: paymentOf(payment) })
  }
  const dispute: StandIn['dispute'] = (paymentId, x) => {
    const payment = payments.get(paymentId)
    if (!payment) throw new Error(`There is no payment ${paymentId}.`)
    let d = [...disputes.values()].find((y) => y.payment === payment && ['open', 'under_review'].includes(y.status))
    const isNew = !d
    d ??= { id: `disp_${some(14)}`, payment, amount: payment.amount, deducted: 0, status: 'open', phase: 'chargeback', respondBy: at() + 3 * 86_400, at: at() }
    disputes.set(d.id, d)
    if (isNew) { if (x.respondBy !== undefined) d.respondBy = x.respondBy; if (x.phase) d.phase = x.phase; say('payment.dispute.created', { payment: paymentOf(payment), dispute: disputeOf(d) }) }
    Object.assign(d, { status: x.status, ...(x.phase ? { phase: x.phase } : {}), ...(x.respondBy === undefined ? {} : { respondBy: x.respondBy }), ...(x.deducted === undefined ? {} : { deducted: x.deducted }) })
    if (x.status !== 'open') say(`payment.dispute.${x.status}`, { payment: paymentOf(payment), dispute: disputeOf(d) })
  }

  // ---- What the site asks ----
  const collection = <T>(rows: T[], q: URLSearchParams, show: (row: T) => unknown): Reply => {
    const count = Number(q.get('count') ?? 10), skip = Number(q.get('skip') ?? 0)
    if (!Number.isInteger(count) || count < 1 || count > 100) return refusal(count > 100 ? 'The count must be no greater than 100.' : 'The count must be at least 1.')
    const items = rows.slice(skip, skip + count).map(show)
    return { status: 200, body: { entity: 'collection', count: items.length, items } }
  }
  const between = <T extends { at: number }>(rows: T[], q: URLSearchParams) => rows.filter((r) => r.at >= Number(q.get('from') ?? 0) && r.at <= Number(q.get('to') ?? Infinity)).sort((a, b) => b.at - a.at)
  const whyNot = (b: Record<string, unknown>): string | null => {
    const notes = Object.values((b.notes ?? {}) as Notes), until = b.expire_by as number
    if (Object.keys(b).some((k) => !FIELDS.includes(k))) return 'extra fields sent.'
    if (b.amount == null) return 'amount: cannot be blank.'
    if (!Number.isInteger(b.amount)) return 'amount, should be a whole number for e.g. 2234 to create a payment link for INR 22.34.'
    if (Number(b.amount) < 100) return 'amount: amount should be minimum 100 for INR.'
    if (b.currency !== undefined && b.currency !== 'INR') return 'amount: currency: wrong input field, please find the list of supported currencies on the documentation.'
    if (b.expire_by !== undefined && !Number.isInteger(until)) return 'incorrect JSON object received - faulty key: expire_by.'
    if (until < at() + 15 * 60) return 'timestamp must be atleast 15 minutes in future'
    if (until > at() + HALF_A_YEAR) return 'expire_by: the date cannot be more than six months from the day the link is made.'
    if (String(b.reference_id ?? '').length > 40) return 'reference_id: the length must be no more than 40.'
    if (String(b.description ?? '').length > 2048) return 'description: the length must be no more than 2048.'
    if (notes.length > 15) return 'notes: the number of fields must not be greater than 15.'
    if (notes.some((n) => String(n).length > 255)) return 'value: the length must not be greater than 255.'
    if (b.callback_url !== undefined && !/^https?:\/\//.test(String(b.callback_url))) return 'callback_url: URL should be sent in callback_url field.'
    if (b.callback_method !== undefined && b.callback_method !== 'get') return 'callback_method: must be a valid value.'
    if (b.reference_id && [...links.values()].some((l) => l.reference === b.reference_id)) return 'payment link creation with reference ID already attempted'
    return null
  }
  const make = (b: Record<string, unknown>): Reply => {
    if (self.mood === 'refuses-links') return refusal('Invalid access: Cannot create a payment link in live mode, as live mode is disabled for merchant.')
    const why = whyNot(b)
    if (why) return refusal(why)
    const l: LinkRow = { id: `plink_${some(14)}`, state: 'created', amount: Number(b.amount), paid: 0, reference: String(b.reference_id ?? ''), description: String(b.description ?? ''), expireBy: Number(b.expire_by ?? at() + HALF_A_YEAR), notes: (b.notes ?? {}) as Notes, back: String(b.callback_url ?? ''), order: null, at: at(), changed: at(), told: false }
    links.set(l.id, l)
    return { status: 200, body: linkOf(l) }
  }
  const change = (l: LinkRow, b: Record<string, unknown>): Reply => {
    if (Object.keys(b).some((k) => !CHANGES.includes(k))) return refusal(`extra fields sent in state ${stateOf(l)}.`)
    if (stateOf(l) !== 'created') return refusal('update can only be made in created or partially paid state')
    if (b.expire_by !== undefined && (!Number.isInteger(b.expire_by) || Number(b.expire_by) < at() + 15 * 60)) return refusal('timestamp must be atleast 15 minutes in future')
    if (b.expire_by !== undefined) Object.assign(l, { expireBy: Number(b.expire_by), changed: at() })
    return { status: 200, body: linkOf(l) }
  }
  const cancel = (l: LinkRow): Reply => {
    if (l.state === 'paid' || l.state === 'partially_paid') return refusal('cannot cancel or expire an already paid/partially paid link')
    if (stateOf(l) !== 'created') return refusal('cannot cancel or expire an expired link')
    Object.assign(l, { state: 'cancelled', changed: at() })
    say('payment_link.cancelled', { payment_link: linkOf(l) })
    return { status: 200, body: linkOf(l) }
  }
  const answer = (method: string, address: URL, sent: unknown): Reply => {
    const [what, id, more] = address.pathname.replace(/^\/v1\//, '').replace(/\/$/, '').split('/'), q = address.searchParams, b = (sent ?? {}) as Record<string, unknown>
    const known = <T>(map: Map<string, T>, then: (row: T) => Reply): Reply => { const row = self.mood === 'other-account' ? undefined : map.get(id); return row ? then(row) : refusal(UNKNOWN_ID) }
    if (!address.pathname.startsWith('/v1/')) return refusal('The requested URL was not found on the server.')
    if (what === 'payment_links' && !id) {
      if (method === 'POST') return make(b)
      const wanted = q.get('reference_id'), mine = self.mood === 'other-account' ? [] : [...links.values()].filter((l) => !wanted || l.reference === wanted)
      return { status: 200, body: { payment_links: mine.map(linkOf) } }
    }
    if (what === 'payment_links') return known(links, (l) => {
      if (method !== 'GET' && self.mood === 'change-in-progress') return refusal('an update is already in progress.')
      return method === 'PATCH' ? change(l, b) : method === 'POST' && more === 'cancel' ? cancel(l) : method === 'GET' && !more ? { status: 200, body: linkOf(l) } : refusal('The requested URL was not found on the server.')
    })
    if (method !== 'GET') return refusal('The requested URL was not found on the server.')
    if (what === 'orders' && more === 'payments') {
      const mine = [...links.values()].find((l) => l.order === id)
      if (!mine || self.mood === 'other-account') return refusal(UNKNOWN_ID)
      // Not all of them on one page at Razorpay either, but a link takes few payments, and the documentation knows no `count` here.
      const all = [...payments.values()].filter((p) => p.order === id).reverse(), rows = self.mood === 'paid-but-list-empty' ? [] : self.mood === 'list-behind' ? all.flatMap((p) => (p.was ? [{ ...p, status: p.was }] : [])) : all
      return { status: 200, body: { entity: 'collection', count: rows.length, items: rows.map(paymentOf) } }
    }
    if (what === 'payments' && !id) return collection(self.mood === 'other-account' ? [] : between([...payments.values()], q), q, paymentOf)
    if (what === 'payments' && more === 'refunds') return known(payments, (p) => collection(refunds.filter((r) => r.payment === p).reverse(), q, refundOf))
    if (what === 'payments' && !more) return known(payments, (p) => ({ status: 200, body: paymentOf(p) }))
    if (what === 'disputes' && !id) return collection(self.mood === 'other-account' ? [] : between([...disputes.values()], q), q, disputeOf)
    if (what === 'disputes' && !more) return known(disputes, (d) => ({ status: 200, body: disputeOf(d) }))
    return refusal('The requested URL was not found on the server.')
  }
  /** One question with its whole answer: the characters, not an object, because a page of HTML has to be possible. */
  const ask = (method: string, address: URL, key: string | null, text: string): { status: number; type: string; text: string } | null => {
    let sent: unknown = null, readable = true
    try { sent = text ? JSON.parse(text) : null } catch { readable = false }
    self.seen.push({ method, path: address.pathname + address.search, body: readable ? sent : text })
    const json = (r: Reply) => r && { status: r.status, type: 'application/json', text: JSON.stringify(r.body) }
    if (self.mood === 'silent') return null
    if (self.mood === 'busy') return json(refusal('Request failed. Please try after sometime.', 429))
    if (self.mood === 'html-200') return { status: 200, type: 'text/html', text: '<!doctype html><title>Maintenance</title><h1>We will be back soon</h1>' }
    if (self.mood === 'unknown-error') return empty(json(refusal('We are facing some trouble completing your request at the moment. Please try again shortly.', 500, 'SERVER_ERROR')), json({ status: 200, body: { error: { code: 'SOMETHING_NEW', description: 'Nobody has seen this one yet.' } } }), { status: 503, type: 'text/plain', text: '' })
    if (self.mood === 'wrong-key' || key !== `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`) return json(refusal('Authentication failed', 401))
    if (!readable) return json(refusal('incorrect JSON object received'))
    const done = json(answer(method, address, sent))
    return self.mood === 'answer-lost' && method !== 'GET' ? null : done
  }

  // ---- The two ways to it: an injected `fetch`, and a small server for a real browser ----
  const page = (l: LinkRow, said = '') => {
    const open = stateOf(l) === 'created', rupees = (l.amount / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })
    const form = `<form method="post"><p><label>Phone <input name="contact" type="tel" autocomplete="tel"></label></p><p><label>Email <input name="email" type="email" autocomplete="email"></label></p>
<p><button name="how" value="captured">Pay</button> <button name="how" value="failed">Let it fail</button> <button name="how" value="silent-bank">The bank does not answer</button></p></form>`
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Stand-in for Razorpay</title><h1>Stand-in for Razorpay</h1>
<p>${l.description.replace(/[<&]/g, '')}</p><p>₹ ${rupees}</p>${said && `<p role="status">${said}</p>`}${open ? form : `<p>This link cannot be used: ${stateOf(l)}.</p>`}</html>`
  }
  const whole = async (req: IncomingMessage) => { const parts: Buffer[] = []; for await (const part of req) parts.push(part as Buffer); return Buffer.concat(parts).toString('utf8') }
  const listen: StandIn['listen'] = (port) => new Promise((ready, failed) => {
    const server = createServer((req, res) => void (async () => {
      const address = new URL(req.url ?? '/', base), text = await whole(req)
      const l = address.pathname.startsWith('/l/') && links.get(address.pathname.slice(3))
      if (l) {
        const how = new URLSearchParams(text).get('how') as 'captured' | 'failed' | 'silent-bank' | null
        const paid = req.method === 'POST' && how && stateOf(l) === 'created' ? pay(l.id, how) : null
        if (paid?.status === 'captured') return void res.writeHead(303, { location: returnAddress(l.id) }).end()
        return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page(l, paid ? (how === 'failed' ? 'The payment has failed.' : 'The bank has not answered yet.') : ''))
      }
      const got = ask(req.method ?? 'GET', address, req.headers.authorization ?? null, text)
      if (!got) return void req.socket.destroy()
      res.writeHead(got.status, { 'content-type': got.type }).end(got.text)
    })().catch(() => req.socket.destroy()))
    server.on('error', failed)
    server.listen(port, '127.0.0.1', () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      ready({ url: base, close: () => new Promise((done) => { server.close(() => done()); server.closeAllConnections() }) })
    })
  })
  const returnAddress = (linkId: string) => {
    const l = links.get(linkId), p = l && paidOn(l).at(-1)
    if (!l || !p) throw new Error(`Nobody has paid on ${linkId}: Razorpay sends a buyer back only after that.`)
    const status = l.state === 'partially_paid' ? 'partially_paid' : 'paid'
    return `${l.back}?${new URLSearchParams({ razorpay_payment_id: p.id, razorpay_payment_link_id: l.id, razorpay_payment_link_reference_id: l.reference, razorpay_payment_link_status: status, razorpay_signature: signed([l.id, l.reference, status, p.id].join('|'), keySecret) })}`
  }
  const deliver: StandIn['deliver'] = async (post, plan) => {
    sayWhatTheClockDid()
    if (plan === 'late') return []
    const all = outbox.splice(0), got: Response[] = []
    if (plan === 'missing') return []
    if (plan === 'forged') outbox.push(...all)
    // Mixed up differently each time: the last one first, or cut like a pack of cards.
    if (plan === 'shuffled') { all.reverse(); all.push(...all.splice(0, turn++ % Math.max(1, all.length))) }
    for (const m of all) {
      const send = () => post({ body: m.body, headers: { 'content-type': 'application/json', 'user-agent': 'Razorpay-Webhook/v1', 'x-razorpay-event-id': m.id, 'x-razorpay-signature': signed(m.body, plan === 'forged' ? 'somebody else' : webhookSecret) } })
      const answers = await Promise.all(plan === 'doubled' ? [send(), send()] : [send()])
      if (plan !== 'forged' && answers.some((a) => !a.ok)) outbox.push(m)
      got.push(...answers)
    }
    return got
  }

  const self: StandIn = {
    mood: 'well', seen: [], listen, pay, refund, dispute, returnAddress, deliver,
    forget: () => { for (const all of [links, payments, disputes]) all.clear(); refunds.length = outbox.length = self.seen.length = 0; self.mood = 'well' },
    fetch: async (input, init) => {
      init?.signal?.throwIfAborted()
      const headers = new Headers(init?.headers)
      const got = ask(init?.method ?? 'GET', new URL(input instanceof Request ? input.url : input), headers.get('authorization'), typeof init?.body === 'string' ? init.body : '')
      if (!got) throw new TypeError('fetch failed')
      return new Response(got.text, { status: got.status, headers: { 'content-type': got.type } })
    },
  }
  return self
}
