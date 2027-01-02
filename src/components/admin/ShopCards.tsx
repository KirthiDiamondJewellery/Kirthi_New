import Link from 'next/link'
import type { Payload } from 'payload'
import type { ReactNode } from 'react'
import { ratesToday } from '@/lib/goldRate'
import { locksNow } from '@/lib/kindsNow'
import type { Complaint, Kept, Order, OrderEvent, OrderNow, Shop, Site } from '@/lib/orders/contract'
import { alarmSays, alarmsOf, isPressing, needs } from '@/lib/orders/needs'
import { lockSays, takenNow } from '@/lib/orders/quote'
import { DONE_BY_HAND, lockOf, openOrders } from '@/lib/orders/rules'
import { askPiece, staffOf } from '@/lib/orders/staffSteps'
import { pieceName } from '@/lib/orders/texts'
import { money, near, shortDay } from '@/lib/orders/words'
import { gapsOf, labourDoubt, leftOut } from '@/lib/pricing'
import { KV, modeNow, shopOf, siteNow } from '@/lib/selling'
import { timeLeft } from './DaysLeft'
import { Step } from './Steps'

const ORDERS = '/admin/collections/orders', MINUTE = 60_000, DAY = 24 * 60 * MINUTE, TWELVE = 12
/** The timer of orders comes every ten minutes. Three times without it is no chance any more. */
const SILENT = 30 * MINUTE
/** A form on this screen brings its reader back to it. */
const HERE = { from: 'first' }
const pieceOf = (o: Order) => (o.piece && typeof o.piece === 'object' ? o.piece.id : o.piece)
/** What `gapsOf`, `labourDoubt` and `leftOut` look at. */
const ASKED = { name: true, price: true, goldWeight: true, goldPurity: true, diamondValue: true, colouredStoneValue: true, labour: true, labourBy: true, hallmarkCharge: true, stones: true, availability: true, sellingMode: true, huid: true, hallmarkExempt: true, liesAt: true, isRing: true, sizes: true, ringInside: true, promiseDays: true } as const

export const STATE = { live: 'open', test: 'in trial', closed: 'closed' } as const satisfies Record<Shop['state'], string>
/** Whether somebody can buy, and if not, why: the site has closed itself, the owner has not opened it, or something is missing. */
export const whyClosed = (shop: Shop) => (shop.state !== 'closed' ? null : shop.pause ? `Closed by the site itself: ${shop.pause.text}` : (shop.missing[0] ?? (shop.s.on ? null : 'The tick “Online buying is open” is not set.')))
export const TryAgain = ({ first }: { first?: boolean }) => <Step ask={{ step: 'resume', button: 'Try again', says: ['Press this when the matter is settled. If nothing else is missing, people can buy again at once.'], boxes: [], send: first ? HERE : undefined }} action="/api/globals/selling/run" />
/** What the timer, the queue of mails and the alarms that belong to no order have to say. */
export async function shopTroubles(payload: Payload, site: Site) {
  const open = { doneAt: { exists: false } } as const
  const [tidy, mails, loose] = await Promise.all([
    payload.kv.get<Kept['tidy']>(KV.tidy),
    payload.count({ collection: 'order-events', where: { and: [{ kind: { equals: 'mail' } }, open, { at: { less_than: new Date(site.now.getTime() - SILENT).toISOString() } }] }, overrideAccess: true }),
    payload.find({ collection: 'order-events', where: { and: [{ kind: { equals: 'alarm' } }, open, { order: { exists: false } }] }, sort: ['-at', '-id'], limit: 50, depth: 0, overrideAccess: true }),
  ])
  const ran = tidy?.finishedAt ? Date.parse(tidy.finishedAt) : null, ago = ran === null ? null : site.now.getTime() - ran
  return { ago, silent: ago === null || ago > SILENT, left: tidy?.left ?? [], mails: mails.totalDocs, alarms: alarmsOf(loose.docs as OrderEvent[]) }
}
/** "3 minutes", "2 hours", "4 days". */
export const lasting = (ms: number) => { const n = Math.round(ms / MINUTE), [value, unit] = n < 120 ? [n, 'minute'] : n < 48 * 60 ? [Math.round(n / 60), 'hour'] : [Math.round(n / 60 / 24), 'day']; return `${value} ${unit}${value === 1 ? '' : 's'}` }

const Card = ({ title, count, wide, children }: { title: string; count?: ReactNode; wide?: boolean; children: ReactNode }) => <section className={`kd-card${wide ? ' kd-wide' : ''}`}><h3>{title} <b>{count}</b></h3>{children}</section>
const More = ({ n, href }: { n: number; href: string }) => (n > TWELVE ? <Link className="kd-more" href={href}>And {n - TWELVE} more</Link> : null)

/** A hold whose time is over does not end by itself: a piece may have been promised by word of mouth. So everybody who stands in the boutique is asked, contributors too. */
const Question = ({ o, site }: { o: Order; site: Site }) => (
  <li className="kd-ask">
    <p>Is {pieceName(o)} still in the showcase?</p>
    {['still-here', 'sold-to-client'].flatMap((step) => askPiece(step, { holder: o, site, needsPan: false, staff: false })).map((ask) => <Step key={ask.step} ask={{ ...ask, send: HERE }} action={`/api/pieces/${pieceOf(o)}/now`} />)}
  </li>
)
function Held({ open, site }: { open: OrderNow[]; site: Site }) {
  const held = open.map((x) => x.order).filter((o) => (o.state === 'held' || o.state === 'awaiting') && !o.madeToOrder && lockSays(lockOf(o), site.now).why === 'held')
  const over = (iso?: string | null) => !iso || Date.parse(iso) <= site.now.getTime(), asked = held.filter((o) => o.state === 'held' && over(o.holdUntil)), rest = held.filter((o) => !asked.includes(o))
  if (!held.length) return null
  return (
    <Card title="Held now" count={held.length}>
      <ul>
        {asked.map((o) => <Question key={o.id} o={o} site={site} />)}
        {rest.slice(0, TWELVE).map((o) => {
          const until = o.state === 'held' ? o.holdUntil : o.payBy, late = o.byTransfer && over(o.payBy)
          return <li key={o.id} className="kd-line"><Link href={`${ORDERS}/${o.id}`}>{late ? `Has ${money(o.amount ?? 0)} arrived${o.buyerName ? ` from ${o.buyerName}` : ''}?` : pieceName(o)}
            <span>{late ? `for ${pieceName(o)}` : `for ${o.state === 'held' ? o.buyerName || 'a client' : 'a buyer'}${over(until) ? '' : ` until ${near(new Date(until!), site.now)}`}`}</span></Link></li>
        })}
      </ul>
      <More n={rest.length} href={ORDERS} />
    </Card>
  )
}

/** What the house owes next to whoever has complained: a copy within 48 hours, then an answer. */
const owed = (c: Complaint) => (c.copySentAt ? Date.parse(c.settleBy ?? c.createdAt) : Date.parse(c.receivedAt ?? c.createdAt) + 2 * DAY)
/** On the first screen: which orders need somebody, what is held, which complaints wait, and whether online buying is open (15.2). What is empty is left out, so that it does not stand in the way of what is not. */
export async function ShopCards({ payload, user }: { payload: Payload; user?: unknown }) {
  const who = staffOf(user), site = await siteNow(payload, new Date())
  if (!who) return null
  if (who.role === 'contributor') {
    const { docs } = await payload.find({ collection: 'orders', where: { and: [{ state: { equals: 'held' } }, { holdUntil: { less_than: site.now.toISOString() } }] }, sort: 'holdUntil', pagination: false, depth: 0, overrideAccess: true, select: { piece: true, pieceCopy: true, state: true, holdUntil: true, returnWhy: true } })
    return docs.length ? <Card title="Held now" count={docs.length}><ul>{(docs as Order[]).map((o) => <Question key={o.id} o={o} site={site} />)}</ul></Card> : null
  }
  const [open, shop, complaints, trouble, pieces, rate] = await Promise.all([
    openOrders(payload), shopOf(payload, site), payload.find({ collection: 'complaints', where: { state: { not_equals: 'settled' } }, pagination: false, depth: 0, overrideAccess: true }), shopTroubles(payload, site),
    payload.find({ collection: 'pieces', where: { _status: { equals: 'published' } }, pagination: false, depth: 0, select: ASKED }), payload.findGlobal({ slug: 'gold-rate', depth: 0 }),
  ])
  // A hold whose time is over is asked about in the card beneath, with its buttons.
  const urgent = (x: OrderNow) => Number(needs(x, site)[0]?.level !== 'urgent'), pressing = open.flatMap((x) => { const [need] = needs(x, site).filter(isPressing); return need && x.order.state !== 'held' ? [{ o: x.order, need, late: urgent(x) }] : [] }).sort((a, b) => a.late - b.late || a.o.id - b.o.id)
  const lacking = pieces.docs.filter((p) => p.sellingMode !== 'enquire' && gapsOf(p, null).length), sells = shop.state !== 'closed', why = whyClosed(shop), check = shop.warnings.find((w) => w.includes('yearly check'))
  // Of a sold piece nobody sees a price any more.
  const rates = ratesToday(rate, site.now), asked = pieces.docs.flatMap((p) => { const says = [labourDoubt(p, rates), leftOut(p)].filter(Boolean).join(' '); return says ? [{ p, says }] : [] }), locks = asked.length ? await locksNow(payload, modeNow()) : null, doubts = asked.filter(({ p }) => takenNow(p, locks!.get(p.id) ?? null, site.now).why !== 'sold')
  return (
    <>
      {sells || open.length ? <Card title="Orders" count={pressing.length} wide>
        {pressing.length ? <ul>{pressing.slice(0, TWELVE).map(({ o, need }) => <li key={o.id} className={`kd-line${need.level === 'urgent' ? ' kd-urgent' : ''}`}><Link href={`${ORDERS}/${o.id}`}>{o.number ?? o.reference}, {pieceName(o)}<span>{o.mode === 'test' ? 'Test order. ' : ''}{need.text}</span></Link></li>)}</ul> : <p>No order needs anything today.</p>}
        <Link className="kd-more" href={ORDERS}>{pressing.length > TWELVE ? `And ${pressing.length - TWELVE} more. ` : ''}All orders</Link>
      </Card> : null}
      <Held open={open} site={site} />
      {complaints.totalDocs ? <Card title="Complaints" count={complaints.totalDocs}>
        <ul>{(complaints.docs as Complaint[]).sort((a, b) => owed(a) - owed(b)).slice(0, TWELVE).map((c) => <li key={c.id} className={`kd-line${owed(c) - site.now.getTime() < DAY ? ' kd-urgent' : ''}`}><Link href={`/admin/collections/complaints/${c.id}`}>{c.number}<span>{c.copySentAt ? `Settle by ${shortDay(new Date(owed(c)))}, ${timeLeft(c, site.now)}` : `Confirm by ${near(new Date(owed(c)), site.now)}`}</span></Link></li>)}</ul>
        <More n={complaints.totalDocs} href="/admin/collections/complaints" />
      </Card> : null}
      {doubts.length ? <Card title="Prices to look at" count={doubts.length}>
        <ul>{doubts.slice(0, TWELVE).map(({ p, says }) => <li key={p.id} className="kd-line"><Link href={`/admin/collections/pieces/${p.id}`}>{p.name}<span>{says}</span></Link></li>)}</ul>
        {doubts.length > TWELVE ? <p>And {doubts.length - TWELVE} more.</p> : null}
        <p>Nothing has to be done where the number is right.</p>
      </Card> : null}
      <Card title="Selling online" count={{ live: 'Open', test: 'Trial', closed: 'Closed' }[shop.state]}>
        {why ? <p>{why}{shop.missing.length > 1 && !shop.pause ? ` ${shop.missing.length - 1} more ${shop.missing.length === 2 ? 'thing is' : 'things are'} missing.` : ''}</p> : null}
        {shop.pause ? <TryAgain first /> : null}
        {trouble.alarms.map(({ code, e }) => (
          <div key={e.id} className="kd-ask kd-alarm"><p><strong>{alarmSays(code, e, null, site)}</strong></p>
            {DONE_BY_HAND.includes(code) ? <Step ask={{ step: 'done', button: 'Done', says: ['Press this when it has been dealt with. The line then goes.'], boxes: [], send: { ...HERE, alarm: String(e.id) } }} action="/api/globals/selling/run" /> : null}</div>
        ))}
        {(sells || open.length > 0) && trouble.silent ? <p><strong>{trouble.ago === null ? 'The timer has not run yet.' : `The timer has not run for ${lasting(trouble.ago)}.`}</strong> Please tell whoever looks after the site.</p> : null}
        {trouble.mails ? <p><strong>{trouble.mails} {trouble.mails === 1 ? 'mail is' : 'mails are'} waiting and cannot go out.</strong></p> : null}
        {lacking.length ? <p>{lacking.length} {lacking.length === 1 ? 'piece' : 'pieces'} on the site cannot be bought online yet: {lacking.slice(0, 3).map((p, i) => <span key={p.id}>{i ? ', ' : ''}<Link href={`/admin/collections/pieces/${p.id}/now`}>{p.name}</Link></span>)}{lacking.length > 3 ? ' and others' : ''}.</p> : null}
        {check && sells ? <p>{check}</p> : null}
        <Link className="kd-more" href="/admin/globals/selling">Open the settings</Link>
      </Card>
    </>
  )
}
