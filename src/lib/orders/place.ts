import type { Payload, PayloadRequest, Where } from 'payload'
import { fault } from '../fault'
import { shopOf, siteNow } from '../selling'
import type { Deps, FormState, Lock, Order, OrderNow, Piece, Quote, Site } from './contract'
import { endOfNextWorkingDay } from './days'
import { mailLine, mailsOut, once } from './events'
import { checkForm, readForm, type Secret, sureOf } from './form'
import { ensureLink } from './link'
import { inTheWay, lockSays, pieceCopyOf, quoteOf, waysOf } from './quote'
import { can, clashOf, holderOf, LIMITS, lockKey, lockOf, moveOrder, newReference, newToken, orderNow, rootOf, together, Unsure } from './rules'
import { open, seal, termsSign } from './seal'
import { settle } from './settle'
import { termsFor, text } from './texts'
import { masked, money, near, weekday } from './words'

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** A person needs longer than this for the form. One that comes with an answer is dated back by as much, so a correction may be quick. */
const OPEN_FOR = 3 * SECOND
const SAYS = {
  doubt: 'We could not accept the form. Please try once more, or call us.',
  gone: 'This piece is no longer on the site. Please ask us.',
  held: 'This piece is held at the moment. Please ask us.',
  day: 'This page has been open for more than a day. Please look at the price once more and press Continue again. What you typed is kept.',
  terms: 'The terms have changed since you opened this page. Please read them once more and press Continue again. What you typed is kept.',
  two: 'Two orders with this phone number or e-mail address are waiting for payment. Please pay or end one of them first, or call us.',
  many: 'Too many orders have come from this connection in the last hour. Please call us.',
  twice: 'The time has run out twice for this piece. Please call us, and we will see whether we can hold it for you.',
  fault: 'Something went wrong on our side, and nothing has been ordered. Please try again in a few minutes, or call us.',
  unsure: 'Something went wrong on our side, and we cannot say yet whether your order has reached us. Please press Continue again in a few minutes, or call us. Nothing is ordered twice.',
}
/** The site itself has failed, most often because the database is gone. */
export const atFault = (says: string | null) => says === SAYS.fault || says === SAYS.unsure
/** The second tick for a piece that is made for the buyer. It is agreed to like the terms, so it is kept with them. */
const FOR_ME = 'This piece is made for me. I can cancel it until you write to me that work has begun. After that I cannot cancel or return it because I change my mind. If it is faulty, not what we agreed, or later than the promised date, I can.'

/** Why a piece cannot be bought just now, in one sentence (13.3). */
export function whyNot({ why, until }: Pick<Quote, 'why' | 'until'>, lock: Lock | null, site: Site): string {
  switch (why) {
    case 'enquiry': return 'This piece is sold by enquiry. Please ask us.'
    case 'sold': return 'This piece has been sold. Ask us for one like it.'
    case 'held': return !until ? SAYS.held : lock?.state === 'held' ? `This piece is held for a client until ${near(until, site.now)}. Please ask us.` : `Someone else is buying this piece at the moment. It may become free again at ${near(until, site.now)}. If you are that buyer, the link to your order is in your e-mail.`
    case 'no-rate': case 'rate-held': return 'We are confirming today’s gold rate. Please ask us for today’s price.'
    case 'above-limit': return `At this price we take payment at a boutique${site.s.bankDetails?.trim() ? ' or by bank transfer' : ''}. ${text('hold', site, null)}`
    case 'incomplete': return 'This piece cannot be bought online yet. Please ask us.'
    default: return 'Online buying is closed at the moment. Please ask us about this piece.'
  }
}

const idOf = (x: unknown) => (x && typeof x === 'object' && 'id' in x ? x.id : (x ?? null))
const idThreshold = ({ facts }: Site) => money((facts.idThreshold ?? 200000) * 100)
/** The two that only the house may read, one order at a time, as they go into the table. */
export const sealedPan = (payload: Payload, { pan, born }: Secret): Partial<Order> => ({ panSealed: payload.encrypt(pan), dobSealed: payload.encrypt(born) })
/** What was sealed. After the secret of the site was changed nothing sensible comes out. */
const openedPan = (payload: Payload, sealed?: string | null) => { try { return sealed ? payload.decrypt(sealed) : null } catch { return null } }
const to = (token: string, said?: 'place' | 'change' | 'moved') => ({ go: `/order/${token}${said ? `?said=${said}#now` : ''}` })
type Answer = { go: string } | { state: FormState }

/** The form arrives (section 9). Whoever has ordered is led to the page of his order. Everybody else gets his form back, with everything he has typed, and hears why. */
export async function placeOrder(deps: Deps, { slug, form, sender }: { slug: string; form: FormData; sender: string }): Promise<Answer> {
  const { seal: sent = '', website, ...values } = readForm(form), { payload } = deps, now = deps.now()
  const back = (says: string | null, x: Partial<FormState> = {}): Answer => ({ state: { values, errors: {}, form: says, quote: null, seal: sent || null, n: now.getTime(), ...x } })
  try {
    const site = await siteNow(payload, now), [shop, rate, found] = await Promise.all([shopOf(payload, site), payload.findGlobal({ slug: 'gold-rate', depth: 0 }), payload.find({ collection: 'pieces', where: { slug: { equals: slug } }, limit: 1, depth: 1, trash: true })])
    const { mode } = shop, piece = found.docs[0] as (Piece & { deletedAt?: string | null }) | undefined
    if (!piece) return back(SAYS.gone)
    const opened = open(sent, { mode, piece: piece.id }, payload.secret), token = opened?.token ?? newToken(), good = opened && !website && now.getTime() - opened.at >= OPEN_FOR
    const fresh = (paise: number, terms?: string) => seal({ mode, piece: piece.id, token, from: opened?.from ?? null, paise, at: now.getTime() - OPEN_FOR, terms }, payload.secret)
    const came = opened?.from ? (await orderNow(payload, { token: opened.from }))?.order : null, root = came && came.id !== rootOf(came) ? (await orderNow(payload, { id: rootOf(came) }))?.order ?? null : (came ?? null)

    // Whoever loses a race looks at everything once more: who has the piece now, and until when.
    for (let round = 0; round < 3; round++) {
      // In this order: an order that this form has made a moment ago is never taken for somebody else's.
      const holder = await holderOf(payload, piece.id, mode), own = await orderNow(payload, { token })
      if (good && own) return await change(deps, own, values, site, back)
      const hold = root && round ? ((await orderNow(payload, { id: root.id }))?.order ?? null) : root, lock = inTheWay(holder && lockOf(holder), hold, now)
      const quote = quoteOf({ piece, rate, facts: site.facts, shop, lock, hold: hold?.state === 'held', now }), price = quote.price?.total, terms = termsSign(termsFor(piece, quote.ways, site.facts))
      // What the piece lacks is for the admin. The answer goes to the browser of the visitor.
      const more = { quote: { ...quote, gaps: [] }, seal: price ? fresh(price, terms) : sent || null }

      if (!good) return back(SAYS.doubt, { ...more, seal: opened ? fresh(opened.paise, opened.terms) : more.seal })
      if (shop.state === 'closed') return back(whyNot({ why: 'closed', until: null }, null, site), more)
      if (piece._status !== 'published' || piece.deletedAt) return back(SAYS.gone, more)
      const checked = checkForm(values, { madeToOrder: piece.availability === 'made-to-order', needsPan: quote.needsPan && !hold?.panProof, ways: quote.ways, boutiques: site.boutiques, now, limit: idThreshold(site) })
      values.sure = sureOf(values)
      // While the piece cannot be had it does not matter what else is wrong. The buyer may be the one who has it, from another page.
      if (quote.why) return back((quote.why === 'held' && 'data' in checked && (await waitsAlready(deps, holder, checked.data, now))) || whyNot(quote, lock, site), more)
      // His order keeps the words he has agreed to, so they have to be the ones that he had before him.
      const moved = price !== opened.paise ? priceMoved(piece, site, quote, opened) : now.getTime() - opened.at > DAY ? SAYS.day : opened.terms && opened.terms !== terms ? SAYS.terms : null
      if ('errors' in checked || moved) return back(moved, { ...more, errors: 'errors' in checked ? checked.errors : {} })

      const { data } = checked, others: Where = { token: { not_equals: token } }
      // The clock may end that one. It asks Razorpay first, and can find that the piece is paid.
      if (holder?.state === 'awaiting') { await settle(deps, holder.id, 'timer'); continue }
      /** What of this buyer, or of this connection, is enough: an order for the same piece that still waits, or a sentence. Asked now, and once more when the order is written: of many that are sent in one moment, each has looked before the others were stored. */
      const enough = async (req?: PayloadRequest): Promise<Order | string | null> => {
        if ((await payload.count({ collection: 'orders', where: { and: [others, { sender: { equals: sender } }, { placedAt: { greater_than: new Date(now.getTime() - HOUR).toISOString() } }] }, req, overrideAccess: true })).totalDocs >= LIMITS.ordersAnHour) return SAYS.many
        const his = await ordersOf(payload, data, mode, req), waiting = his.filter((o) => o.state === 'awaiting' && o.token !== token && lockSays(lockOf(o), now).why), here = waiting.find((o) => idOf(o.piece) === piece.id)
        if (here) return here
        if (waiting.length >= 2) return SAYS.two
        // An order that nobody could pay, and one for which somebody has asked for more time, is not one that he has let run out. What the house has promised to a client it does not count either.
        const ranOut = his.filter((o) => o.state === 'expired' && idOf(o.piece) === piece.id && o.linkId && !o.moreTime && Date.parse(o.placedAt ?? '') > now.getTime() - 7 * DAY)
        return ranOut.length >= 2 && hold?.state !== 'held' ? SAYS.twice : null
      }
      const already = await enough()
      if (already) return back(typeof already === 'string' ? already : await waitsAlready(deps, already, data, now), more)

      const order = await make({ deps, site, piece, quote, hold, data, secret: checked.secret, token, sender, mode, room: async (req) => !(await enough(req)) })
      if (order) { await afterwards(deps, order); return to(token, 'place') }
    }
    return (await orderNow(payload, { token })) ? to(token) : back(SAYS.held)
  } catch (e) {
    payload.logger.error(fault(e), 'An order could not be made.')
    // Perhaps this form has made one all the same, now or with an earlier press. That nothing is ordered is only said when that is certain.
    const token = /^v1\.([0-9a-f]{40})\./.exec(sent)?.[1], none = !(e instanceof Unsure) && (!token || (await orderNow(payload, { token }).then((x) => !x, () => false)))
    return back(none ? SAYS.fault : SAYS.unsure)
  }
}

/** The order, its line and its mail, and the hold that steps back for it: all of it or nothing. Null: somebody was faster, or this buyer has enough by now. */
async function make({ deps, site: { s, facts, boutiques }, piece, quote, hold, data, secret, token, sender, mode, room }: { deps: Deps; site: Site; piece: Piece; quote: Quote; hold: Order | null; data: Partial<Order>; secret?: Secret; token: string; sender: string; mode: Order['mode']; room: (req: PayloadRequest) => Promise<boolean> }): Promise<Order | null> {
  const now = deps.now(), at = now.toISOString(), reference = newReference(), copy = pieceCopyOf(piece, { s }), made = copy.madeToOrder, price = quote.price!
  const payBy = quote.byTransfer ? endOfNextWorkingDay(now, boutiques) : new Date(now.getTime() + s.payMinutes * MINUTE), holdUntil = quote.byTransfer ? payBy : new Date(payBy.getTime() + LIMITS.extraHold)
  const terms = [termsFor(piece, quote.ways, facts), ...(made ? [FOR_ME] : [])].join('\n\n')
  try {
    return await together(deps.payload, async (t) => {
      await t.alone([sender, data.phoneClean, data.buyerEmail?.toLowerCase()].filter(Boolean).map((x) => `orders of ${x}`), room)
      if (hold?.state === 'held') await t.move({ id: hold.id, state: 'held', and: [{ holdUntil: { greater_than: at } }] }, { state: 'released', holdsPiece: null })
      const order = await t.make({
        mode, state: 'awaiting', reference, token, title: `${reference}, ${piece.name}`, sender, cameFrom: hold?.id ?? null, piece: piece.id, madeToOrder: made, holdsPiece: made ? null : lockKey(mode, piece.id),
        placedAt: at, payBy: payBy.toISOString(), holdUntil: holdUntil.toISOString(), byTransfer: quote.byTransfer, pieceCopy: copy, priceCopy: price, amount: price.total, needsPan: quote.needsPan, huid: made ? null : (piece.huid ?? null),
        terms: { text: terms, changed: facts.updatedAt ?? at, agreedAt: at }, ...(quote.needsPan && hold?.panProof ? { panProof: hold.panProof, panProofAt: hold.panProofAt } : {}), ...data, ...(secret ? sealedPan(deps.payload, secret) : {}),
      })
      await t.write({ order: order.id, kind: 'step', what: 'place', byWhom: 'Buyer', at })
      await t.write({ ...mailLine(quote.byTransfer ? 'transfer' : 'waiting', 'buyer', now), order: order.id })
      return order
    })
  } catch (e) {
    // The database names one rule, also where two are broken: the one of the reference, of the piece, or of the address when this form came twice.
    if (['reference', 'holdsPiece', 'token'].includes(clashOf(e) ?? '')) return null
    const stands = e instanceof Unsure ? await orderNow(deps.payload, { token }).catch(() => null) : null
    if (stands) return stands.order
    throw e
  }
}
/** The order is made, and from here on nothing may say that it is not. What Razorpay has not answered in ten seconds goes on after the buyer has seen his page. */
async function afterwards(deps: Deps, order: Order) {
  try {
    mailsOut(deps)
    deps.refresh({ piece: order.pieceCopy!.slug })
    if (order.byTransfer) return
    const link = ensureLink(deps, order).then(() => {}, (e) => deps.payload.logger.error({ order: order.id, ...fault(e) }, 'A payment link could not be made.'))
    deps.later(() => link)
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([link, new Promise((go) => { timer = setTimeout(go, 10 * SECOND) })])
    clearTimeout(timer)
  } catch (e) { deps.payload.logger.error({ order: order.id, ...fault(e) }, 'What follows an order could not be done.') }
}

/** Both figures. If neither the piece nor what the house charges was changed since, it can only be the gold rate. */
function priceMoved(piece: Piece, { facts }: Site, { price }: Quote, was: { paise: number; at: number }): string {
  const gold = price!.gold && Date.parse(piece.updatedAt) <= was.at && !(Date.parse(facts.updatedAt ?? '') > was.at), from = money(was.paise), now = money(price!.total)
  return `${gold ? `The gold rate has changed since you opened this page. The price was ${from} and is now ${now}.` : `The price has changed since you opened this page. It was ${from} and is now ${now}.`} You have not paid anything yet. To order at the new price, press Continue again.`
}

// ---- The same buyer ----
const mail = (x?: string | null) => x?.trim().toLowerCase()
const samePhone = (o: Order, x: Partial<Order>) => Boolean(o.phoneClean && o.phoneClean === x.phoneClean), sameMail = (o: Order, x: Partial<Order>) => Boolean(mail(o.buyerEmail) && mail(o.buyerEmail) === mail(x.buyerEmail))
/** The orders with this number or this address, however its letters are written. */
const ordersOf = async (payload: Payload, x: Partial<Order>, mode: Order['mode'], req?: PayloadRequest) => ((await payload.find({
  collection: 'orders', where: { and: [{ mode: { equals: mode } }, { state: { in: ['awaiting', 'expired'] } }, { or: [{ phoneClean: { equals: x.phoneClean } }, { buyerEmail: { contains: x.buyerEmail } }] }] }, sort: '-id', pagination: false, depth: 0, showHiddenFields: true, overrideAccess: true, req,
})).docs as Order[]).filter((o) => samePhone(o, x) || sameMail(o, x))
/** This buyer has an order for this piece already. Whoever has both its number and its address gets the mail with the link once more. */
async function waitsAlready(deps: Deps, o: Order | null, x: Partial<Order>, now: Date): Promise<string | null> {
  if (o?.state !== 'awaiting' || !(samePhone(o, x) || sameMail(o, x))) return null
  if (samePhone(o, x) && sameMail(o, x)) {
    const sent = (await orderNow(deps.payload, { id: o.id }))!.events.filter((e) => e.kind === 'mail' && (e.what === 'waiting' || e.what === 'transfer')), key = `mail:again:${o.id}:${sent.length}`
    if (!sent[0] || Date.parse(sent[0].at) <= now.getTime() - 10 * MINUTE) if (await once(deps, key, (t) => t.write({ ...mailLine(o.byTransfer ? 'transfer' : 'waiting', 'buyer', now), order: o.id, key }))) mailsOut(deps)
  }
  const by = new Date(o.payBy ?? o.holdUntil!)
  return `You have an order for this piece that waits for payment${by > now ? ` until ${o.byTransfer ? `the end of ${weekday(by)}` : near(by, now)}` : ''}. The link was sent to ${masked(o.buyerEmail ?? '')}. If that is not your address, please call us.`
}

/**
 * The form came with the address of an order: sent twice, sent again after going back, or opened to change something. While
 * nobody has paid it gets the new details, at its old price and with its old link. With another e-mail address it moves to
 * a new secret address: the first one may have gone to a stranger. If nothing can be changed any more its page says so.
 */
async function change(deps: Deps, now: OrderNow, values: Record<string, string>, site: Site, back: (says: string | null, x?: Partial<FormState>) => Answer): Promise<Answer> {
  const { payload } = deps, { order: o } = now, at = site.now
  if (can(now, 'change', { kind: 'buyer' }, site) !== true) return to(o.token)
  const ways = waysOf(o.amount!, site.s), typed = ['pan', 'panName', 'bornDay', 'bornMonth', 'bornYear'].some((box) => values[box]?.trim()), proven = o.panProof && o.panProof !== 'pan'
  const checked = checkForm(values, { madeToOrder: Boolean(o.madeToOrder), needsPan: Boolean(o.needsPan) && !proven && (typed || !o.panSealed), ways, boutiques: site.boutiques, now: at, limit: idThreshold(site) })
  values.sure = sureOf(values)
  if ('errors' in checked) return back(null, {
    errors: checked.errors, quote: { price: o.priceCopy!, needsPan: Boolean(o.needsPan), why: null, gaps: [], until: null, ways, byTransfer: Boolean(o.byTransfer) },
    seal: seal({ mode: o.mode, piece: o.pieceCopy!.id, token: o.token, from: null, paise: o.amount!, at: at.getTime() - OPEN_FOR }, payload.secret),
  })
  const { data, secret } = checked, isPan = secret && openedPan(payload, o.panSealed) === secret.pan && openedPan(payload, o.dobSealed) === secret.born
  const differs = (row: Order) => Object.entries(data).some(([box, value]) => idOf(row[box as keyof Order]) !== (value ?? null))
  if (!differs(o) && (!secret || isPan)) return to(o.token, 'place')
  const moved = !sameMail(o, data), token = moved ? newToken() : o.token
  const row = await moveOrder(payload, { id: o.id, state: 'awaiting', and: [{ token: { equals: o.token } }, { payBy: { greater_than: at.toISOString() } }, { paymentId: { exists: false } }, { or: [{ attempt: { exists: false } }, { attempt: { equals: 'failed' } }] }] },
    { ...data, ...(secret && !isPan ? { ...sealedPan(payload, secret), panProof: null, panProofAt: null } : {}), ...(moved ? { token } : {}) },
    [{ kind: 'step', what: 'change', byWhom: 'Buyer', at: at.toISOString() }, ...(moved ? [mailLine(o.byTransfer ? 'transfer' : 'waiting', 'buyer', at)] : [])])
  if (row && moved) mailsOut(deps)
  if (row) return to(token, moved ? 'moved' : 'change')
  // Pressed twice: the other press has written the same. Otherwise the page of the order says what has happened to it.
  const since = (await orderNow(payload, { id: o.id }))?.order
  return since && !differs(since) ? to(since.token, moved ? 'moved' : 'change') : to(o.token)
}
