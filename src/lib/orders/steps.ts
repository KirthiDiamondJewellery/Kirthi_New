import type { Where } from 'payload'
import { fault } from '../fault'
import { indiaDate, noonOf } from '../india'
import { siteNow } from '../selling'
import { andList, oneLine } from '../text'
import type { Actor, AlarmCode, Deps, Ids, MailKind, NewEvent, Order, OrderEvent, OrderNow, Said, SaidCode, Site, StepRule } from './contract'
import { addWorkingDays, endOfNextWorkingDay } from './days'
import { alarmLines, mailLine, mailsOut, sendToOld } from './events'
import { bare, checkForm, checkPan, empty, lines as severalLines, sureOf } from './form'
import { ensureLink, moreTime } from './link'
import { atRazorpay, lookAtMoney } from './money'
import { sealedPan } from './place'
import { waysOf } from './quote'
import { can, clashOf, DETAILS, DONE_BY_HAND, goesTo, LIMITS, moveOrder, newToken, openAlarms, orderNow, returnUntil, seenOf, STEPS, together, Unsure } from './rules'
import { letWaiting, markPaid, moneyIsHere, NO_PAN, nobodyPays, pieceOf, readRefunds, settling } from './settle'

/**
 * Every step of an order (7.2): what it asks for, what it writes, and who hears of it. `can` has said before that it is
 * possible, and the frame at the end writes the row, its line in the trail, the mails and the alarms in one piece.
 */
const SECOND = 1000, MINUTE = 60 * SECOND, DAY = 24 * 60 * MINUTE
type Typed = Record<string, string>
type X = { deps: Deps; now: OrderNow; o: Order; name: string; rule: StepRule; typed: Typed; by: Actor; site: Site; at: Date; iso: string; today: string }
/** What a step writes. Mails are made from their own line, so `text` and `ids` stand on them too. `note` stays in the trail. */
type Change = {
  data?: Partial<Order>; text?: string | null; note?: string | null; ids?: Ids; kind?: 'note' | 'shown'
  buyer?: MailKind; house?: MailKind; mails?: NewEvent[]
  over?: AlarmCode[]; done?: number; rings?: AlarmCode
  /** For a step that changes nothing on the row: without it, two presses at once would both be written. */
  key?: string
  /** From now on somebody can buy the piece again. */
  free?: boolean
  /** Has to be done before the answer, and can change it. (Not `then`: whoever awaits an object with that name waits for ever.) */
  answers?: () => Promise<SaidCode | null>
}
/** A list names the boxes that are empty or wrong. */
type Made = Change | Said | string[]

export const plain = (v: unknown) => (v && typeof v === 'object' && 'id' in v ? v.id : (v ?? null))
export const no = (code: SaidCode, boxes: string[] = []): Said => ({ ok: false, code, ...(boxes.length ? { with: { fields: boxes.join(', ') } } : {}) })
const yes = ({ name }: Pick<X, 'name'>, order: Order): Said => ({ ok: true, order, code: name as SaidCode })
export const sign = (by: Actor) => (by.kind === 'staff' ? { by: by.id, byWhom: by.name } : { byWhom: by.kind === 'buyer' ? 'Buyer' : 'Site' })
const lineOf = ({ name, by, iso }: X, more: Partial<NewEvent> = {}): NewEvent => ({ kind: 'step', what: name, at: iso, ...sign(by), ...more })

// ---- What somebody has typed ----
const HOW = ['phone', 'whatsapp', 'email'] as const, WISH = ['repair', 'replace', 'money'] as const, WHY = ['fault', 'different', 'late'] as const
export const one = <V extends string>(typed: string | undefined, of: readonly V[]) => of.find((v) => v === typed)
const ticked = ({ typed }: X, box: string) => typed[box] === 'on'
const upTo = (max: number, s: string) => (empty(s) || [...s].length > max ? null : s)
export const word = (typed?: string | null, max = 200) => upTo(max, oneLine(typed)), words = (typed?: string, max = 4000) => upTo(max, severalLines(typed))
/** The names of the boxes without a good answer, in the order of the page. */
export const wrong = (boxes: Record<string, unknown>) => Object.keys(boxes).filter((box) => !boxes[box])
const day = (iso?: string | null) => (iso ? indiaDate(new Date(iso)) : '')
/** A day as 2026-12-28 that exists and lies between these two. */
const dayOf = (typed: string | undefined, from: string, to: string) => (typed && /^\d{4}-\d{2}-\d{2}$/.test(typed) && new Date(`${typed}T00:00:00Z`).toJSON()?.startsWith(typed) && typed >= from && typed <= to ? typed : null)
/** The moment that stands for a day somebody has named: now if it is today, else its noon, and never before the piece was sent. */
const onDay = ({ o, iso, today }: X, named: string) => (named === today ? iso : new Date(Math.max(Date.parse(noonOf(named)), Date.parse(o.sentAt ?? '') || 0)).toISOString())
/** What a bank calls a transfer. People write it in groups, and one transfer must not pay two orders because somebody has typed a blank. */
const reference = (typed?: string) => { const ref = bare(typed).replace(/[./]/g, '').toUpperCase(); return /^(?=.*\d)[A-Z0-9]{6,40}$/.test(ref) ? ref : null }
/** In rupees, as people write them. */
const paise = (typed?: string) => { const n = (typed ?? '').replace(/^\s*(?:₹|Rs\.?)/i, '').replace(/[,\s]/g, ''); return /^\d{1,12}(\.\d{1,2})?$/.test(n) ? Math.round(Number(n) * 100) : null }

/** The bill, the HUID and the PAN: what has to be right before a piece leaves the house, by courier or over the counter. What the order knows need not be typed again. */
function papers(x: X): { bad: string[]; data: Partial<Order> } {
  const { o, typed, today } = x, marks = (typed.huid || o.huid || '').toUpperCase().split(/[\s,;]+/).filter(Boolean), huid = marks.length && marks.every((m) => /^[A-Z0-9]{6}$/.test(m)) ? marks.join(', ') : null
  const billNumber = word(typed.billNumber || o.billNumber, 60), billDate = dayOf(typed.billDate || day(o.billDate), day(o.placedAt ?? o.createdAt), today), without = ['exempt', 'no-gold'].includes(o.pieceCopy?.hallmark ?? '') && !marks.length
  return { bad: wrong({ billNumber, billDate, huid: huid || without, panOnBill: !o.needsPan || ticked(x, 'panOnBill') }), data: { billNumber, ...(billDate ? { billDate: noonOf(billDate) } : {}), huid } }
}

// ---- What several steps write ----
/** The order ends, and its money is owed to the buyer. The piece stays his until somebody has it in his hand and puts it back on sale. */
const owed = ({ o, at, iso, site }: X): Partial<Order> => ({ refundDue: o.paidAmount, refundBy: addWorkingDays(at, LIMITS.refundWorkingDays, site.boutiques).toISOString(), closedAt: iso })
/** The alarms that no longer matter once an order has ended. */
const ENDED: AlarmCode[] = ['not-taken', 'wish', 'cancel-wish', 'return', 'parcel-missing', 'money-back']
/** The piece is in the house again and goes out once more, to the same buyer. */
const home = (o: Order, iso: string): Partial<Order> => ({ sentAt: null, tracking: null, packingAt: null, ...(o.deliveredAt ? { repairSince: iso } : {}) })
const CAME_BACK = STEPS.find((r) => r.step === 'came-back')!

// ---- Before payment: Razorpay is asked, and `settling` writes ----
const asks = ({ by }: X) => (by.kind === 'staff' ? 'staff' : 'look') as 'staff' | 'look'
/** Whether the order has ended is for Razorpay to say: somebody may have paid a moment ago. */
async function ends(x: X, as: 'expired' | 'cancelled', lines: NewEvent[]): Promise<Said> {
  const { order, heard } = await settling(x.deps, x.o.id, asks(x), { end: as, lines })
  if (order.state === as) return yes(x, order)
  if (order.state !== 'awaiting' || order.attempt === 'wrong') return no('changed-meanwhile')
  return no(heard === false ? (x.by.kind === 'buyer' ? 'no-answer' : 'under-way') : ['pending', 'taken', 'unknown'].includes(order.attempt ?? '') ? 'under-way' : 'changed-meanwhile')
}
/** It is done, and nothing that follows may say that it is not. */
export const follow = async ({ deps, o, name }: Pick<X, 'deps' | 'o' | 'name'>, work: () => unknown) => { try { await work() } catch (e) { deps.payload.logger.error({ order: o.id, step: name, ...fault(e) }, 'What follows a step could not be done.') } }
const held = (x: X) => follow(x, () => x.deps.refresh({ piece: x.o.pieceCopy!.slug }))

/** Agreed on a transfer by halves: the link may still be open. `nextAskAt`, which an order by transfer has at no other time, says until when somebody is at it. */
const byHalves = (o: Order) => Boolean(o.byTransfer && o.nextAskAt), asIs = (o: Order): Where[] => [{ byTransfer: { equals: true } }, { nextAskAt: { equals: o.nextAskAt } }]
/** The second half: the link is closed, and nobody has paid on it. Only then the buyer gets the account, and his time begins. What was cut off before that, the timer finishes. Null: not now, somebody may be paying. */
export async function agreed(deps: Deps, o: Order, by: Actor = { kind: 'site' }): Promise<Order | null> {
  if ((await nobodyPays(deps, o)) !== 'closed') return null
  const { boutiques, now: at } = await siteNow(deps.payload, deps.now()), until = endOfNextWorkingDay(at, boutiques).toISOString()
  const row = await moveOrder(deps.payload, { id: o.id, state: 'awaiting', and: asIs(o) }, { payBy: until, holdUntil: until, attempt: null, nextAskAt: null }, [{ kind: 'step', what: 'by-transfer', at: at.toISOString(), ...sign(by) }, { ...mailLine('transfer', 'buyer', at), ...sign(by) }])
  if (row) mailsOut(deps)
  return row
}
/** He pays by bank transfer instead. First the order says so, or the news that its link is closed would end it; then the link is closed. If somebody is paying just now, it goes back. */
async function byTransfer(x: X): Promise<Said> {
  const { deps, o, at } = x, { payload } = deps, { order, heard } = await settling(deps, o.id, 'staff')
  if (order.state !== 'awaiting' || order.attempt === 'wrong') return no('changed-meanwhile')
  if (!heard || (order.attempt && order.attempt !== 'failed')) return no('under-way')
  const row = await moveOrder(payload, { id: o.id, state: 'awaiting', and: [{ byTransfer: { not_equals: true } }, { paymentId: { exists: false } }] }, { byTransfer: true, nextAskAt: new Date(at.getTime() + 2 * MINUTE).toISOString() })
  if (!row) return no('changed-meanwhile')
  try {
    const done = await agreed(deps, row, x.by)
    if (done) { await held(x); return yes(x, done) }
    await moveOrder(payload, { id: o.id, state: 'awaiting', and: asIs(row) }, { byTransfer: false, nextAskAt: null })
  } catch (e) { throw new Unsure('It was cut off in the middle.', { cause: e }) }
  return no((await settling(deps, o.id, 'staff')).order.state === 'awaiting' ? 'under-way' : 'changed-meanwhile')
}

/** Which mail carries the link of this order, as it stands now. One about an ending is sent as it was. */
function linkMail({ o, now, at }: X): NewEvent | null {
  const last = now.events.find((e) => e.kind === 'mail' && e.to === 'buyer' && ['too-late', 'money-waits', 'cancelled', 'ended', 'time-over'].includes(e.what))
  const what: MailKind | null = o.number ? 'paid' : o.state === 'awaiting' ? (o.byTransfer ? 'transfer' : 'waiting') : o.state === 'held' && Date.parse(o.holdUntil ?? '') > at.getTime() ? 'client-hold' : o.state === 'expired' && !o.paymentId ? 'time-over' : null
  if (what) return mailLine(what, 'buyer', at)
  return last && (o.state === 'expired' || o.state === 'cancelled') ? { ...mailLine(last.what as MailKind, 'buyer', at, (last.ids as Ids) ?? undefined), text: last.text ?? undefined, by: (plain(last.by) as number) ?? undefined, byWhom: last.byWhom ?? undefined } : null
}

/** The boxes of "Correct the details", for the trail: which of them were changed, never what stands in them. */
const BOXES: [string, (keyof Order)[]][] = [
  ['name', ['buyerName']], ['e-mail address', ['buyerEmail']], ['phone number', ['buyerPhone', 'phoneClean']], ['when to reach them', ['reach']], ['how it is received', ['delivery']], ['boutique', ['collectAt']], ['who may collect it', ['otherCollects']],
  ['address', ['addressLine', 'locality', 'landmark', 'pin', 'town', 'stateCode']], ['who receives it', ['recipientName', 'recipientPhone']], ['own address', ['ownAddress']], ['wishes', ['wishes']],
]
/** Whoever wants a piece sent to himself asks for one of these. So somebody has to have spoken to the buyer. */
const CALLED: (keyof Order)[] = ['phoneClean', 'delivery', 'collectAt', 'otherCollects', 'addressLine', 'locality', 'landmark', 'pin', 'town', 'stateCode', 'recipientName', 'recipientPhone', 'ownAddress']

const DO: Record<string, (x: X) => Made | Promise<Made>> = {
  look: async (x) => {
    const { deps, o, by } = x, { order, heard } = await settling(deps, o.id, asks(x))
    if (by.kind !== 'staff') return yes(x, order)
    // Whoever looks after an order also wants to know what has gone back, and nobody may have told us.
    const money = heard !== false && order.state !== 'awaiting' && atRazorpay(order.paymentId) ? await lookAtMoney(deps, o.id) : null
    return heard === false || money?.heard === false ? no('no-answer') : yes(x, money?.order ?? order)
  },
  link: async (x) => { const row = await ensureLink(x.deps, x.o); if (row.linkId) await held(x); return yes(x, row) },
  'more-time': async (x) => {
    // Each press would give half an hour more, also the second one of somebody who has pressed twice.
    if (doneAlready(x.now, x.name, x.by, x.at)) return yes(x, x.o)
    const row = await moreTime(x.deps, x.o, [lineOf(x)])
    if (row) { await held(x); return yes(x, row) }
    const { order } = await settling(x.deps, x.o.id, asks(x), { now: true })
    return no(order.state !== 'awaiting' ? 'changed-meanwhile' : order.attempt === 'pending' || order.attempt === 'taken' ? 'under-way' : 'not-extended')
  },
  again: (x) => ends(x, 'expired', [lineOf(x)]),
  'by-transfer': byTransfer,
  'paid-by-transfer': async (x) => {
    const { deps, now, o, typed, iso } = x, bankRef = reference(typed.bankRef), bad = wrong({ bankRef, seen: ticked(x, 'seen') }), paymentId = `bank:${bankRef}`
    if (bad.length) return bad
    // Nobody is to pay twice.
    if (byHalves(o) && (await nobodyPays(deps, o)) !== 'closed') return no('under-way')
    const row = await markPaid(deps, now, { paymentId, paidAmount: o.amount, paidAt: iso }, 'staff', lineOf(x, { ids: { bankRef: bankRef!, amount: o.amount! } }))
    // One transfer pays one order: the database takes its reference once.
    if (!row) return (await deps.payload.count({ collection: 'orders', where: { and: [{ paymentId: { equals: paymentId } }, { id: { not_equals: o.id } }] }, overrideAccess: true })).totalDocs ? ['bankRef'] : no('changed-meanwhile')
    if (!o.madeToOrder) deps.later(() => letWaiting(deps, { id: o.id, piece: pieceOf(o), mode: o.mode }))
    return yes(x, row)
  },
  end: (x) => {
    const { o, typed, by, at } = x, text = words(typed.reason, 2000)
    if (!text) return ['reason']
    // With a wrong amount there is money, and it goes back whole. The buyer gets no other piece for it.
    if (o.attempt === 'wrong') return { data: { ...owed(x), nextAskAt: null, ...NO_PAN(o) }, text, buyer: 'cancelled', house: 'house-refund', over: ['wrong-amount'] }
    return ends(x, 'cancelled', [lineOf(x, { text }), { ...mailLine('ended', 'buyer', at), ...sign(by), text }])
  },

  // ---- After payment ----
  take: ({ o, now, typed, by, site }) => {
    const me = by.kind === 'staff' ? by.id : null, there = site.boutiques.find((b) => `${b.id}` === typed.boutique)
    if (!there) return ['boutique']
    if (plain(o.handler) === me && plain(o.handlerAt) === there.id && !openAlarms(now.events, 'not-taken').length) return { ok: true, order: o, code: 'take' }
    return { data: { handler: me, handlerAt: there.id }, over: ['not-taken'], ...(now.events.some((e) => e.kind === 'mail' && e.what === 'hello') ? {} : { buyer: 'hello' }) }
  },
  'show-pan': () => ({ kind: 'shown' }),
  'pan-ok': ({ typed, iso }) => {
    const proof = one(typed.proof, ['pan', 'form97', 'abroad'])
    return proof ? { data: { panProof: proof, panProofAt: iso, dobSealed: null, panWanted: false, ...(proof === 'pan' ? {} : { panSealed: null, panTail: null, panName: null }) } } : ['proof']
  },
  'pan-ask': (x) => (ticked(x, 'called') ? { data: { panSealed: null, dobSealed: null, panName: null, panProof: null, panProofAt: null, panWanted: true, needsPan: true }, buyer: 'pan-again' } : ['called']),
  pan: ({ deps, typed, at }) => {
    const checked = checkPan(typed, { limit: '', now: at })
    return 'errors' in checked ? no('pan-wrong') : { data: { ...checked.data, ...sealedPan(deps.payload, checked.secret), panWanted: false, panProof: null, panProofAt: null } }
  },
  correct: (x) => {
    const { deps, o, typed, by, site, at, iso } = x, how = one(typed.how, HOW), ways = [...new Set([...waysOf(o.amount!, site.s), o.delivery!])]
    // He has agreed to the terms himself, and a doubt about an address was settled on the telephone.
    const checked = checkForm({ ...typed, agree: 'on', agreeMade: 'on', sure: sureOf(typed) }, { madeToOrder: Boolean(o.madeToOrder), needsPan: false, ways, boutiques: site.boutiques, now: at })
    if ('errors' in checked || !how) return [...('errors' in checked ? Object.keys(checked.errors) : []), ...wrong({ how })]
    const data = Object.fromEntries(Object.entries(checked.data).filter(([box, v]) => plain(o[box as keyof Order]) !== (v ?? null))) as Partial<Order>
    if (!Object.keys(data).length) return []
    const old = o.buyerEmail?.trim() ?? '', moved = 'buyerEmail' in data && data.buyerEmail!.toLowerCase() !== old.toLowerCase()
    if ((moved || CALLED.some((box) => box in data)) && !ticked(x, 'called')) return ['called']
    // What waits at one boutique has to be packed again, or brought to the other one.
    const back = o.state === 'sent' && ('delivery' in data || 'collectAt' in data), said = { ...sign(by), ids: { how } }
    return {
      data: { ...data, ...(moved ? { token: newToken() } : {}), ...(data.delivery === 'collect' ? { packingAt: null } : {}), ...(back ? { ...home(o, iso), state: goesTo(CAME_BACK, o) } : {}) },
      note: `Changed: ${andList(BOXES.filter(([, of]) => of.some((box) => box in data)).map(([says]) => says))}.`, ids: { how },
      ...(!moved ? { buyer: 'details-changed' } : {
        // The first link may be in the wrong hands, so it leads nowhere from now on. The old address hears of it at once, or somebody has to call.
        mails: [{ ...mailLine('details-changed', 'buyer', at), ...said, dueAt: undefined }, { ...mailLine('paid', 'buyer', at), ...said }],
        answers: async () => ((await sendToOld(deps, o.id, old).catch(() => false)) ? null : 'old-address'),
      }),
    }
  },
  begin: ({ typed, iso }) => {
    const agreed = words(typed.agreed), how = one(typed.how, HOW), bad = wrong({ agreed, how })
    return bad.length ? bad : { data: { agreed, workBegunAt: iso }, ids: { how }, buyer: 'work-begun' }
  },
  told: ({ typed, iso }) => { const how = one(typed.how, HOW); return how ? { data: { workToldAt: iso }, ids: { how } } : ['how'] },
  pack: ({ iso }) => ({ data: { packingAt: iso }, over: ['not-taken'] }),
  send: (x) => {
    const { o, typed, iso } = x, bill = papers(x), how = one(typed.how, HOW), courier = word(typed.courier, 80), tracking = word(typed.tracking, 60), seal = word(typed.seal, 60)
    const bad = [...bill.bad, ...wrong({ how, courier, tracking, declared: paise(typed.declared) === o.amount, seal, film: ticked(x, 'film') })]
    return bad.length ? bad : { data: { ...bill.data, courier, tracking, sentAt: iso, packingAt: null, repairSince: null }, ids: { how, declared: o.amount! / 100, seal }, buyer: 'sent', over: ['not-taken'] }
  },
  ready: (x) => { const { bad, data } = papers(x); return bad.length ? bad : { data: { ...data, sentAt: x.iso, packingAt: null, repairSince: null }, buyer: 'ready', over: ['not-taken'] } },
  'came-back': ({ o, iso }) => ({ data: home(o, iso), over: ['parcel-missing'] }),
  deliver: (x) => {
    const { o, typed, iso, today } = x, done: Change = { buyer: 'delivered', over: ['parcel-missing'] }
    if (o.delivery === 'courier') {
      const on = dayOf(typed.day, day(o.sentAt), today), bad = wrong({ day: on, proof: ticked(x, 'proof') })
      return bad.length ? bad : { ...done, data: { deliveredAt: o.deliveredAt ?? onDay(x, on!), proofAt: iso } }
    }
    const tookIt = one(typed.tookIt, ['buyer', ...(o.otherCollects?.trim() ? ['named'] : []), 'other']), other = tookIt === 'other', name = word(typed.name), card = word(typed.card, 60)
    const bad = wrong({ tookIt, name: !other || name, called: !other || ticked(x, 'called'), card: card && !/\d/.test(card), signed: ticked(x, 'signed'), shown: ![day(o.paidAt), day(o.knownAt)].includes(today) || ticked(x, 'shown') })
    // Who it was stands in the order. A line of the trail has no names.
    return bad.length ? bad : { ...done, data: { deliveredAt: o.deliveredAt ?? iso, proofAt: iso, ...(other ? { otherCollects: name } : {}) }, ids: { tookIt, card } }
  },
  proof: (x) => {
    const { o, typed, iso, today } = x, on = dayOf(typed.day, day(o.sentAt ?? o.deliveredAt), today), bad = wrong({ day: !typed.day || on, proof: ticked(x, 'proof') })
    // An earlier day than the one he has named would take days from the time in which he can return it.
    return bad.length ? bad : { data: { proofAt: iso, ...(on && on > day(o.deliveredAt) ? { deliveredAt: onDay(x, on) } : {}) }, ...(on ? { ids: { day: on } } : {}) }
  },
  arrived: ({ o, iso }) => ({ data: { deliveredAt: o.deliveredAt ?? iso }, buyer: 'delivered', over: ['parcel-missing'] }),
  'new-date': ({ o, typed, at, today }) => {
    const date = dayOf(typed.date, '', indiaDate(new Date(at.getTime() + 366 * DAY))), text = words(typed.reason, 2000), bad = wrong({ date: date && date > today && date > day(o.promisedBy), reason: text })
    return bad.length ? bad : { data: { promisedBy: noonOf(date!) }, text, ids: { was: o.promisedBy ?? undefined }, buyer: 'new-date' }
  },
  cancel: (x) => (x.o.state === 'awaiting' ? ends(x, 'cancelled', [lineOf(x)]) : { data: owed(x), buyer: 'cancelled', house: 'house-refund', over: ENDED }),
  'cancel-wish': () => ({ rings: 'cancel-wish' }),
  'end-paid': (x) => {
    const text = words(x.typed.reason, 2000), how = one(x.typed.how, HOW), bad = wrong({ reason: text, how })
    return bad.length ? bad : { data: owed(x), text, ids: { how }, buyer: 'cancelled', house: 'house-refund', over: ENDED }
  },
  here: ({ iso }) => ({ data: { pieceHereAt: iso } }),
  'stands-again': ({ o, now, typed }) => {
    const how = one(typed.how, HOW), answered = now.events.some((e) => e.kind === 'step' && e.what === 'done' && e.ids?.alarm === 'wish')
    if (!how) return ['how']
    return {
      data: { state: o.madeToOrder && o.workBegunAt ? 'making' : 'paid', refundDue: null, refundBy: null, pieceHereAt: null, closedAt: null }, ids: { how }, buyer: 'stands-again', over: ['refund-late'],
      // What he wrote was put aside when the order ended, and he still has no answer.
      ...(o.wishes?.trim() && !o.madeToOrder && !answered ? { rings: 'wish' } : {}),
    }
  },
  'part-ok': ({ o }) => ({ data: { refundOk: o.refundSeen }, over: ['money-back'] }),
  'return-wanted': (x) => {
    const { o, now, typed, by, at, today } = x, buyer = by.kind === 'buyer', why = one(typed.why, [...(buyer || !o.madeToOrder ? (['mind'] as const) : []), ...WHY]), mind = why === 'mind', wish = mind ? 'money' : one(typed.wish, WISH)
    const on = buyer ? today : dayOf(typed.day, day(o.paidAt), today), how = buyer ? undefined : one(typed.how, HOW), bad = wrong({ why, wish, day: on, how: buyer || how })
    if (bad.length) return bad
    if (mind && buyer && (o.madeToOrder || !(returnUntil(o)! >= at))) return no('not-now')
    // What counts is the day on which he has told us first. A piece that has gone out again since can come back anew.
    const asked = o.returnAskedAt && !(o.sentAt && o.sentAt > o.returnAskedAt) ? o.returnAskedAt : null, text = words(typed.text), last = now.events.find((e) => e.kind === 'step' && e.what === 'return-wanted')
    if (asked && why === o.returnWhy && wish === o.returnWish && (!text || text === last?.text) && openAlarms(now.events, 'return').length) return yes(x, o)
    return { data: { returnAskedAt: asked ?? onDay(x, on!), returnWhy: why, returnWish: wish }, text, ids: { why, wish, how }, buyer: 'return-noted', rings: 'return' }
  },
  // That they once wanted to return it stays in the trail. The order says again what it said before, and a new wish counts from its own day.
  keeps: ({ typed }) => { const how = one(typed.how, HOW); return how ? { data: { returnAskedAt: null, returnWhy: null, returnWish: null }, ids: { how }, buyer: 'keeps', over: ['return'] } : ['how'] },
  'repair-in': ({ iso }) => ({ data: { repairSince: iso }, buyer: 'repair-in', over: ['return'] }),
  'take-back': (x) => {
    const { o, typed, at, iso } = x, why = one(typed.why, [...(o.madeToOrder ? [] : (['mind'] as const)), ...WHY, 'lost']), lost = why === 'lost', until = returnUntil(o)
    // Whoever has told us by the end of the seventh day is in time, whenever the piece comes.
    const over = why === 'mind' && until && until < at && !(o.returnWhy === 'mind' && o.returnAskedAt && new Date(o.returnAskedAt) <= until), bad = wrong({ why, here: lost || ticked(x, 'here'), gone: !lost || o.state !== 'sent' || ticked(x, 'gone'), agree: !over || ticked(x, 'agree') })
    return bad.length ? bad : { data: { ...owed(x), returnWhy: why, pieceHereAt: lost ? null : iso, repairSince: null }, note: words(typed.note), ids: { why }, buyer: 'taken-back', house: 'house-refund', over: ENDED }
  },
  'refunded-otherwise': ({ o, typed, iso }) => {
    const bankRef = reference(typed.bankRef), amount = o.refundDue!
    // From now on somebody could refund it at Razorpay a second time, so an alarm says that he must not.
    return bankRef ? { data: { refunded: amount, refundSeen: amount, refundStartedAt: o.refundStartedAt ?? iso, refundedAt: iso }, ids: { bankRef, amount, payment: o.paymentId! }, buyer: 'refunded', over: ['refund-late'], ...(o.byTransfer ? {} : { rings: 'paid-back' }) } : ['bankRef']
  },
  paper: ({ typed }) => { const refundPaper = word(typed.refundPaper, 60); return refundPaper ? { data: { refundPaper } } : ['refundPaper'] },
  // Whoever puts a piece back on sale has it in front of them.
  'back-on-sale': (x) => (x.o.returnWhy === 'lost' && !ticked(x, 'found') ? ['found'] : { data: { holdsPiece: null, ...(x.o.state === 'sold' ? { closedAt: x.iso } : x.o.number && !x.o.pieceHereAt ? { pieceHereAt: x.iso } : {}) }, free: true }),
  resend: (x) => {
    const sent = x.now.events.filter((e) => e.kind === 'step' && e.what === 'resend'), mail = linkMail(x)
    return !mail ? no('not-now') : justNow(sent[0], x.at, MINUTE) ? yes(x, x.o) : { mails: [mail], key: `resend:${x.o.id}:${sent.length}` }
  },
  note: (x) => {
    const text = words(x.typed.text), notes = x.now.events.filter((e) => e.kind === 'note')
    if (!text) return ['text']
    return notes[0]?.text === text && justNow(notes[0], x.at, MINUTE) ? yes(x, x.o) : { kind: 'note', text, key: `note:${x.o.id}:${notes.length}`, ...(ticked(x, 'toBuyer') ? { ids: { toBuyer: true }, buyer: 'added' } : {}) }
  },
  done: (x) => {
    const e = x.now.events.find((e) => e.kind === 'alarm' && `${e.id}` === x.typed.alarm)
    if (!x.typed.alarm) return ['alarm']
    if (!e || !DONE_BY_HAND.includes(e.what as AlarmCode)) return no('not-now')
    return e.doneAt ? yes(x, x.o) : { ids: { alarm: e.what as AlarmCode }, done: e.id, key: `done:${e.id}` }
  },
}

// ---- How every step runs (7.5) ----
const justNow = (e: OrderEvent | undefined, at: Date, within: number) => Boolean(e && at.getTime() - Date.parse(e.at) < within)
/** A button that was pressed twice in a row: the second press finds it done, and gets the answer of the first. */
const doneAlready = ({ events }: OrderNow, name: string, by: Actor, at: Date) => {
  const last = events.find((e) => e.kind === 'step' && e.what === name)
  return justNow(last, at, 10 * SECOND) && (by.kind === 'staff' ? plain(last!.by) === by.id : last!.byWhom === 'Buyer')
}
/** What the rules look at. If one of these is no longer as it was read, somebody else was faster, and nothing is written. */
const READ = ['paymentId', 'packingAt', 'workToldAt', 'sentAt', 'deliveredAt', 'repairSince', 'pieceHereAt', 'refundDue', 'refundSeen', 'refundOk', 'dispute', 'delivery', 'byTransfer', 'panProof', 'panWanted', 'returnWhy'] as const
const asRead = (o: Order, boxes: string[]): Where[] => [...new Set<string>([...READ, ...boxes])].map((box) => { const was = plain(o[box as keyof Order]); return { [box]: was === null ? { exists: false } : { equals: was } } })

/** The row, its line, its mails and its alarms, all or nothing. Null: somebody was faster. `again`: the same button was pressed twice at once, and what is there now has to be read. */
async function write({ deps, now: { order: o, events }, name, rule, typed, by, at }: X, { data = {}, text, note, ids, kind, buyer, house, mails = [], over, done, rings, key }: Change): Promise<Order | null | 'again'> {
  const { state = goesTo(rule, o), ...boxes } = data, said = { ...sign(by), ...(ids ? { ids } : {}), ...(text ? { text } : {}) }, first = events.filter((e) => e.kind === 'alarm' && e.what === rings)
  const alarm = rings && !openAlarms(events, rings).length ? alarmLines(rings, ids, at, { key: `alarm:${rings}:${o.id}:${first.length}`, mail: rings !== 'wish' }) : []
  const lines: NewEvent[] = [
    { kind: kind ?? 'step', what: name, at: at.toISOString(), ...said, ...(note ? { text: note } : {}), key }, ...(buyer ? [{ ...mailLine(buyer, 'buyer', at), ...said }] : []), ...(house ? [{ ...mailLine(house, 'house', at), ...said }] : []), ...mails, ...alarm.map((e) => ({ ...e, ...(text ? { text } : {}) })),
  ]
  try {
    return await together(deps.payload, async (t) => {
      const row = await t.move({ id: o.id, state: o.state, and: asRead(o, [...Object.keys(boxes), ...(typed.stood ? DETAILS : [])]) }, { state, ...boxes })
      for (const e of lines) await t.write({ ...e, order: o.id })
      if (over) await t.close({ order: o.id, codes: over })
      if (done) await t.close({ id: done })
      // With his money on its way back the hold from which he ordered is over too, if it was not since he paid.
      if (boxes.refundDue && o.cameFrom) await t.also({ id: plain(o.cameFrom) as number, state: 'released', and: [{ closedAt: { exists: false } }] }, { closedAt: at.toISOString() })
      return row
    })
  } catch (e) { if (clashOf(e) !== 'key') throw e; return 'again' }
}

async function press(deps: Deps, id: number, name: string, typed: Typed, by: Actor): Promise<Said> {
  const { payload } = deps, site = await siteNow(payload, deps.now()), at = site.now, act = Object.hasOwn(DO, name) ? DO[name] : null
  /** Somebody was faster. If it was the same person with the same button, it is done. */
  const late = async () => { const since = await orderNow(payload, { id }); return since && doneAlready(since, name, by, at) ? yes({ name }, since.order) : no('changed-meanwhile') }
  /** The order as it is now, whether this can be done, and what it would write. */
  const read = async (): Promise<Said | { x: X; change: Change }> => {
    const now = await orderNow(payload, { id }), may = now && act ? can(now, name, by, site) : 'not-now'
    if (!now || !act || may !== true) return now && doneAlready(now, name, by, at) ? yes({ name }, now.order) : no(may === true ? 'not-now' : may)
    // Somebody has corrected the details since this screen was opened: the parcel is for the old address, or the form would bring it back.
    if (typed.stood && typed.stood !== seenOf(now.order)) return late()
    const o = now.order, x: X = { deps, now, o, name, rule: STEPS.find((r) => r.step === name && r.from.includes(o.state))!, typed, by, site, at, iso: at.toISOString(), today: indiaDate(at) }, made = await act(x)
    return Array.isArray(made) ? no('missing', made) : !('ok' in made) ? { x, change: made } : !made.ok && made.code === 'changed-meanwhile' ? late() : made
  }
  for (let round = 1; ; round++) {
    let made = await read()
    if ('ok' in made) return made
    const { o, rule } = made.x, otherwise = name === 'refunded-otherwise'
    if (otherwise ? !o.byTransfer : rule.here?.(o) || name === 'stands-again') {
      const here = otherwise ? (await lookAtMoney(deps, id)).heard || 'no-answer' : await moneyIsHere(deps, o)
      if (here !== true) return no(here)
      // That took a while, and it may have written what it has seen.
      made = await read()
      if ('ok' in made) return made
    }
    const { x, change } = made, row = await write(x, change)
    if (row === 'again' && round < 3) continue
    if (!row || row === 'again') return late()
    const answer: { order: Order; code: SaidCode } = { order: row, code: name as SaidCode }
    await follow(x, async () => {
      answer.code = (await change.answers?.()) ?? answer.code
      mailsOut(deps)
      // Money that has gone back before anybody ended the order counts for what is owed now.
      if (row.refundDue && !x.o.refundDue && x.o.refundSeen) answer.order = await readRefunds(deps, row)
      if (change.free) { deps.later(() => letWaiting(deps, { id, piece: pieceOf(row), mode: row.mode })); deps.refresh('site') }
    })
    return { ok: true, ...answer }
  }
}

/**
 * What a press can say after a fault. It can be done all the same: only the answer of the database was lost, or what failed came
 * after it. The lines written since then know. That nothing was changed is only said when that is certain.
 */
export async function afterFault(deps: Deps, e: unknown, about: Where, name: string, by: Actor, from: Date): Promise<Said> {
  const all = { and: [about, { at: { greater_than_equal: from.toISOString() } }] }, lines = await deps.payload.find({ collection: 'order-events', where: all, sort: '-id', pagination: false, depth: 0, overrideAccess: true }).then((r) => r.docs as OrderEvent[], () => null)
  const own = lines?.find((l) => ['step', 'note', 'shown'].includes(l.kind) && l.what === name && (by.kind === 'staff' ? plain(l.by) === by.id : l.byWhom === 'Buyer')), order = own && (await orderNow(deps.payload, { id: plain(own.order) as number }).catch(() => null))?.order
  if (!order) return no(!lines || lines.length || e instanceof Unsure ? 'changed-meanwhile' : 'fault')
  await follow({ deps, o: order, name }, () => { mailsOut(deps); deps.refresh('site') })
  return yes({ name }, order)
}
/** One step of an order. `input` has the names of the boxes of 7.2. It never throws for something a person can meet. */
export async function step(deps: Deps, orderId: number, name: string, input: Record<string, string>, by: Actor): Promise<Said> {
  const from = deps.now()
  try { return await press(deps, orderId, name, input, by) } catch (e) {
    // The message of such a fault can repeat what was typed. Its kind is enough.
    deps.payload.logger.error({ order: orderId, step: STEPS.find((r) => r.step === name)?.step, ...fault(e) }, 'A step of an order could not be made.')
    return afterFault(deps, e, { order: { equals: orderId } }, name, by, from)
  }
}
