import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache, type ReactNode } from 'react'
import { AskUs, Callable } from '@/components/shop/AskUs'
import { Closed, moneyLines, OrderCard, Seller, Step, Terms, ThePrice } from '@/components/shop/OrderCard'
import { OrderWatch } from '@/components/shop/OrderWatch'
import { answer, type Case, caseOf, holdGoesOn, isOver, markOf, PAYS, says } from '@/components/shop/says'
import { allOf, ThePiece, Trial } from '@/components/shop/ThePiece'
import { cms, seller, shop } from '@/lib/cms'
import { offerFor } from '@/lib/offer'
import type { Order, OrderNow, Site } from '@/lib/orders/contract'
import { pieceCopyOf } from '@/lib/orders/quote'
import { can, LABEL, LIMITS, orderNow } from '@/lib/orders/rules'
import { boutique, text } from '@/lib/orders/texts'
import { clock, day, money, near } from '@/lib/orders/words'
import { RAZORPAY_CONTACT } from '@/lib/selling'
import { stateName } from '@/lib/states'
import { street, tie } from '@/lib/text'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ said?: string | string[] }> }

/** In these cases the buyer is asked to pay, now or in a moment. In the others he has perhaps paid already. */
const ASKED: Case[] = [...PAYS, 'no-link']
const idOf = (x: number | { id: number } | null | undefined) => (x && typeof x === 'object' ? x.id : x)
/** The order, and for a client’s hold the order it has become. Once that one is paid the hold is closed, and only whoever has the piece then can tell that it came from there. */
const read = cache(async (token: string): Promise<OrderNow | null> => {
  const payload = await cms(), x = await orderNow(payload, { token })
  if (x?.order.state !== 'released' || x.next || !x.lock) return x
  const has = (await orderNow(payload, { id: x.lock.order }))?.order
  return has && idOf(has.cameFrom) === x.order.id ? { ...x, next: has } : x
})
/**
 * The title stands in the history of the browser, so it says how far the order is, and neither a name nor a piece. An iPhone
 * offers to call whatever looks like a telephone number, also the number of a bank account. Here it leaves that to our own links.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ token }, site] = await Promise.all([params, seller()]), x = await read(token)
  return { title: { absolute: x ? `${says(x, site, null).head.replace(/\.$/, '')}. Your order, ${site.house.name}` : `We cannot find this order, ${site.house.name}` }, robots: { index: false, follow: false }, formatDetection: { telephone: false } }
}

/** The piece as it is offered today, for whoever would still like it. Null while it is not on the site. */
async function today(o: Order, now: Date) {
  const id = idOf(o.piece)
  if (!id || o.mode !== (await shop()).mode) return null
  const { docs: [piece] } = await (await cms()).find({ collection: 'pieces', where: { and: [{ id: { equals: id } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 1 })
  return piece ? { piece, ...(await offerFor(piece, o, now)) } : null
}

/** Marks this moment in a sentence. The page's script adds what the clock shows where the reader is, when that is somewhere else (OrderWatch). */
function timed(line: string, at: string | null | undefined, now: Date): ReactNode {
  const when = at ? new Date(at) : null, words = when && [clock(when, now), near(when, now)].find((w) => line.includes(w))
  if (!words) return tie(line)
  const [before, ...after] = line.split(words)
  return <>{tie(before)}<time dateTime={when.toISOString()}>{tie(words)}</time>{tie(after.join(words))}</>
}

/** What the buyer has told us. It is all here as long as he can still change it, and never again once he has paid. */
function Told({ o, site }: { o: Order; site: Site }) {
  const at = boutique(site, o.collectAt), rows: [string, string | null | undefined][] = [
    ['Your full name', o.buyerName], ['E-mail', o.buyerEmail], ['Phone', o.buyerPhone], ['When we can reach you', o.reach],
    ['How you receive it', o.delivery === 'collect' ? `You collect it${at ? ` at ${at.locality}` : ''}` : 'By insured courier'], ['Who may also collect it', o.otherCollects],
    ['Who receives it', o.recipientName && [o.recipientName, o.recipientPhone].filter(Boolean).join(', ')], ['Where it goes', o.delivery === 'courier' ? address(o) : null], ['Your own address', o.ownAddress && street(o.ownAddress)],
    ['State', o.delivery === 'collect' ? stateName(o.stateCode) : null], [o.madeToOrder ? 'Size and wishes' : 'What the courier should know', o.madeToOrder || o.delivery === 'courier' ? o.wishes : null], ['PAN', o.panTail && `PAN ending ${o.panTail}`],
  ]
  return <dl className="given">{rows.flatMap(([name, value]) => (value?.trim() ? [<div key={name}><dt>{name}</dt><dd>{tie(value.trim())}</dd></div>] : []))}</dl>
}
const address = (o: Order) => [o.addressLine, o.locality, o.landmark, [o.town, o.pin].filter(Boolean).join(' '), stateName(o.stateCode)].map((x) => x?.trim()).filter(Boolean).join(', ')

/** An order that waits for its money (13.6). */
async function Waiting({ x, site, kind }: { x: OrderNow; site: Site; kind: Case }) {
  const { order: o } = x, { s, now } = site, copy = o.pieceCopy!, price = o.priceCopy, may = (step: string) => can(x, step, { kind: 'buyer' }, site) === true
  const form = `/buy/${copy.slug}?from=${o.token}`, sum = money(o.amount ?? 0), byLink = PAYS.includes(kind), at = boutique(site, o.collectAt), note = s.paymentNote?.trim()
  // The browsers inside these two apps cannot open the page of a bank.
  const inApp = /Instagram|FBAN|FBAV|FB_IAB/.test((await headers()).get('user-agent') ?? ''), hold = o.cameFrom ? holdGoesOn((await orderNow(await cms(), { id: idOf(o.cameFrom)! }))?.order, now) : ''
  const button = byLink ? <a className="btn primary" href={o.linkUrl!}>Pay {sum}</a> : kind === 'unknown' ? <Step order={o} name="look" main>Look again</Step> : kind === 'no-link' ? <Step order={o} name="link" main>Try again</Step> : kind === 'over' && may('again') ? <Step order={o} name="again" main>End this order and begin again</Step> : null
  return (
    <>
      <section className="wrap">
        <p>The link to this order and your receipt go to <b>{o.buyerEmail}</b>.{may('change') ? <> Not right? <Link href={form} prefetch={false}>Change it.</Link></> : null}</p>
        <ThePiece copy={copy}>
          <p>{tie(o.delivery === 'collect' ? `You collect it${at ? ` at ${at.locality}` : ''}` : `${o.recipientName?.trim() || o.buyerName}, ${address(o)}`)}</p>
          <p className="price">{sum} <span className="note">including GST</span></p>
        </ThePiece>
        {ASKED.includes(kind) ? <p>{tie(`If you pay today, the piece is ${text('by', site, o)}.`)}</p> : null}
        {button ? <div className="actions">{button}</div> : null}
        {byLink ? <>
          <p className="note">Razorpay&rsquo;s page opens. It asks for your phone number and e-mail once more. When you have paid, it brings you back here. If it gives you trouble, for example with a screen reader, call us.</p>
          <noscript><p className="note">Razorpay&rsquo;s page may need JavaScript. If it does not open, call us or write to us before the time ends. We take your payment another way.</p></noscript>
          <p className="note">By paying you confirm that you are 18 or older.</p>
        </> : null}
        {ASKED.includes(kind) && may('more-time') ? <div className="or"><p className="note">You get {LIMITS.moreTime / 60_000} minutes more. You can press this up to ten times.</p><Step order={o} name="more-time">I need more time</Step></div> : null}
        {byLink ? <div className="or"><p className="note">Have you paid already?</p><Step order={o} name="look">Look again</Step></div>
          : ['taken', 'pending', 'over'].includes(kind) ? <div className="actions"><Step order={o} name="look">Look again</Step></div> : null}
      </section>
      {kind === 'transfer' ? (
        <section className="wrap">
          <h2 className="sec">The account</h2>
          <p className="account">{s.bankDetails?.trim()}</p>
          <p>{tie('Write')} <b>{o.reference}</b> {tie(`as the purpose. ${o.madeToOrder ? '' : 'We hold the piece for you until then. '}When we have seen the money, this page says Paid, and you get a confirmation by e-mail. The account stands only here: we never send it in an e-mail and never change it by telephone.`)}</p>
        </section>
      ) : null}
      <section className="wrap">
        <h2 className="sec">The piece</h2>
        {allOf(copy, o.huid).map((line) => <p key={line}>{tie(line)}</p>)}
        {price ? <ThePrice price={price} ways={o.delivery ? [o.delivery] : []} /> : null}
      </section>
      <section className="wrap">
        <h2 className="sec">What you told us</h2>
        <Told o={o} site={site} />
        {may('change') ? <p className="actions"><Link className="btn" href={form} prefetch={false}>Change these details</Link></p> : null}
      </section>
      {o.byTransfer ? null : (
        <section className="wrap">
          <h2 className="sec">How you pay</h2>
          <p>{tie(`${text('ways', site, o)} We add no fee. We never see or keep your card details.`)}</p>
          {(o.amount ?? 0) > s.upiLimit * 100 ? <p>Your bank may allow less in one day. Ask it to raise the limit{s.bankDetails?.trim() ? ', or call us and pay by bank transfer' : ''}.</p> : null}
          {inApp ? <p>To pay by net banking, open this page in your usual browser.</p> : null}
          {note ? <p>{tie(note)}</p> : null}
          <p>{tie(`If you do not agree with a payment, you can turn to your bank, or to Razorpay: ${RAZORPAY_CONTACT}.`)}</p>
        </section>
      )}
      <section className="wrap questions"><Terms order={o} now={now} /></section>
      <section className="wrap">
        <h2 className="sec">Who you buy from</h2>
        <Seller site={site} />
        {byLink ? <div className="actions">{button}</div> : null}
      </section>
      {may('cancel') ? <section className="wrap questions"><Closed title="End this order"><p>{tie(o.madeToOrder ? 'Nothing is charged.' : hold ? `Nothing is charged, and we go on holding the piece for you until ${hold}.` : 'The piece becomes free again, and nothing is charged.')}</p><Step order={o} name="cancel">Yes, end this order</Step></Closed></section> : null}
    </>
  )
}

/** An order that ended unpaid, one whose money came too late, and what a client of the house sees of a hold or a sale. */
function Other({ x, site, kind, offer }: { x: OrderNow; site: Site; kind: Case; offer: Awaited<ReturnType<typeof today>> }) {
  const { order: o, next } = x, open = offer && !offer.quote.why, form = offer && `/buy/${offer.piece.slug}?from=${o.token}`
  const copy = kind === 'held' && offer ? pieceCopyOf(offer.piece, { s: site.s }) : o.pieceCopy, price = kind === 'held' ? offer?.quote.price : null
  return (
    <section className="wrap">
      {kind === 'ordering' ? <p className="actions"><Link className="btn primary" href={`/order/${next!.token}`} prefetch={false}>Go to your order</Link></p> : null}
      {copy ? <ThePiece copy={copy}>{kind === 'held' ? allOf(copy, offer?.piece.huid).map((line) => <p key={line}>{tie(line)}</p>) : undefined}</ThePiece> : null}
      {price ? <><ThePrice price={price} ways={offer!.quote.ways} />{price.gold ? <p className="note">The price follows the gold rate until you order.</p> : null}</> : null}
      {open && ['expired', 'ended-by-buyer', 'held'].includes(kind) ? <p className="actions"><Link className="btn primary" href={form!} prefetch={false}>{kind === 'held' ? 'Buy this piece' : 'Begin again'}</Link></p> : null}
      {o.buyerEmail && !['held', 'released', 'sold'].includes(o.state) ? <p className="note">Reference {o.reference}</p> : null}
    </section>
  )
}

/** An order as its buyer sees it (13.6, 13.7). Looking at it changes nothing: whatever is pressed here goes to `step/route.ts` and leads back. */
export default async function TheOrder({ params, searchParams }: Props) {
  const [{ token }, { said }] = await Promise.all([params, searchParams]), x = await read(token)
  if (!x) notFound()
  const site = await seller(), { order: o } = x, { now } = site, kind = caseOf(x, now), over = isOver(o, now)
  const offer = !over && ['expired', 'ended-by-buyer', 'held'].includes(kind) ? await today(o, now) : null
  const { head, lines } = says(x, site, offer), told = over ? null : answer(said, x, site), waits = o.state === 'awaiting'
  return (
    <article className="buying" data-ground="stone">
      <Trial mode={o.mode} />
      <div className="page-head">
        <div className="wrap">
          <h1>{tie(over ? `${LABEL[o.state](o).buyer}.` : head, 'title')}</h1>
          {waits ? <p className="sub">Step 2 of 3.</p> : null}
          <div id="now" role="status" aria-atomic="true" tabIndex={-1}>
            {told ? <p className="says">{timed(told, o.payBy, now)}</p> : null}
            {over ? null : lines.map((line) => <p key={line}>{waits ? timed(line, kind === 'no-link' || kind === 'over' ? o.holdUntil : o.payBy, now) : <Callable line={line} site={site} />}</p>)}
            {over ? null : moneyLines(x).map((line) => <p key={line} className="says">{tie(line)}</p>)}
          </div>
        </div>
      </div>
      {over ? <section className="wrap"><p>Order {o.number}, {day(new Date(o.knownAt ?? o.paidAt ?? o.createdAt))}</p><p>For a copy of the papers, please ask us.</p></section>
        : waits ? <Waiting x={x} site={site} kind={kind} /> : o.number ? <OrderCard x={x} site={site} /> : <Other x={x} site={site} kind={kind} offer={offer} />}
      {waits && !['wrong', 'transfer', 'transfer-over'].includes(kind) ? <OrderWatch payBy={o.payBy ?? null} mark={markOf(x, now)} more={PAYS.includes(kind) ? can(x, 'more-time', { kind: 'buyer' }, site) === true : null} /> : null}
      <AskUs />
    </article>
  )
}
