import { towns } from '../contact'
import { oneLine } from '../text'
import type { Boutique, Facts, Order, Piece, Site, TextName } from './contract'
import { addWorkingDays, callDay } from './days'
import { waysOf } from './quote'
import { LIMITS, returnUntil } from './rules'
import { clock, day, moment, money, near, shortDay } from './words'

/** The terms beside the price as the house begins with them: for a ready piece, and for one that is made to order. The owner can change both in the admin. */
export const TERMS = {
  ready: 'The price includes GST and insured delivery within India. You can cancel without charge until we pack the piece. You can also return it if you change your mind: tell us within 7 days of delivery. Trying it on is fine; it must not have been worn beyond that, and its certificate, if it has one, comes back with it. We have it collected at an address in India, insured, at our cost, or you bring it to a boutique, and we refund what you paid. If it is faulty, not as described, or later than promised, you choose: we repair it, replace it if we can, or take it back and refund you in full. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
  made: 'The price includes GST and insured delivery within India. This piece is made for you. You can cancel it without charge until we write to you that work has begun, at the earliest 24 hours after your payment. From then on you can no longer cancel or return it because you change your mind. If it is faulty, not what we agreed, or later than the promised date, you choose: we repair it, replace it if we can, or take it back and refund you in full. If we have to wait for your answer about the size or your PAN, we write to you with a new date. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
}
/** The same while pieces can only be collected. Then nothing that is not true may be said of a courier. */
const COLLECTED = {
  ready: 'The price includes GST. You collect the piece at a boutique. You can cancel without charge until you have collected it. You can also return it if you change your mind: tell us within 7 days after that. Trying it on is fine; it must not have been worn beyond that, and its certificate, if it has one, comes back with it. You bring it to a boutique, or call us and we collect it at our cost, and we refund what you paid. If it is faulty, not as described, or later than promised, you choose: we repair it, replace it if we can, or take it back and refund you in full. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
  made: TERMS.made.replace('The price includes GST and insured delivery within India.', 'The price includes GST. You collect the piece at a boutique.'),
}
const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b
/** The terms that hold for this piece. What the owner has written stands as it is; the words the house began with follow the ways a piece can go. */
export function termsFor(piece: Pick<Piece, 'availability'>, ways: ('courier' | 'collect')[], facts: Pick<Facts, 'orderTerms' | 'madeToOrderTerms'>): string {
  const [kind, own] = piece.availability === 'made-to-order' ? (['made', facts.madeToOrderTerms] as const) : (['ready', facts.orderTerms] as const)
  return own?.trim() && !same(own, TERMS[kind]) ? own : (ways.includes('courier') ? TERMS : COLLECTED)[kind]
}
/** What the owner has written in place of the words the house began with. */
export const ownTerms = (facts: Pick<Facts, 'orderTerms' | 'madeToOrderTerms'>) => ([['ready', facts.orderTerms], ['made', facts.madeToOrderTerms]] as const).flatMap(([kind, own]) => (own?.trim() && !same(own, TERMS[kind]) ? [own] : []))

/** The reason of an order that staff cancelled because the buyer wanted it. He then reads that, and not that the house has to cancel. */
export const AS_ASKED = 'As you asked'

// ---- What the sentences are made of ----
const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : x)
export const boutique = (site: Pick<Site, 'boutiques'>, x: number | { id: number } | null | undefined): Boutique | undefined => site.boutiques.find((b) => b.id === idOf(x))
/** The name of whoever sells. Only a trial can be made before it is entered, and then every text says that it is missing. */
export const legalName = (s: Site['s']) => s.legalName?.trim() || '(legal name not entered yet)'
/** "Kochi or Calicut". */
export const either = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}` : (parts[0] ?? ''))
/** What somebody has typed, on one line and with a full stop. The lines of a list are told apart by a semicolon. */
const asSentence = (typed?: string | null) => { const t = (typed ?? '').split('\n').map(oneLine).filter(Boolean).reduce((all, line) => (all ? `${all}${/[.?!,;:]$/.test(all) ? '' : ';'} ${line}` : line), ''); return !t || /[.?!…]["”’)]?$/.test(t) ? t : `${t}.` }
const capital = (t: string) => t.replace(/^./u, (c) => c.toUpperCase())
export const pieceName = (o: Order | null) => o?.pieceCopy?.name ?? 'the piece'
/**
 * Whom a buyer can call about his order: the colleague who looks after it, in his boutique. While nobody has taken it, the
 * boutique that has the piece, and for a piece made to order every one of them.
 */
export function toCall(site: Pick<Site, 'boutiques'>, o: Order | null): { who: string; name: string | null; place: string; phone: string }[] {
  const name = o?.handler && typeof o.handler === 'object' ? o.handler.name?.trim() || null : null, there = boutique(site, o?.handlerAt) ?? (o?.madeToOrder ? undefined : boutique(site, o?.pieceCopy?.liesAt))
  return (there ? [there] : site.boutiques).map((b) => ({ who: name ?? `our boutique in ${b.locality}`, name, place: b.locality, phone: b.phone }))
}
const callThem = (site: Site, o: Order | null) => toCall(site, o).map((c) => `${c.who}: ${c.phone}`).join(', or ')
/** The day an unpaid order would be promised for, if it were paid now. */
const promised = (site: Site, o: Order | null, given?: string) => new Date(given ?? o?.promisedBy ?? site.now.getTime() + (o?.pieceCopy?.days ?? site.s.deliveryDays) * 24 * 3600_000)

type Said = { site: Site; o: Order | null; x: Record<string, string> }
/** Whether the house can send a courier for a piece of this price, also to fetch it back. */
const courier = ({ site, o, x }: Said) => waysOf(o?.amount ?? Number(x.paise ?? 0), site.s).includes('courier')
/** Whether this buyer collects his piece: as he has chosen, or because there is no other way. */
const collects = (c: Said) => (c.o?.delivery ? c.o.delivery === 'collect' : Boolean(c.x.at) || !courier(c))
const lateMoney = ({ o }: Said) => `Your bank confirmed your payment of ${money(o?.paidAmount ?? o?.amount ?? 0)} to us only at ${moment(new Date(o?.knownAt ?? o?.paidAt ?? 0))}, after the time had ended`
const TOO_LATE: Record<string, string> = { sold: 'had been sold', off: 'could no longer be sold', 'let-go': 'was no longer reserved for you' }
const TEXTS: Record<TextName, (c: Said) => string> = {
  ways: ({ site, o, x }) => `You pay by net banking or with a card of a bank in India${(o?.amount ?? Number(x.paise ?? Infinity)) <= site.s.upiLimit * 100 ? ', or by UPI' : ''}. A card issued abroad does not work here. If you live abroad, you can pay from your NRE or NRO account, if your bank allows it, or somebody in India can order for you.`,
  seller: ({ site: { s, boutiques } }) => `You buy from ${legalName(s)}${boutiques.length ? `, with ${boutiques.length === 1 ? 'a boutique' : 'boutiques'} in ${towns(boutiques)}` : ''}.`,
  pan: ({ site }) => `The law asks for your PAN when an order comes to more than ${money((site.facts.idThreshold ?? 200000) * 100)}. This also holds for orders that belong together.`,
  hold: () => 'Ask us whether we can hold it for you. Until we have answered, anybody can buy it.',
  by: (c) => {
    const { site, o, x } = c, at = x.at ?? boutique(site, o?.collectAt)?.locality ?? either([...new Set(site.boutiques.map((b) => b.locality))])
    return `${collects(c) ? `ready for you${at ? ` at ${at}` : ''}` : `with ${x.to || o?.recipientName?.trim() || 'you'}`} by ${day(promised(site, o, x.date))} at the latest`
  },
  refund: ({ site, o, x }) => {
    const what = o?.refundDue != null && o.refundDue !== o.paidAmount ? money(o.refundDue) : 'The full amount', to = o?.byTransfer ? 'account your transfer came from' : 'account or card you paid from'
    if (x.left) return `${what} is on its way back to the ${to}.`
    // What the bank decides on goes back through the bank, or not before it has decided. So no day can be named.
    if (o?.dispute === 'open') return 'Your bank is looking into this payment. When it has decided, the money comes back to you: through your bank, or from us.'
    if (o?.dispute === 'lost') return 'The dispute about your payment is settled, and the money goes back to the account or card you paid from.'
    const by = o?.refundBy ? new Date(o.refundBy) : addWorkingDays(site.now, LIMITS.refundWorkingDays, site.boutiques)
    return `${what} goes back to the ${to}. We start the refund by ${shortDay(by)}. Your bank then needs up to ${site.s.refundDays} working days to show it.`
  },
  bank: () => 'With UPI and cards the bank returns the money within 5 days, and after that owes you ₹100 for each day. With net banking it can take longer; please ask your bank.',
  parcel: (c) => (!collects(c) ? 'Please have a photo identity card ready. Only the courier at your door asks for the code of the parcel. Refuse the parcel if the seal is broken, and film the opening. It helps us both if something is wrong; your rights do not depend on it.' : ''),
  mind: (c) => {
    const until = c.o && returnUntil(c.o)
    return until ? `If you change your mind, tell us by ${shortDay(until)}. Trying it on is fine; it must not have been worn beyond that${c.o!.pieceCopy?.certificate ? ', and its certificate comes back with it' : ''}. ${courier(c) ? 'We collect it at an address in India, insured, at our cost' : 'Bring it back to a boutique, or call us and we collect it at our cost'}, and refund what you paid.` : ''
  },
  fault: () => 'If it is faulty or not as described, tell us, also later. You choose: we repair it, replace it if we can, or take it back and refund you in full. It costs you nothing.',
  late: ({ o }) => (o?.promisedFirst ? `We promised your piece by ${day(new Date(o.promisedFirst))} and have not kept that date. You can wait for it, or cancel and get the full amount back.` : ''),
  never: () => 'We never call to ask for a card number, a one-time code or a second payment.',
  accepted: ({ o }) => `Your bank confirmed your payment late. ${o?.madeToOrder ? 'Your' : 'The piece is still here, so your'} order stands.`,
  waits: (c) => {
    const until = c.x.until ?? (c.o?.nextAskAt && new Date(Date.parse(c.o.nextAskAt) - 60_000).toISOString())
    return `${lateMoney(c)}. Someone else is buying the piece at the moment${until ? `, until ${near(new Date(until), c.site.now)}` : ''}. If it becomes free again, it is yours. If not, the full amount goes back to you. We write to you as soon as we know. Please do not pay again.`
  },
  'too late': (c) => `${lateMoney(c)}, and by then the piece ${TOO_LATE[c.x.why] ?? TOO_LATE['let-go']}. ${TEXTS.refund(c)} We will call you ${callDay(c.site.now, c.site.boutiques)}. We are sorry.`,
  'run out': ({ o }) => `If your bank has taken the money after all, your order becomes valid again${o?.madeToOrder ? '' : ' as long as the piece is free'}, and we write to you at once.${o?.madeToOrder ? '' : ' If it is not free, the full amount goes back to you.'}`,
  ended: ({ o, x }) => `We had to end your order for ${pieceName(o)}${x.reason?.trim() ? `: ${asSentence(x.reason)}` : '.'} Nothing has been charged. Please call us if you would still like this piece.`,
  begun: (c) => `We make: ${asSentence(c.o?.agreed)} If anything here is not right, tell us today. We have been bound since you paid. Now you are bound too: you can no longer cancel because you change your mind. The piece is ${TEXTS.by(c)}.`,
  cancelled: (c) => c.x.reason === AS_ASKED ? `Your order for ${pieceName(c.o)} is cancelled, as you asked. ${TEXTS.refund(c)}` : `We have to cancel your order for ${pieceName(c.o)}, and we are sorry. ${[capital(asSentence(c.x.reason)), TEXTS.refund(c)].filter(Boolean).join(' ')} If you would like another of our pieces instead, call ${callThem(c.site, c.o)}.`,
  returning: (c) => {
    const { site, o } = c, asked = o?.returnAskedAt
    if (!asked) return ''
    const until = returnUntil(o), why = o.returnWhy ?? 'mind', under = o.state === 'sent', unseen = under && !o.deliveredAt, wish = o.returnWish ? `, and that you would like ${{ repair: 'a repair', replace: 'another one', money: 'your money back' }[o.returnWish]}` : ''
    const said = why === 'mind' ? `you ${unseen ? 'no longer want' : 'want to return'} the piece.${until && Date.parse(asked) <= until.getTime() ? ' That is in time.' : ''}` : `the piece ${{ fault: 'is faulty', different: 'is not as described', late: unseen ? 'is late' : 'came after the promised date', lost: 'did not arrive' }[why]}${wish}.`
    if (under) return `You told us on ${day(new Date(asked))} that ${said} It is still on its way, and we try to stop it. If it comes all the same, please refuse the parcel. You get the full amount back.`
    return `You told us on ${day(new Date(asked))} that ${said} ${courier(c) ? `We send an insured courier to collect it and call you ${callDay(site.now, site.boutiques)} to agree the day. It costs you nothing.` : 'Please bring it to a boutique, or call us and we collect it at our cost.'} Please send no jewellery by ordinary post: it is not insured.`
  },
  repair: ({ site, o }) => { const [who] = toCall(site, o); return o?.repairSince ? `Your piece came to us on ${day(new Date(o.repairSince))} to be ${o.returnWish === 'replace' ? 'replaced' : 'repaired'}. It costs you nothing.${who?.name ? ` ${who.name} looks after it: ${who.phone}.` : ''} We will write to you when it leaves us again.` : '' },
  held: ({ site, o }) => (o?.holdUntil ? `We hold ${pieceName(o)} for you until ${clock(new Date(o.holdUntil))}. You can see it and buy it here, come to the boutique, or call us. ${toCall(site, o)[0]?.name ?? 'We'} can help you on the telephone while you fill in the form.` : ''),
  next: (c) => {
    const { site, o } = c, by = TEXTS.by(c)
    if (o?.madeToOrder) return `We call you about the size and your wishes. When work begins, you get an e-mail that says what we make. The finished piece is ${['exempt', 'no-gold'].includes(o.pieceCopy?.hallmark ?? '') ? '' : 'hallmarked, and is '}${by}.`
    if (collects(c)) return `We check the piece and put it aside for you. You get an e-mail when it is ready, ${o?.pieceCopy?.liesAt && o.pieceCopy.liesAt === idOf(o.collectAt) ? 'usually within 2 working days, ' : ''}by ${day(promised(site, o))} at the latest.`
    const who = toCall(site, o)
    return `We check the piece, pack it and hand it to an insured courier. Before it leaves, ${who[0]?.name ?? 'somebody from our boutique'} calls you or writes on WhatsApp from ${either(who.map((w) => w.phone))}. It is ${by}.`
  },
}
/**
 * One of the sentences that stand in several places, on pages and in mails (13.1), or `next`: what happens after payment
 * (13.7). It is empty where it would not be true, such as the one about the parcel for somebody who collects his piece.
 *
 * What the order does not say itself comes in `x`: `paise` while there is no order (ways, by); `date` (ISO), `at` ("Kochi")
 * and `to` ("Deepa") for `by`; `until` (ISO), the end of the other hold, for `waits`; `why`, that is sold, off or let-go, for
 * `too late`; `reason`, as staff typed it, for `ended` and `cancelled`; `left` for `refund` and `cancelled` when all of the
 * money has gone back before the order was ended.
 */
export const text = (name: TextName, site: Site, order: Order | null, x: Record<string, string> = {}): string => TEXTS[name]({ site, o: order, x })
