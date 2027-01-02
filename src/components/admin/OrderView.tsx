import { SetStepNav } from '@payloadcms/ui'
import type { DefaultServerCellComponentProps, DocumentViewServerProps, Payload, Where } from 'payload'
import { cache } from 'react'
import { readable } from '@/lib/contact'
import type { AlarmCode, Order, OrderNow, Site } from '@/lib/orders/contract'
import { described, goesTo, ownAddress, paidBy, partsOf, placeOfSupply, taxOf } from '@/lib/orders/mails'
import { alarmsOf, needs } from '@/lib/orders/needs'
import { can, canClaim, LABEL, LIMITS, openOrders, orderNow, pieceIsBack, returnUntil, stillOwed } from '@/lib/orders/rules'
import { isSaid } from '@/lib/orders/said'
import { type Ask, askDone, askOrder, askPiece, ORDER_STEPS, PIECE_STEPS, saidOf, staffOf } from '@/lib/orders/staffSteps'
import { boutique, legalName, pieceName } from '@/lib/orders/texts'
import { told } from '@/lib/orders/trail'
import { day, moment, money, shortDay } from '@/lib/orders/words'
import { sized } from '@/lib/pictures'
import { siteNow } from '@/lib/selling'
import { pinFits } from '@/lib/states'
import { addressLine, oneLine, street } from '@/lib/text'
import { Buttons } from './NotUsed'
import { Copy } from './Press'
import { Block, type Row, Rows, Step } from './Steps'

const ORDERS = '/admin/collections/orders', RAZORPAY = 'https://dashboard.razorpay.com/'
/** They tell nobody anything and take nothing away, so their button stands there at once. */
const HARMLESS = ['take', 'show-pan', 'look', 'more-time'], OUT = ['pack', 'send', 'ready'], GONE = ['cancelled', 'returned', 'expired', 'released']
/** The other answers to the same question: beside an alarm, or beside the button that a line names. */
const BESIDE: Record<string, string[]> = { 'show-pan': ['pan-ok', 'pan-ask'], 'pan-ok': ['pan-ask'], 'take-back': ['repair-in', 'keeps'], 'part-ok': ['take-back'], deliver: ['came-back'], 'paid-by-transfer': ['end'] }
const AT_ALARM: Partial<Record<AlarmCode, string[]>> = { 'money-back': ['part-ok'], return: ['repair-in', 'keeps'], 'parcel-missing': ['came-back', 'take-back'] }
const keyOf = (a: Ask) => [a.step, ...Object.values(a.send ?? {})].join(' ')
const when = (iso?: string | null) => (iso ? moment(new Date(iso)) : null)

/** The money has to go back by hand, and only once the piece is in the house. How that is done stands here in full, because it happens seldom. */
function MoneyBack({ o }: { o: Order }) {
  const left = stillOwed(o), whole = o.refundSeen ? `the rest, ${money(left)},` : money(left), by = o.refundBy ? `, by ${shortDay(new Date(o.refundBy))}` : ''
  if (!left || !pieceIsBack(o)) return null
  const paper = o.billNumber ? ` Then make a credit note that names the bill ${o.billNumber}.` : o.number ? ` Then make a refund voucher that names the receipt voucher ${o.number}.` : ''
  return (
    <section className="ko-money">
      <h2>Money back</h2>
      {o.byTransfer ? <p>Pay {whole} to the account the money came from, never to another one{by}. Then the owner presses “Paid back another way”.{paper}</p> : <>
        <p>Open Razorpay, Transactions, Payments, {o.paymentId}, and refund {whole} {o.refundSeen ? '' : 'in full, '}at normal speed{by}. The money comes from the balance at Razorpay. Add to it first if it is too low.</p>
        <p>The site sees the refund by itself and tells the buyer.{paper}</p>
        <p className="ko-line"><a className="btn btn--style-secondary" href={RAZORPAY} target="_blank" rel="noopener noreferrer">Open Razorpay</a>{o.paymentId ? <Copy text={o.paymentId} label="Copy the payment number" /> : null}</p>
      </>}
    </section>
  )
}

const lines = (rows: Row[]) => rows.flatMap(([label, value]) => (typeof value === 'string' && value ? [`${label}: ${value}`] : [])).join('\n')
function forTheBill(o: Order, site: Site): Row[] {
  const c = o.pieceCopy, p = o.priceCopy, there = boutique(site, o.collectAt), hallmarking = p?.lines.find((l) => l.label === 'Hallmarking')
  return [
    ['Buyer', [oneLine(o.buyerName), ownAddress(o)].filter(Boolean).join(', ')],
    ['PAN', o.needsPan && (o.panProof === 'form97' ? 'Form 97 is signed' : o.panProof === 'abroad' ? 'The number of the passport, as the buyer has shown it' : 'Press “Show the PAN”. It stands on the bill in full.')],
    o.delivery === 'collect' ? ['Collected at', there && `${there.name}, ${addressLine(there)}`] : ['Delivered to', [oneLine(o.recipientName) || oneLine(o.buyerName), goesTo(o)].filter(Boolean).join(', ')],
    ['State', placeOfSupply(o)],
    ['Description', [`${pieceName(o)}${c?.reference ? `, ref. ${c.reference}` : ''}.`, described(o)].join(' ')],
    ['HSN', '7113'], ['Quantity', '1'], ['Net weight', c?.netWeight ? `${c.netWeight} g` : c?.goldWeight ? `${c.goldWeight} g of gold` : null], ['Purity', c?.purity],
    ['HUID', o.huid || (c?.hallmark === 'exempt' ? 'None: this piece is exempt from hallmarking' : c?.hallmark === 'no-gold' ? 'None: no gold in this piece' : 'As it is engraved on the piece')],
    ['Hallmarking', hallmarking && money(hallmarking.paise)],
    ['Value before GST', p && money(p.taxable)], ...taxOf(o).map((t): Row => [t.label, money(t.paise)]), ['Total', money(o.amount ?? 0)],
    ['Receipt voucher', `${o.number}, ${day(new Date(o.knownAt ?? o.paidAt ?? 0))}`],
    ['For customers', [site.s.mobile, site.s.customerEmail || site.house.email].filter(Boolean).join(', ')],
  ]
}
function forTheCourier(o: Order): Row[] {
  return [['Recipient', oneLine(o.recipientName) || oneLine(o.buyerName)], ['Address', goesTo(o)], ['Landmark', oneLine(o.landmark)], ['State', placeOfSupply(o)], ['Phone', readable(o.recipientPhone || o.buyerPhone || '')], ['What the courier should know', !o.madeToOrder && oneLine(o.wishes)]]
}

/** What the same person has ordered within a week. The law looks at orders that belong together as at one. */
async function alsoOf(payload: Payload, o: Order): Promise<Order[]> {
  const near = LIMITS.togetherDays * 24 * 3600_000, made = Date.parse(o.placedAt ?? o.createdAt)
  const same: Where[] = [...(o.phoneClean ? [{ phoneClean: { equals: o.phoneClean } }] : []), ...(o.buyerEmail ? [{ buyerEmail: { equals: o.buyerEmail } }] : []), ...(o.addressLine && o.pin ? [{ and: [{ addressLine: { equals: o.addressLine } }, { pin: { equals: o.pin } }] }] : [])]
  if (!same.length) return []
  const { docs } = await payload.find({ collection: 'orders', where: { and: [{ id: { not_equals: o.id } }, { mode: { equals: o.mode } }, { state: { not_in: ['expired', 'released'] } }, { createdAt: { greater_than: new Date(made - near).toISOString() } }, { createdAt: { less_than: new Date(made + near).toISOString() } }, { or: same }] }, sort: '-id', pagination: false, depth: 0, overrideAccess: true })
  return docs as Order[]
}

/** The screen of one order, in place of Payload's form (15.3): what it is, what to do now, and beneath that everything else, closed. */
export async function OrderView({ doc, payload, searchParams, user }: DocumentViewServerProps) {
  const who = staffOf(user), [x, site] = await Promise.all([orderNow(payload, { id: Number(doc.id) }), siteNow(payload, new Date())])
  if (!who || who.role === 'contributor' || !x) return null
  const o = x.order, c = o.pieceCopy, until = returnUntil(o), also = await alsoOf(payload, o), action = `/api/orders/${o.id}/step`, name = o.number ?? o.reference
  const code = searchParams?.said, given = (key: string) => { const v = searchParams?.[key]; return typeof v === 'string' ? v : undefined }

  // What to do now: each line with its buttons. The open alarms come first, in the order of `alarmsOf`.
  const alarms = alarmsOf(x.events, o), shown = new Set<string>(), fresh = (asks: Ask[]) => asks.filter((a) => !shown.has(keyOf(a)) && shown.add(keyOf(a)))
  const may = (step: string) => can(x, step, who, site)
  const asked = (step: string) => (may(step) === true ? askOrder(step, x, site) : []), all = ORDER_STEPS.flatMap(asked)
  const now = needs(x, site).map((need, i) => {
    const alarm = alarms[i], step = need.step ?? '', answer = step && may(step)
    const beside = [step, ...(BESIDE[step] ?? []), ...((alarm && AT_ALARM[alarm.code]) ?? [])].filter((s, n, all) => s && all.indexOf(s) === n)
    // Of a step with several buttons the one that the line is about. A PAN that can be shown is checked at the department: the two other proofs are for those who have none.
    const about = (a: Ask) => (a.step === 'pan-ok' ? step !== 'show-pan' || a.send?.proof === 'pan' : a.step === 'take-back' ? (a.send?.why === 'lost') === (alarm?.code === 'parcel-missing') : a.step === 'end-paid' ? Boolean(a.send) === ['cancel-wish', 'return'].includes(alarm?.code ?? '') : true)
    // Whatever a line names stands beneath it.
    const named = all.filter((a) => need.text.includes(`“${a.button}”`)), asks = [...beside.flatMap((s) => asked(s).filter(about)), ...named]
    return { need, several: Boolean(alarm && AT_ALARM[alarm.code]) || named.some((a) => a.step !== step), asks: fresh([...asks, ...(alarm ? askDone(x, site, alarm.e.id) : [])]), why: answer && answer !== true && !['not-now', 'too-early'].includes(answer) ? saidOf(answer, x, site) : null }
  })
  // Whoever writes the bill has to know of the other orders. The PAN is asked for before the piece goes.
  const together = also.filter((a) => a.number && !GONE.includes(a.state)), sum = [o, ...together].reduce((n, a) => n + (a.amount ?? 0), 0), counted = together.length > 0 && !GONE.includes(o.state) && sum > (site.facts.idThreshold ?? 200000) * 100
  const askPan = counted && !o.needsPan && !['open', 'lost'].includes(o.dispute ?? '') ? fresh(asked('pan-ask')) : [], goesOut = now.findIndex((n) => OUT.includes(n.need.step ?? ''))
  if (askPan.length) now.splice(goesOut < 0 ? now.length : goesOut, 0, { need: { level: 'today', text: `This buyer has more orders from the same ${LIMITS.togetherDays} days, together ${money(sum)}. The law then asks for the PAN, as for one order. They stand below, under The buyer.` }, several: false, asks: askPan, why: null })
  const stop = o.packingAt && can(x, 'send', who, site) === 'stop-parcel' ? saidOf('stop-parcel', x, site) : null
  // Another date is not the next thing to do as long as the piece can still go. Where several answers are possible none of them is, nor anything beneath them.
  const next = now.find((n) => n.asks.length && n.need.step !== 'new-date'), first = next?.several ? undefined : next?.asks[0]
  // Everything else that can be done, and what cannot be done yet, with the reason.
  const rest = ORDER_STEPS.filter((s) => s !== 'done' && s !== 'look').map((step) => ({ step, answer: may(step) }))
  const others = rest.filter((r) => !(o.state === 'sold' && r.step === 'back-on-sale')).flatMap(({ step, answer }) => (answer === true ? fresh(askOrder(step, x, site)) : [])), notYet = rest.flatMap(({ step, answer }) => (answer === true || ['not-now', 'stop-parcel'].includes(answer) ? [] : [{ button: askOrder(step, x, site)[0].button, why: saidOf(answer, x, site) }]))

  // A hold, and a sale in the boutique, are steps on the piece. Here they stand as well, and bring their reader back to this screen.
  const claims = ['held', 'sold'].includes(o.state) && c ? PIECE_STEPS.filter((s) => canClaim(o, s, who, site.now) === true).flatMap((s) => askPiece(s, { holder: o, site, needsPan: Boolean(o.needsPan), staff: true })) : []
  const onPiece = (a: Ask) => <Step key={a.step} ask={{ ...a, send: { from: 'order' } }} action={`/api/pieces/${c?.id}/now`} />

  const person: Row[] = [['Name', oneLine(o.buyerName)], ['Phone', o.buyerPhone && readable(o.buyerPhone)], ['E-mail', o.buyerEmail], ['When to reach the buyer', oneLine(o.reach)]]
  const wanted: Row[] = [['How it is received', o.delivery && (o.delivery === 'collect' ? `Collected at ${boutique(site, o.collectAt)?.name ?? 'a boutique'}` : 'By insured courier')], ['Somebody else may collect it', oneLine(o.otherCollects)], ['Received by', oneLine(o.recipientName)], ['The buyer’s own address', ownAddress(o)],
    [o.madeToOrder ? 'Size and wishes' : 'Wishes', o.wishes?.trim() && <span className="ko-asTyped">{o.wishes.trim()}</span>], ['Agreed', o.agreed?.trim() && <span className="ko-asTyped">{o.agreed.trim()}</span>]]
  const paid = Boolean(o.number), goes = paid && o.delivery === 'courier' && (['paid', 'making', 'sent'].includes(o.state) || Boolean(o.repairSince)), bill = paid ? forTheBill(o, site) : [], parcel = goes ? forTheCourier(o) : []
  const link = `${site.url}/order/${o.token}`, reader = o.state === 'held' ? 'client' : 'buyer', step = (a: Ask, open = true) => <Step key={keyOf(a)} ask={a} action={action} open={open && HARMLESS.includes(a.step)} first={a === first} />

  return (
    <div className="ko gutter--left gutter--right">
      <SetStepNav nav={[{ label: 'Orders', url: ORDERS }, { label: name }]} />
      {o.mode === 'test' ? <p className="ko-trial"><strong>Test order. Do not send anything.</strong></p> : null}
      {isSaid(code, 'staff') ? <p className="ko-said" role="status">{saidOf(code, x, site, { step: given('step'), fields: given('fields'), state: given('state') })}</p> : null}
      <header className="ko-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {c?.image ? <img src={sized(c.image.url, 640)} alt={c.image.alt} width={c.image.width} height={c.image.height} /> : null}
        <div>
          <h1>{paid ? 'Order' : 'Reference'} <span>{paid ? o.number : o.reference}</span></h1>
          <p>{c ? <><a href={`/admin/collections/pieces/${c.id}`}>{pieceName(o)}</a>{c.reference ? `, ref. ${c.reference}` : ''}{o.madeToOrder ? ', made to order' : ''}</> : pieceName(o)}</p>
          <p className="ko-state">{LABEL[o.state](o).staff}</p>
          {o.promisedBy && ['paid', 'making', 'sent'].includes(o.state) ? <p>Promised by {day(new Date(o.promisedBy))}</p> : null}
          {o.state === 'delivered' && o.deliveredAt ? <p>Delivered on {day(new Date(o.deliveredAt))}{until && until > site.now ? `. It can be returned until ${day(until)}` : ''}</p> : null}
          {o.buyerName?.trim() || o.buyerPhone ? <p>{oneLine(o.buyerName)}{o.buyerPhone ? <>{o.buyerName?.trim() ? ', ' : ''}<a href={`tel:+${o.phoneClean ?? o.buyerPhone.replace(/\D/g, '')}`}>{readable(o.buyerPhone)}</a></> : null}</p> : null}
          {o.handler && typeof o.handler === 'object' ? <p>{o.handler.name || 'A colleague'} looks after it{boutique(site, o.handlerAt) ? `, ${boutique(site, o.handlerAt)!.locality}` : ''}</p> : null}
          {paid ? <p><small>Reference until it was paid: {o.reference}</small></p> : null}
        </div>
      </header>

      <section className="ko-now">
        <h2>What to do now</h2>
        {now.length ? <ul>{now.map(({ need, asks, why }, i) => (
          <li key={i} className={`ko-${need.level}`}>
            {need.step === 'here' && stop ? <p>{stop}</p> : null}
            <p>{need.text}</p>
            {why ? <p>{why}</p> : null}
            {!why && OUT.includes(need.step ?? '') ? <p>What goes on the bill{goes ? ' and what the courier needs' : ''} stands below, ready to copy.</p> : null}
            {need.text.includes('Open Razorpay') ? <p><a className="ko-link" href={RAZORPAY} target="_blank" rel="noopener noreferrer">Open Razorpay</a></p> : null}
            {asks.map((a) => step(a))}
            {o.state === 'held' && !i ? claims.map(onPiece) : null}
          </li>))}</ul> : <p>Nothing to do.</p>}
      </section>
      <MoneyBack o={o} />

      {paid ? <Block title="For the bill">
        <Copy text={lines(bill)} label="Copy all of it" />
        <Rows rows={bill} />
        <p>On the bill: “You can have the purity of this hallmarked jewellery checked at any Assaying and Hallmarking Centre recognised by the Bureau of Indian Standards.”</p>
        <p>The legal name must stand on the bill at least as large as the name of the house. The words “will not be taken back or exchanged” must not stand on it.</p>
        <p>Seller: {[legalName(site.s), site.s.headOffice && street(site.s.headOffice), site.s.gstin && `GSTIN ${site.s.gstin}`].filter(Boolean).join(', ')}</p>
      </Block> : null}
      {goes ? <Block title="For the courier">
        <p><strong>Declare to the courier, in the booking: {money(o.amount ?? 0)}, the full amount. Never on the outside.</strong></p>
        <p>Film the packing without a break: piece, HUID, certificate, bill, seal and its number. Weigh the closed parcel. Keep the film on the house’s own storage.</p>
        <p>Outside: no name that sounds like jewellery, no value, no logo. Inside: the bill in a closed envelope “For {oneLine(o.buyerName) || 'the buyer'}”.</p>
        <Copy text={lines(parcel)} label="Copy the address" />
        <Rows rows={parcel} />
        {o.pin && o.stateCode && !pinFits(o.pin, o.stateCode) ? <p><strong>The PIN code and the State do not match our table. Please ask the buyer.</strong></p> : null}
      </Block> : null}
      {/* A sale in the boutique names nobody. */}
      {[...person, ...wanted].some(([, value]) => value) ? <Block title={['held', 'sold', 'released'].includes(o.state) && !o.placedAt ? 'The client' : 'The buyer'}>
        <Rows rows={person} />
        {o.buyerPhone || o.buyerEmail ? <div className="kd-answer"><Buttons phone={o.buyerPhone?.trim()} email={o.buyerEmail} /></div> : null}
        <Rows rows={wanted} />
        {also.length ? <>
          <h3>Other orders of the same person within {LIMITS.togetherDays} days</h3>
          <ul>{also.map((a) => <li key={a.id}><a href={`${ORDERS}/${a.id}`}>{a.number ?? a.reference}, {pieceName(a)}</a>: {LABEL[a.state](a).staff}, {money(a.amount ?? 0)}</li>)}</ul>
          {counted ? <p><strong>Together these orders come to {money(sum)}, more than {money((site.facts.idThreshold ?? 200000) * 100)}. The law then asks for the PAN, as for one order.</strong></p> : null}
        </> : null}
      </Block> : null}
      {o.priceCopy ? <Block title="Price">
        <Rows rows={[...partsOf(o).map((p): Row => [p.label, `${money(p.paise)}${p.from ? ` (${p.from})` : ''}`]), ['Value before GST', money(o.priceCopy.taxable)], ...taxOf(o).map((t): Row => [t.label, money(t.paise)]), ['Total', money(o.priceCopy.total)],
          ['Gold rate', o.priceCopy.gold && [`${money(o.priceCopy.gold.perGram)} per gram, for ${day(new Date(o.priceCopy.gold.rateDate))}`, o.priceCopy.gold.readAt && `read at ${moment(new Date(o.priceCopy.gold.readAt))}`, o.priceCopy.gold.source].filter(Boolean).join(', ')]]} />
      </Block> : null}
      {o.amount && (o.placedAt || o.paymentId) ? <Block title="Payment">
        <Rows rows={[['To be paid', money(o.amount)], ['Paid', o.paidAmount != null && money(o.paidAmount)], ['How', (o.paidAt || o.knownAt) && paidBy(o)], ['We knew of it at', when(o.knownAt)], ['Time to pay until', !paid && when(o.payBy)], ['Razorpay was asked at', when(o.askedAt)],
          ['To go back', o.refundDue != null && money(o.refundDue)], ['Gone back so far', Boolean(o.refundSeen) && money(o.refundSeen!)], ['Gone back in full on', o.refundedAt && day(new Date(o.refundedAt))], ['Voucher or credit note', o.refundPaper],
          ['Dispute at the bank', o.dispute && { open: `Open${o.disputeBy ? `, papers by ${shortDay(new Date(o.disputeBy))}` : ''}`, lost: 'Lost', over: 'Over' }[o.dispute]]]} />
        {fresh(asked('look')).map((a) => step(a))}
        <p><a href={RAZORPAY} target="_blank" rel="noopener noreferrer">Open Razorpay’s dashboard</a></p>
      </Block> : null}
      <Block title="Other steps">
        {o.state === 'sold' ? claims.map(onPiece) : null}
        {others.map((a) => step(a, a.step !== 'take'))}
        {notYet.map((n) => <p key={n.button}><strong>{n.button}:</strong> {n.why}</p>)}
        {o.state === 'awaiting' || o.state === 'held' || paid ? <div className="ko-step"><p>This link opens the {o.state === 'held' ? 'hold' : 'order'} without a password. Give it to the {reader} and to nobody else.</p><Copy text={link} label={`Copy the link for the ${reader}`} /></div> : null}
      </Block>
      <Block title="What happened"><Trail x={x} site={site} /></Block>
    </div>
  )
}

function Trail({ x, site }: { x: OrderNow; site: Site }) {
  if (!x.events.length) return <p>Nothing is written down yet.</p>
  return (
    <ol className="ko-trail">{x.events.map((e) => {
      const t = told(e, x, site)
      return <li key={e.id} className={t.open ? 'ko-open' : undefined}><small>{[t.at, t.who].filter(Boolean).join(', ')}</small><p>{t.what}</p>{[t.text, ...t.more].filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}</li>
    })}</ol>
  )
}

/** One look for the whole list, however many rows it has. */
const neededNow = cache(async (payload: Payload) => {
  const [open, site] = await Promise.all([openOrders(payload), siteNow(payload, new Date())])
  return new Map(open.map((x) => [x.order.id, needs(x, site)[0]?.text]))
})
const Needed = async ({ payload, id }: { payload: Payload; id: number }) => { const text = (await neededNow(payload)).get(id); return text ? <span className="ko-needed" title={text}>{text}</span> : null }
/** The column “What is needed” in the list of orders. Payload draws it in the form too, where there is no `rowData`. */
export const OrderNeedsCell = ({ payload, rowData }: Partial<DefaultServerCellComponentProps>) => (rowData && payload ? <Needed payload={payload} id={Number(rowData.id)} /> : null)
export default OrderView
