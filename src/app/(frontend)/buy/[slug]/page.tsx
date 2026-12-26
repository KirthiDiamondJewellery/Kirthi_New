import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { AskUs } from '@/components/shop/AskUs'
import { BuyForm } from '@/components/shop/BuyForm'
import { ThePiece, Trial } from '@/components/shop/ThePiece'
import { bySlug, cms, goldRate, lockedPieces, seller, settings, shop, shopTitle } from '@/lib/cms'
import { askAbout } from '@/lib/contact'
import { dayInWords } from '@/lib/india'
import type { Lock, Order, Quote, Site } from '@/lib/orders/contract'
import { endOfNextWorkingDay } from '@/lib/orders/days'
import { inTheWay, pieceCopyOf, quoteOf, waysOf } from '@/lib/orders/quote'
import { can, orderNow, rootOf } from '@/lib/orders/rules'
import { seal } from '@/lib/orders/seal'
import { legalName, termsFor, text } from '@/lib/orders/texts'
import { near, weekday } from '@/lib/orders/words'
import { officerOf, pagesOf } from '@/lib/selling'
import { addressLine, tie } from '@/lib/text'
import { sendOrder } from './action'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string | string[] }> }

const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : x)
const row = async (from?: string | string[]) => (typeof from === 'string' ? orderNow(await cms(), { token: from }) : null)

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, { from }, s] = await Promise.all([params, searchParams, settings()])
  const name = (await bySlug('pieces', slug))?.name ?? (await row(from))?.order.pieceCopy?.name
  return { title: { absolute: name ? `Order ${name}, ${s.name}` : s.name }, robots: { index: false, follow: false } }
}

/** Why a piece cannot be bought just now, in one sentence (13.3). */
function whyNot({ why, until }: Quote, lock: Lock | null, site: Site): string {
  const { s, now } = site
  switch (why) {
    case 'enquiry': return 'This piece is sold by enquiry. Please ask us.'
    case 'sold': return 'This piece has been sold. Ask us for one like it.'
    case 'held': return !until ? 'This piece is held at the moment. Please ask us.' : lock?.state === 'held' ? `This piece is held for a client until ${near(until, now)}. Please ask us.` : `Someone else is buying this piece at the moment. It may become free again at ${near(until, now)}. If you are that buyer, the link to your order is in your e-mail.`
    case 'no-rate': case 'rate-held': return 'We are confirming today’s gold rate. Please ask us for today’s price.'
    case 'above-limit': return `At this price we take payment at a boutique${s.bankDetails?.trim() ? ' or by bank transfer' : ''}. ${text('hold', site, null)}`
    case 'incomplete': return 'This piece cannot be bought online yet. Please ask us.'
    default: return 'Online buying is closed at the moment. Please ask us about this piece.'
  }
}

/**
 * What somebody has told us in an earlier order, box by box. PAN and date of birth never come back. An order that is paid
 * keeps street, telephone and e-mail to itself, here as on its own page: its address may have been passed on.
 */
function told(o: Order, same: boolean): Record<string, string> {
  const paid = Boolean(o.number)
  const known: Record<string, string | null | undefined> = {
    name: o.buyerName, delivery: o.delivery, boutique: idOf(o.collectAt)?.toString(), otherCollects: o.otherCollects, who: o.recipientName ? 'other' : 'self', recipientName: o.recipientName, pin: o.pin, town: o.town, state: o.stateCode,
    ...(paid ? {} : { email: o.buyerEmail, phone: o.buyerPhone, reach: o.reach, recipientPhone: o.recipientPhone, ownAddress: o.ownAddress, addressLine: o.addressLine, locality: o.locality, landmark: o.landmark }),
    ...(same ? { wishes: o.wishes } : {}),
  }
  return Object.fromEntries(Object.entries(known).flatMap(([box, value]) => (value ? [[box, value]] : [])))
}

/** The name of a piece that was on the site once and is not there any more. */
async function gone(slug: string) {
  const payload = await cms(), { docs: [old] } = await payload.find({ collection: 'pieces', where: { slug: { equals: slug } }, limit: 1, depth: 0, select: { name: true } })
  return old && (await payload.countVersions({ collection: 'pieces', where: { and: [{ parent: { equals: old.id } }, { 'version._status': { equals: 'published' } }] } })).totalDocs ? old : null
}

/**
 * The form of a piece (13.3). `?from=` names an order: one that still waits is changed here, a client’s hold or an order
 * that has run out goes on as a new one, and an order for another piece only fills in the fields.
 */
export default async function Buy({ params, searchParams }: Props) {
  const [{ slug }, { from }] = await Promise.all([params, searchParams])
  const [payload, piece, found, site, open, rate, title] = await Promise.all([cms(), bySlug('pieces', slug), row(from), seller(), shop(), goldRate(), shopTitle()])
  const { s, facts, now } = site, earlier = found?.order.mode === open.mode ? found : null
  const own = earlier && (piece ? idOf(earlier.order.piece) === piece.id : earlier.order.pieceCopy?.slug === slug) ? earlier : null, order = own?.order
  // His order goes on where it is, unless it still waits and may be changed, or has ended without money.
  const waits = order?.state === 'awaiting' && can(own!, 'change', { kind: 'buyer' }, site) === true
  if (order && !waits && (own!.next || order.number || order.paymentId || !['held', 'released', 'expired', 'cancelled'].includes(order.state))) redirect(`/order/${(own!.next ?? order).token}`)

  const old = piece || waits ? null : await gone(slug)
  if (!piece && !waits && !old) notFound()
  const back = <Link className="back mono" href={piece ? `/shop/${slug}` : '/shop'}><span aria-hidden="true">&larr;</span> {piece ? 'Back to the piece' : title}</Link>
  const enquiry = { 'data-piece-name': piece?.name ?? old?.name, 'data-piece-id': piece?.id ?? old?.id, 'data-ask': piece ? askAbout(piece.name, `${site.url}/shop/${slug}`) : undefined }
  const refusal = (says: string) => (
    <>
      <div className="page-head"><div className="wrap">{back}<h1>{tie(piece?.name ?? old!.name, 'title')}</h1></div></div>
      <section className="wrap">
        {piece ? <ThePiece copy={pieceCopyOf(piece, open)} named /> : null}
        <p className="says">{tie(says)}</p>
        <p className="actions"><a className="btn primary" href={`/contact?piece=${piece?.id ?? old!.id}`} rel="nofollow" data-open="enquire" data-context="piece">Enquire about this piece</a></p>
      </section>
    </>
  )
  if (!piece && !waits) return <article className="buying" data-ground="stone" {...enquiry}>{refusal('This piece is no longer on the site. Please ask us.')}<AskUs /></article>

  // A client's hold, or the hold that an order of his has come from, is not in his own way.
  const root = !order || waits ? null : order.cameFrom ? ((await orderNow(payload, { id: rootOf(order) }))?.order ?? null) : order
  const lock = inTheWay((await lockedPieces(open.mode)).get(piece?.id ?? 0) ?? null, root, now)
  // An order that waits keeps the price it was made for.
  const quote: Quote = waits ? { price: order.priceCopy as Quote['price'], needsPan: Boolean(order.needsPan), why: null, gaps: [], until: null, ways: waysOf(order.amount ?? 0, s), byTransfer: Boolean(order.byTransfer) }
    : quoteOf({ piece: piece!, rate, facts, shop: open, lock, hold: root?.state === 'held', now })
  const { price, ways } = quote, made = piece ? piece.availability === 'made-to-order' : Boolean(order?.madeToOrder), copy = waits ? order.pieceCopy! : pieceCopyOf(piece!, open), huid = waits ? order.huid : piece!.huid
  const values = earlier ? told(earlier.order, Boolean(own)) : {}, sends = ways.includes('courier'), asksPan = quote.needsPan && !(waits ? order : root)?.panProof
  const officer = officerOf(site.house), privacy = (await pagesOf(payload, s)).find((p) => p.field === 'privacyPage')?.path ?? null, numbers = site.boutiques.map((b) => `${b.locality} ${b.phone}`).join(', ')
  // Somebody who has nothing left to type may send the form at once. It counts as opened three seconds ago.
  const sealed = price ? seal({ mode: open.mode, piece: piece?.id ?? copy.id, token: waits ? order.token! : null, from: waits || !order ? null : order.token!, paise: price.total, at: now.getTime() - (earlier ? 3000 : 0) }, payload.secret) : null

  return (
    <article className="buying" data-ground="stone" {...enquiry}>
      <Trial mode={open.mode} />
      <BuyForm action={sendOrder.bind(null, slug)} first={{ values, errors: {}, form: null, quote, seal: sealed, n: 0 }} made={made} asksPan={asksPan}
        boutiques={site.boutiques.map((b) => ({ id: b.id, name: `${b.locality}, ${addressLine(b)}` }))}
        said={{
          pan: `${text('pan', site, null)} We check it on the tax department’s page and print it on your bill. We never write it in an e-mail. If you would rather not type it here, call us: ${numbers}. If you live abroad and have a PAN, please give it. If you have none, call us before you order.`,
          terms: termsFor({ availability: made ? 'made-to-order' : 'ready' as never }, ways, facts), stored: waits ? (order.panTail ?? null) : null, tooDear: !sends && waysOf(0, s).includes('courier'),
          press: waits ? null : `When you press Continue, ${quote.byTransfer ? `we hold the piece for you until the end of ${weekday(endOfNextWorkingDay(now, site.boutiques))}, for your bank transfer.` : `${made ? 'the price stands' : 'we hold the piece for you'} for ${s.payMinutes} minutes while you pay. You can ask for more time.`}`,
          notice: { seller: [legalName(s), s.headOffice?.replace(/\s*\n\s*/g, ', ')].filter(Boolean).join(', '), panDays: s.keepPanDays, officer: officer ? `${officer.name}, ${officer.email}` : null, privacy },
        }}
        head={<div className="page-head"><div className="wrap">{back}<h1>Order {tie(copy.name, 'title')}</h1><p className="sub">Step 1 of 3: your details.</p></div></div>}
        piece={<ThePiece copy={copy} />}
        applies={price ? <div className="applies">
          {price.gold ? <p>Price for {dayInWords(price.gold.rateDate)}, at that day&rsquo;s gold rate.</p> : null}
          {huid ? <p>Hallmark: HUID {huid}. You can check it in the BIS Care app.</p> : null}
          {copy.certificate ? <p>Certificate: {copy.certificate}</p> : null}
          <p>{tie(`If you pay today, the piece is ${text('by', site, null, { paise: `${price.total}`, date: new Date(now.getTime() + copy.days * 86_400_000).toISOString() })}.`)}</p>
          <p>{tie(text('ways', site, null, { paise: `${price.total}` }))}</p>
        </div> : null}
        refusal={quote.why ? refusal(whyNot(quote, lock, site)) : null} />
      <AskUs hold={!made && !waits && !['sold', 'held'].includes(quote.why ?? '')} />
    </article>
  )
}
