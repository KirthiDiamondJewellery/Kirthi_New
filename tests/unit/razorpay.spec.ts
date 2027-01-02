import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import type { Answer, Keys, Payment } from '@/lib/orders/contract'
import { checkMessage, checkReturn, razorpay, readMessage } from '@/lib/razorpay'
import { mailSink } from '../mail/sink'
import { standIn, type Message, type Mood } from '../razorpay/standIn'
import { anOrder, NOW } from '../shop'

/** The client for Razorpay, tried against the stand-in, and the stand-in itself: it has to refuse what Razorpay refuses (sections 10 and 27.1). */
const KEYS: Keys = { id: 'rzp_test_made_up', secret: 'made-up-secret', webhook: 'made-up-webhook', api: 'https://api.pages.invalid' }
const SITE = 'https://test.invalid'
const order = (reference = '7KQ2M9XRTW') => anOrder({ mode: 'test', reference, linkId: null, payBy: new Date(NOW.getTime() + 30 * 60_000).toISOString(), pieceCopy: { name: 'Lotus ring', reference: 'KD-014' } as never })
const start = (mood: Mood = 'well') => {
  let time = NOW.getTime()
  const s = standIn({ now: () => new Date(time), keyId: KEYS.id, keySecret: KEYS.secret, webhookSecret: KEYS.webhook })
  s.mood = mood
  return { s, r: razorpay(s.fetch, KEYS), pass: (minutes: number) => { time += minutes * 60_000 } }
}
const good = <T,>(a: Answer<T>): T => { if (!a.ok) throw new Error(`Razorpay said ${a.why}: ${a.text ?? ''}`); return a.value }
const raw = (s: ReturnType<typeof start>['s'], method: string, path: string, body?: unknown, key = `${KEYS.id}:${KEYS.secret}`) =>
  s.fetch(`${KEYS.api}/v1${path}`, { method, headers: { authorization: `Basic ${Buffer.from(key).toString('base64')}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then(async (a) => ({ status: a.status, body: await a.json() }))

describe('The stand-in refuses what Razorpay refuses', () => {
  const FINE = { amount: 24610000, currency: 'INR', reference_id: 'A', expire_by: NOW.getTime() / 1000 + 1800, notes: { order: 'A' }, callback_url: `${SITE}/order/return`, callback_method: 'get' }
  it.each([
    ['a field it does not know', { colour: 'red' }, /extra fields sent/], ['an amount that is not whole', { amount: 100.5 }, /whole number/], ['less than a rupee', { amount: 99 }, /minimum 100/], ['no amount', { amount: undefined }, /cannot be blank/],
    ['fourteen minutes', { expire_by: NOW.getTime() / 1000 + 14 * 60 }, /15 minutes/], ['seven months', { expire_by: NOW.getTime() / 1000 + 210 * 86_400 }, /six months/], ['a day in words', { expire_by: '2026-12-27' }, /expire_by/],
    ['a long reference', { reference_id: 'x'.repeat(41) }, /no more than 40/], ['sixteen notes', { notes: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, 'x'])) }, /15/], ['a long note', { notes: { a: 'x'.repeat(256) } }, /255/], ['a way back by post', { callback_method: 'post' }, /callback_method/],
  ])('%s', async (_, x, says) => {
    const a = await raw(start().s, 'POST', '/payment_links/', { ...FINE, ...x })
    expect(a.status).toBe(400)
    expect(a.body.error).toMatchObject({ code: 'BAD_REQUEST_ERROR', source: 'NA', metadata: {} })
    expect(a.body.error.description).toMatch(says)
  })
  it('a reference for the second time, a wrong key and an address nobody knows', async () => {
    const { s } = start()
    expect((await raw(s, 'POST', '/payment_links/', FINE)).status).toBe(200)
    expect((await raw(s, 'POST', '/payment_links/', FINE)).body.error.description).toMatch(/already attempted/)
    expect(await raw(s, 'GET', '/payment_links/', undefined, 'rzp_test_other:x')).toEqual({ status: 401, body: { error: { code: 'BAD_REQUEST_ERROR', description: 'Authentication failed', source: 'NA', step: 'NA', reason: 'NA', metadata: {} } } })
    expect((await raw(s, 'GET', '/invoices/')).status).toBe(400)
  })
  it('changing or cancelling a link that has ended, by the clock too, and any change but the ones it knows', async () => {
    const { s, pass } = start(), { id } = (await raw(s, 'POST', '/payment_links/', FINE)).body
    expect((await raw(s, 'PATCH', `/payment_links/${id}`, { amount: 100 })).body.error.description).toMatch(/extra fields/)
    pass(31)
    expect((await raw(s, 'GET', `/payment_links/${id}`)).body).toMatchObject({ status: 'expired', payments: null })
    expect((await raw(s, 'POST', `/payment_links/${id}/cancel`)).body.error.description).toMatch(/expired/)
    expect((await raw(s, 'PATCH', `/payment_links/${id}`, { expire_by: NOW.getTime() / 1000 + 9000 })).body.error.description).toMatch(/created or partially paid/)
    expect(() => s.pay(id, 'captured')).toThrow(/cannot be opened/)
  })
  it('sends the messages of one sale signed, with the notes of the link, and repeats what the site did not take with the same number', async () => {
    const { s } = start(), { id } = (await raw(s, 'POST', '/payment_links/', FINE)).body, got: Message[] = []
    expect((await raw(s, 'GET', `/payment_links/${id}`)).body.order_id).toBeUndefined()
    const paid = s.pay(id, 'captured'), keep = (status: number) => async (m: Message) => { got.push(m); return new Response(null, { status }) }
    expect(await s.deliver(keep(200), 'late')).toEqual([])
    await s.deliver(keep(500), 'normal')
    await s.deliver(keep(200), 'doubled')
    const events = got.map((m) => ({ ...JSON.parse(m.body), n: m.headers['x-razorpay-event-id'] }))
    expect(events.slice(0, 4).map((e) => e.event)).toEqual(['payment.authorized', 'payment.captured', 'order.paid', 'payment_link.paid'])
    expect(events.slice(4).map((e) => e.n)).toEqual(events.slice(0, 4).flatMap((e) => [e.n, e.n]))
    const last = events[3].payload
    expect(last.payment.entity).toMatchObject({ id: paid.id, order_id: paid.orderId, notes: FINE.notes, description: `#${id.slice(6)}` })
    expect(`order_${last.order.entity.id}`).toBe(paid.orderId)
    expect(last.order.entity).toMatchObject({ receipt: 'A', notes: FINE.notes })
    for (const m of got) expect(m.headers['x-razorpay-signature']).toBe(createHmac('sha256', KEYS.webhook).update(m.body).digest('hex'))
  })
  it('a dispute leaves the payment as it was, also when it is lost', async () => {
    const { s } = start(), { id } = (await raw(s, 'POST', '/payment_links/', FINE)).body, p = s.pay(id, 'captured')
    s.dispute(p.id, { status: 'open' })
    s.dispute(p.id, { status: 'lost', deducted: 24610000 })
    expect((await raw(s, 'GET', `/payments/${p.id}`)).body).toMatchObject({ status: 'captured', amount_refunded: 0 })
    expect((await raw(s, 'GET', '/disputes?from=0')).body).toMatchObject({ entity: 'collection', count: 1, items: [{ status: 'lost', amount_deducted: 24610000 }] })
  })
  it('stands on this machine as a server with a page for each link, on which somebody can pay', async () => {
    const { s } = start(), here = await s.listen(0)
    try {
      const { short_url, id } = (await raw(s, 'POST', '/payment_links/', FINE)).body
      expect(short_url).toBe(`${here.url}/l/${id}`)
      expect(await (await fetch(short_url)).text()).toMatch(/name="contact"[\s\S]*name="email"[\s\S]*Pay[\s\S]*Let it fail[\s\S]*The bank does not answer/)
      const press = (how: string) => fetch(short_url, { method: 'POST', body: new URLSearchParams({ contact: '98470 00000', email: 'buyer@pages.invalid', how }), redirect: 'manual' })
      expect(await (await press('failed')).text()).toMatch(/has failed/)
      const back = await press('captured')
      expect([back.status, back.headers.get('location')]).toEqual([303, s.returnAddress(id)])
      expect(await (await fetch(short_url)).text()).toMatch(/cannot be used: paid/)
      const over = razorpay(fetch, { ...KEYS, api: here.url })
      expect(good(await over.readLink(id))).toMatchObject({ id, status: 'paid' })
      s.mood = 'silent'
      expect(await over.readLink(id)).toEqual({ ok: false, why: 'silent' })
    } finally { await here.close() }
  })
})

describe('The client', () => {
  it('makes a link with exactly the fields of the document, and nothing about the buyer', async () => {
    const { s, r } = start(), link = good(await r.makeLink(order(), SITE))
    expect(s.seen[0]).toEqual({ method: 'POST', path: '/v1/payment_links/', body: {
      amount: 24610000, currency: 'INR', accept_partial: false, reference_id: '7KQ2M9XRTW', description: 'Lotus ring, ref. KD-014. Order 7KQ2M9XRTW', expire_by: NOW.getTime() / 1000 + 1800,
      notify: { sms: false, email: false }, reminder_enable: false, notes: { order: '7KQ2M9XRTW', mode: 'test' }, callback_url: 'https://test.invalid/order/return', callback_method: 'get',
    } })
    expect(link).toEqual({ id: expect.stringMatching(/^plink_/), url: expect.stringMatching(/^https:\/\//), status: 'created', amount: 24610000, orderId: null, payments: [], expireBy: NOW.getTime() + 1_800_000 })
  })
  it('cuts a long description at 200 characters, and the number of the order stays readable', async () => {
    const { s, r } = start()
    good(await r.makeLink({ ...order(), pieceCopy: { name: 'x'.repeat(400), reference: 'KD-014' } as never }, SITE))
    const { description } = s.seen[0].body as { description: string }
    expect(description).toHaveLength(200)
    expect(description).toMatch(/Order 7KQ2M9XRTW$/)
  })
  it('reads the whole way of a sale', async () => {
    const { s, r, pass } = start(), made = good(await r.makeLink(order(), SITE))
    expect(good(await r.findLink('7KQ2M9XRTW'))).toEqual(made)
    expect(good(await r.findLink('NOBODY'))).toBeNull()
    expect(good(await r.extendLink(made.id, new Date(NOW.getTime() + 3_600_000))).expireBy).toBe(NOW.getTime() + 3_600_000)
    expect(s.seen.at(-1)).toMatchObject({ method: 'PATCH', body: { expire_by: NOW.getTime() / 1000 + 3600 } })
    pass(1)
    const paid = s.pay(made.id, 'captured'), link = good(await r.readLink(made.id))
    expect(link).toMatchObject({ status: 'paid', orderId: paid.orderId, payments: [paid.id] })
    expect(good(await r.paymentsOf(link.orderId!))).toEqual([paid])
    expect(paid).toEqual({ id: paid.id, orderId: paid.orderId, amount: 24610000, currency: 'INR', status: 'captured', method: 'upi', refunded: 0, reference: '7KQ2M9XRTW', at: NOW.getTime() + 60_000 })
    expect(good(await r.readPayment(paid.id))).toEqual(paid)
    s.refund(paid.id, 1000, 'pending')
    s.refund(paid.id, 24609000, 'processed')
    expect(good(await r.refundsOf(paid.id)).map((x) => [x.amount, x.status])).toEqual([[24609000, 'processed'], [1000, 'pending']])
    expect(good(await r.readPayment(paid.id))).toMatchObject({ status: 'refunded', refunded: 24610000 })
    s.dispute(paid.id, { status: 'open', respondBy: NOW.getTime() / 1000 + 100 })
    const [d] = good(await r.disputesSince(new Date(NOW.getTime() - 1000)))
    expect(d).toEqual({ id: expect.stringMatching(/^disp_/), paymentId: paid.id, amount: 24610000, deducted: 0, status: 'open', phase: 'chargeback', respondBy: NOW.getTime() + 100_000 })
    expect(good(await r.readDispute(d.id))).toEqual(d)
  })
  it('closes a link and says what it is then', async () => {
    const { r } = start(), { id } = good(await r.makeLink(order(), SITE))
    expect(good(await r.cancelLink(id)).status).toBe('cancelled')
    expect(await r.cancelLink(id)).toMatchObject({ ok: false, why: 'refused', code: 'BAD_REQUEST_ERROR', text: expect.stringMatching(/expired/) })
  })
  it('turns the pages of a long list, and counts nobody twice who has moved on to the next page', async () => {
    const { s, r } = start(), { id } = good(await r.makeLink(order(), SITE)), all = Array.from({ length: 230 }, () => s.pay(id, 'silent-bank').id)
    s.seen.length = 0
    expect(good(await r.paymentsBetween(new Date(NOW.getTime() - 1000), new Date(NOW.getTime() + 1000))).map((p) => p.id).sort()).toEqual(all.sort())
    expect(s.seen.map((x) => new URL(x.path, SITE).searchParams.get('skip'))).toEqual(['0', '100', '200'])
    const moving = razorpay(async (...a) => { const got = await s.fetch(...a); s.pay(id, 'silent-bank'); return got }, KEYS)
    const ids = good(await moving.paymentsBetween(new Date(NOW.getTime() - 1000), new Date(NOW.getTime() + 1000))).map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of all) expect(ids).toContain(p)
    // A list that begins again with the same page each time would never end. What is behind it nobody knows.
    let asked = 0
    const stuck = razorpay(async (url, init) => { if (++asked > 5) throw new Error('It goes on for ever.'); return s.fetch(String(url).replace(/skip=\d+/, 'skip=0'), init) }, KEYS)
    expect([await stuck.paymentsBetween(new Date(NOW.getTime() - 1000), new Date(NOW.getTime() + 1000)), asked]).toEqual([{ ok: false, why: 'silent' }, 2])
  })

  const SILENT: Mood[] = ['silent', 'busy', 'unknown-error', 'html-200']
  it.concurrent.each(SILENT)('knows nothing when Razorpay is in the mood "%s": it asks once more, and never writes twice', async (mood) => {
    const { s, r } = start(), { id } = good(await r.makeLink(order(), SITE)), p = s.pay(id, 'captured')
    s.mood = mood
    s.seen.length = 0
    const got = await Promise.all([r.readLink(id), r.findLink('7KQ2M9XRTW'), r.paymentsOf(p.orderId!), r.readPayment(p.id), r.refundsOf(p.id), r.disputesSince(NOW)])
    for (const a of got) expect(a).toMatchObject({ ok: false, why: 'silent' })
    expect(s.seen).toHaveLength(2 * got.length)
    for (const write of [() => r.makeLink(order('SECOND'), SITE), () => r.extendLink(id, new Date(NOW.getTime() + 3_600_000)), () => r.cancelLink(id)]) {
      s.seen.length = 0
      expect(await write()).toMatchObject({ ok: false, why: 'silent' })
      expect(s.seen).toHaveLength(1)
    }
  })
  it('takes the second answer when the first was lost', async () => {
    const { s, r } = start(), made = good(await r.makeLink(order(), SITE))
    let n = 0
    const once = razorpay(async (...a) => { if (!n++) throw new TypeError('fetch failed'); return s.fetch(...a) }, KEYS)
    expect(good(await once.readLink(made.id))).toEqual(made)
  })
  it('says that the key is refused, for a wrong key and for things of another account', async () => {
    const { s, r } = start(), { id } = good(await r.makeLink(order(), SITE)), p = s.pay(id, 'captured')
    for (const mood of ['wrong-key', 'other-account'] as const) {
      s.mood = mood
      s.seen.length = 0
      for (const ask of [() => r.readLink(id), () => r.paymentsOf(p.orderId!), () => r.readPayment(p.id), () => r.refundsOf(p.id), () => r.cancelLink(id)]) expect(await ask(), mood).toMatchObject({ ok: false, why: 'key' })
      expect(s.seen).toHaveLength(5)
    }
    expect(await razorpay(async () => new Response('<h1>Forbidden</h1>', { status: 403 }), KEYS).makeLink(order(), SITE)).toMatchObject({ ok: false, why: 'key' })
  })
  it('says what Razorpay has refused, in its own words', async () => {
    const { r } = start('refuses-links')
    expect(await r.makeLink(order(), SITE)).toEqual({ ok: false, why: 'refused', code: 'BAD_REQUEST_ERROR', text: expect.stringMatching(/live mode is disabled/) })
  })
  it('gives up after ten seconds', async () => {
    const mute = razorpay((_, init) => new Promise((_ok, no) => init!.signal!.addEventListener('abort', () => no(init!.signal!.reason))), KEYS), from = Date.now()
    expect(await mute.makeLink(order(), SITE)).toEqual({ ok: false, why: 'silent' })
    expect(Date.now() - from).toBeGreaterThan(9_500)
    expect(Date.now() - from).toBeLessThan(13_000)
  })

  // One answer after the other that is complete but for one thing. None may pass for what it is not.
  const LINK = { id: 'plink_A1', status: 'created', amount: 24610000, reference_id: '7KQ2M9XRTW', short_url: 'https://pages.invalid/x', expire_by: 1798189500, payments: null }
  const PAYMENT = { id: 'pay_A1', order_id: 'order_A1', amount: 100, currency: 'INR', status: 'captured', method: 'upi', amount_refunded: 0, notes: [], created_at: 1798189500 }
  const say = (body: unknown, status = 200) => razorpay(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }), KEYS)
  it.concurrent.each<[string, () => Promise<Answer<unknown>>]>([
    ['a link with a state nobody knows', () => say({ ...LINK, status: 'processing' }).readLink('plink_A1')], ['another link than the one asked for', () => say(LINK).readLink('plink_B2')],
    ['a link without a page', () => say({ ...LINK, short_url: null }).readLink('plink_A1')], ['a link whose page is no web address', () => say({ ...LINK, short_url: 'javascript:alert(1)' }).readLink('plink_A1')],
    ['an amount in words', () => say({ ...LINK, amount: '24610000' }).readLink('plink_A1')], ['a payment without a number in a link', () => say({ ...LINK, payments: [{ amount: 1 }] }).readLink('plink_A1')],
    ['an order number of another kind', () => say({ ...LINK, order_id: 'plink_A1' }).readLink('plink_A1')], ['a new link of another amount', () => say({ ...LINK, amount: 100 }).makeLink(order(), SITE)],
    ['a new link for another order', () => say({ ...LINK, reference_id: 'OTHER' }).makeLink(order(), SITE)], ['an error with status 200', () => say({ error: { code: 'X' } }).readLink('plink_A1')],
    ['an empty answer', () => say('').readLink('plink_A1')], ['null', () => say('null').readLink('plink_A1')], ['a list instead of a link', () => say([LINK]).readLink('plink_A1')],
    ['a search that gives links of others', () => say({ payment_links: [{ ...LINK, reference_id: 'OTHER' }] }).findLink('7KQ2M9XRTW')], ['a search without a list', () => say({ items: [] }).findLink('7KQ2M9XRTW')],
    ['a list without items', () => say({ entity: 'collection', count: 0 }).paymentsOf('order_A1')], ['a payment with a state nobody knows', () => say({ items: [PAYMENT, { ...PAYMENT, id: 'pay_B2', status: 'held' }] }).paymentsOf('order_A1')],
    ['a payment of another order in the list', () => say({ items: [{ ...PAYMENT, order_id: 'order_B2' }] }).paymentsOf('order_A1')], ['a payment without a time', () => say({ ...PAYMENT, created_at: null }).readPayment('pay_A1')],
    ['another payment', () => say({ ...PAYMENT, id: 'pay_B2' }).readPayment('pay_A1')], ['an amount below nothing', () => say({ ...PAYMENT, amount: -1 }).readPayment('pay_A1')],
    ['a refund with a state nobody knows', () => say({ items: [{ id: 'rfnd_A1', payment_id: 'pay_A1', amount: 1, status: 'queued', created_at: 1 }] }).refundsOf('pay_A1')],
    ['a refund of another payment', () => say({ items: [{ id: 'rfnd_A1', payment_id: 'pay_B2', amount: 1, status: 'processed', created_at: 1 }] }).refundsOf('pay_A1')],
    ['a dispute with a state nobody knows', () => say({ id: 'disp_A1', payment_id: 'pay_A1', amount: 1, amount_deducted: 0, status: 'maybe', phase: 'chargeback', respond_by: null }).readDispute('disp_A1')],
    ['a refusal without words', () => say('<h1>Not found</h1>', 404).readLink('plink_A1')], ['a way to somewhere else', () => say(LINK, 302).readLink('plink_A1')],
  ])('takes %s for no answer', async (_, ask) => { expect(await ask()).toMatchObject({ ok: false, why: 'silent' }) })
  it('and does not mind what is empty in another form', async () => {
    for (const x of [{ order_id: null }, { order_id: '' }, { payments: [] }, { expire_by: 0 }, { expire_by: null }, { customer: [], notes: null }]) expect((await say({ ...LINK, ...x }).readLink('plink_A1')).ok, JSON.stringify(x)).toBe(true)
    for (const x of [{ order_id: null }, { notes: null }, { notes: {} }, { method: null }, { amount_refunded: null }]) expect(await say({ ...PAYMENT, ...x }).readPayment('pay_A1'), JSON.stringify(x)).toMatchObject({ ok: true, value: { reference: null } })
  })
})

describe('Signatures', () => {
  const back = () => { const { s, r } = start(); return r.makeLink(order(), SITE).then((l) => { const { id } = good(l), p = s.pay(id, 'captured'); return { id, p, query: new URL(s.returnAddress(id)).searchParams } }) }
  it('believe what a buyer brings back only as Razorpay has signed it', async () => {
    const { id, p, query } = await back()
    expect(checkReturn(query, KEYS.secret)).toEqual({ linkId: id, paymentId: p.id })
    expect(checkReturn(query, KEYS.webhook)).toBeNull()
    expect(checkReturn(query, '')).toBeNull()
    for (const name of [...query.keys()]) {
      const changed = new URLSearchParams(query), old = changed.get(name)!
      changed.set(name, `${old.slice(0, -1)}${old.endsWith('a') ? 'b' : 'a'}`)
      expect(checkReturn(changed, KEYS.secret), name).toBeNull()
      changed.delete(name)
      expect(checkReturn(changed, KEYS.secret), `without ${name}`).toBeNull()
    }
    expect(checkReturn(new URLSearchParams(), KEYS.secret)).toBeNull()
  })
  it('believe a message only as Razorpay has signed it', () => {
    const body = '{"event":"order.paid","x":"₹"}', right = createHmac('sha256', KEYS.webhook).update(body).digest('hex')
    expect(checkMessage(body, right, KEYS.webhook)).toBe(true)
    for (const [text, signature, secret] of [[`${body} `, right, KEYS.webhook], [body, right.replace(/.$/, (c) => (c === '0' ? '1' : '0')), KEYS.webhook], [body, right.slice(2), KEYS.webhook], [body, '', KEYS.webhook], [body, null, KEYS.webhook], [body, right, KEYS.secret], [body, createHmac('sha256', '').update(body).digest('hex'), '']] as const) expect(checkMessage(text, signature, secret)).toBe(false)
  })
})

describe('What a message is about', () => {
  const begin = async () => { const x = start(), made = await x.r.makeLink(order(), SITE); if (!made.ok) throw new Error('No link.'); return { ...x, link: made.value.id, pay: (how: Parameters<typeof x.s.pay>[1]) => x.s.pay(made.value.id, how) } }
  /** Everything that Razorpay sends while this happens. */
  const told = async (happens: (x: Awaited<ReturnType<typeof begin>>) => unknown) => {
    const x = await begin(), bodies: string[] = []
    await happens(x)
    await x.s.deliver(async ({ body }) => { bodies.push(body); return new Response() }, 'normal')
    return { ...x, bodies, read: bodies.map((b) => readMessage(b)!) }
  }

  it('a payment: the link, our number, the payment and its state, whatever the message is called', async () => {
    let p!: Payment
    const { link, read } = await told((x) => { p = x.pay('failed-then-good') }), of = (status: string) => ({ about: link, references: ['7KQ2M9XRTW'], payment: p.id, amount: 24610000, currency: 'INR', status, order: p.orderId })
    expect(read).toEqual([
      { what: 'payment.failed', ids: of('failed') }, { what: 'payment.authorized', ids: of('authorized') }, { what: 'payment.captured', ids: of('captured') }, { what: 'order.paid', ids: of('captured') },
      // Here the number of Razorpay's own order stands without its beginning. The payment names it rightly.
      { what: 'payment_link.paid', ids: { link, ...of('captured') } },
    ])
  })
  it('the end of a link', async () => {
    const { link, read } = await told(async ({ r, link }) => { await r.cancelLink(link) })
    expect(read).toEqual([{ what: 'payment_link.cancelled', ids: { link, references: ['7KQ2M9XRTW'] } }])
    expect((await told(({ pass }) => pass(40))).read.map((m) => m.what)).toEqual(['payment_link.expired'])
  })
  it('a refund, and a dispute with its phase, its sum and its last day', async () => {
    let id = ''
    const { read } = await told(({ s, pay }) => { id = pay('captured').id; s.refund(id, 500, 'pending'); s.refund(id, 500, 'failed'); s.dispute(id, { status: 'open', phase: 'fraud', respondBy: 1_798_000_000 }); s.dispute(id, { status: 'lost', deducted: 24610000 }) })
    expect(read.slice(-4)).toMatchObject([
      { what: 'refund.created', ids: { payment: id, refund: expect.stringMatching(/^rfnd_/) } }, { what: 'refund.failed', ids: { payment: id } },
      { what: 'payment.dispute.created', ids: { payment: id, dispute: expect.stringMatching(/^disp_/), phase: 'fraud', respondBy: 1_798_000_000_000, status: 'open', amount: 24610000, deducted: 0 } },
      { what: 'payment.dispute.lost', ids: { payment: id, status: 'lost', deducted: 24610000 } },
    ])
  })
  it('takes nothing along that belongs to a person', async () => {
    const { bodies, read } = await told(({ s, pay }) => { const { id } = pay('captured'); s.refund(id, 500, 'processed'); s.dispute(id, { status: 'open' }) })
    expect(bodies.join()).toMatch(/buyer@pages\.invalid.*\+919000000000/s)
    expect(JSON.stringify(read)).not.toMatch(/buyer|@|90000/)
    // On a link that somebody has made by hand anything can stand where our number stands on ours.
    const byHand = bodies[1].replaceAll('7KQ2M9XRTW', 'Meera Nair, 98470 12345')
    expect(readMessage(byHand)!.ids).not.toHaveProperty('references')
    expect(JSON.stringify(readMessage(byHand))).not.toMatch(/Meera|98470/)
  })
  it('our number is found wherever it stands, the surest place first', async () => {
    const { bodies } = await told(({ pay }) => { pay('captured') }), paid = JSON.parse(bodies.at(-1)!)
    paid.payload.payment_link.entity.reference_id = 'AAAAAAAAA2'; paid.payload.order.entity.receipt = 'AAAAAAAAA3'; paid.payload.order.entity.notes = { order: 'AAAAAAAAA4' }; paid.payload.payment.entity.notes = { order: 'AAAAAAAAA5' }
    expect(readMessage(JSON.stringify(paid))!.ids.references).toEqual(['AAAAAAAAA2', 'AAAAAAAAA3', 'AAAAAAAAA4', 'AAAAAAAAA5'])
    // Razorpay writes empty notes as a list.
    paid.payload.payment.entity.notes = []; delete paid.payload.payment_link; delete paid.payload.order; paid.payload.payment.entity.description = 'A ring'
    expect(readMessage(JSON.stringify(paid))!.ids).toEqual({ payment: expect.any(String), amount: 24610000, currency: 'INR', status: 'captured', order: expect.any(String) })
  })
  it.each(['', 'null', '[]', '"x"', '{', '{"event":7}', '{"event":"<b>order</b>"}', '{"event":"Order Of Meera"}'])('what is no message is none: %s', (raw) => expect(readMessage(raw)).toBeNull())
  it('one that nobody has heard of has its name and no more, and a part that is not as it should be is left out', () => {
    expect(readMessage('{"event":"payment.downtime.started","payload":{"payment.downtime":{"entity":{"id":"down_1"}}}}')).toEqual({ what: 'payment.downtime.started', ids: {} })
    expect(readMessage('{"event":"payment.captured"}')).toEqual({ what: 'payment.captured', ids: {} })
    expect(readMessage('{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1 or 1=1","amount":"5","currency":"rupees","status":"fine","order_id":"HJ1","description":"#x y"}},"payment_link":null,"order":{"entity":[]}}}')).toEqual({ what: 'payment.captured', ids: {} })
  })
})

describe('The mail server of the tests', () => {
  it('keeps what it gets, in every form in which a mail can be written', async () => {
    // The same way to a mail server as the site has.
    const { nodemailerAdapter } = await import('@payloadcms/email-nodemailer'), sink = await mailSink()
    const door = (await nodemailerAdapter({ defaultFromAddress: 'site@pages.invalid', defaultFromName: '', skipVerify: true, transportOptions: { host: '127.0.0.1', port: sink.port, auth: { user: 'any', pass: 'any' } } }))({ payload: {} as never })
    try {
      await door.sendEmail({ from: '"Test House website" <site@pages.invalid>', to: 'buyer@pages.invalid', subject: 'Your order for the “Lotus ring” is paid: ₹ 2,46,100, and a subject that is long enough to be folded', text: 'Dear Meera,\n.\n..two dots and ₹ 2,46,100, കൊച്ചി\n' })
      await door.sendEmail({ from: 'site@pages.invalid', to: 'house@pages.invalid', subject: 'Plain', html: '<p>One</p>', text: 'One' })
      expect(sink.mails).toEqual([
        { from: 'site@pages.invalid', to: 'buyer@pages.invalid', replyTo: '', subject: 'Your order for the “Lotus ring” is paid: ₹ 2,46,100, and a subject that is long enough to be folded', text: 'Dear Meera,\n.\n..two dots and ₹ 2,46,100, കൊച്ചി' },
        { from: 'site@pages.invalid', to: 'house@pages.invalid', replyTo: '', subject: 'Plain', text: 'One' },
      ])
    } finally { await sink.close() }
  })
})
