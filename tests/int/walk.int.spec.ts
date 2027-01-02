import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, it, vi } from 'vitest'
import { claim } from '@/lib/orders/claim'
import type { Actor, Deps, Order, OrderEvent, Said, State } from '@/lib/orders/contract'
import { placeOrder } from '@/lib/orders/place'
import { can, lockKey, orderNow } from '@/lib/orders/rules'
import { open as opened, seal } from '@/lib/orders/seal'
import { settle } from '@/lib/orders/settle'
import { step } from '@/lib/orders/steps'
import { tidy } from '@/lib/orders/tidy'
import { KV, resumeShop, siteNow } from '@/lib/selling'
import config from '@/payload.config'
import type { Message, Mood } from '../razorpay/standIn'
import { DAY, HOUR, MINUTE, shopOpen, TRIAL, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
const real = vi.hoisted(() => ({ deps: null as unknown }))
vi.mock('@/lib/orders/deps', () => ({ depsNow: () => real.deps as Deps }))
const { POST } = await import('@/app/api/razorpay/webhook/route')

/**
 * A walk at random. Buyers, the house, the banks and Razorpay do whatever they like, while Razorpay falls silent or answers
 * oddly and the connection to the database breaks. After every turn each order is compared with the money that really is at
 * Razorpay. It has found holes that nobody had thought of when the parts were tested one by one.
 *
 * In the suite it goes a few short ways, the same ones every time. After a change of settling, of links or of steps let it go
 * further: WALK=<first way>,<how many>,<turns>,<share of turns in which several things happen at once>,<share in which the
 * connection breaks>, as WALK=100,200,45,0.3,0.35. A way that fails tells its number and all that has happened on it. When
 * several things happen at once, the same number can go differently the next time.
 */
const [FROM, MANY, LENGTH, RACE, CUT] = (process.env.WALK ?? '1,12,30,0,0.2').split(',').map(Number)

let payload: Payload, w: World, OWNER: Actor, MEERA: Actor, senders = 0
/** What was written into the log of errors in this turn. */
const errors: string[] = []
/** Where the connection breaks, once: at the nth call from now, or at the last word of the nth transaction. `told`: it was done, and only the answer was lost. */
const cut = { call: Infinity, end: Infinity, told: false, at: '', own: 0 }
/** What the walk itself reads does not break. */
const own = async <T,>(work: () => Promise<T>) => { cut.own++; try { return await work() } finally { cut.own-- } }
const broken = () => Object.assign(new Error('Failed query: … params: Anitha Menon, 98470 12345'), { cause: { code: '08006' } })
function breakable() {
  const db = payload.db as unknown as Record<string, (...x: unknown[]) => Promise<unknown>>, writes = ['updateOne', 'create', 'commitTransaction']
  for (const name of [...writes, 'find', 'findOne', 'count', 'deleteMany', 'deleteOne', 'beginTransaction']) {
    const call = db[name].bind(payload.db)
    db[name] = async (...x) => {
      if (cut.own || --cut.call !== 0) return call(...x)
      cut.at = name
      if (cut.told && writes.includes(name)) await call(...x)
      throw broken()
    }
  }
  type Work = (tx: unknown) => Promise<unknown>
  const tables = (payload.db as unknown as { drizzle: { transaction: (work: Work, ...x: unknown[]) => Promise<unknown> } }).drizzle, whole = tables.transaction.bind(tables)
  tables.transaction = async (work, ...x) => {
    if (cut.own || --cut.end !== 0) return whole(work, ...x)
    cut.at = 'the last word'
    if (cut.told) await whole(work, ...x)
    else await whole(async (tx) => { await work(tx); throw broken() }, ...x)
    throw broken()
  }
}
beforeAll(async () => {
  payload = await getPayload({ config: await config }); w = await shopOpen(payload); real.deps = w.deps
  const account = async (role: 'owner' | 'editor', name: string): Promise<Actor> => ({ kind: 'staff', id: (await payload.create({ collection: 'users', data: { email: `${role}@walk.invalid`, password: 'a-long-phrase-of-tests-1', name, role } as never })).id as number, name, role })
  OWNER = await account('owner', 'Asha'); MEERA = await account('editor', 'Meera')
  vi.spyOn(payload.logger, 'error').mockImplementation(((...x: unknown[]) => { errors.push(JSON.stringify(x).slice(0, 600)) }) as never)
  for (const how of ['warn', 'info'] as const) vi.spyOn(payload.logger, how).mockImplementation((() => {}) as never)
  breakable()
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

// ---- What is true ----
type Paid = { id: string; status: string; amount: number; currency: string; order_id: string; created_at: number; notes: { order?: string }; amount_refunded: number; back: number /* what has really gone back */ }
type Link = { id: string; status: string; reference_id: string; order_id?: string }
const KEY = `Basic ${Buffer.from(`${TRIAL.RAZORPAY_KEY_ID}:${TRIAL.RAZORPAY_KEY_SECRET}`).toString('base64')}`
/** What Razorpay really has, whatever it says to the site at the moment. */
async function truth() {
  const mood = w.rzp.mood; w.rzp.mood = 'well'
  const ask = async (path: string) => (await w.rzp.fetch(`https://api.razorpay.com/v1${path}`, { headers: { authorization: KEY } })).json()
  const payments = (await ask('/payments?count=100')).items as Paid[], links = (await ask('/payment_links/')).payment_links as Link[]
  for (const p of payments) p.back = ((await ask(`/payments/${p.id}/refunds?count=100`)).items as { status: string; amount: number }[]).filter((r) => r.status === 'processed').reduce((sum, r) => sum + r.amount, 0)
  w.rzp.mood = mood
  return { payments, links }
}
/** What stands with us. */
const ours = async () => ({
  rows: (await payload.find({ collection: 'orders', pagination: false, depth: 0, sort: 'id', showHiddenFields: true })).docs as Order[],
  lines: (await payload.find({ collection: 'order-events', pagination: false, depth: 0, sort: 'id' })).docs as OrderEvent[],
})
const id = (x: unknown) => (x && typeof x === 'object' ? (x as { id: number }).id : (x as number | null))
const isPaid = (o: Order) => ['paid', 'making', 'sent', 'delivered', 'returned'].includes(o.state), isOver = (o: Order) => o.state === 'expired' || o.state === 'cancelled'
const goesOn = (p: Paid) => p.status === 'created' || p.status === 'authorized'

const NEXT: Record<State, State[]> = {
  awaiting: ['paid', 'expired', 'cancelled'], expired: ['paid', 'awaiting', 'cancelled'], cancelled: ['paid', 'making', 'expired'], paid: ['making', 'sent', 'cancelled', 'returned'], making: ['sent', 'cancelled', 'paid'], sent: ['delivered', 'cancelled', 'returned', 'paid', 'making'],
  delivered: ['sent', 'returned'], returned: [], held: ['released', 'sold'], released: ['held'], sold: ['released'],
}
/** One order after one turn. `money`: its payments that have not failed, as far as anybody can know of them. */
type Seen = { o: Order; was?: Order; rows: Order[]; mine: Paid[]; money: Paid[]; open: Link[]; said: string; count: (line: string) => number }
/** What must never be. */
const NEVER: [string, (x: Seen) => unknown][] = [
  ['A state that cannot follow.', ({ o, was, said }) => was && was.state !== o.state && !NEXT[was.state].includes(o.state) && !said.includes(' + ')],
  ['It has ended and can still be paid.', ({ o, open }) => isOver(o) && open.length],
  ['It is paid and can still be paid.', ({ o, open }) => isPaid(o) && open.length],
  ['It is paid by bank transfer and can still be paid on its link.', ({ o, open }) => o.state === 'awaiting' && o.byTransfer && !o.nextAskAt && open.length],
  ['It has ended although there is money, or a payment is under way.', ({ o, was, money, said }) => was?.state === 'awaiting' && isOver(o) && !o.paymentId && money.length && !said.includes('the bank says')],
  ['Paid, without a payment or a number.', ({ o }) => isPaid(o) && !(o.paymentId && o.number && o.paidAmount)],
  ['Paid by something that is not its money.', ({ o, mine }) => isPaid(o) && (o.paymentId?.startsWith('pay_') ? !mine.some((p) => p.id === o.paymentId && p.amount === o.amount && p.currency === 'INR' && ['captured', 'refunded'].includes(p.status)) : !o.byTransfer)],
  ['It has the piece, and the lock does not say so.', ({ o }) => !o.madeToOrder && ['awaiting', 'held', 'paid', 'making', 'sent', 'delivered', 'sold'].includes(o.state) && o.holdsPiece !== lockKey('test', id(o.piece)!)],
  ['A piece that is still to be made is locked.', ({ o }) => o.madeToOrder && o.holdsPiece],
  ['It has ended and keeps the piece.', ({ o }) => o.holdsPiece && (['expired', 'released'].includes(o.state) || (o.state === 'cancelled' && !o.paymentId && !o.refundDue))],
  ['The piece of a paid order is free, and nobody has looked at it.', ({ o, count }) => !o.madeToOrder && o.number && ['cancelled', 'returned'].includes(o.state) && !o.holdsPiece && !count('step back-on-sale')],
  ['Another number, or another payment.', ({ o, was }) => (was?.number && was.number !== o.number) || (was?.paymentId && was.paymentId !== o.paymentId)],
  ['More goes back than has come.', ({ o }) => o.refundDue && (o.refundDue > (o.paidAmount ?? 0) || o.refundDue <= 0)],
  ['Paid twice over.', ({ count }) => count('step pay') + count('step paid-by-transfer') > 1],
  ['The house hears twice of one order.', ({ count }) => count('mail house-order') > 1],
  ['It is over, and it goes on.', ({ o }) => (o.state === 'awaiting' || (isPaid(o) && o.state !== 'returned')) && o.closedAt],
  ['It is over, and nobody knows since when.', ({ o, rows }) => (isOver(o) || ['released', 'returned'].includes(o.state)) && !o.closedAt && !(o.state === 'released' && rows.some((x) => id(x.cameFrom) === o.id && x.state === 'awaiting'))],
]

// ---- What people do ----
const BUYER: Actor = { kind: 'buyer' }
const PEOPLE = [{ name: 'Anitha Menon', email: 'anitha@test.invalid', phone: '+91 98470 12345' }, { name: 'Biju Thomas', email: 'biju@test.invalid', phone: '94470 11111' }, { name: 'Chitra Nair', email: 'chitra@test.invalid', phone: '94470 22222' }]
const CLIENT = { name: 'Test Client', phone: '+91 98000 00009', email: 'client@test.invalid' }
const SENT = { delivery: 'courier', who: 'self', addressLine: '12 Marine Drive', locality: 'Ernakulam', pin: '682031', town: 'Kochi', state: '32' }, PAN = { pan: 'ABCPE1234F', bornDay: '5', bornMonth: '7', bornYear: '1980' }
const MOODS: Mood[] = ['silent', 'busy', 'answer-lost', 'unknown-error', 'wrong-key', 'other-account', 'html-200', 'paid-but-list-empty', 'list-behind', 'change-in-progress', 'refuses-links']
type Typed = Record<string, string>
/** What stands in every name, address or number that somebody has typed here. */
const PRIVATE = /anitha|biju|chitra|marine|98470|94470|98000|test\.invalid/i

/** One way. Whatever is not right ends it, with everything that has happened until then. */
async function walk(seed: number) {
  await w.forget(); errors.length = 0
  let state = seed
  const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const n = (k: number) => Math.floor(rnd() * k), of = <T,>(xs: readonly T[]) => xs[n(xs.length)], chance = (p: number) => rnd() < p
  const weigh = <T extends [string, unknown, number]>(xs: T[]) => { let k = n(xs.reduce((sum, x) => sum + x[2], 0)); return xs.find((x) => (k -= x[2]) < 0)! }
  const log: string[] = [], bad = (what: string, x?: unknown): never => { throw new Error(`WAY ${seed}: ${what}\n${x ? JSON.stringify(x) : ''}\n${log.join('\n')}`) }

  const pieces = [await w.piece({ price: 150000 }), await w.piece({ price: 246100 }), await w.piece({ price: 150000, availability: 'made-to-order', promiseDays: 28 })]
  let now = await ours(), there = await truth(), alone = true
  const aPiece = () => pieces[chance(0.7) ? 0 : n(3)], anOrder = () => (now.rows.length ? (chance(0.6) ? now.rows.at(-1)! : of(now.rows)) : null)
  // On every third way no message of Razorpay ever arrives: the pages, the timer and the comparison have to find everything.
  const deaf = seed % 3 === 0, post = async ({ body, headers }: Message) => (deaf ? new Response(null, { status: 502 }) : POST(new Request('http://localhost/api/razorpay/webhook', { method: 'POST', body, headers })))

  /** Somebody presses a button. Whoever hears that nothing was changed must be right, as far as that can be seen: when nobody else does anything in this moment. */
  const press = async (name: string, about: object, does: () => Promise<Said>) => {
    const lines = () => own(async () => (await payload.count({ collection: 'order-events', where: { and: [about, { what: { equals: name } }, { kind: { in: ['step', 'note', 'shown'] } }] } as never })).totalDocs), had = await lines(), said = await does()
    if (said.ok) return `ok ${said.code}`
    if (said.code === 'fault' && !cut.at) bad(`A fault in ${name}.`)
    if (alone && (said.code === 'fault' || (said.code === 'changed-meanwhile' && !cut.at)) && (await lines()) !== had) bad(`${name} says ${said.code}, and it was done.`)
    return `${said.code} ${said.with ? JSON.stringify(said.with) : ''}`
  }
  const onOrder = (o: Order, name: string, typed: Typed, by: Actor) => press(name, { order: { equals: o.id } }, () => step(w.deps, o.id, name, typed, by))
  /** Mostly something that is offered to him at the moment, and sometimes anything. */
  const offered = async <T extends [string, unknown, number]>(all: T[], o: Order, by: Actor) => {
    const [site, x] = await own(async () => [await siteNow(payload, w.clock.now), (await orderNow(payload, { id: o.id }))!] as const), may = all.filter(([name]) => can(x, name, by, site) === true)
    return weigh(may.length && chance(0.85) ? may : all)
  }
  const today = () => w.at(5.5 * HOUR).slice(0, 10), here = () => ({ boutique: `${w.boutiques[0].id}` }), otherMail = () => `new${n(5)}@test.invalid`
  const parcel = () => ({ billNumber: 'K 17', billDate: today(), huid: 'ab12cd', how: 'phone', courier: 'Test Courier', tracking: 'T 100', seal: 'S 9', film: 'on' })
  const STAFF: [string, (o: Order) => Typed, number][] = [
    ['look', () => ({}), 3], ['more-time', () => ({}), 1], ['end', () => ({ reason: 'It is damaged.' }), 3], ['by-transfer', () => ({}), 3], ['paid-by-transfer', () => ({ bankRef: `UTR ${1000 + n(9000)}`, seen: 'on' }), 3],
    ['take', here, 1], ['pan-ok', () => ({ proof: of(['pan', 'form97', 'abroad']) }), 1], ['pan-ask', () => ({ called: 'on' }), 1], ['begin', () => ({ agreed: 'Size 12', how: 'phone' }), 1], ['told', () => ({ how: 'phone' }), 1], ['pack', () => ({}), 2],
    ['correct', (o) => ({ ...SENT, name: o.buyerName!, phone: o.buyerPhone!, email: chance(0.3) ? otherMail() : o.buyerEmail!, addressLine: `${n(40)} Marine Drive`, called: 'on', how: 'phone' }), 1],
    ['send', (o) => ({ ...parcel(), declared: `${(o.amount ?? 0) / 100}` }), 3], ['ready', parcel, 2], ['came-back', () => ({}), 1], ['deliver', () => ({ day: today(), proof: 'on', tookIt: 'buyer', signed: 'on', shown: 'on' }), 2], ['proof', () => ({ proof: 'on' }), 1], ['new-date', () => ({ date: w.at(40 * DAY).slice(0, 10), reason: 'The setter is ill.' }), 1],
    ['end-paid', () => ({ reason: 'The stone has a flaw.', how: 'phone' }), 2], ['here', () => ({}), 2], ['stands-again', () => ({ how: 'phone' }), 2], ['part-ok', () => ({}), 1], ['return-wanted', () => ({ why: 'fault', wish: 'money', day: today(), how: 'phone' }), 1], ['keeps', () => ({ how: 'phone' }), 1], ['repair-in', () => ({}), 1],
    ['take-back', () => ({ why: of(['fault', 'lost', 'mind']), here: 'on', gone: 'on', agree: 'on' }), 2], ['refunded-otherwise', () => ({ day: today(), bankRef: 'N 12345', amount: '1', how: 'phone', reason: 'x', agree: 'on', seen: 'on' }), 1], ['paper', () => ({ refundPaper: 'RV 3' }), 1], ['back-on-sale', () => ({ found: 'on' }), 3], ['resend', () => ({}), 1], ['note', () => ({ text: 'He comes on Tuesday.' }), 1],
  ]
  const THEIRS: [string, () => Typed, number][] = [['look', () => ({}), 4], ['more-time', () => ({}), 1], ['again', () => ({}), 2], ['cancel', () => ({}), 3], ['cancel-wish', () => ({}), 1], ['arrived', () => ({}), 1], ['return-wanted', () => ({ why: 'mind' }), 1], ['pan', () => PAN, 1], ['link', () => ({}), 1]]
  const CLAIMS: [string, () => Typed, number][] = [['sold', () => ({ note: 'Paid in cash.' }), 1], ['hold', () => CLIENT, 3], ['still-here', () => ({}), 1], ['longer', () => ({}), 1], ['end-hold', () => ({}), 1], ['sold-to-client', () => ({}), 1]]

  const ACTS: [string, () => Promise<string>, number][] = [
    ['place', async () => {
      const piece = aPiece(), hold = now.rows.find((o) => o.state === 'held' && id(o.piece) === piece.id), who = hold && chance(0.6) ? CLIENT : of(PEOPLE), before = now.rows.filter((o) => o.buyerEmail === who.email && id(o.piece) === piece.id && o.state !== 'held').at(-1)
      // The form of an order that waits is sent again, perhaps with other details; or he comes from his hold, or from an order that has ended.
      const again = before?.state === 'awaiting' && chance(0.3) ? before.token : null, from = again ? null : who === CLIENT ? hold!.token : before && chance(0.6) ? before.token : null, form = new FormData()
      const typed = {
        ...who, ...(chance(0.3) ? { delivery: 'collect', boutique: `${w.boutiques[0].id}`, ownAddress: '3, Hill Road, Pune', state: '27' } : SENT), ...PAN, ...(again && chance(0.4) ? { email: otherMail() } : {}), agree: 'on', agreeMade: 'on', wishes: piece === pieces[2] || chance(0.3) ? 'Size 12' : '', website: '', sure: '',
        seal: seal({ mode: 'test', piece: piece.id, token: again, from, paise: piece.price! * 100, at: w.clock.now.getTime() - 4000 }, payload.secret),
      }
      for (const [k, v] of Object.entries(typed)) form.set(k, v)
      const a = await placeOrder(w.deps, { slug: piece.slug, form, sender: String(++senders).padStart(32, '0') }), { token } = opened(typed.seal, { mode: 'test', piece: piece.id }, payload.secret)!, stands = await own(() => orderNow(payload, { token })), says = 'go' in a ? 'go' : (a.state.form ?? '')
      if (/nothing has been ordered/.test(says) && stands) bad('Nothing has been ordered, it says, and there is an order.', stands.order.id)
      if (says === 'go' && !stands && !again) bad('It leads to an order that is not there.')
      if (/cannot say yet/.test(says) && !cut.at) bad('It cannot say, and nothing has broken.')
      return `${who.name} ${again ? 'sends again the form' : 'places an order'} for piece ${pieces.indexOf(piece)}${from ? ' from another' : ''}: ${'go' in a ? a.go.replace(/\w{40}/, '…') : `${says} ${JSON.stringify(a.state.errors ?? {})}`}`
    }, 6],
    ['pay', async () => {
      const links = now.rows.filter((o) => o.linkId), open = links.filter((o) => there.links.some((l) => l.id === o.linkId && l.status === 'created')), o = of(open.length && chance(0.9) ? open : links); if (!o) return 'nobody can pay'
      const how = of(['captured', 'captured', 'captured', 'captured', 'failed', 'failed', 'silent-bank', 'silent-bank', 'authorized', 'failed-then-good', 'twice', { amount: (o.amount ?? 200) - 100 }] as const)
      try { w.rzp.pay(o.linkId!, how); return `somebody pays for ${o.id}: ${JSON.stringify(how)}` } catch { return `nobody can pay for ${o.id} any more` }
    }, 6],
    ['bank', async () => {
      // Razorpay speaks of three days in which a bank can still change its mind.
      const p = of(there.payments.filter((x) => (goesOn(x) || x.status === 'failed') && x.created_at * 1000 > w.clock.now.getTime() - 3 * DAY)), link = p && there.links.find((l) => l.order_id === p.order_id); if (!link) return 'no bank has anything to say'
      const how = of(['captured', 'captured', 'failed', 'authorized'] as const); w.rzp.pay(link.id, how, p.id); return `the bank says ${how} about ${p.id} of ${p.notes.order}`
    }, 3],
    ['message', async () => { const plan = of(['normal', 'normal', 'doubled', 'shuffled', 'missing', 'forged', 'late'] as const); return `messages, ${plan}: ${(await w.rzp.deliver(post, plan)).map((r) => r.status).join(' ')}` }, 5],
    ['staff', async () => { const o = anOrder(); if (!o) return 'nothing to do for the house'; const [name, typed] = await offered(STAFF, o, OWNER); return `the house, ${name} on ${o.id}: ${await onOrder(o, name, typed(o), name === 'refunded-otherwise' || chance(0.2) ? OWNER : MEERA)}` }, 12],
    ['buyer', async () => { const o = anOrder(); if (!o) return 'nothing to do for a buyer'; const [name, typed] = await offered(THEIRS, o, BUYER); return `the buyer, ${name} on ${o.id}: ${await onOrder(o, name, typed(), BUYER)}` }, 6],
    ['claim', async () => {
      const p = pieces[chance(0.8) ? 0 : 1], held = now.rows.some((o) => o.state === 'held' && id(o.piece) === p.id), [name, typed] = weigh(CLAIMS.filter(([x]) => held !== (x === 'sold' || x === 'hold')))
      return `at the boutique, ${name} on piece ${pieces.indexOf(p)}: ${await press(name, { 'order.piece': { equals: p.id } }, () => claim(w.deps, p.id, name, typed(), MEERA))}`
    }, 3],
    ['page', async () => { const o = anOrder(); return o ? `the page of ${o.id}: ${(await settle(w.deps, o.id, of(['look', 'return'] as const))).state}` : 'no page to look at' }, 3],
    ['time', async () => { const ms = of([20_000, MINUTE, 5 * MINUTE, 11 * MINUTE, 11 * MINUTE, 16 * MINUTE, 31 * MINUTE, 31 * MINUTE, 46 * MINUTE, 2 * HOUR, 5 * HOUR, DAY, 8 * DAY, 40 * DAY]); w.clock.pass(ms); return `${Math.round(ms / MINUTE)} minutes pass, it is ${w.at(0)}` }, 6],
    ['mood', async () => { w.rzp.mood = chance(0.5) ? 'well' : of(MOODS); return `Razorpay is ${w.rzp.mood}` }, 3],
    ['timer', async () => { const { done, left } = await tidy(w.deps); return `the timer: ${JSON.stringify(done)} ${JSON.stringify(left)}` }, 4],
    ['refund', async () => {
      const p = of(there.payments.filter((x) => x.status === 'captured')); if (!p) return 'nothing to refund'
      const amount = chance(0.7) ? p.amount - p.amount_refunded : Math.min(100000, p.amount - p.amount_refunded), how = of(['processed', 'processed', 'pending', 'failed'] as const); w.rzp.refund(p.id, amount, how); return `a refund of ${amount} of ${p.id}: ${how}`
    }, 2],
    ['dispute', async () => { const p = of(there.payments.filter((x) => x.status === 'captured')); if (!p) return 'nothing to dispute'; const status = of(['open', 'open', 'under_review', 'won', 'lost', 'closed']); w.rzp.dispute(p.id, { status, ...(status === 'lost' ? { deducted: p.amount } : {}) }); return `a dispute about ${p.id}: ${status}` }, 1],
    ['resume', () => own(async () => { if (!(await payload.kv.get(KV.pause))) return 'the shop is open'; await resumeShop(payload); return 'the shop is opened again' }), 1],
  ]

  /** Links that were made with the keys of another account, where ours see nothing. Nobody has stored them, so nobody has their address. */
  const strange = new Set<string>()
  const look = async (said: string) => {
    await w.quiet()
    const before = now, all = await truth()
    now = await ours()
    if (w.rzp.mood === 'other-account') for (const l of all.links) if (!now.rows.some((o) => o.linkId === l.id)) strange.add(l.id)
    there = { ...all, links: all.links.filter((l) => !strange.has(l.id)) }
    if (errors.length && !cut.at) bad('An error was written into the log.', errors)
    if (PRIVATE.test(errors.join())) bad('The log knows who has bought.', errors)
    errors.length = 0
    for (const o of now.rows) {
      const was = before.rows.find((x) => x.id === o.id), lines = now.lines.filter((e) => id(e.order) === o.id), mine = there.payments.filter((p) => p.notes.order === o.reference), links = there.links.filter((l) => l.reference_id === o.reference)
      // What Razorpay hides at the moment nobody can know, unless the order has heard of it before.
      const hidden = ['paid-but-list-empty', 'list-behind'].includes(w.rzp.mood) && !['pending', 'taken'].includes(was?.attempt ?? ''), money = mine.filter((p) => p.status !== 'failed' && !(hidden && !lines.some((e) => e.ids?.payment === p.id && e.what !== 'payment.failed')))
      const x: Seen = { o, was, rows: now.rows, mine, money, open: links.filter((l) => l.status === 'created'), said, count: (line) => lines.filter((e) => `${e.kind} ${e.what}` === line).length }, wrong = NEVER.find(([, is]) => is(x))
      if (wrong) bad(wrong[0], { id: o.id, was: was?.state, state: o.state, attempt: o.attempt, byTransfer: o.byTransfer, paymentId: o.paymentId, holdsPiece: o.holdsPiece, refundDue: o.refundDue, payments: mine.map((p) => [p.id, p.status, p.amount]), links: links.map((l) => [l.id, l.status]), linkId: o.linkId, trail: lines.map((e) => `${e.kind} ${e.what}`) })
    }
  }

  for (let turn = 1; turn <= LENGTH; turn++) {
    // Only one of those who write at Razorpay itself in one turn.
    const there = ['bank', 'refund', 'dispute'], acts = Array.from({ length: chance(RACE) ? 2 + n(2) : 1 }, () => weigh(ACTS)).filter(([name], k, all) => !there.includes(name) || all.findIndex(([x]) => there.includes(x)) === k)
    alone = acts.length === 1; cut.at = ''; cut.told = chance(0.5)
    if (chance(CUT)) { if (chance(0.5)) cut.call = 1 + n(14); else cut.end = 1 + n(2) }
    // What a person presses never throws. What only the timer or a page does may, when the connection breaks.
    const whole = (await Promise.all(acts.map(([name, act]) => act().catch((e) => (cut.at && !['place', 'staff', 'buyer', 'claim', 'message'].includes(name) ? `${name} has thrown` : bad(`${name} has thrown. ${(e as Error).stack?.slice(0, 900)}`)))))).join(' + ')
    await w.quiet().catch(() => {}); await w.quiet()
    cut.call = cut.end = Infinity
    log.push(`${turn}. ${whole}${cut.at ? ` [the connection broke: ${cut.at}${cut.told ? ', but it was done' : ''}]` : ''}`)
    await look(log.at(-1)!)
  }

  // ---- Everything calms down, and then all money is known, decided, and gone back where it should ----
  w.rzp.mood = 'well'; cut.at = ''
  for (let i = 0; i < 3; i++) await w.rzp.deliver(post, 'normal')
  await look('calm + calm')
  for (const ms of [0, 11 * MINUTE, 11 * MINUTE, HOUR, 2 * HOUR, 7 * HOUR, DAY]) {
    w.clock.pass(ms); log.push(`${ms / MINUTE} minutes later the timer: ${JSON.stringify(await tidy(w.deps))}`)
    await w.rzp.deliver(post, 'normal'); await look('calm + calm')
  }
  const { rows, lines } = now, has = (o: Order | undefined, what: RegExp) => Boolean(o) && lines.some((e) => id(e.order) === o!.id && what.test(e.what))
  const lost = lines.find((e) => e.what === 'unknown-money'); if (lost) bad('The site does not know whose money this is, and it could.', lost)
  for (const p of there.payments.filter((x) => ['captured', 'refunded'].includes(x.status))) {
    const o = rows.find((x) => x.reference === p.notes.order)
    if (!rows.some((x) => x.paymentId === p.id) && !lines.some((e) => e.key === `alarm:two-payments:${p.id}`) && o?.attempt !== 'wrong' && !has(o, /^wrong-amount$/)) bad('Money that nobody knows of.', { p, o: o?.id })
  }
  for (const o of rows) {
    const mine = there.payments.filter((p) => p.notes.order === o.reference), waits = o.state === 'awaiting' && !mine.some(goesOn), paid = mine.find((p) => p.id === o.paymentId), small = { id: o.id, state: o.state, attempt: o.attempt, byTransfer: o.byTransfer, paymentId: o.paymentId, refundDue: o.refundDue, refunded: o.refunded, refundedAt: o.refundedAt, payBy: o.payBy, mine }
    if (waits && !o.byTransfer && o.attempt !== 'wrong') bad('It still waits, and nobody knows for what.', small)
    if (waits && o.byTransfer && o.nextAskAt) bad('A change to a bank transfer that nobody has finished.', small)
    if (isOver(o) && o.paymentId && !o.refundDue && !rows.some((x) => x.id !== o.id && id(x.piece) === id(o.piece) && x.holdsPiece && ['awaiting', 'held'].includes(x.state))) bad('Late money about which nobody has decided.', small)
    if (o.refundDue && paid && Boolean(o.refundedAt) !== paid.back >= o.refundDue && !has(o, /otherwise|dispute/)) bad('What has gone back is not what stands here.', small)
  }
  const left = (await payload.kv.get<{ left: string[] }>(KV.tidy))!.left; if (left.length) bad('The timer has left something.', left)
  if (process.env.WALK_TELLS) console.log(`WAY ${seed}\n${log.join('\n')}`)
}
it.each(Array.from({ length: MANY }, (_, i) => FROM + i))('way %i: every order is what the money says', (seed) => walk(seed), 600_000)
