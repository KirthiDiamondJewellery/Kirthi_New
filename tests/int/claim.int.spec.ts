import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { claim } from '@/lib/orders/claim'
import type { Actor, Order, Piece } from '@/lib/orders/contract'
import { raise } from '@/lib/orders/events'
import { placeOrder } from '@/lib/orders/place'
import { holderOf, lockKey } from '@/lib/orders/rules'
import { seal } from '@/lib/orders/seal'
import { settle } from '@/lib/orders/settle'
import { step } from '@/lib/orders/steps'
import config from '@/payload.config'
import { DAY, HOUR, MINUTE, shopOpen, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** The same piece in a showcase and on the site: who sells it first has it, and what the house has promised to a client no clock takes back (test 20). */
let payload: Payload, w: World, ASHA: Extract<Actor, { kind: 'staff' }>, MEERA: typeof ASHA, HELP: typeof ASHA
const BUYER: Actor = { kind: 'buyer' }
beforeAll(async () => {
  payload = await getPayload({ config: await config }); w = await shopOpen(payload)
  const account = async (role: 'owner' | 'editor' | 'contributor', name: string) => { const u = await payload.create({ collection: 'users', data: { email: `${role}@claim.invalid`, password: 'a-long-phrase-of-tests-1', name, role } as never }); return { kind: 'staff' as const, id: u.id as number, name, role: u.role! } }
  // The very first account is always the owner's.
  ASHA = await account('owner', 'Asha'); MEERA = await account('editor', 'Meera'); HELP = await account('contributor', 'Nila')
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

type Typed = Record<string, string>
let forms = 0
const LONG = 300_000, CLIENT = { name: 'Test Client', phone: '+91 98000 00009', email: 'client@test.invalid' }
/** One press: its answer, the row that has the piece afterwards, and what the pages were told. */
const press = async (piece: Piece, name: string, typed: Typed = {}, by: Actor = HELP) => {
  w.refreshed.length = 0
  const said = await claim(w.deps, piece.id, name, typed, by)
  await w.quiet()
  const holder = await holderOf(payload, piece.id, 'test')
  return { said, code: said.ok ? `ok ${said.code}` : said.code, holder, state: holder?.state ?? null, fresh: [...w.refreshed] }
}
const rows = async () => (await payload.count({ collection: 'orders' })).totalDocs
/** The client opens his link and sends the form. */
const orders = async (piece: Piece, hold: Order, x: Typed = {}) => {
  const form = new FormData(), token = String(++forms).padStart(40, 'c'), paise = piece.price! * 100
  const typed = { delivery: 'collect', boutique: `${w.boutiques[0].id}`, ownAddress: '3, Hill Road, Pune', state: '27', agree: 'on', ...CLIENT, seal: seal({ mode: 'test', piece: piece.id, token, from: hold.token, paise, at: w.clock.now.getTime() - 60_000 }, payload.secret), ...x }
  for (const [k, v] of Object.entries(typed)) form.set(k, v)
  const said = await placeOrder(w.deps, { slug: piece.slug, form, sender: 'client' })
  await w.quiet()
  if (!('go' in said)) throw new Error(`${said.state.form} ${JSON.stringify(said.state.errors)}`)
  return (await holderOf(payload, piece.id, 'test'))!
}
/** A piece that is held for him. Its price is below the one from which the law asks for a PAN. */
const held = async (x: Typed = {}, piece: Partial<Piece> = { price: 150000 }) => { const p = await w.piece(piece), { holder } = await press(p, 'hold', { ...CLIENT, ...x }, MEERA); expect(holder?.state).toBe('held'); return { piece: p, hold: holder! } }

describe('sold in the boutique', () => {
  it('by anybody who is signed in: nobody can buy it any more, on any page', async () => {
    const piece = await w.piece({ huid: 'AB12CD' }), { code, holder, fresh } = await press(piece, 'sold', { note: ' Paid in cash.\r\nBill K 18. ' })
    expect([code, fresh]).toEqual(['ok sold', ['site']])
    expect(holder).toMatchObject({ state: 'sold', mode: 'test', holdsPiece: lockKey('test', piece.id), piece: piece.id, huid: 'AB12CD', madeToOrder: false, paymentId: null, buyerName: null, pieceCopy: { id: piece.id, name: piece.name, slug: piece.slug } })
    expect([holder!.title, holder!.token.length]).toEqual([`${holder!.reference}, ${piece.name}`, 40])
    expect(await w.events(holder!.id)).toMatchObject([{ kind: 'step', what: 'sold', by: HELP.id, byWhom: 'Nila', text: 'Paid in cash.\nBill K 18.', at: w.at(0) }])
    // One piece is sold once.
    expect([(await press(piece, 'sold', {}, MEERA)).code, (await press(piece, 'hold', CLIENT, MEERA)).code, await rows()]).toEqual(['not-now', 'not-now', 1])
  })
  it('pressed twice at once it is sold once, and both presses hear so', async () => {
    const piece = await w.piece(), said = await Promise.all([1, 2, 3].map(() => claim(w.deps, piece.id, 'sold', {}, HELP)))
    expect([said.map((s) => (s.ok ? s.code : `no: ${s.code}`)), await rows()]).toEqual([['sold', 'sold', 'sold'], 1])
  })
  it('a second press that sees who has the piece a moment after the first was written hears the same', async () => {
    const piece = await w.piece(), find = payload.find.bind(payload)
    let begun = false
    const spy = vi.spyOn(payload, 'find').mockImplementation((async (x: Parameters<typeof find>[0]) => {
      if (x.collection === 'orders' && !begun) { begun = true; await new Promise((go) => setTimeout(go, 50)); expect((await claim(w.deps, piece.id, 'sold', {}, HELP)).ok).toBe(true) }
      return find(x)
    }) as never)
    try { expect([(await claim(w.deps, piece.id, 'sold', {}, HELP)).ok, await rows()]).toEqual([true, 1]) } finally { spy.mockRestore() }
  })
  it('sold, put back, and pressed again within ten seconds, while a buyer on the site was faster: nobody reads that he has the piece', async () => {
    const [piece, other] = [await w.piece(), await w.piece()]
    const { holder } = await press(piece, 'sold', {}, MEERA); await press(other, 'hold', CLIENT, MEERA)
    await step(w.deps, holder!.id, 'back-on-sale', {}, MEERA); await press(other, 'end-hold', {}, MEERA)
    await w.linked(piece); await w.linked(other); w.clock.pass(3000)
    expect([(await press(piece, 'sold', {}, MEERA)).code, (await press(other, 'hold', CLIENT, MEERA)).code]).toEqual(['buyer-paying', 'buyer-paying'])
    // What has been done stays done: the hold did end, whoever has the piece now.
    expect((await press(other, 'end-hold', {}, MEERA)).code).toBe('ok end-hold')
  })
  it('paid through a link that was made by hand: the payment has its order, and the alarm about it ends', async () => {
    const piece = await w.piece(), other = await w.piece()
    await raise(w.deps, 'unknown-money', { fact: 'pay_ByHand00000001', ids: { payment: 'pay_ByHand00000001', amount: 24610000 } })
    await raise(w.deps, 'unknown-money', { fact: 'pay_ByHand00000002', ids: { payment: 'pay_ByHand00000002', amount: 100 } })
    for (const payment of ['UTR 1234567', 'pay_', 'pay_ByHand0000000', 'pay_1; drop table']) expect((await press(piece, 'sold', { payment })).said).toEqual({ ok: false, code: 'missing', with: { fields: 'payment' } })
    const { holder } = await press(piece, 'sold', { payment: ' pay_ByHand00000001 ' })
    expect([holder!.paymentId, (await w.houseAlarms()).map((e) => e.ids?.payment)]).toEqual(['pay_ByHand00000001', ['pay_ByHand00000002']])
    // One payment pays one piece.
    expect((await press(other, 'sold', { payment: 'pay_ByHand00000001' })).said).toEqual({ ok: false, code: 'missing', with: { fields: 'payment' } })
    expect(await rows()).toBe(1)
  })
  it('is refused while somebody can still pay for it online, also when his bank is silent. When his time has run out, Razorpay is asked first', async () => {
    const piece = await w.piece(), o = await w.linked(piece)
    expect([(await press(piece, 'sold')).code, (await press(piece, 'hold', CLIENT)).code]).toEqual(['buyer-paying', 'buyer-paying'])
    w.clock.pass(46 * MINUTE)
    w.rzp.mood = 'silent'
    expect(await press(piece, 'sold')).toMatchObject({ code: 'buyer-paying', state: 'awaiting' })
    w.rzp.mood = 'well'
    expect(await press(piece, 'sold')).toMatchObject({ code: 'ok sold', state: 'sold' })
    expect(await w.row(o.id)).toMatchObject({ state: 'expired', holdsPiece: null })
  })
  it('is refused when it turns out that he has paid at the last moment', async () => {
    const piece = await w.piece(), o = await w.linked(piece)
    w.clock.pass(29 * MINUTE)
    w.rzp.pay(o.linkId!, 'captured')
    w.clock.pass(17 * MINUTE)
    expect(await press(piece, 'sold')).toMatchObject({ code: 'not-now', state: 'paid' })
    expect(await rows()).toBe(1)
  })
  it('against a buyer on the site in the same second, twenty times: one of the two has it', async () => {
    for (let i = 0; i < 20; i++) {
      const piece = await w.piece(), form = new FormData()
      for (const [k, v] of Object.entries({ delivery: 'collect', boutique: `${w.boutiques[0].id}`, ownAddress: '3, Hill Road, Pune', state: '27', agree: 'on', name: 'V', email: `v${i}@test.invalid`, phone: `+91 98000 100${String(i).padStart(2, '0')}`, seal: seal({ mode: 'test', piece: piece.id, token: `d${String(i).padStart(39, '0')}`, from: null, paise: 24610000, at: w.clock.now.getTime() - 60_000 }, payload.secret) })) form.set(k, v)
      const [online, there] = await Promise.all([placeOrder(w.deps, { slug: piece.slug, form, sender: `s${i}` }), claim(w.deps, piece.id, 'sold', {}, HELP)])
      await w.quiet()
      const holder = await holderOf(payload, piece.id, 'test')
      expect(['go' in online, there.ok].filter(Boolean).length).toBe(1)
      expect(holder?.state).toBe(there.ok ? 'sold' : 'awaiting')
      if (!there.ok) expect(there.code).toMatch(/^(buyer-paying|changed-meanwhile)$/)
    }
  }, LONG)
  it('a sale is undone, by editors and the owner only: it can be bought again', async () => {
    const piece = await w.piece(), { holder } = await press(piece, 'sold'), back = (by: Actor) => step(w.deps, holder!.id, 'back-on-sale', {}, by)
    expect((await back(HELP)).ok).toBe(false)
    expect((await back(MEERA)).ok).toBe(true)
    expect([await w.row(holder!.id), await holderOf(payload, piece.id, 'test'), (await press(piece, 'sold')).code]).toMatchObject([{ state: 'released', holdsPiece: null, closedAt: w.at(0) }, null, 'ok sold'])
  })
  it('nor to somebody in the shop when the next in turn has paid already and waits for the piece', async () => {
    const piece = await w.piece(), late = await w.linked(piece), first = w.rzp.pay(late.linkId!, 'failed')
    w.clock.pass(46 * MINUTE)
    await settle(w.deps, late.id, 'timer')
    // While somebody else can pay, his money arrives after all.
    await w.linked(piece, { buyerName: 'Somebody Else', buyerEmail: 'other@test.invalid', buyerPhone: '+91 98000 00001', phoneClean: '919800000001' })
    w.rzp.pay(late.linkId!, 'captured', first.id)
    expect(await settle(w.deps, late.id, 'message')).toMatchObject({ state: 'expired', paidAmount: late.amount, refundDue: null })
    w.clock.pass(46 * MINUTE)
    expect(await press(piece, 'sold')).toMatchObject({ code: 'not-now', state: 'paid', holder: { id: late.id } })
  })
  it('what is made to order is sold to nobody in this way, and a piece that is not there neither', async () => {
    const made = await w.piece({ availability: 'made-to-order', liesAt: null } as never), gone = await w.piece()
    await payload.delete({ collection: 'pieces', id: gone.id })
    for (const p of [made, gone]) expect([(await press(p, 'sold')).code, (await press(p, 'hold', CLIENT, MEERA)).code]).toEqual(['not-now', 'not-now'])
    expect([(await press(await w.piece(), 'sold', {}, BUYER)).code, await rows()]).toEqual(['not-now', 0])
  })
})

describe('held for a client', () => {
  it('for as long as the house has said, with a link of his own', async () => {
    const piece = await w.piece(), { code, holder, fresh } = await press(piece, 'hold', { ...CLIENT, proof: 'form97' }, MEERA)
    expect([code, fresh]).toEqual(['ok hold', [piece.slug]])
    expect(holder).toMatchObject({ state: 'held', holdsPiece: lockKey('test', piece.id), holdUntil: w.at(72 * HOUR), buyerName: 'Test Client', buyerEmail: 'client@test.invalid', buyerPhone: '+91 98000 00009', phoneClean: '919800000009', panProof: 'form97', panProofAt: w.at(0), payBy: null, amount: null })
    expect(await w.events(holder!.id)).toMatchObject([{ kind: 'step', what: 'hold', by: MEERA.id }, { kind: 'mail', what: 'client-hold', to: 'buyer', dueAt: w.at(0) }])
    // No line of the trail says who it is.
    expect(JSON.stringify(await w.events(holder!.id))).not.toMatch(/Client|98000|client@/)
  })
  it('without an e-mail address no mail is written, and what is typed wrong is named', async () => {
    const piece = await w.piece(), no = async (x: Typed) => { const { said } = await press(piece, 'hold', x); return said.ok ? null : said.with?.fields }
    expect([await no({}), await no({ ...CLIENT, phone: '123' }), await no({ ...CLIENT, email: 'client at test' }), (await press(piece, 'hold', { ...CLIENT, proof: 'seen' }, MEERA)).said, await rows()]).toEqual(['name, phone', 'phone', 'email', { ok: false, code: 'missing', with: { fields: 'proof' } }, 0])
    // Whoever looks after the texts holds a piece too, but whether a PAN is needed is not his to say.
    const { holder } = await press(piece, 'hold', { name: 'V', phone: '0484 2351234', proof: 'form97' })
    expect([holder, await w.trail(holder!.id)]).toMatchObject([{ buyerName: 'V', phoneClean: '914842351234', buyerEmail: null, panProof: null }, ['step hold']])
  })
  it('his order has the piece while he can pay, at a price that lives for half an hour. When he lets the time run out, the hold has it again', async () => {
    const { piece, hold } = await held(), until = hold.holdUntil, o = await orders(piece, hold)
    expect([o, await w.row(hold.id)]).toMatchObject([{ state: 'awaiting', cameFrom: hold.id, payBy: w.at(30 * MINUTE), holdUntil: w.at(45 * MINUTE), amount: 15000000 }, { state: 'released', holdsPiece: null, closedAt: null }])
    // Whoever looks in the boutique meanwhile hears that he is buying it.
    for (const name of ['sold-to-client', 'longer', 'end-hold', 'still-here']) expect([name, (await press(piece, name, {}, MEERA)).code]).toEqual([name, 'buyer-paying'])
    w.clock.pass(46 * MINUTE)
    expect((await settle(w.deps, o.id, 'timer')).state).toBe('expired')
    expect(await w.row(hold.id)).toMatchObject({ state: 'held', holdsPiece: lockKey('test', piece.id), holdUntil: until, closedAt: null })
    // He begins again, and this time he pays.
    const again = await orders(piece, await w.row(hold.id))
    w.rzp.pay(again.linkId!, 'captured')
    expect((await settle(w.deps, again.id, 'timer')).state).toBe('paid')
    expect(await w.row(hold.id)).toMatchObject({ state: 'released', closedAt: w.at(0), holdsPiece: null })
  })
  it('"End this order" ends the order of the client, and not what the house has promised him', async () => {
    const { piece, hold } = await held(), o = await orders(piece, hold)
    expect((await step(w.deps, o.id, 'end', { reason: 'He comes to the boutique.' }, MEERA)).ok).toBe(true)
    await w.quiet()
    expect(await holderOf(payload, piece.id, 'test')).toMatchObject({ id: hold.id, state: 'held' })
  })
  it('above the limit of the PAN the proof that was chosen beforehand is enough, and without one the client gives his PAN', async () => {
    const dear = { price: 420000 }, a = await held({ proof: 'abroad' }, dear), b = await held({ name: 'V', email: 'v@test.invalid', phone: '+91 98000 00008' }, dear)
    expect(await orders(a.piece, a.hold)).toMatchObject({ state: 'awaiting', needsPan: true, panProof: 'abroad', panSealed: null })
    await expect(orders(b.piece, b.hold, { email: 'v@test.invalid', phone: '+91 98000 00008' })).rejects.toThrow(/PAN/)
  })
  it('whose time is over is still held: nobody but a person who has looked frees the piece', async () => {
    const { piece, hold } = await held()
    expect((await press(piece, 'still-here')).code).toBe('not-now')
    w.clock.pass(73 * HOUR)
    expect((await settle(w.deps, hold.id, 'timer')).state).toBe('held')
    expect([(await press(piece, 'sold')).code, (await press(piece, 'hold', CLIENT, MEERA)).code]).toEqual(['not-now', 'not-now'])
    expect(await press(piece, 'still-here')).toMatchObject({ code: 'ok still-here', state: null, fresh: [piece.slug] })
    expect(await w.row(hold.id)).toMatchObject({ state: 'released', holdsPiece: null, closedAt: w.at(0) })
  })
  it('24 hours more, from now or from the end, whichever is later', async () => {
    const { piece, hold } = await held(), end = Date.parse(hold.holdUntil!)
    expect((await press(piece, 'longer')).code).toBe('not-now')
    expect(await press(piece, 'longer', {}, MEERA)).toMatchObject({ code: 'ok longer', holder: { state: 'held', holdUntil: new Date(end + DAY).toISOString() }, fresh: [piece.slug] })
    // Pressed twice in a row it is given once.
    expect((await press(piece, 'longer', {}, MEERA))).toMatchObject({ code: 'ok longer', holder: { holdUntil: new Date(end + DAY).toISOString() } })
    w.clock.pass(10 * DAY)
    expect((await press(piece, 'longer', {}, MEERA)).holder?.holdUntil).toBe(w.at(DAY))
  })
  it('24 hours more, given by a colleague in the same moment, is not given a second time', async () => {
    const { piece, hold } = await held(), write = payload.db.updateOne.bind(payload.db)
    const spy = vi.spyOn(payload.db, 'updateOne').mockImplementationOnce((async (x: never) => { await claim(w.deps, piece.id, 'longer', {}, ASHA); return write(x) }) as never)
    try { expect((await press(piece, 'longer', {}, MEERA)).code).toBe('changed-meanwhile') } finally { spy.mockRestore() }
    expect([(await w.row(hold.id)).holdUntil, await w.trail(hold.id, 'step')]).toEqual([new Date(Date.parse(hold.holdUntil!) + DAY).toISOString(), ['step hold', 'step longer']])
  })
  it('for one client only: whoever types a second one a moment later hears that the piece is taken', async () => {
    const { piece } = await held(), code = async (x: Typed) => (await press(piece, 'hold', { ...CLIENT, ...x }, MEERA)).code
    w.clock.pass(3000)
    expect([await code({ name: 'Another Client' }), await code({ phone: '+91 98000 00010' }), await code({ email: 'another@test.invalid' }), await code({}), await rows()]).toEqual(['not-now', 'not-now', 'not-now', 'ok hold', 1])
  })
  it('ended by the house, or sold to him at the boutique', async () => {
    const a = await held(), b = await held({ phone: '+91 98000 00007', email: 'x@test.invalid' })
    expect([(await press(a.piece, 'end-hold')).code, await press(a.piece, 'end-hold', {}, MEERA)]).toMatchObject(['not-now', { code: 'ok end-hold', state: null, fresh: [a.piece.slug] }])
    await raise(w.deps, 'unknown-money', { fact: 'pay_ByHand00000003', ids: { payment: 'pay_ByHand00000003' } })
    w.clock.pass(HOUR)
    expect(await press(b.piece, 'sold-to-client', { payment: 'pay_ByHand00000003' })).toMatchObject({ code: 'ok sold-to-client', holder: { id: b.hold.id, state: 'sold', holdUntil: null, paymentId: 'pay_ByHand00000003', holdsPiece: lockKey('test', b.piece.id) }, fresh: ['site'] })
    // From this moment on the law counts how long the row is kept.
    expect(Math.abs(Date.parse((await w.row(b.hold.id)).updatedAt) - w.clock.now.getTime())).toBeLessThan(1000)
    expect([(await w.houseAlarms()).length, await w.trail(b.hold.id)]).toEqual([0, ['step hold', 'mail client-hold', 'step sold-to-client']])
  })
  it('two who press at once: one of them has done it, and the other hears that it has changed', async () => {
    const { piece } = await held(), [a, b] = await Promise.all([claim(w.deps, piece.id, 'end-hold', {}, MEERA), claim(w.deps, piece.id, 'sold-to-client', {}, HELP)])
    expect([a.ok, b.ok].filter(Boolean).length).toBe(1)
    expect([a, b].find((s) => !s.ok)!.code).toMatch(/^(changed-meanwhile|not-now)$/)
  })
  it('an order by bank transfer whose day is over is not freed by the clock either', async () => {
    const piece = await w.piece()
    await w.order(piece, { byTransfer: true })
    w.clock.pass(10 * DAY)
    expect(await press(piece, 'sold')).toMatchObject({ code: 'buyer-paying', state: 'awaiting' })
  })
})

it('when it is written and only the answer of the database is lost, it is sold, and says so', async () => {
  const piece = await w.piece(), lost = w.breaks('answer')
  try { expect(await press(piece, 'sold', { note: 'Paid in cash.' })).toMatchObject({ code: 'ok sold', state: 'sold' }) } finally { lost.mockRestore() }
  // And when nobody can say whether it is written, nobody says that nothing was changed.
  const other = await w.piece(), gone = w.breaks('gone')
  try { expect(await claim(w.deps, other.id, 'sold', {}, MEERA)).toEqual({ ok: false, code: 'changed-meanwhile' }) } finally { gone.mockRestore() }
  expect([await rows(), (await claim(w.deps, other.id, 'sold', {}, MEERA)).code, await rows()]).toEqual([2, 'sold', 2])
})
it('when the database fails it says so, and nothing about the client is in the log', async () => {
  const piece = await w.piece(), log: unknown[] = [], spy = vi.spyOn(payload.logger, 'error').mockImplementation(((...x: unknown[]) => { log.push(x) }) as never)
  const create = vi.spyOn(payload, 'create').mockImplementation((async () => { throw Object.assign(new Error('Failed query: insert … params: Anitha Menon, 919847011111'), { cause: { code: '53300' } }) }) as never)
  try { expect((await press(piece, 'hold', { name: 'Anitha Menon', phone: '+91 98470 11111' })).said).toEqual({ ok: false, code: 'fault' }) } finally { create.mockRestore(); spy.mockRestore() }
  expect([log.length, JSON.stringify(log, (_, v) => (v instanceof Error ? { ...v, message: v.message, stack: v.stack } : v))]).toEqual([1, expect.not.stringMatching(/anitha|98470/i)])
})
