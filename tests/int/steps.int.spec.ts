import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { indiaDate, noonOf } from '@/lib/india'
import type { Actor, NewEvent, Order, OrderEvent, Piece } from '@/lib/orders/contract'
import { can, lockKey, moveOrder, orderNow, STEPS } from '@/lib/orders/rules'
import { settle } from '@/lib/orders/settle'
import { step } from '@/lib/orders/steps'
import { tidy } from '@/lib/orders/tidy'
import { siteNow } from '@/lib/selling'
import config from '@/payload.config'
import { DAY, HOUR, MINUTE, shopOpen, TRIAL, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
/** A fault that is put in on purpose, for one test: the look at the money says yes to everything. */
const blind = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/orders/money', async (real) => { const all = await real<typeof import('@/lib/orders/money')>(); return { ...all, moneyIsHere: (...x: Parameters<typeof all.moneyIsHere>) => (blind.on ? Promise.resolve(true as const) : all.moneyIsHere(...x)) } })

/** Every step of an order, pressed as the pages and the screens of staff press it (tests 18, 19, 21, 22 and 25, and what of 15 a person does). */
let payload: Payload, w: World, MEERA: Extract<Actor, { kind: 'staff' }>, OWNER: typeof MEERA, HELP: typeof MEERA
const BUYER: Actor = { kind: 'buyer' }
beforeAll(async () => {
  payload = await getPayload({ config: await config }); w = await shopOpen(payload)
  const account = async (role: 'owner' | 'editor' | 'contributor', name: string) => { const u = await payload.create({ collection: 'users', data: { email: `${role}@steps.invalid`, password: 'a-long-phrase-of-tests-1', name, role } as never }); return { kind: 'staff' as const, id: u.id as number, name, role: u.role! } }
  // The very first account is always the owner's.
  OWNER = await account('owner', 'Asha'); MEERA = await account('editor', 'Meera'); HELP = await account('contributor', 'Nila')
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
beforeEach(() => w.forget())

const LONG = 300_000, FULL = 24610000
type Typed = Record<string, string>
const HOME = { addressLine: '12, Marine Drive', locality: 'Ernakulam', pin: '682031', town: 'Kochi', stateCode: '32' as const }
/** What stands in the boxes of "Correct the details" when nobody has changed anything. */
const boxesOf = (o: Order): Typed => Object.fromEntries(Object.entries({
  name: o.buyerName, email: o.buyerEmail, phone: o.buyerPhone, reach: o.reach, delivery: o.delivery, boutique: o.collectAt && String(o.collectAt), otherCollects: o.otherCollects, addressLine: o.addressLine, locality: o.locality, landmark: o.landmark, pin: o.pin, town: o.town,
  state: o.stateCode, who: o.recipientName ? 'other' : 'self', recipientName: o.recipientName, recipientPhone: o.recipientPhone, ownAddress: o.ownAddress, wishes: o.wishes, how: 'phone',
}).flatMap(([k, v]) => (v ? [[k, v]] : [])))

/** What one press has done: its answer, the row, and the lines that are new. */
const press = async (o: Pick<Order, 'id'>, name: string, typed: Typed = {}, by: Actor = MEERA, deps = w.deps) => {
  const before = new Set((await w.events(o.id)).map((e) => e.id)), said = await step(deps, o.id, name, typed, by)
  await w.quiet()
  const all = await w.events(o.id), events = all.filter((e) => !before.has(e.id)), own = events.find((e) => ['step', 'note', 'shown'].includes(e.kind))
  return { said, code: said.ok ? `ok ${said.code}` : said.code, row: await w.row(o.id), events, lines: events.map((e) => `${e.kind} ${e.what}`).sort(), line: own, over: all.filter((e) => before.has(e.id) && e.kind === 'alarm' && e.doneAt).map((e) => e.what) }
}
/** A press that is refused: nothing of the row is different, and no line is new. */
const refused = async (o: Pick<Order, 'id'>, name: string, typed: Typed = {}, by: Actor = MEERA, deps = w.deps) => {
  const before = await w.row(o.id), after = await press(o, name, typed, by, deps)
  const same = ({ askedAt: _, updatedAt: _u, moneyLookedAt: _m, refundSeen: _s, refunded: _r, refundStartedAt: _a, refundedAt: _d, ...row }: Order) => row
  expect(after.said.ok).toBe(false)
  expect(same(after.row)).toEqual(same(before))
  expect(after.lines.filter((l) => !/refund|money-back|house-alarm/.test(l))).toEqual([])
  return after.said.ok ? null : after.said
}
const open = (...codes: string[]): NewEvent[] => codes.map((what) => ({ kind: 'alarm' as const, what, at: NOON }))
const NOON = '2026-12-26T06:30:00.000Z'
const order = async (x: Partial<Order> = {}, events: NewEvent[] = [], piece: Partial<Piece> = {}) => w.order(await w.piece(piece), x, events)
/** An order that was paid on Razorpay's page, as settling has left it. */
const bought = async (x: Partial<Order> = {}, piece: Partial<Piece> = {}) => {
  const o = await w.linked(await w.piece(piece), x)
  w.rzp.pay(o.linkId!, 'captured')
  const row = await settle(w.deps, o.id, 'timer'); await w.quiet()
  expect(row.state).toBe('paid')
  return row
}
const MADE = { madeToOrder: true }, TO_ORDER = { availability: 'made-to-order' as const }
const linkSays = async (id: string) => ((await (await w.rzp.fetch(`https://api.razorpay.com/v1/payment_links/${id}`, { headers: { authorization: `Basic ${Buffer.from(`${TRIAL.RAZORPAY_KEY_ID}:${TRIAL.RAZORPAY_KEY_SECRET}`).toString('base64')}` } })).json()) as { status: string }).status
/** Saturday. Two working days later is Tuesday. */
const TUESDAY = '2026-12-29T18:29:59.999Z', MONDAY = '2026-12-28T18:29:59.999Z'
const PAN = () => ({ needsPan: true, panSealed: payload.encrypt('ABCPE1234F'), dobSealed: payload.encrypt('1980-02-01'), panTail: '234F', panName: 'Test Card' })
const BILL = { billNumber: 'K 17', billDate: '2026-12-27', huid: 'ab12cd' }
const PARCEL = { ...BILL, how: 'whatsapp', courier: 'Test Courier', tracking: 'T 100', declared: '₹2,46,100', seal: 'S 9', film: 'on' }

describe('after payment', () => {
  type Case = {
    name: string; was: Partial<Order> | (() => Partial<Order>); alarms?: string[]; do: string; typed?: () => Typed; by?: () => Actor
    row: () => object; lines: string[]; line?: object; over?: string[]; refreshed?: string[]
  }
  const cancelled = { state: 'cancelled', refundDue: FULL, refundBy: TUESDAY, closedAt: NOON }
  const CASES: Case[] = [
    { name: 'somebody takes the order', was: { state: 'paid' }, alarms: ['not-taken', 'wish'], do: 'take', typed: () => ({ boutique: `${w.boutiques[1].id}` }), row: () => ({ state: 'paid', handler: { id: MEERA.id, name: 'Meera' }, handlerAt: w.boutiques[1].id }), lines: ['mail hello', 'step take'], over: ['not-taken'] },
    { name: 'the PAN is checked', was: () => ({ state: 'paid', ...PAN() }), do: 'pan-ok', typed: () => ({ proof: 'pan' }), row: () => ({ panProof: 'pan', panProofAt: NOON, dobSealed: null, panSealed: expect.any(String), panTail: '234F', panName: 'Test Card' }), lines: ['step pan-ok'] },
    { name: 'Form 97 is signed instead, and the PAN goes', was: () => ({ state: 'paid', ...PAN(), panWanted: true }), do: 'pan-ok', typed: () => ({ proof: 'form97' }), row: () => ({ panProof: 'form97', dobSealed: null, panSealed: null, panTail: null, panName: null, panWanted: false }), lines: ['step pan-ok'] },
    { name: 'the buyer lives abroad', was: () => ({ state: 'sent', ...PAN() }), do: 'pan-ok', typed: () => ({ proof: 'abroad' }), row: () => ({ state: 'sent', panProof: 'abroad', dobSealed: null, panSealed: null }), lines: ['step pan-ok'] },
    { name: 'the PAN is asked for again', was: () => ({ state: 'making', madeToOrder: true, ...PAN(), panProof: 'pan', panProofAt: NOON }), do: 'pan-ask', typed: () => ({ called: 'on' }), row: () => ({ state: 'making', panSealed: null, dobSealed: null, panName: null, panTail: '234F', panProof: null, panProofAt: null, panWanted: true, needsPan: true }), lines: ['mail pan-again', 'step pan-ask'] },
    { name: 'the buyer is told by telephone that work has begun', was: { state: 'making', madeToOrder: true, workBegunAt: NOON }, do: 'told', typed: () => ({ how: 'phone' }), row: () => ({ state: 'making', workToldAt: NOON }), lines: ['step told'], line: { ids: { how: 'phone' } } },
    { name: 'the parcel comes back', was: { state: 'sent', courier: 'Test Courier', tracking: 'T 100' }, alarms: ['parcel-missing'], do: 'came-back', row: () => ({ state: 'paid', sentAt: null, tracking: null, deliveredAt: null, repairSince: null }), lines: ['step came-back'], over: ['parcel-missing'] },
    { name: 'the parcel of a piece that was made to order comes back', was: { state: 'sent', madeToOrder: true, workBegunAt: NOON }, do: 'came-back', row: () => ({ state: 'making', sentAt: null }), lines: ['step came-back'] },
    { name: 'the parcel comes back on its way after a repair', was: { state: 'sent', deliveredAt: '2026-12-10T06:30:00.000Z' }, do: 'came-back', row: () => ({ state: 'delivered', sentAt: null, repairSince: NOON, deliveredAt: '2026-12-10T06:30:00.000Z' }), lines: ['step came-back'] },
    { name: 'the courier has delivered it today', was: { state: 'sent' }, alarms: ['parcel-missing'], do: 'deliver', typed: () => ({ day: '2026-12-26', proof: 'on' }), row: () => ({ state: 'delivered', deliveredAt: NOON, proofAt: NOON }), lines: ['mail delivered', 'step deliver'], over: ['parcel-missing'] },
    { name: 'the courier delivered it yesterday', was: { state: 'sent', sentAt: '2026-12-24T11:00:00.000Z' }, do: 'deliver', typed: () => ({ day: '2026-12-25', proof: 'on' }), row: () => ({ state: 'delivered', deliveredAt: noonOf('2026-12-25'), proofAt: NOON }), lines: ['mail delivered', 'step deliver'] },
    { name: 'it is delivered a second time, after a repair: the first day stays', was: { state: 'sent', deliveredAt: '2026-12-10T06:30:00.000Z' }, do: 'deliver', typed: () => ({ day: '2026-12-26', proof: 'on' }), row: () => ({ state: 'delivered', deliveredAt: '2026-12-10T06:30:00.000Z', repairSince: null }), lines: ['mail delivered', 'step deliver'] },
    { name: 'the courier’s proof comes later', was: { state: 'delivered' }, do: 'proof', typed: () => ({ proof: 'on' }), row: () => ({ state: 'delivered', proofAt: NOON, deliveredAt: '2026-12-25T06:30:00.000Z' }), lines: ['step proof'] },
    { name: 'the buyer says that it has arrived', was: { state: 'sent' }, alarms: ['parcel-missing'], do: 'arrived', by: () => BUYER, row: () => ({ state: 'delivered', deliveredAt: NOON, proofAt: null }), lines: ['mail delivered', 'step arrived'], line: { byWhom: 'Buyer', by: null }, over: ['parcel-missing'] },
    { name: 'a later date', was: { state: 'paid', promisedFirst: '2027-01-07T06:30:00.000Z', promisedBy: '2027-01-07T06:30:00.000Z' }, do: 'new-date', typed: () => ({ date: '2027-01-20', reason: 'The setter is ill.' }), row: () => ({ promisedBy: noonOf('2027-01-20'), promisedFirst: '2027-01-07T06:30:00.000Z' }), lines: ['mail new-date', 'step new-date'], line: { text: 'The setter is ill.', ids: { was: '2027-01-07T06:30:00.000Z' } } },
    { name: 'the buyer cancels', was: { state: 'paid' }, alarms: ['not-taken', 'wish', 'money-back'], do: 'cancel', by: () => BUYER, row: () => ({ ...cancelled, holdsPiece: expect.any(String), refundSeen: 0, pieceHereAt: null }), lines: ['mail cancelled', 'mail house-refund', 'step cancel'], line: { byWhom: 'Buyer' }, over: ['money-back', 'not-taken', 'wish'] },
    { name: 'the buyer cancels what waits for him at the boutique', was: { state: 'sent', delivery: 'collect' }, do: 'cancel', by: () => BUYER, row: () => cancelled, lines: ['mail cancelled', 'mail house-refund', 'step cancel'] },
    { name: 'the buyer wants to cancel while it is being packed', was: { state: 'paid', packingAt: NOON }, do: 'cancel-wish', by: () => BUYER, row: () => ({ state: 'paid', packingAt: NOON, refundDue: null }), lines: ['alarm cancel-wish', 'mail house-alarm', 'step cancel-wish'] },
    { name: 'the house cancels', was: { state: 'making', madeToOrder: true, packingAt: NOON }, alarms: ['cancel-wish'], do: 'end-paid', typed: () => ({ reason: 'The stone has a flaw.', how: 'phone' }), row: () => ({ ...cancelled, packingAt: NOON }), lines: ['mail cancelled', 'mail house-refund', 'step end-paid'], line: { text: 'The stone has a flaw.', ids: { how: 'phone' } }, over: ['cancel-wish'] },
    { name: 'the piece lies in front of somebody', was: () => ({ ...ended, state: 'cancelled' }), do: 'here', row: () => ({ state: 'cancelled', pieceHereAt: NOON }), lines: ['step here'] },
    { name: 'only a part has gone back', was: { state: 'paid', refundSeen: 100000, refunded: 100000 }, alarms: ['money-back'], do: 'part-ok', row: () => ({ state: 'paid', refundOk: 100000 }), lines: ['step part-ok'], over: ['money-back'] },
    { name: 'the buyer wants to return it', was: { state: 'delivered' }, do: 'return-wanted', by: () => BUYER, typed: () => ({ why: 'fault', wish: 'repair', text: 'A stone is loose.' }), row: () => ({ state: 'delivered', returnAskedAt: NOON, returnWhy: 'fault', returnWish: 'repair' }), lines: ['alarm return', 'mail house-alarm', 'mail return-noted', 'step return-wanted'], line: { text: 'A stone is loose.' } },
    { name: 'the buyer has changed his mind, within the seven days', was: { state: 'delivered' }, do: 'return-wanted', by: () => BUYER, typed: () => ({ why: 'mind' }), row: () => ({ returnAskedAt: NOON, returnWhy: 'mind', returnWish: 'money' }), lines: ['alarm return', 'mail house-alarm', 'mail return-noted', 'step return-wanted'] },
    { name: 'the buyer has told a colleague on another day, while it was on its way', was: { state: 'sent' }, do: 'return-wanted', typed: () => ({ why: 'late', wish: 'money', day: '2026-12-25', how: 'whatsapp' }), row: () => ({ state: 'sent', returnAskedAt: noonOf('2026-12-25'), returnWhy: 'late', returnWish: 'money' }), lines: ['alarm return', 'mail house-alarm', 'mail return-noted', 'step return-wanted'], line: { ids: { how: 'whatsapp' } } },
    { name: 'it is here to be repaired', was: { state: 'delivered', returnAskedAt: NOON, returnWhy: 'fault', returnWish: 'repair' }, alarms: ['return'], do: 'repair-in', row: () => ({ state: 'delivered', repairSince: NOON }), lines: ['mail repair-in', 'step repair-in'], over: ['return'] },
    { name: 'the piece is taken back', was: { state: 'delivered' }, alarms: ['return'], do: 'take-back', typed: () => ({ why: 'fault', here: 'on', note: 'A stone is loose.' }), row: () => ({ state: 'returned', refundDue: FULL, refundBy: TUESDAY, returnWhy: 'fault', pieceHereAt: NOON, closedAt: NOON, holdsPiece: expect.any(String) }), lines: ['mail house-refund', 'mail taken-back', 'step take-back'], line: { text: 'A stone is loose.' }, over: ['return'] },
    { name: 'it did not arrive', was: { state: 'sent' }, alarms: ['parcel-missing'], do: 'take-back', typed: () => ({ why: 'lost', gone: 'on', note: 'Given up by the courier.' }), row: () => ({ state: 'returned', refundDue: FULL, refundBy: TUESDAY, returnWhy: 'lost', pieceHereAt: null, holdsPiece: expect.any(String) }), lines: ['mail house-refund', 'mail taken-back', 'step take-back'], over: ['parcel-missing'] },
    { name: 'the number of the voucher', was: () => ({ ...ended, state: 'cancelled', refundSeen: FULL, refunded: FULL }), do: 'paper', typed: () => ({ refundPaper: ' RV 3 ' }), row: () => ({ refundPaper: 'RV 3' }), lines: ['step paper'] },
    { name: 'back on sale after it was cancelled', was: () => ({ ...ended, state: 'cancelled', pieceHereAt: NOON }), do: 'back-on-sale', row: () => ({ state: 'cancelled', holdsPiece: null, closedAt: NOON }), lines: ['step back-on-sale'], refreshed: ['site'] },
    { name: 'back on sale after it was cancelled, and nobody has said yet where it is', was: () => ({ ...ended, state: 'cancelled' }), do: 'back-on-sale', row: () => ({ state: 'cancelled', holdsPiece: null, pieceHereAt: NOON }), lines: ['step back-on-sale'], refreshed: ['site'] },
    { name: 'back on sale after it was taken back', was: () => ({ ...ended, state: 'returned', returnWhy: 'mind', pieceHereAt: NOON }), do: 'back-on-sale', row: () => ({ state: 'returned', holdsPiece: null }), lines: ['step back-on-sale'], refreshed: ['site'] },
    { name: 'a sale in the boutique is undone', was: { state: 'sold' }, do: 'back-on-sale', row: () => ({ state: 'released', holdsPiece: null, closedAt: NOON }), lines: ['step back-on-sale'], refreshed: ['site'] },
    { name: 'the lost parcel is found, which only the owner says', was: () => ({ ...ended, state: 'returned', returnWhy: 'lost' }), do: 'back-on-sale', by: () => OWNER, typed: () => ({ found: 'on' }), row: () => ({ holdsPiece: null, returnWhy: 'lost' }), lines: ['step back-on-sale'] },
    { name: 'a note for the house', was: { state: 'paid' }, do: 'note', typed: () => ({ text: 'He comes on Tuesday.' }), row: () => ({ state: 'paid' }), lines: ['note note'], line: { text: 'He comes on Tuesday.', byWhom: 'Meera' } },
    { name: 'a note that belongs to the order', was: { state: 'delivered' }, do: 'note', typed: () => ({ text: 'The chain is changed free of charge.', toBuyer: 'on' }), row: () => ({ state: 'delivered' }), lines: ['mail added', 'note note'], line: { ids: { toBuyer: true } } },
    { name: 'the link goes out again', was: { state: 'paid' }, do: 'resend', row: () => ({ state: 'paid' }), lines: ['mail paid', 'step resend'] },
    { name: 'the PAN is opened', was: () => ({ state: 'paid', ...PAN() }), do: 'show-pan', row: () => ({ state: 'paid', panSealed: expect.any(String) }), lines: ['shown show-pan'] },
  ]
  const ended = { number: 'TEST2627-9000', paymentId: 'pay_ended', paidAmount: FULL, paidAt: NOON, knownAt: NOON, refundDue: FULL, refundBy: TUESDAY, closedAt: NOON }
  it.each(CASES.map((c) => [c.name, c] as const))('%s', async (_, c) => {
    const o = await order(typeof c.was === 'function' ? c.was() : c.was, open(...(c.alarms ?? [])))
    w.refreshed.length = 0
    const { said, row, lines, line, over, events } = await press(o, c.do, c.typed?.() ?? {}, c.by?.() ?? MEERA)
    expect(said).toMatchObject({ ok: true, code: c.do, order: { id: o.id, state: row.state } })
    expect(row).toMatchObject(c.row())
    expect(lines).toEqual(c.lines)
    expect(line).toMatchObject({ what: line!.kind === 'note' ? 'note' : c.do, at: NOON, ...(c.by?.() === BUYER ? { byWhom: 'Buyer' } : c.by?.() === OWNER ? { by: OWNER.id, byWhom: 'Asha' } : { by: MEERA.id, byWhom: 'Meera' }), ...c.line })
    expect(over.sort()).toEqual(c.over ?? [])
    if (c.refreshed) expect(w.refreshed).toEqual(c.refreshed)
    // A mail is made from its own line, so what the buyer or the house reads there stands on it as well.
    for (const mail of events.filter((e) => e.kind === 'mail' && e.what !== 'house-alarm')) expect(mail).toMatchObject({ to: /^house/.test(mail.what) ? 'house' : 'buyer', dueAt: NOON, byWhom: c.do === 'resend' ? null : line!.byWhom, text: c.do === 'take-back' ? null : line!.text, ids: line!.ids })
  })
  it('the buyer gives his PAN, and it is stored sealed. What is no PAN is not stored', async () => {
    const o = await order({ state: 'paid', needsPan: true, panWanted: true, panTail: '234F' }), typed = { pan: 'abcpx 9876 k', bornDay: '1', bornMonth: '2', bornYear: '1980' }
    expect(await refused(o, 'pan', { ...typed, pan: 'ABCPX9876' }, BUYER)).toEqual({ ok: false, code: 'pan-wrong' })
    expect(await refused(o, 'pan', { ...typed, bornYear: '2020' }, BUYER)).toEqual({ ok: false, code: 'pan-wrong' })
    const { row, lines } = await press(o, 'pan', typed, BUYER)
    expect(row).toMatchObject({ panTail: '876K', panName: null, panWanted: false, panProof: null })
    expect([payload.decrypt(row.panSealed!), payload.decrypt(row.dobSealed!), lines]).toEqual(['ABCPX9876K', '1980-02-01', ['step pan']])
    w.clock.pass(MINUTE)
    expect(await refused(o, 'pan', typed, BUYER)).toEqual({ ok: false, code: 'not-now' })
  })
  it('who looks after it can change, but the buyer is greeted once', async () => {
    const o = await order({ state: 'paid' }), here = { boutique: `${w.boutiques[0].id}` }
    expect((await press(o, 'take', here)).lines).toEqual(['mail hello', 'step take'])
    expect(await press(o, 'take', here, OWNER)).toMatchObject({ row: { handler: { id: OWNER.id, name: 'Asha' } }, lines: ['step take'] })
  })
  it('a line that somebody has dealt with is closed by its number, and only this one', async () => {
    const o = await order({ state: 'paid' }, open('wish', 'refund-failed', 'dispute')), other = await order({ state: 'paid' }, open('wish')), [wish, , dispute] = await w.events(o.id), [strange] = await w.events(other.id)
    expect(await press(o, 'done', { alarm: `${wish.id}` })).toMatchObject({ code: 'ok done', over: ['wish'], lines: ['step done'], line: { ids: { alarm: 'wish' } } })
    // One that is closed is closed. One that no person may close, one of another order, none at all: nothing happens.
    expect(await press(o, 'done', { alarm: `${wish.id}` })).toMatchObject({ code: 'ok done', lines: [] })
    for (const [alarm, code] of [[`${dispute.id}`, 'not-now'], [`${strange.id}`, 'not-now'], ['', 'missing'], ['x', 'not-now']]) expect((await refused(o, 'done', { alarm }))?.code).toBe(code)
    expect([await w.trail(other.id), await w.trail(o.id, 'alarm')]).toEqual([['alarm wish'], ['alarm wish, ended', 'alarm refund-failed', 'alarm dispute']])
  })
  it('the date of a return counts from the first word of the buyer. After the piece went out again it is a new one', async () => {
    const o = await order({ state: 'delivered' })
    await press(o, 'return-wanted', { why: 'mind' }, BUYER)
    w.clock.pass(2 * DAY)
    // He wants something else now. The house is not alarmed twice, the first day stays, and he gets a mail with what he wants now.
    expect(await press(o, 'return-wanted', { why: 'fault', wish: 'replace' }, BUYER)).toMatchObject({ row: { returnAskedAt: NOON, returnWhy: 'fault', returnWish: 'replace' }, lines: ['mail return-noted', 'step return-wanted'] })
    // The same once more says nothing new.
    expect(await press(o, 'return-wanted', { why: 'fault', wish: 'replace' }, BUYER)).toMatchObject({ code: 'ok return-wanted', lines: [] })
    await moveOrder(payload, { id: o.id, state: 'delivered' }, { sentAt: w.at(DAY) })
    w.clock.pass(3 * DAY)
    expect((await press(o, 'return-wanted', { why: 'fault', wish: 'money' }, BUYER)).row.returnAskedAt).toBe(w.at(0))
  })
  it('a change of mind counts for seven days, only for a ready piece. Afterwards the house can agree all the same', async () => {
    const late = await order({ state: 'delivered', deliveredAt: '2026-12-18T10:00:00.000Z' }), made = await order({ state: 'delivered', ...MADE }), agreed = { why: 'mind', here: 'on' }
    for (const o of [late, made]) expect(await refused(o, 'return-wanted', { why: 'mind' }, BUYER)).toEqual({ ok: false, code: 'not-now' })
    expect(await refused(made, 'take-back', agreed)).toMatchObject({ code: 'missing', with: { fields: 'why' } })
    expect(await refused(late, 'take-back', agreed)).toMatchObject({ code: 'missing', with: { fields: 'agree' } })
    expect((await press(late, 'take-back', { ...agreed, agree: 'on' })).row).toMatchObject({ state: 'returned', returnWhy: 'mind' })
    // Whoever has told us in time is in time, whenever the parcel comes.
    const told = await order({ state: 'delivered', deliveredAt: '2026-12-18T10:00:00.000Z', returnAskedAt: '2026-12-25T10:00:00.000Z', returnWhy: 'mind' })
    expect((await press(told, 'take-back', agreed)).row.state).toBe('returned')
  })
  it('a day that the courier names later than the buyer moves the end of the seven days with it. An earlier one takes nothing from him', async () => {
    const x = { state: 'delivered' as const, sentAt: '2026-12-20T06:30:00.000Z', deliveredAt: '2026-12-23T06:30:00.000Z' }, [a, b] = [await order(x), await order(x)]
    expect(await press(a, 'proof', { proof: 'on', day: '2026-12-24' })).toMatchObject({ row: { deliveredAt: noonOf('2026-12-24'), proofAt: NOON }, line: { ids: { day: '2026-12-24' } } })
    expect(await press(b, 'proof', { proof: 'on', day: '2026-12-21' })).toMatchObject({ row: { deliveredAt: x.deliveredAt }, line: { ids: { day: '2026-12-21' } } })
  })
  it('the link goes out again with the mail that fits the state, and not twice for two presses in a row', async () => {
    const said = async (x: Partial<Order>) => { const o = await order(x), { code, lines } = await press(o, 'resend'); return code === 'ok resend' ? lines[0] : code }
    expect([await said({}), await said({ byTransfer: true }), await said({ state: 'held' }), await said({ state: 'delivered' }), await said({ state: 'expired', closedAt: NOON })]).toEqual(['mail waiting', 'mail transfer', 'mail client-hold', 'mail paid', 'mail time-over'])
    // There is nothing that could be said to him.
    expect([await said({ state: 'released' }), await said({ state: 'held', holdUntil: w.at(-HOUR) }), await said({ state: 'sold' })]).toEqual(['not-now', 'not-now', 'not-now'])
    const o = await order({ state: 'paid' }), [a, b] = await Promise.all([step(w.deps, o.id, 'resend', {}, MEERA), step(w.deps, o.id, 'resend', {}, MEERA)])
    await w.quiet()
    expect([a.ok, b.ok, await w.trail(o.id), (await press(o, 'resend')).lines]).toEqual([true, true, ['step resend', 'mail paid'], []])
    w.clock.pass(2 * MINUTE)
    expect((await press(o, 'resend')).lines).toEqual(['mail paid', 'step resend'])
  })
  it('the same note sent twice is there once, another one beside it', async () => {
    const o = await order({ state: 'paid' }), note = { text: 'He comes on Tuesday.', toBuyer: 'on' }
    await Promise.all([1, 2].map(() => step(w.deps, o.id, 'note', note, MEERA)))
    await press(o, 'note', note)
    await press(o, 'note', { text: 'Or on Wednesday.' })
    expect(await w.trail(o.id)).toEqual(['note note', 'mail added', 'note note'])
  })
})

describe('what has to be there', () => {
  const ALL: [step: string, was: Partial<Order>, typed: Typed, fields: string, by?: 'owner' | 'buyer'][] = [
    ['take', { state: 'paid' }, {}, 'boutique'], ['take', { state: 'paid' }, { boutique: '99999' }, 'boutique'],
    ['pan-ok', { state: 'paid', needsPan: true }, { proof: 'seen' }, 'proof'], ['pan-ask', { state: 'paid' }, {}, 'called'],
    ['told', { state: 'making', ...MADE }, { how: 'letter' }, 'how'],
    ['deliver', { state: 'sent' }, {}, 'day, proof'], ['deliver', { state: 'sent' }, { day: '2026-12-27', proof: 'on' }, 'day'], ['deliver', { state: 'sent', sentAt: '2026-12-25T06:30:00.000Z' }, { day: '2026-12-24', proof: 'on' }, 'day'], ['deliver', { state: 'sent' }, { day: 'yesterday', proof: 'on' }, 'day'],
    ['proof', { state: 'delivered' }, {}, 'proof'], ['proof', { state: 'delivered' }, { proof: 'on', day: '2026-13-01' }, 'day'],
    ['new-date', { state: 'paid', promisedBy: '2027-01-07T06:30:00.000Z' }, {}, 'date, reason'], ['new-date', { state: 'paid', promisedBy: '2027-01-07T06:30:00.000Z' }, { date: '2027-01-07', reason: 'x' }, 'date'], ['new-date', { state: 'paid', promisedBy: '2026-12-01T06:30:00.000Z' }, { date: '2026-12-26', reason: 'x' }, 'date'], ['new-date', { state: 'paid' }, { date: '2072-01-20', reason: 'x' }, 'date'],
    ['end-paid', { state: 'paid' }, { reason: ' \u200b ' }, 'reason, how'],
    ['return-wanted', { state: 'delivered' }, {}, 'why, wish', 'buyer'], ['return-wanted', { state: 'delivered' }, { why: 'lost', wish: 'money' }, 'why', 'buyer'], ['return-wanted', { state: 'delivered' }, { why: 'fault' }, 'wish', 'buyer'],
    ['return-wanted', { state: 'delivered' }, { why: 'fault', wish: 'money' }, 'day, how'], ['return-wanted', { state: 'delivered' }, { why: 'fault', wish: 'money', how: 'phone', day: '2026-12-27' }, 'day'],
    ['take-back', { state: 'delivered' }, {}, 'why, here'], ['take-back', { state: 'delivered' }, { why: 'fault' }, 'here'], ['take-back', { state: 'sent' }, { why: 'lost' }, 'gone'],
    ['paper', { state: 'delivered', refunded: 100, refundSeen: 100, refundOk: 100 }, {}, 'refundPaper'],
    ['back-on-sale', { state: 'returned', returnWhy: 'lost' }, {}, 'found', 'owner'],
    ['note', { state: 'paid' }, { toBuyer: 'on' }, 'text'], ['done', { state: 'paid' }, {}, 'alarm'],
    ['end', {}, {}, 'reason'], ['paid-by-transfer', { byTransfer: true }, {}, 'bankRef, seen'], ['paid-by-transfer', { byTransfer: true }, { bankRef: 'N1', seen: 'on' }, 'bankRef'],
    ['refunded-otherwise', { state: 'returned', refundDue: FULL }, {}, 'bankRef', 'owner'],
  ]
  it.each(ALL)('%s of %j with %j: %s', async (name, was, typed, fields, by) => {
    const o = await order(was, name === 'done' ? open('wish') : [])
    expect(await refused(o, name, typed, by === 'buyer' ? BUYER : by === 'owner' ? OWNER : MEERA)).toEqual({ ok: false, code: 'missing', with: { fields } })
    expect(w.rzp.seen).toEqual([])
  })
  it('the bill, the HUID and the parcel, before a piece leaves the house. Razorpay is asked only when everything is there', async () => {
    const o = await bought({ needsPan: true, panProof: 'pan' })
    w.clock.pass(DAY); w.rzp.seen.length = 0
    expect(await refused(o, 'send')).toEqual({ ok: false, code: 'missing', with: { fields: 'billNumber, billDate, huid, panOnBill, how, courier, tracking, declared, seal, film' } })
    const all = { ...PARCEL, panOnBill: 'on' }
    // One paisa of the value is not declared, the bill is of tomorrow, a HUID that is none.
    for (const [box, value] of [['declared', '2,46,099'], ['declared', '246100.01'], ['declared', '24610000'], ['billDate', '2026-12-28'], ['huid', 'AB12C'], ['huid', 'AB12CD, EF34G']]) expect([box, value, await refused(o, 'send', { ...all, [box]: value })]).toEqual([box, value, { ok: false, code: 'missing', with: { fields: box } }])
    expect(w.rzp.seen).toEqual([])
    expect(await press(o, 'send', { ...all, huid: 'ab12cd ef34gh', declared: ' Rs 246100.00 ' })).toMatchObject({ code: 'ok send', row: { huid: 'AB12CD, EF34GH' } })
  })
  it('a piece without hallmark needs no HUID, and one whose HUID is known keeps it', async () => {
    const without = await bought(), known = await bought({ huid: 'ZZ99ZZ' })
    await moveOrder(payload, { id: without.id, state: 'paid' }, { huid: null, pieceCopy: { ...without.pieceCopy!, hallmark: 'exempt' } })
    w.clock.pass(DAY)
    const { huid: _, ...parcel } = PARCEL
    expect([(await press(without, 'send', parcel)).code, (await press(known, 'send', parcel)).row.huid]).toEqual(['ok send', 'ZZ99ZZ'])
    const none = await bought()
    await moveOrder(payload, { id: none.id, state: 'paid' }, { huid: null })
    w.clock.pass(DAY)
    expect((await refused(none, 'send', parcel))?.with).toEqual({ fields: 'huid' })
  })
})

describe('a piece leaves the house', () => {
  it('a ready one by courier: packed, sent, and every paper of it written down', async () => {
    const o = await bought({ wishes: 'A little larger, please.' }), out = async () => press(o, 'send', PARCEL)
    // Not on the day of payment, and not before the buyer has an answer.
    expect(await refused(o, 'send', PARCEL)).toMatchObject({ code: 'answer-first' })
    await press(o, 'done', { alarm: `${(await w.events(o.id)).find((e) => e.what === 'wish')!.id}` })
    expect(await refused(o, 'send', PARCEL)).toMatchObject({ code: 'too-early' })
    expect(await press(o, 'pack')).toMatchObject({ code: 'ok pack', row: { state: 'paid', packingAt: w.at(0), moneyLookedAt: w.at(0) }, lines: ['step pack'] })
    w.clock.pass(DAY)
    expect(await out()).toMatchObject({
      code: 'ok send', row: { state: 'sent', sentAt: w.at(0), packingAt: null, billNumber: 'K 17', billDate: noonOf('2026-12-27'), huid: 'AB12CD', courier: 'Test Courier', tracking: 'T 100', holdsPiece: o.holdsPiece },
      lines: ['mail sent', 'step send'], line: { ids: { how: 'whatsapp', declared: 246100, seal: 'S 9' } },
    })
  })
  it('one that is made to order: work begins a day after payment, and what was agreed stands in the order', async () => {
    const o = await bought({ ...MADE, needsPan: true, panSealed: 'v1.sealed' }, TO_ORDER), typed = { agreed: ' Size 12.\r\nRose gold. ', how: 'phone' }
    await press(o, 'pan-ok', { proof: 'pan' })
    w.clock.pass(DAY - 1000)
    expect(await refused(o, 'begin', typed)).toMatchObject({ code: 'too-early' })
    w.clock.pass(1000)
    expect(await refused(o, 'begin')).toEqual({ ok: false, code: 'missing', with: { fields: 'agreed, how' } })
    expect(await press(o, 'begin', typed)).toMatchObject({ code: 'ok begin', row: { state: 'making', agreed: 'Size 12.\nRose gold.', workBegunAt: w.at(0), workToldAt: null }, lines: ['mail work-begun', 'step begin'], line: { ids: { how: 'phone' } } })
    expect((await press(o, 'pack')).code).toBe('ok pack')
    expect((await press(o, 'send', { ...PARCEL, panOnBill: 'on' })).row).toMatchObject({ state: 'sent', huid: 'AB12CD' })
  })
  it('one that is collected: put aside, and handed over to whoever may have it', async () => {
    const waits = async (x: Partial<Order> = {}) => { const o = await bought({ delivery: 'collect', collectAt: w.boutiques[0].id, ...x }); expect(await press(o, 'ready', { ...BILL, billDate: '2026-12-26' })).toMatchObject({ code: 'ok ready', row: { state: 'sent', sentAt: w.at(0), huid: 'AB12CD', courier: null }, lines: ['mail ready', 'step ready'] }); return o }
    const taken = { tookIt: 'buyer', card: 'Passport', signed: 'on', shown: 'on' }, a = await waits()
    expect(await refused(a, 'deliver')).toEqual({ ok: false, code: 'missing', with: { fields: 'tookIt, card, signed, shown' } })
    // On the day of payment he shows it on his own telephone.
    expect(await refused(a, 'deliver', { ...taken, shown: '' })).toMatchObject({ with: { fields: 'shown' } })
    expect(await refused(a, 'deliver', { ...taken, card: 'Passport Z1234567' })).toMatchObject({ with: { fields: 'card' } })
    expect(await press(a, 'deliver', taken)).toMatchObject({ code: 'ok deliver', row: { state: 'delivered', deliveredAt: w.at(0), proofAt: w.at(0), otherCollects: null }, lines: ['mail delivered', 'step deliver'], line: { ids: { tookIt: 'buyer', card: 'Passport' } } })
    const b = await waits({ otherCollects: 'Test Aunt' }), c = await waits()
    w.clock.pass(DAY)
    const { shown: _, ...later } = taken
    expect(await refused(c, 'deliver', { ...later, tookIt: 'named' })).toMatchObject({ with: { fields: 'tookIt' } })
    expect(await refused(c, 'deliver', { ...later, tookIt: 'other' })).toMatchObject({ with: { fields: 'name, called' } })
    expect((await press(b, 'deliver', { ...later, tookIt: 'named' })).row).toMatchObject({ state: 'delivered', otherCollects: 'Test Aunt' })
    const { row, line } = await press(c, 'deliver', { ...later, tookIt: 'other', name: 'Test Cousin', called: 'on' })
    // The name stands in the order, and no line of the trail has one.
    expect([row.otherCollects, JSON.stringify(line)]).toEqual(['Test Cousin', expect.not.stringContaining('Cousin')])
  })
  it('the buyer keeps it after all: the order says what it said before, and a later wish counts from its own day', async () => {
    const o = await order({ state: 'delivered', deliveredAt: NOON })
    await press(o, 'return-wanted', { why: 'mind' }, BUYER)
    expect(await refused(o, 'keeps', {})).toMatchObject({ code: 'missing', with: { fields: 'how' } })
    expect(await press(o, 'keeps', { how: 'phone' })).toMatchObject({ row: { state: 'delivered', returnAskedAt: null, returnWhy: null, returnWish: null }, lines: ['mail keeps', 'step keeps'], line: { ids: { how: 'phone' } } })
    expect(await w.trail(o.id, 'alarm')).toEqual(['alarm return, ended'])
    // Pressed twice, it is done once. Later there is no such wish any more.
    expect(await press(o, 'keeps', { how: 'phone' })).toMatchObject({ code: 'ok keeps', lines: [] })
    w.clock.pass(2 * DAY)
    expect((await refused(o, 'keeps', { how: 'phone' }))?.code).toBe('not-now')
    expect((await press(o, 'return-wanted', { why: 'mind' }, BUYER)).row.returnAskedAt).toBe(w.at(0))
  })
  it('after a repair it goes out once more, and what the buyer was promised on the first day stays', async () => {
    const o = await bought()
    w.clock.pass(DAY)
    await press(o, 'send', PARCEL)
    w.clock.pass(2 * DAY)
    const first = (await press(o, 'arrived', {}, BUYER)).row.deliveredAt
    await press(o, 'repair-in')
    expect(await press(o, 'send', { ...PARCEL, tracking: 'T 200' })).toMatchObject({ code: 'ok send', row: { state: 'sent', repairSince: null, tracking: 'T 200', deliveredAt: first } })
  })
})

describe('no piece without its money (test 22)', () => {
  const MIND = async () => bought()
  const ready = async (x: Partial<Order> = {}, piece?: Partial<Piece>) => { const o = await bought(x, piece); w.clock.pass(DAY); return o }
  /** Each of these orders is made a day after the one before, and a bill is never older than its order. */
  const today = (typed: Typed) => ({ ...typed, billDate: indiaDate(w.clock.now) })
  const waits = async () => { const o = await ready({ delivery: 'collect', collectAt: w.boutiques[0].id }); expect((await press(o, 'ready', today(BILL))).code).toBe('ok ready'); return o }
  const cancelled = async () => { const o = await MIND(); await press(o, 'cancel', {}, BUYER); return o }
  const STEPS_HERE: [step: string, make: () => Promise<Order>, typed: Typed][] = [
    ['begin', () => ready(MADE, TO_ORDER), { agreed: 'Size 12', how: 'phone' }], ['pack', () => ready(), {}], ['send', () => ready(), PARCEL], ['ready', () => ready({ delivery: 'collect', collectAt: w.boutiques[0].id }), BILL],
    ['deliver', waits, { tookIt: 'buyer', card: 'Passport', signed: 'on', shown: 'on' }], ['stands-again', cancelled, { how: 'phone' }],
  ]
  it.each(STEPS_HERE)('%s: refused when it has gone back, also when nobody has told us, when a part of it has, and when Razorpay is silent for a day', async (name, make, typed) => {
    const [whole, part, silent] = [await make(), await make(), await make()], now = today(typed)
    w.rzp.refund(whole.paymentId!, FULL, 'processed'); w.rzp.refund(part.paymentId!, 100000, 'pending')
    expect([(await refused(whole, name, now))?.code, (await refused(part, name, now))?.code]).toEqual(['money-gone', 'money-gone'])
    // Silence is no yes. For a day the last good look counts.
    w.rzp.mood = 'silent'
    await moveOrder(payload, { id: silent.id, state: (await w.row(silent.id)).state }, { moneyLookedAt: w.at(-DAY) })
    expect((await refused(silent, name, now))?.code).toBe('no-answer')
    await moveOrder(payload, { id: silent.id, state: (await w.row(silent.id)).state }, { moneyLookedAt: w.at(-DAY + 1000) })
    expect((await press(silent, name, now)).code).toBe(`ok ${name}`)
  }, LONG)
  it('and nothing else would hold it back: with a look that always says yes the parcel leaves, so the tests above would notice one', async () => {
    const o = await ready()
    w.rzp.refund(o.paymentId!, FULL, 'processed'); blind.on = true
    try { expect((await press(o, 'send', today(PARCEL))).code).toBe('ok send') } finally { blind.on = false }
  }, LONG)
  it('that a courier has delivered is written down whatever has become of the money', async () => {
    const o = await ready()
    await press(o, 'send', PARCEL)
    w.rzp.refund(o.paymentId!, FULL, 'processed')
    w.rzp.mood = 'silent'
    expect((await press(o, 'deliver', { day: '2026-12-27', proof: 'on' })).row.state).toBe('delivered')
  })
  it('an order that was cancelled stands again: everything about the money is gone from it', async () => {
    const a = await cancelled(), b = await ready(MADE, TO_ORDER)
    await press(b, 'begin', { agreed: 'Size 12', how: 'phone' }); await press(b, 'end-paid', { reason: 'By mistake.', how: 'phone' })
    await press(a, 'here')
    const none = { refundDue: null, refundBy: null, pieceHereAt: null, closedAt: null }
    expect(await press(a, 'stands-again', { how: 'whatsapp' })).toMatchObject({ row: { state: 'paid', ...none }, lines: ['mail stands-again', 'step stands-again'], line: { ids: { how: 'whatsapp' } } })
    expect((await press(b, 'stands-again', { how: 'phone' })).row).toMatchObject({ state: 'making', agreed: 'Size 12', ...none })
  })
  it('and what the buyer wrote about a ready piece is asked for again, unless somebody has answered it', async () => {
    const [asked, answered] = [await bought({ wishes: 'A little larger.' }), await bought({ wishes: 'A little larger.' })], wish = (await w.events(answered.id)).find((e) => e.what === 'wish')!
    await press(answered, 'done', { alarm: `${wish.id}` })
    for (const o of [asked, answered]) await press(o, 'cancel', {}, BUYER)
    expect((await press(asked, 'stands-again', { how: 'phone' })).lines).toEqual(['alarm wish', 'mail stands-again', 'step stands-again'])
    expect((await press(answered, 'stands-again', { how: 'phone' })).lines).toEqual(['mail stands-again', 'step stands-again'])
    // Until then it does not leave the house.
    w.clock.pass(DAY)
    expect([(await refused(asked, 'send', PARCEL))?.code, (await press(answered, 'send', PARCEL)).code]).toEqual(['answer-first', 'ok send'])
  })
  it('a cancelled order whose money has begun to go back stays cancelled, and says when', async () => {
    const o = await MIND()
    w.rzp.refund(o.paymentId!, FULL, 'processed')
    // The buyer cancels before anybody has heard of the refund.
    const { row, lines } = await press(o, 'cancel', {}, BUYER)
    expect([row, lines]).toMatchObject([{ state: 'cancelled', refundDue: FULL }, ['mail cancelled', 'mail house-refund', 'step cancel']])
    // One that is known already is part of the same answer.
    const known = await MIND()
    w.rzp.refund(known.paymentId!, FULL, 'processed')
    await press(known, 'look')
    expect((await press(known, 'end-paid', { reason: 'A flaw.', how: 'phone' })).row).toMatchObject({ state: 'cancelled', refundDue: FULL, refundSeen: FULL, refunded: FULL, refundedAt: w.at(0) })
  })
  describe('paid back another way, which only the owner says', () => {
    const typed = { bankRef: ' utr 0042 ' }
    it('is written as gone back whole, and nobody refunds it a second time', async () => {
      const o = await cancelled()
      expect(await refused(o, 'refunded-otherwise', typed, MEERA)).toEqual({ ok: false, code: 'not-now' })
      expect(await press(o, 'refunded-otherwise', typed, OWNER)).toMatchObject({
        row: { refunded: FULL, refundSeen: FULL, refundedAt: w.at(0), refundStartedAt: w.at(0) }, lines: ['alarm paid-back', 'mail house-alarm', 'mail refunded', 'step refunded-otherwise'], line: { ids: { bankRef: 'UTR0042', amount: FULL } },
      })
      // Somebody refunds it at Razorpay after all.
      w.rzp.refund(o.paymentId!, FULL, 'processed')
      const { row, lines } = await press(o, 'look', {}, OWNER)
      expect([row, lines]).toMatchObject([{ refunded: FULL }, ['alarm paid-back-twice', 'mail house-alarm']])
    })
    it('is refused while a refund runs, while the bank questions the payment, and while Razorpay is silent', async () => {
      const [runs, asked, silent] = [await cancelled(), await cancelled(), await cancelled()]
      w.rzp.refund(runs.paymentId!, FULL, 'pending')
      await moveOrder(payload, { id: asked.id, state: 'cancelled' }, { dispute: 'open' })
      expect([(await refused(runs, 'refunded-otherwise', typed, OWNER))?.code, (await refused(asked, 'refunded-otherwise', typed, OWNER))?.code]).toEqual(['refund-runs', 'in-dispute'])
      w.rzp.mood = 'silent'
      expect((await refused(silent, 'refunded-otherwise', typed, OWNER))?.code).toBe('no-answer')
    })
    it('asks nobody when it was paid by transfer', async () => {
      const o = await order({ state: 'cancelled', byTransfer: true, number: 'TEST2627-9001', paymentId: 'bank:N1', paidAmount: FULL, refundDue: FULL, refundBy: TUESDAY, closedAt: NOON }, open('refund-late'))
      expect(await press(o, 'refunded-otherwise', typed, OWNER)).toMatchObject({ row: { refunded: FULL }, lines: ['mail refunded', 'step refunded-otherwise'], over: ['refund-late'] })
      expect(w.rzp.seen).toEqual([])
    })
  })
})

describe('the details are corrected', () => {
  const COLLECT = () => ({ delivery: 'collect' as const, collectAt: w.boutiques[0].id, ownAddress: '3, Hill Road, Pune', stateCode: '27' as const })
  it('another address, with a word to the buyer first', async () => {
    const o = await order({ state: 'paid', ...HOME }), typed = { ...boxesOf(o), addressLine: '14, Marine Drive', called: 'on' }
    expect(await refused(o, 'correct', { ...typed, called: '' })).toEqual({ ok: false, code: 'missing', with: { fields: 'called' } })
    expect(await refused(o, 'correct', { ...typed, how: '' })).toEqual({ ok: false, code: 'missing', with: { fields: 'how' } })
    const { row, lines, line } = await press(o, 'correct', typed)
    expect([row, lines]).toMatchObject([{ state: 'paid', addressLine: '14, Marine Drive', buyerName: 'Test Buyer', token: o.token }, ['mail details-changed', 'step correct']])
    // The line says which boxes, and never what stood in them.
    expect(line).toMatchObject({ ids: { how: 'phone' }, text: 'Changed: address.' })
  })
  it('somebody else receives it, another telephone, another name of the buyer: which of them need a call', async () => {
    const needs = async (x: Typed) => { const o = await order({ state: 'paid', ...HOME }), { code } = await press(o, 'correct', { ...boxesOf(o), ...x }); return code === 'ok correct' ? 'no' : 'yes' }
    expect([await needs({ phone: '+91 98000 00008' }), await needs({ who: 'other', recipientName: 'Test Aunt', recipientPhone: '98000 00007', ownAddress: '3, Hill Road, Pune' }), await needs({ pin: '682011' }), await needs({ delivery: 'collect', boutique: `${w.boutiques[0].id}`, ownAddress: '3, Hill Road, Pune' })]).toEqual(['yes', 'yes', 'yes', 'yes'])
    expect([await needs({ name: 'Test Buyar' }), await needs({ reach: 'After six' }), await needs({ wishes: 'Ring twice.' }), await needs({ landmark: 'Beside the park' })]).toEqual(['no', 'no', 'no', 'yes'])
  })
  it('another e-mail address: the order moves to a new secret address, the old one says "not found", and the receipt goes to the new one', async () => {
    const o = await order({ state: 'paid', ...HOME }), typed = { ...boxesOf(o), email: 'new@test.invalid', called: 'on' }, { code, row, events } = await press(o, 'correct', typed)
    // No mail server here: whoever pressed has to call the buyer.
    expect([code, row.buyerEmail, row.token !== o.token, await orderNow(payload, { token: o.token })]).toEqual(['ok old-address', 'new@test.invalid', true, null])
    expect(events.filter((e) => e.kind === 'mail').map((e) => [e.what, Boolean(e.doneAt), Boolean(e.dueAt)])).toEqual([['details-changed', true, false], ['paid', false, true]])
    // The same address in other letters is the same address.
    const same = await press(o, 'correct', { ...typed, email: 'New@test.invalid' })
    expect(same).toMatchObject({ code: 'ok correct', row: { token: row.token, buyerEmail: 'New@test.invalid' }, lines: ['mail details-changed', 'step correct'] })
  })
  it('what waits at one boutique goes back to work when it is to be collected at the other, or sent', async () => {
    const o = await order({ state: 'sent', ...COLLECT() }), other = await order({ state: 'sent', ...COLLECT() }), name = await order({ state: 'sent', ...COLLECT() })
    expect((await press(o, 'correct', { ...boxesOf(o), boutique: `${w.boutiques[1].id}`, called: 'on' })).row).toMatchObject({ state: 'paid', sentAt: null, collectAt: w.boutiques[1].id })
    expect((await press(other, 'correct', { ...boxesOf(other), delivery: 'courier', addressLine: HOME.addressLine, locality: HOME.locality, pin: HOME.pin, town: HOME.town, state: '32', called: 'on' })).row).toMatchObject({ state: 'paid', sentAt: null, delivery: 'courier', collectAt: null, ownAddress: null, town: 'Kochi' })
    expect((await press(name, 'correct', { ...boxesOf(name), name: 'Test Buyar' })).row).toMatchObject({ state: 'sent', sentAt: name.sentAt })
  })
  it('one that is being packed is not packed any more when it is collected instead', async () => {
    const o = await order({ state: 'paid', packingAt: NOON, ...HOME })
    expect((await press(o, 'correct', { ...boxesOf(o), delivery: 'collect', boutique: `${w.boutiques[1].id}`, ownAddress: '3, Hill Road, Pune', called: 'on' })).row).toMatchObject({ delivery: 'collect', packingAt: null, collectAt: w.boutiques[1].id, addressLine: null })
  })
  it('a repaired piece goes to another address than the first time', async () => {
    const o = await order({ state: 'delivered', repairSince: NOON, ...HOME })
    expect((await press(o, 'correct', { ...boxesOf(o), pin: '682011', called: 'on' })).row).toMatchObject({ state: 'delivered', repairSince: NOON, pin: '682011' })
  })
  it('what is wrong is named, what is the same is not written, and a PIN code that fits no State does not stop anybody', async () => {
    const o = await order({ state: 'paid', ...HOME }), typed = { ...boxesOf(o), called: 'on' }
    expect(await refused(o, 'correct', { ...typed, name: '', pin: '12', phone: '123' })).toEqual({ ok: false, code: 'missing', with: { fields: 'name, phone, pin' } })
    expect(await refused(o, 'correct', typed)).toEqual({ ok: false, code: 'missing' })
    expect((await press(o, 'correct', { ...typed, pin: '110001', email: 'buyer@gmial.com' })).row).toMatchObject({ pin: '110001', stateCode: '32', buyerEmail: 'buyer@gmial.com' })
  })
})

describe('before payment', () => {
  it('a buyer looks again, and a colleague asks Razorpay', async () => {
    const o = await w.linked(await w.piece())
    expect(await press(o, 'look', {}, BUYER)).toMatchObject({ code: 'ok look', row: { state: 'awaiting', attempt: null }, lines: [] })
    w.rzp.pay(o.linkId!, 'captured')
    w.clock.pass(5000)
    expect(await press(o, 'look', {}, BUYER)).toMatchObject({ code: 'ok look', row: { state: 'paid', settledBy: 'look' }, said: { order: { state: 'paid' } } })
    const other = await w.linked(await w.piece())
    w.rzp.mood = 'silent'
    expect([(await press(other, 'look')).code, (await press(o, 'look')).code]).toEqual(['no-answer', 'no-answer'])
    w.rzp.mood = 'well'
    expect(await press(o, 'look')).toMatchObject({ code: 'ok look', lines: [] })
    // A refund that nobody has told us about is seen as well.
    w.rzp.refund((await w.row(o.id)).paymentId!, 100000, 'processed')
    expect(await press(o, 'look')).toMatchObject({ code: 'ok look', row: { refunded: 100000 }, lines: ['alarm money-back', 'mail house-alarm', 'mail refunded', 'step refunded'] })
  })
  it('a link that could not be made is made when somebody presses "Try again"', async () => {
    const o = await order()
    w.rzp.mood = 'silent'
    expect(await press(o, 'link', {}, BUYER)).toMatchObject({ code: 'ok link', said: { order: { linkId: null } }, lines: [] })
    w.rzp.mood = 'well'
    expect(await press(o, 'link', {}, BUYER)).toMatchObject({ code: 'ok link', said: { order: { linkUrl: expect.stringContaining('https://') } }, lines: [] })
    expect(await refused(o, 'link', {}, BUYER)).toMatchObject({ code: 'not-now' })
  })
  describe('more time', () => {
    it('half an hour, ten times and not eleven, by the buyer or by the house. Two presses at once are one', async () => {
      const o = await w.linked(await w.piece()), until = Date.parse(o.payBy!)
      w.refreshed.length = 0
      expect(await press(o, 'more-time', {}, BUYER)).toMatchObject({ code: 'ok more-time', row: { moreTime: 1, payBy: new Date(until + 30 * MINUTE).toISOString(), holdUntil: new Date(until + 45 * MINUTE).toISOString() }, lines: ['step more-time'], line: { byWhom: 'Buyer' } })
      expect(w.refreshed).toEqual([o.pieceCopy!.slug])
      // Pressed twice it is given once, whether the second press comes at the same moment or right after the first.
      w.clock.pass(MINUTE)
      const said = await Promise.all([1, 2].map(() => step(w.deps, o.id, 'more-time', {}, BUYER)))
      expect([said.map((s) => s.code), (await press(o, 'more-time', {}, BUYER)).row.moreTime, await w.trail(o.id, 'step')]).toEqual([['more-time', 'more-time'], 2, ['step more-time', 'step more-time']])
      for (let n = 3; n <= 10; n++) { w.clock.pass(MINUTE); expect((await press(o, 'more-time')).row.moreTime).toBe(n) }
      w.clock.pass(MINUTE)
      expect((await refused(o, 'more-time', {}, BUYER))?.code).toBe('not-now')
      expect((await w.row(o.id)).payBy).toBe(new Date(until + 10 * 30 * MINUTE).toISOString())
    }, LONG)
    it('not when Razorpay does not say yes, not while a payment is under way, not for a transfer, and not when he has just paid', async () => {
      const [o, pays, paid] = [await w.linked(await w.piece()), await w.linked(await w.piece()), await w.linked(await w.piece())]
      w.rzp.mood = 'silent'
      expect(await press(o, 'more-time', {}, BUYER)).toMatchObject({ code: 'not-extended', row: { payBy: o.payBy, moreTime: 0 }, lines: [] })
      w.rzp.mood = 'change-in-progress'
      w.rzp.pay(pays.linkId!, 'silent-bank')
      expect(await press(pays, 'more-time', {}, BUYER)).toMatchObject({ code: 'under-way', row: { payBy: pays.payBy, attempt: 'pending' } })
      w.rzp.mood = 'well'
      w.rzp.pay(paid.linkId!, 'captured')
      expect(await press(paid, 'more-time', {}, BUYER)).toMatchObject({ code: 'changed-meanwhile', row: { state: 'paid' } })
      expect((await refused(await order({ byTransfer: true }), 'more-time'))?.code).toBe('not-now')
    })
  })
  describe('the order ends', () => {
    const over = async (o: Order) => ({ row: await w.row(o.id), holder: await w.holder({ id: o.pieceCopy!.id } as Piece), link: await linkSays(o.linkId!) })
    it('when the buyer ends it: the piece is free, his PAN is gone, and nobody can pay any more', async () => {
      const o = await w.linked(await w.piece(), PAN())
      expect(await press(o, 'cancel', {}, BUYER)).toMatchObject({ code: 'ok cancel', lines: ['step cancel'], line: { byWhom: 'Buyer' } })
      expect(await over(o)).toMatchObject({ row: { state: 'cancelled', holdsPiece: null, closedAt: w.at(0), panSealed: null, dobSealed: null, panTail: null, refundDue: null }, holder: [], link: 'cancelled' })
    })
    it('also a moment after his page has looked by itself', async () => {
      const o = await w.linked(await w.piece())
      await press(o, 'look', {}, BUYER)
      expect((await press(o, 'cancel', {}, BUYER)).code).toBe('ok cancel')
    })
    it('when he begins again after the time to pay: to the form, with everything he typed', async () => {
      const o = await w.linked(await w.piece())
      expect((await refused(o, 'again', {}, BUYER))?.code).toBe('not-now')
      w.clock.pass(31 * MINUTE)
      expect(await press(o, 'again', {}, BUYER)).toMatchObject({ code: 'ok again', said: { order: { token: o.token, buyerName: 'Test Buyer' } }, lines: ['step again'] })
      expect(await over(o)).toMatchObject({ row: { state: 'expired', holdsPiece: null }, holder: [], link: 'expired' })
    })
    it('when the house ends it: the buyer reads why, and a hold for a client has its piece again', async () => {
      const piece = await w.piece(), hold = await w.order(piece, { state: 'released', holdUntil: w.at(2 * DAY) }), o = await w.linked(piece, { cameFrom: hold.id })
      expect(await press(o, 'end', { reason: 'The piece has a scratch.' })).toMatchObject({ code: 'ok end', row: { state: 'cancelled', holdsPiece: null, refundDue: null }, lines: ['mail ended', 'step end'], line: { text: 'The piece has a scratch.', byWhom: 'Meera' }, events: expect.arrayContaining([expect.objectContaining({ kind: 'mail', what: 'ended', to: 'buyer', text: 'The piece has a scratch.', byWhom: 'Meera' })]) })
      expect(await w.row(hold.id)).toMatchObject({ state: 'held', holdsPiece: lockKey('test', piece.id), holdUntil: w.at(2 * DAY) })
    })
    it('not while a payment is under way, not when he has just paid, and not while nobody knows', async () => {
      const make = async () => w.linked(await w.piece()), [pays, paid, unknown] = [await make(), await make(), await make()], end = (o: Order) => press(o, 'end', { reason: 'x' })
      w.rzp.pay(pays.linkId!, 'silent-bank')
      expect([await end(pays), await press(pays, 'cancel', {}, BUYER)]).toMatchObject([{ code: 'under-way', row: { state: 'awaiting', attempt: 'pending' } }, { code: 'under-way', row: { state: 'awaiting', holdsPiece: pays.holdsPiece } }])
      w.rzp.pay(paid.linkId!, 'captured')
      expect(await press(paid, 'cancel', {}, BUYER)).toMatchObject({ code: 'changed-meanwhile', row: { state: 'paid', refundDue: null } })
      w.rzp.mood = 'silent'
      expect(await press(unknown, 'cancel', {}, BUYER)).toMatchObject({ code: 'no-answer', row: { state: 'awaiting', holdsPiece: unknown.holdsPiece }, lines: [] })
      expect(await end(await make())).toMatchObject({ code: 'under-way', row: { state: 'awaiting' }, lines: [] })
    })
    it('with a wrong amount: "End it and refund". The money goes back whole, the piece stays until somebody puts it back on sale', async () => {
      const piece = await w.piece(), hold = await w.order(piece, { state: 'released', holdUntil: w.at(DAY) }), o = await w.linked(piece, { ...PAN(), cameFrom: hold.id }), p = w.rzp.pay(o.linkId!, { amount: 24600000 })
      await press(o, 'look')
      expect((await refused(o, 'cancel', {}, BUYER))?.code).toBe('not-now')
      expect(await press(o, 'end', { reason: 'The amount was wrong.' })).toMatchObject({
        code: 'ok end', row: { state: 'cancelled', refundDue: p.amount, paidAmount: p.amount, refundBy: TUESDAY, closedAt: w.at(0), holdsPiece: o.holdsPiece, panSealed: null, number: null, nextAskAt: null }, lines: ['mail cancelled', 'mail house-refund', 'step end'], over: ['wrong-amount'],
      })
      // The hold from which he ordered is over as well. Without its day nobody would ever delete it.
      expect(await w.row(hold.id)).toMatchObject({ state: 'released', closedAt: w.at(0) })
      // Nobody deletes it as an order that was never paid, and the refund is seen like any other.
      w.rzp.refund(p.id, p.amount, 'processed')
      expect((await press(o, 'look')).row).toMatchObject({ refunded: p.amount, refundedAt: w.at(0) })
      expect((await press(o, 'back-on-sale')).row).toMatchObject({ state: 'cancelled', holdsPiece: null })
    })
  })
  describe('by bank transfer', () => {
    it('the link is closed for certain, the piece waits until the end of the next working day, and he gets the account', async () => {
      const o = await w.linked(await w.piece()), { code, row, lines } = await press(o, 'by-transfer')
      expect([code, row, lines, await linkSays(o.linkId!)]).toMatchObject(['ok by-transfer', { state: 'awaiting', byTransfer: true, payBy: MONDAY, holdUntil: MONDAY, holdsPiece: o.holdsPiece }, ['mail transfer', 'step by-transfer'], 'cancelled'])
      // No clock ends it, also when Razorpay tells us that its link was closed.
      w.clock.pass(10 * DAY)
      expect((await settle(w.deps, o.id, 'timer')).state).toBe('awaiting')
    })
    it('not while a payment is under way or nobody knows, and then everything is as before', async () => {
      const [pays, unknown] = [await w.linked(await w.piece()), await w.linked(await w.piece())]
      w.rzp.pay(pays.linkId!, 'silent-bank')
      expect([await press(pays, 'by-transfer'), await linkSays(pays.linkId!)]).toMatchObject([{ code: 'under-way', row: { byTransfer: null, payBy: pays.payBy, holdUntil: pays.holdUntil, attempt: 'pending' }, lines: [] }, 'created'])
      // The bank begins only while the link is being closed: he may have paid, so nobody asks him for a transfer.
      const late = await w.linked(await w.piece()), real = w.deps.fetcher, whileItCloses = (happens: () => unknown) => ({ ...w.deps, fetcher: (async (...x: Parameters<typeof fetch>) => { if (String(x[0]).endsWith('/cancel')) happens(); return real(...x) }) as typeof fetch }), meanwhile = whileItCloses(() => w.rzp.pay(late.linkId!, 'silent-bank'))
      expect(await press(late, 'by-transfer', {}, MEERA, meanwhile)).toMatchObject({ code: 'under-way', row: { byTransfer: false, payBy: late.payBy, holdUntil: late.holdUntil, nextAskAt: null, attempt: 'pending' }, lines: [] })
      // Razorpay falls silent only then: whether it is closed nobody knows, and the house hears of the silence after an hour, not sooner.
      const cut = await w.linked(await w.piece())
      expect(await press(cut, 'by-transfer', {}, MEERA, whileItCloses(() => { w.rzp.mood = 'silent' }))).toMatchObject({ code: 'under-way', row: { byTransfer: false, payBy: cut.payBy, attempt: 'unknown', nextAskAt: w.at(HOUR) }, lines: [] })
      expect(await press(unknown, 'by-transfer')).toMatchObject({ code: 'under-way', row: { byTransfer: null, payBy: unknown.payBy }, lines: [] })
    })
    describe('when it is cut off in the middle, nobody says that nothing was changed, and the timer finishes it', () => {
      const cutOff = async (how: 'answer' | 'read') => {
        const o = await w.linked(await w.piece()), broken = w.breaks(how)
        try { expect(await step(w.deps, o.id, 'by-transfer', {}, MEERA)).toEqual({ ok: false, code: 'changed-meanwhile' }) } finally { broken.mockRestore() }
        // Until it is done everything is as it was, the time as well.
        expect([await w.row(o.id), await w.trail(o.id)]).toMatchObject([{ state: 'awaiting', byTransfer: true, payBy: o.payBy, holdUntil: o.holdUntil }, []])
        return o
      }
      const timer = async (o: Order) => { w.clock.pass(3 * MINUTE); await tidy(w.deps); await w.quiet(); return [await w.row(o.id), (await w.trail(o.id)).sort(), await linkSays(o.linkId!)] }
      const DONE = [{ state: 'awaiting', byTransfer: true, payBy: MONDAY, holdUntil: MONDAY, nextAskAt: null }, ['mail transfer', 'step by-transfer'], 'cancelled']
      it('and his time begins when it is done, also days later', async () => {
        const o = await cutOff('answer')
        w.rzp.mood = 'silent'; w.clock.pass(3 * DAY); await tidy(w.deps); w.rzp.mood = 'well'
        expect(await timer(o)).toMatchObject([{ byTransfer: true, payBy: '2026-12-30T18:29:59.999Z', holdUntil: '2026-12-30T18:29:59.999Z' }, ['mail transfer', 'step by-transfer'], 'expired'])
      })
      it('once, also when it is started twice at once, and also when the link was closed already', async () => {
        for (const how of ['answer', 'read'] as const) {
          const o = await cutOff(how)
          w.clock.pass(3 * MINUTE); await Promise.all([tidy(w.deps), tidy(w.deps)])
          for (let i = 0; i < 2; i++) expect(await timer(o)).toMatchObject(DONE)
        }
      })
      it('not before Razorpay has said that nobody is paying', async () => {
        const o = await cutOff('answer'), p = w.rzp.pay(o.linkId!, 'silent-bank')
        w.rzp.mood = 'silent'; w.clock.pass(3 * MINUTE); await tidy(w.deps); w.rzp.mood = 'well'
        for (let i = 0; i < 2; i++) expect(await timer(o)).toMatchObject([{ state: 'awaiting', byTransfer: true }, [], 'cancelled'])
        w.rzp.pay(o.linkId!, 'failed', p.id)
        expect(await timer(o)).toMatchObject(DONE)
      })
      it('and if he has paid on the link meanwhile, that is what counts, and nobody waits for the comparison of the next day', async () => {
        await tidy(w.deps)
        const o = await cutOff('answer')
        w.rzp.pay(o.linkId!, 'captured')
        expect(await timer(o)).toMatchObject([{ state: 'paid', byTransfer: false }, ['mail house-order', 'mail paid', 'step pay'], 'paid'])
      })
      it('and whoever writes meanwhile that the money has arrived closes the link first, or hears that somebody is paying on it', async () => {
        const o = await cutOff('answer'), p = w.rzp.pay(o.linkId!, 'silent-bank'), arrived = { bankRef: 'UTR 0077', seen: 'on' }
        expect(await refused(o, 'paid-by-transfer', arrived)).toEqual({ ok: false, code: 'under-way' })
        w.rzp.pay(o.linkId!, 'failed', p.id)
        expect([(await press(o, 'paid-by-transfer', arrived)).row.state, await linkSays(o.linkId!)]).toEqual(['paid', 'cancelled'])
      })
      it('but one that was finished long ago does not send him the account again, when an earlier payment moves and comes to nothing', async () => {
        const o = await w.linked(await w.piece()), p = w.rzp.pay(o.linkId!, 'failed')
        expect((await press(o, 'by-transfer')).code).toBe('ok by-transfer')
        w.rzp.pay(o.linkId!, 'authorized', p.id)
        for (let i = 0; i < 2; i++) expect(await timer(o)).toMatchObject(DONE)
        w.rzp.pay(o.linkId!, 'failed', p.id)
        expect(await timer(o)).toMatchObject(DONE)
      })
    })
    it('the money has arrived: paid, with a number and the reference of the bank', async () => {
      const o = await order({ byTransfer: true, wishes: 'A little larger.' })
      expect(await press(o, 'paid-by-transfer', { bankRef: ' utr  0042-b ', seen: 'on' })).toMatchObject({
        code: 'ok paid-by-transfer', row: { state: 'paid', number: 'TEST2627-0001', paymentId: 'bank:UTR0042B', paidAmount: FULL, paidAt: w.at(0), knownAt: w.at(0), settledBy: 'staff', holdsPiece: o.holdsPiece, payBy: null },
        lines: ['alarm wish', 'mail house-order', 'mail paid', 'step paid-by-transfer'], line: { byWhom: 'Meera', ids: { bankRef: 'UTR0042B', amount: FULL } },
      })
      // One transfer pays one order, however its reference is written.
      const second = await order({ byTransfer: true })
      for (const bankRef of ['UTR0042B', 'utr-0042 b']) expect(await refused(second, 'paid-by-transfer', { bankRef, seen: 'on' })).toEqual({ ok: false, code: 'missing', with: { fields: 'bankRef' } })
      expect(w.rzp.seen).toEqual([])
    })
    it('ends when somebody ends it, the house or the buyer, whether it ever had a link or not', async () => {
      const waits = async () => { const o = await w.linked(await w.piece(), PAN()); expect((await press(o, 'by-transfer')).code).toBe('ok by-transfer'); return o }
      const never = () => order({ byTransfer: true, payBy: MONDAY, holdUntil: MONDAY, ...PAN() })
      const ended = { state: 'cancelled', holdsPiece: null, closedAt: w.at(0), panSealed: null }
      for (const o of [await waits(), await never()]) expect(await press(o, 'end', { reason: 'Nothing has come.' })).toMatchObject({ code: 'ok end', row: ended, lines: ['mail ended', 'step end'], line: { byWhom: 'Meera', text: 'Nothing has come.' } })
      for (const o of [await waits(), await never()]) expect(await press(o, 'cancel', {}, BUYER)).toMatchObject({ code: 'ok cancel', row: ended, lines: ['step cancel'], line: { byWhom: 'Buyer' } })
    })
    it('is not offered while no account is entered', async () => {
      await payload.updateGlobal({ slug: 'selling', data: { bankDetails: null } as never, context: { internal: true } })
      try { expect((await refused(await w.linked(await w.piece()), 'by-transfer'))?.code).toBe('not-now') } finally { await payload.updateGlobal({ slug: 'selling', data: { bankDetails: 'Test Bank, account 1' } as never, context: { internal: true } }) }
    })
  })
})

describe('nothing is changed', () => {
  it('by a step from a state in which it has no place. It says why, and asks nobody', async () => {
    for (const state of ['awaiting', 'expired', 'cancelled', 'paid', 'making', 'sent', 'delivered', 'returned', 'held', 'sold', 'released'] as const) {
      const o = await order({ state, ...(state === 'making' ? MADE : {}) }), was = await w.row(o.id), site = await siteNow(payload, w.deps.now())
      for (const { step: name, who } of STEPS) {
        const by = who.includes('buyer') ? BUYER : OWNER, may = can((await orderNow(payload, { id: o.id }))!, name, by, site)
        if (may !== true) expect([state, name, await step(w.deps, o.id, name, {}, by)]).toEqual([state, name, { ok: false, code: may }])
      }
      expect([await w.row(o.id), await w.trail(o.id)]).toEqual([was, []])
    }
    expect(w.rzp.seen).toEqual([])
  }, LONG)
  it('by somebody who may not, by a step that nobody knows, and on an order that is not there', async () => {
    const o = await order({ state: 'paid' })
    for (const [name, by] of [['take', HELP], ['note', HELP], ['take', BUYER], ['cancel', MEERA], ['pay', MEERA], ['pay', BUYER], ['place', BUYER], ['sold', MEERA], ['toString', MEERA], ['', BUYER], ['constructor', BUYER]] as const) expect([name, await refused(o, name, { boutique: `${w.boutiques[0].id}`, text: 'x' }, by)]).toEqual([name, { ok: false, code: 'not-now' }])
    expect(await step(w.deps, 999999, 'note', { text: 'x' }, MEERA)).toEqual({ ok: false, code: 'not-now' })
  })
  it('by the slower one of two who press at once: one line, one mail', async () => {
    for (const [was, name, typed, by] of [[{ state: 'paid' }, 'take', { boutique: `${w.boutiques[0].id}` }, MEERA], [{ state: 'paid' }, 'cancel', {}, BUYER], [{ state: 'paid', packingAt: NOON }, 'cancel-wish', {}, BUYER], [{ state: 'delivered' }, 'return-wanted', { why: 'mind' }, BUYER], [{ state: 'delivered' }, 'take-back', { why: 'mind', here: 'on' }, MEERA], [{ byTransfer: true }, 'paid-by-transfer', { bankRef: 'UTR 0042 B', seen: 'on' }, MEERA], [{}, 'cancel', {}, BUYER], [{}, 'end', { reason: 'It is damaged.' }, MEERA]] as const) {
      const o = await order(was as Partial<Order>), said = await Promise.all([1, 2, 3].map(() => step(w.deps, o.id, name, typed as Typed, by)))
      await w.quiet()
      const lines = await w.trail(o.id)
      // One person has pressed three times, and each press gets the answer of the one that has done it.
      expect([name, said.map((s) => s.code), lines.length === new Set(lines).size, lines.filter((l) => l === `step ${name}`).length]).toEqual([name, [name, name, name], true, 1])
    }
    // This one asks Razorpay in between. Whoever comes before it is done hears that something has changed, and whoever comes a moment later that it is done.
    const o = await order(), said = await Promise.all([1, 2, 3].map(() => step(w.deps, o.id, 'by-transfer', {}, MEERA)))
    await w.quiet()
    expect([said.some((s) => s.ok), said.filter((s) => !['by-transfer', 'changed-meanwhile'].includes(s.code)), (await w.trail(o.id)).sort(), (await w.row(o.id)).byTransfer]).toEqual([true, [], ['mail transfer', 'step by-transfer'], true])
  })
  it('by a second person who presses the same a moment later: he hears that it has changed, or that it cannot be done', async () => {
    const o = await bought(), [a, b] = await Promise.all([step(w.deps, o.id, 'pack', {}, MEERA), step(w.deps, o.id, 'pack', {}, OWNER)])
    await w.quiet()
    expect([a.ok, b.ok].filter(Boolean).length).toBe(1)
    expect([a, b].find((s) => !s.ok)!.code).toMatch(/^(changed-meanwhile|not-now)$/)
    expect((await refused(o, 'pack', {}, a.ok ? OWNER : MEERA))?.code).toBe('not-now')
    // The same person an hour later is not told that he has just done it.
    w.clock.pass(HOUR)
    expect((await refused(o, 'pack', {}, a.ok ? MEERA : OWNER))?.code).toBe('not-now')
  })
  it('by a buyer who cancels in the moment in which somebody begins to pack, or the other way round: one of the two', async () => {
    for (let i = 0; i < 10; i++) {
      const o = await bought(), [cancel, pack] = await Promise.all([step(w.deps, o.id, 'cancel', {}, BUYER), step(w.deps, o.id, 'pack', {}, MEERA)])
      await w.quiet()
      const row = await w.row(o.id)
      expect([cancel.ok, pack.ok].filter(Boolean).length).toBe(1)
      expect(row).toMatchObject(cancel.ok ? { state: 'cancelled', packingAt: null } : { state: 'paid', refundDue: null, packingAt: w.at(0) })
    }
  }, LONG)
  it('when the database fails: it says so, and nothing of the buyer is in the log (test 25)', async () => {
    const o = await order({ state: 'paid', ...HOME, needsPan: true, panWanted: true }), log: unknown[] = [], spy = vi.spyOn(payload.logger, 'error').mockImplementation(((...x: unknown[]) => { log.push(x) }) as never), before = await w.row(o.id)
    const read = vi.spyOn(payload, 'create').mockImplementation((async () => { throw Object.assign(new Error('Failed query: insert … params: Anitha Menon, ABCPX9876K, new@test.invalid'), { cause: { code: '53300' } }) }) as never)
    try {
      for (const [name, typed, by] of [['correct', { ...boxesOf(o), name: 'Anitha Menon', email: 'new@test.invalid', called: 'on' }, MEERA], ['pan', { pan: 'ABCPX9876K', bornDay: '1', bornMonth: '2', bornYear: '1980' }, BUYER], ['note', { text: 'Anitha Menon called' }, MEERA]] as const)
        expect([name, await step(w.deps, o.id, name, typed, by)]).toEqual([name, { ok: false, code: 'fault' }])
    } finally { read.mockRestore(); spy.mockRestore() }
    expect([await w.row(o.id), await w.trail(o.id), log.length]).toEqual([before, [], 3])
    expect(JSON.stringify(log, (_, v) => (v instanceof Error ? { ...v, message: v.message, stack: v.stack } : v))).not.toMatch(/anitha|menon|9876|new@|1980|marine/i)
  })
  it('when it is written and only the answer of the database is lost: it says that it is done, because it is', async () => {
    const o = await order({ state: 'paid' }), lost = w.breaks('answer')
    try { expect(await press(o, 'take', { boutique: `${w.boutiques[0].id}` })).toMatchObject({ code: 'ok take', row: { handler: { id: MEERA.id } }, lines: ['mail hello', 'step take'] }) } finally { lost.mockRestore() }
  })
  it('and when nobody can say whether it is written, nobody says that nothing was changed: he is asked to look again', async () => {
    // The first is written by the step itself, the second by the part that has asked Razorpay.
    for (const [was, name, typed, by] of [[{ state: 'paid' }, 'take', { boutique: `${w.boutiques[0].id}` }, MEERA], [{}, 'cancel', {}, BUYER]] as const) {
      const o = await order(was as Partial<Order>), lost = w.breaks('gone')
      try { expect(await step(w.deps, o.id, name, typed as Typed, by)).toEqual({ ok: false, code: 'changed-meanwhile' }) } finally { lost.mockRestore() }
      await w.quiet()
      expect(await w.trail(o.id)).toContain(`step ${name}`)
    }
  })
  it('and when nothing can be read at all, the same: he may have pressed a moment before', async () => {
    const o = await order({ state: 'paid' }), log = vi.spyOn(payload.logger, 'error').mockImplementation((() => {}) as never), find = vi.spyOn(payload, 'find').mockRejectedValue(new Error('made up'))
    try { expect(await step(w.deps, o.id, 'pack', {}, MEERA)).toEqual({ ok: false, code: 'changed-meanwhile' }) } finally { find.mockRestore(); log.mockRestore() }
  })
  it('what a colleague has done in the same moment, or he himself an hour ago, is not taken for what has failed', async () => {
    const o = await order({ state: 'paid' }), log = vi.spyOn(payload.logger, 'error').mockImplementation((() => {}) as never)
    const fails = async () => { const create = vi.spyOn(payload, 'create').mockRejectedValue(new Error('made up')); try { return await step(w.deps, o.id, 'note', { text: 'He comes on Tuesday.' }, MEERA) } finally { create.mockRestore() } }
    try {
      await press(o, 'note', { text: 'She has called.' }, OWNER)
      expect(await fails()).toEqual({ ok: false, code: 'changed-meanwhile' })
      w.clock.pass(HOUR); await press(o, 'note', { text: 'She has called again.' }, MEERA); w.clock.pass(HOUR)
      expect(await fails()).toEqual({ ok: false, code: 'fault' })
    } finally { log.mockRestore() }
  })
  it('when it is written and the next look at the order fails: it is done as well', async () => {
    const o = await w.linked(await w.piece()), broken = w.breaks('read')
    try { expect(await step(w.deps, o.id, 'cancel', {}, BUYER)).toMatchObject({ ok: true, code: 'cancel', order: { state: 'cancelled' } }) } finally { broken.mockRestore() }
  })
  it('when somebody has paid, and what comes after that fails: nobody says that nothing was changed', async () => {
    const o = await w.linked(await w.piece()), broken = (w.rzp.pay(o.linkId!, 'captured'), w.breaks('read'))
    try { expect(await step(w.deps, o.id, 'end', { reason: 'It is damaged.' }, MEERA)).toEqual({ ok: false, code: 'changed-meanwhile' }) } finally { broken.mockRestore() }
    expect((await w.row(o.id)).state).toBe('paid')
  })
  it('but when only what follows fails, the step stands and says so', async () => {
    const o = await order({ state: 'cancelled', number: 'TEST2627-9002', paymentId: 'pay_x', paidAmount: FULL, refundDue: FULL, refundBy: TUESDAY, closedAt: NOON, pieceHereAt: NOON }), spy = vi.spyOn(payload.logger, 'error').mockImplementation((() => {}) as never)
    try { expect((await press(o, 'back-on-sale', {}, MEERA, { ...w.deps, refresh: () => { throw new Error('made up') } })).code).toBe('ok back-on-sale') } finally { spy.mockRestore() }
  })
  it('no line of the trail repeats what somebody has typed about a person', async () => {
    const o = await order({ state: 'paid', ...HOME, needsPan: true, panWanted: true }), all: OrderEvent[] = []
    await press(o, 'correct', { ...boxesOf(o), name: 'Anitha Menon', phone: '+91 98470 11111', pin: '682011', called: 'on' })
    await press(o, 'pan', { pan: 'ABCPX9876K', bornDay: '1', bornMonth: '2', bornYear: '1980' }, BUYER)
    all.push(...(await w.events(o.id)))
    expect(all.length).toBeGreaterThan(2)
    expect(JSON.stringify(all)).not.toMatch(/anitha|98470|682011|9876|1980/i)
  })
  it('one press never writes half of it: when its mail cannot be written, neither is the step', async () => {
    const o = await order({ state: 'paid' }), real = payload.create.bind(payload), spy = vi.spyOn(payload.logger, 'error').mockImplementation((() => {}) as never), before = await w.row(o.id)
    const create = vi.spyOn(payload, 'create').mockImplementation((async (x: { collection: string; data: { kind?: string } }) => (x.data.kind === 'mail' ? real({ ...x, data: { ...x.data, text: 'not for a table\u0000' } } as never) : real(x as never))) as never)
    try { expect(await step(w.deps, o.id, 'cancel', {}, BUYER)).toEqual({ ok: false, code: 'fault' }) } finally { create.mockRestore(); spy.mockRestore() }
    expect([await w.row(o.id), await w.trail(o.id)]).toEqual([before, []])
  })
})
