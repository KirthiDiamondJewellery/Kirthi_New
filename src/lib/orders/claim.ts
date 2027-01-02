import { fullNumber } from '../contact'
import { modeNow, siteNow } from '../selling'
import { fault } from '../fault'
import { oneLine } from '../text'
import type { Actor, Deps, Order, Piece, Said, SaidCode, Site } from './contract'
import { mailLine, mailsOut } from './events'
import { mailIn } from './form'
import { pieceCopyOf } from './quote'
import { canClaim, clashOf, holderOf, lockKey, newReference, newToken, orderNow, STEPS, together } from './rules'
import { settle } from './settle'
import { afterFault, follow, no, one, plain, sign, word, words, wrong } from './steps'

/**
 * The steps on a piece that lies in a boutique (7.3): sold, held for a client, longer, given back. The house and the site
 * want the same lock, so whoever is first has it. What a person has promised to a client, no clock takes back.
 */
const SECOND = 1000, HOUR = 3600 * SECOND, DAY = 24 * HOUR
type Staff = Extract<Actor, { kind: 'staff' }>
type X = { typed: Record<string, string>; by: Staff; site: Site; at: Date; iso: string; holder: Order | null }
type Change = { data: Partial<Order>; note?: string | null }

/** The payment of a link that somebody has made by hand. Its number is copied whole, or not at all. */
const paid = (typed: X['typed']) => { const paymentId = typed.payment?.trim(); return !paymentId ? {} : /^pay_[A-Za-z0-9]{14,40}$/.test(paymentId) ? { paymentId } : null }
const letGo = ({ iso }: X): Change => ({ data: { state: 'released', holdsPiece: null, closedAt: iso } })
/** A list names the boxes that are empty or wrong. */
const DO: Record<string, (x: X) => Change | string[]> = {
  sold: ({ typed }) => { const payment = paid(typed), note = words(typed.note), bad = wrong({ note: !typed.note?.trim() || note, payment }); return bad.length ? bad : { data: { state: 'sold', ...payment }, note } },
  hold: ({ typed, by, site, at, iso }) => {
    const buyerName = word(typed.name), buyerPhone = oneLine(typed.phone), phoneClean = fullNumber(buyerPhone), buyerEmail = mailIn(typed), proof = one(typed.proof, ['form97', 'abroad'])
    // Whether somebody has to give a PAN is not for everybody to say.
    const says = by.role !== 'contributor' && Boolean(typed.proof), bad = wrong({ name: buyerName, phone: phoneClean, email: !typed.email?.trim() || buyerEmail, proof: !says || proof })
    return bad.length ? bad : { data: { state: 'held', buyerName, buyerPhone, phoneClean, buyerEmail, holdUntil: new Date(at.getTime() + site.s.clientHours * HOUR).toISOString(), ...(says ? { panProof: proof, panProofAt: iso } : {}) } }
  },
  // How long the row is kept counts from its last change, and this way of writing does not note it.
  'sold-to-client': ({ typed, iso }) => { const payment = paid(typed); return payment ? { data: { state: 'sold', holdUntil: null, updatedAt: iso, ...payment } } : ['payment'] },
  'still-here': letGo,
  'end-hold': letGo,
  longer: ({ holder, at }) => ({ data: { holdUntil: new Date(Math.max(at.getTime(), Date.parse(holder?.holdUntil ?? '') || 0) + DAY).toISOString() } }),
}
/** What has to be the same if a second press is to count as the first one. The state as well: sold and put back again, the piece may have gone to somebody else since. */
const SAME = ['state', 'paymentId', 'buyerName', 'phoneClean', 'buyerEmail'] as const

async function press(deps: Deps, id: number, name: string, typed: X['typed'], by: Actor): Promise<Said> {
  const { payload } = deps, act = Object.hasOwn(DO, name) ? DO[name] : null
  if (!act || by.kind !== 'staff') return no('not-now')
  const site = await siteNow(payload, deps.now()), at = site.now, iso = at.toISOString(), mode = modeNow(), begins = name === 'sold' || name === 'hold', yes = (order: Order): Said => ({ ok: true, order, code: name as SaidCode })
  /** The row on which the same person has pressed the same for this piece a moment ago. */
  const before = async () => {
    const { docs: [e] } = await payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'step' } }, { what: { equals: name } }, { by: { equals: by.id } }, { 'order.piece': { equals: id } }, { at: { greater_than: new Date(at.getTime() - 10 * SECOND).toISOString() } }] }, sort: '-id', limit: 1, depth: 0, overrideAccess: true })
    return e ? ((await orderNow(payload, { id: plain(e.order) as number }))?.order ?? null) : null
  }
  for (let round = 0; round < 3; round++) {
    const [piece, holder] = await Promise.all([payload.findByID({ collection: 'pieces', id, depth: 1, overrideAccess: true, disableErrors: true }) as Promise<Piece | null>, holderOf(payload, id, mode)])
    // Asked afterwards: both are written at once, so whoever has seen the new holder finds the press that made him. Side by side the older answer could come with the newer one.
    const last = await before()
    // An unpaid order whose time is over goes first. Only Razorpay can say that nobody has paid, also when it did not know a moment ago.
    if (begins && !round && holder?.state === 'awaiting' && !holder.byTransfer && Date.parse(holder.holdUntil ?? '') <= at.getTime()) { await settle(deps, holder.id, 'timer'); continue }
    const made = act({ typed, by, site, at, iso, holder }), may = begins && (!piece || piece.availability === 'made-to-order') ? 'not-now' : canClaim(holder, name, by, at)
    // Pressed twice it is done once, and the second press gets the answer of the first. "Longer" would go on for ever.
    if (last && 'data' in made && (may !== true || (name === 'longer' && last.id === holder?.id)) && SAME.every((box) => !(box in made.data) || plain(last[box]) === (made.data[box] ?? null))) return yes(last)
    if (may !== true) return no(may)
    // A colleague has given the same at the same moment. The time that this person saw is another one by now.
    if (round && name === 'longer') return no('changed-meanwhile')
    if (!('data' in made)) return no('missing', made)
    const { data, note } = made, { paymentId } = data, reference = newReference()
    const alarm = paymentId && (await payload.find({ collection: 'order-events', where: { and: [{ key: { equals: `alarm:unknown-money:${paymentId}` } }, { doneAt: { exists: false } }] }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
    let row: Order | null = null
    try {
      row = await together(payload, async (t) => {
        const row = begins
          ? await t.make({ mode, reference, token: newToken(), title: `${reference}, ${piece!.name}`, piece: id, madeToOrder: false, holdsPiece: lockKey(mode, id), pieceCopy: pieceCopyOf(piece!, site), huid: piece!.huid ?? null, ...data })
          : await t.move({ id: holder!.id, state: 'held', and: [{ holdUntil: { equals: holder!.holdUntil } }] }, data)
        await t.write({ order: row.id, kind: 'step', what: name, at: iso, ...sign(by), text: note ?? undefined })
        if (name === 'hold' && row.buyerEmail) await t.write({ ...mailLine('client-hold', 'buyer', at), ...sign(by), order: row.id })
        if (alarm) await t.close({ id: alarm.id })
        return row
      })
    } catch (e) {
      const clash = clashOf(e)
      // One payment pays one piece.
      if (clash === 'paymentId') return no('missing', ['payment'])
      if (clash !== 'holdsPiece' && clash !== 'reference') throw e
    }
    // Somebody was faster: who has it now?
    if (!row) continue
    await follow({ deps, o: row, name }, () => { mailsOut(deps); deps.refresh(row.state === 'sold' ? 'site' : { piece: row.pieceCopy!.slug }) })
    return yes(row)
  }
  return no('changed-meanwhile')
}

/** One step on a piece. `input` has the names of the boxes of 7.3. It never throws for something a person can meet. */
export async function claim(deps: Deps, pieceId: number, name: string, input: Record<string, string>, by: Actor): Promise<Said> {
  const from = deps.now()
  try { return await press(deps, pieceId, name, input, by) } catch (e) {
    // The message of such a fault can repeat what was typed. Its kind is enough.
    deps.payload.logger.error({ piece: pieceId, step: STEPS.find((r) => r.step === name)?.step, ...fault(e) }, 'A step on a piece could not be made.')
    return afterFault(deps, e, { 'order.piece': { equals: pieceId } }, name, by, from)
  }
}
