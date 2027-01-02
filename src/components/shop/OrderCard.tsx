import type { ReactNode } from 'react'
import { cms, goldRate, lockedPieces, shop } from '@/lib/cms'
import { dayInWords } from '@/lib/india'
import type { Order, OrderNow, Piece, PriceCopy, Site, Way } from '@/lib/orders/contract'
import { callDay } from '@/lib/orders/days'
import { quoteOf } from '@/lib/orders/quote'
import { can, isLate, openAlarms, returnUntil } from '@/lib/orders/rules'
import { boutique, text, toCall } from '@/lib/orders/texts'
import { day, hour, money, near, shortDay } from '@/lib/orders/words'
import { madePages } from '@/lib/selling'
import { tie } from '@/lib/text'
import { Callable } from './AskUs'
import { fields } from './fields'
import { PriceParts } from './PriceParts'
import { caseOf, refuses } from './says'
import { allOf, ThePiece } from './ThePiece'

// ---- What every page of an order is made of ----
/** One button: an ordinary form of its own, so that it works without script. What it is sent to is `step/route.ts`. */
export const Step = ({ order, name, main, children }: { order: Order; name: string; main?: boolean; children: ReactNode }) => (
  <form method="post" action={`/order/${order.token}/step`}><button className={main ? 'btn primary' : 'btn'} name="do" value={name}>{children}</button></form>
)
/** Something that is there for whoever wants it, and closed until then. */
export const Closed = ({ title, children }: { title: string; children: ReactNode }) => <details><summary><h2>{title}</h2></summary>{children}</details>
export const ThePrice = ({ price, ways }: { price: PriceCopy; ways: Way[] }) => (
  <div className="pricing">
    <p className="price">{money(price.total)} <span className="note">including GST</span></p>
    <PriceParts price={price} ways={ways} />
    {price.gold ? <p className="note">Price for {dayInWords(price.gold.rateDate)}, at that day&rsquo;s gold rate: {money(price.gold.perGram)} per gram of {tie(price.gold.purity)}.</p> : null}
  </div>
)
export const Terms = ({ order: { terms }, now }: { order: Order; now: Date }) => (terms ? <Closed title={`The terms you agreed to at ${near(new Date(terms.agreedAt), now)}`}><p>{tie(terms.text)}</p></Closed> : null)
/** Who sells, and where to read more about him. */
export const Seller = ({ site }: { site: Site }) => {
  const made = madePages(site.house, site.s)
  return (
    <>
      <p>{tie([text('seller', site, null), site.s.gstin?.trim() && `GSTIN ${site.s.gstin.trim()}.`].filter(Boolean).join(' '))}</p>
      {made.length ? <ul className="reach">{made.includes('/who-you-buy-from') ? <li><a href="/who-you-buy-from">Who you buy from</a></li> : null}<li><a href="/complaints">Complaints</a></li></ul> : null}
    </>
  )
}

/** Everything that is known about money on its way back, and about a second payment, each on a line of its own (13.7). */
export function moneyLines({ order: o, events }: OrderNow): string[] {
  const on = (iso?: string | null) => (iso ? ` on ${day(new Date(iso))}` : ''), steps = events.filter((e) => e.kind === 'step')
  const byHand = steps.find((e) => e.what === 'refunded-otherwise'), last = steps.find((e) => e.what === 'refunded')
  const bank = ' Your bank may need some days to show it.'
  // What a bank has taken back in a dispute stands among the refunds as well. Where money is owed, the sentence about the refund says it already.
  const lost = steps.reduce((n, e) => n + (e.what === 'dispute-lost' ? Number(e.ids?.amount ?? 0) : 0), 0), back = Math.max(0, (o.refunded ?? 0) - lost)
  const settled = lost && o.refundDue == null ? [`The dispute about your payment is settled, and ${money(lost)} goes back to the account or card you paid from.${bank}`] : []
  const own = back ? [o.byTransfer || byHand ? `We sent ${money(back)} to your account${on(byHand?.at ?? o.refundedAt)}.` : `Razorpay has sent ${money(back)}${on(o.refundedAt ?? last?.at)}.${bank}`]
    : !o.refundDue || o.dispute === 'lost' ? [] : o.refundStartedAt ? [`We started the refund${on(o.refundStartedAt)}.`] : o.dispute === 'open' ? [] : ['We have not started the refund yet. The date will appear here.']
  const second = [...events].reverse().flatMap((e) => {
    const sum = e.ids?.amount ? money(Number(e.ids.amount)) : null
    if (!sum) return []
    if (e.kind === 'alarm' && e.what === 'two-payments') return [`We received ${sum} a second time${on(e.at)}. It goes back to the account or card it came from.${e.doneAt ? ` Razorpay has sent ${sum}${on(e.doneAt)}.${bank}` : ''}`]
    return e.kind === 'step' && e.what === 'second' ? [`A second payment of ${sum} was started${on(e.at)}. We did not collect it, and Razorpay returns it by itself.`] : []
  })
  return [...settled, ...own, ...second]
}

// ---- What a paid order shows (13.7) ----
const WAYS_TO_PAY: Record<string, string> = { card: 'card', upi: 'UPI', netbanking: 'net banking', wallet: 'wallet', emi: 'card in instalments', cardless_emi: 'instalments', paylater: 'pay later' }
function paidBy(o: Order) {
  if (!o.paidAt) return null
  const at = new Date(o.paidAt), by = WAYS_TO_PAY[o.paymentMethod ?? '']
  return o.byTransfer ? `Paid by bank transfer, seen on ${day(at)}.` : `Paid${by ? ` by ${by}` : ''} through Razorpay on ${day(at)} at ${hour(at)}. Payment number ${o.paymentId}.`
}

/** While the PAN has to be given once more: why, and the fields for it. */
function PanAgain({ o, site }: { o: Order; site: Site }) {
  const why = o.panTail ? 'We could not confirm the PAN you gave.' : o.paidLate ? 'We deleted your PAN when the time ran out, and your order stands after all.' : text('pan', site, o)
  return (
    <section className="wrap">
      <h2 className="sec">PAN</h2>
      <p>{tie(`${why} Please type it exactly as it stands on the card, or call us. If you would rather not type it, show us the card at a boutique.`)}</p>
      <form className="order-form" method="post" action={`/order/${o.token}/step`}>{fields().pan()}<button className="btn primary" name="do" value="pan">Send</button></form>
    </section>
  )
}

/** The first promised day has passed. Then the buyer reads it here, and can end the order himself, also a piece that is made for him. Whoever has `told` us that he does not want it any more is not asked again. */
function Late({ o, site, may, told }: { o: Order; site: Site; may: (step: string) => boolean; told: boolean }) {
  const parcel = o.state === 'sent' && o.delivery === 'courier', moved = o.promisedBy && o.promisedFirst && o.promisedBy > o.promisedFirst && new Date(o.promisedBy) > site.now
  return (
    <section className="wrap">
      <p className="says">{tie(told ? text('late', site, o).split(' You can wait')[0] : text('late', site, o))}</p>
      {told ? null : parcel ? <p>If you no longer want it, refuse the parcel or call us. You get the full amount back.</p>
        : o.state !== 'sent' ? <p>{tie(`If you wait, you need do nothing.${moved ? ` The new date is ${day(new Date(o.promisedBy!))}. Your right to cancel because of the first date stays.` : ''}`)}</p> : null}
      {may('cancel') ? <Step order={o} name="cancel">Cancel and refund {money(o.paidAmount ?? 0)}</Step> : null}
    </section>
  )
}

/** Until when he can end it without charge. Once it is being packed, somebody has to look where it is first. */
function Cancel({ o, site, may }: { o: Order; site: Site; may: (step: string) => boolean }) {
  const until = o.madeToOrder ? 'we write to you that work has begun' : o.delivery === 'collect' ? 'you have collected it' : 'we pack the piece', call = callDay(site.now, site.boutiques)
  if (may('cancel')) return <Closed title="Cancel this order"><p>{tie(`You can cancel without charge until ${until}. ${text('refund', site, o)}`)}</p><Step order={o} name="cancel">Yes, cancel and refund {money(o.paidAmount ?? 0)}</Step></Closed>
  if (may('cancel-wish')) return <Closed title="Cancel this order"><p>{tie(`We are packing your piece. If you want to cancel now, press here, and we see where it is and call you ${call}.`)}</p><Step order={o} name="cancel-wish">I want to cancel</Step></Closed>
  return null
}

function Return({ o, now }: { o: Order; now: Date }) {
  const until = returnUntil(o), mind = until && until > now, { choice, field } = fields()
  return (
    <Closed title="I want to return this piece">
      <form className="order-form" method="post" action={`/order/${o.token}/step`}>
        {until && !mind ? <p>The 7 days to change your mind ended on {tie(shortDay(until))}.</p> : null}
        {choice('why', 'Why?', [...(mind ? [['mind', 'I have changed my mind', `possible until ${shortDay(until)}`] as [string, string, string]] : []), ['fault', 'It is faulty'], ['different', 'It is not as described'], ['late', 'It came after the promised date']], { required: true })}
        <div className="if-wrong">
          {mind ? <p className="only">Not needed if you have changed your mind.</p> : null}
          {choice('wish', 'What would you like?', [['repair', 'Repair it'], ['replace', 'Replace it'], ['money', 'My money back']])}
        </div>
        {field('text', 'Tell us more (optional)', null, { lines: 3 })}
        <button className="btn primary" name="do" value="return-wanted">Send</button>
      </form>
    </Closed>
  )
}

/** What can be bought just now, to choose from. */
async function Another({ o, now }: { o: Order; now: Date }) {
  const open = await shop()
  if (open.state === 'closed' || open.mode !== o.mode) return null
  const [payload, rate, locks] = await Promise.all([cms(), goldRate(), lockedPieces(open.mode)]), facts = await payload.findGlobal({ slug: 'facts', depth: 0 })
  const pieces = (await payload.find({ collection: 'pieces', where: { _status: { equals: 'published' } }, sort: ['sortOrder', '-createdAt'], pagination: false, limit: 2000, depth: 0 })).docs as Piece[]
  const free = pieces.flatMap((piece) => { const q = quoteOf({ piece, rate, facts, shop: open, lock: locks.get(piece.id) ?? null, hold: false, now }); return q.price && !q.why ? [{ slug: piece.slug, says: [piece.name, piece.reference, money(q.price.total)].filter(Boolean).join(', ') }] : [] })
  return free.length ? (
    <Closed title="Order another piece with the same details">
      <form className="order-form" method="post" action={`/order/${o.token}/step`}>
        <div className="field"><label htmlFor="f-piece">The piece</label><select id="f-piece" name="piece" required defaultValue=""><option value="">Please choose</option>{free.map((p) => <option key={p.slug} value={p.slug}>{p.says}</option>)}</select></div>
        <button className="btn" name="do" value="another">Continue</button>
      </form>
    </Closed>
  ) : null
}

/** What a paid order shows. It never shows the PAN, the street, the whole telephone number or e-mail address, or another order: its address may have been passed on. */
export function OrderCard({ x, site }: { x: OrderNow; site: Site }) {
  const { order: o, events } = x, { now, s } = site, copy = o.pieceCopy, price = o.priceCopy, may = (step: string) => can(x, step, { kind: 'buyer' }, site) === true
  const late = isLate(o, now), goes = ['paid', 'making', 'sent'].includes(o.state), wish = openAlarms(events, 'cancel-wish')[0], at = boutique(site, o.collectAt), [who] = toCall(site, o)
  const notes = [...events].reverse().filter((e) => e.kind === 'mail' && e.what === 'added' && e.to === 'buyer' && e.text?.trim())
  const kind = caseOf(x, now), unwanted = refuses(x, kind), next = o.state === 'paid' && !unwanted && !(o.promisedBy && new Date(o.promisedBy) < now), cares = who?.name && !['cancelled', 'returned'].includes(o.state)
  const agreed = (
    <>
      {cares ? <p><Callable line={`${who.name} looks after your order: ${who.phone}`} site={site} /></p> : null}
      {notes.map((e) => <p key={e.id}>This now belongs to your order: &ldquo;{tie(e.text!.trim())}&rdquo;</p>)}
    </>
  )
  const passOn = kind === 'on-its-way' && o.recipientName?.trim()
  return (
    <>
      {o.panWanted ? <PanAgain o={o} site={site} /> : null}
      {late ? <Late o={o} site={site} may={may} told={unwanted} /> : null}
      {wish ? <section className="wrap"><p className="says">{tie(`You asked at ${near(new Date(wish.at), now)} to cancel. We call you ${callDay(now, site.boutiques)}.`)}</p></section> : null}
      {may('arrived') ? (
        <section className="wrap">
          {passOn ? <><h2 className="sec">A text to pass on</h2><p>&ldquo;{tie(`A parcel for you comes with ${o.courier?.trim() || s.courierName?.trim() || 'an insured courier'} in the next days. ${text('parcel', site, o)}`)}&rdquo;</p></> : null}
          {unwanted ? <div className="or"><p className="note">Has somebody taken it in all the same?</p><Step order={o} name="arrived">It has arrived</Step></div> : <Step order={o} name="arrived" main>It has arrived</Step>}
        </section>
      ) : null}
      <section className="wrap">
        <h2 className="sec">Your order</h2>
        <p>{tie(`Order ${o.number}${o.reference ? ` (until you paid: ${o.reference})` : ''}, ${day(new Date(o.knownAt ?? o.paidAt ?? o.placedAt ?? o.createdAt))}`)}</p>
        {copy ? <ThePiece copy={copy}>{allOf(copy, o.huid).map((line) => <p key={line}>{tie(line)}</p>)}</ThePiece> : null}
        {price ? <ThePrice price={price} ways={o.delivery ? [o.delivery] : []} /> : null}
        {paidBy(o) ? <p>{tie(paidBy(o)!)}</p> : null}
        {goes && !(unwanted && o.state !== 'sent') ? <p>{tie(o.delivery === 'collect' ? `You collect it${at ? ` at ${at.locality}` : ''}.` : `Goes to ${[o.recipientName?.trim() || o.buyerName, o.town, o.pin].filter(Boolean).join(', ')}.${o.state === 'sent' ? '' : ' For another address, please call us.'}`)}</p> : null}
        {next ? null : agreed}
      </section>
      {next ? <section className="wrap"><h2 className="sec">What happens next</h2><p><Callable line={text('next', site, o)} site={site} /></p>{agreed}</section> : null}
      <section className="wrap questions">
        {late || wish ? null : <Cancel o={o} site={site} may={may} />}
        {kind === 'delivered' ? <Return o={o} now={now} /> : null}
        <Terms order={o} now={now} />
      </section>
      <section className="wrap">
        <h2 className="sec">Who you buy from</h2>
        <Seller site={site} />
        <p className="note">{tie(`${text('never', site, o)} Please print or save this page.`)}</p>
      </section>
      <section className="wrap questions"><Another o={o} now={now} /></section>
    </>
  )
}
