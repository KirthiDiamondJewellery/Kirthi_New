import { SetStepNav } from '@payloadcms/ui'
import type { DefaultServerCellComponentProps, DocumentViewServerProps, Payload, UIFieldServerProps } from 'payload'
import Link from 'next/link'
import type { OrderEvent, Piece, Why } from '@/lib/orders/contract'
import { holderSays, shortly } from '@/lib/orders/onPiece'
import { quoteOf } from '@/lib/orders/quote'
import { canClaim, holderOf, lockOf, orderNow, rootOf } from '@/lib/orders/rules'
import { isSaid, said } from '@/lib/orders/said'
import { askPiece, labelled, PIECE_STEPS, staffOf } from '@/lib/orders/staffSteps'
import { lockedPieces } from '@/lib/cms'
import { modeNow, shopOf, siteNow } from '@/lib/selling'
import { Copy } from './Press'
import { Step } from './Steps'

const tab = (id: number | string) => `/admin/collections/pieces/${id}/now`
/** In a few words whether somebody has the piece. One that is made to order can be ordered again and again. */
const State = async ({ id, made }: { id: number; made: boolean }) => (made ? 'Made to order' : shortly((await lockedPieces(modeNow())).get(id) ?? null, new Date()))

/** First in the side column of a piece: whether it is free, held or sold. The buttons stand on a tab of their own, because no form can stand inside another. */
export function PieceNow({ data, id }: UIFieldServerProps) {
  const piece = data as Partial<Piece> | undefined
  if (!id) return null
  return <p className="ko-side"><Link href={tab(id)}><strong><State id={Number(id)} made={piece?.availability === 'made-to-order'} /></strong><span>Sold or held</span></Link></p>
}
/** The same in the list of pieces. Payload draws it in the form too, where there is no `rowData`. */
export const PieceNowCell = ({ rowData }: Partial<DefaultServerCellComponentProps>) => (rowData ? <State id={Number(rowData.id)} made={rowData.availability === 'made-to-order'} /> : null)

/** Whether it can be bought on the site just now, and if not, why. What is missing on the piece itself stands beneath, line by line. */
const NOT: Partial<Record<Why, string>> = { closed: 'online buying is closed', enquiry: 'this piece is sold by enquiry only', 'above-limit': 'its price is above the largest amount that Razorpay takes', 'no-rate': 'there is no gold rate for today', 'rate-held': 'the gold rate of today waits for somebody to confirm it' }
const online = (why: Why | null) => (why ? `Cannot be bought online${NOT[why] ? `: ${NOT[why]}` : ''}.` : 'Can be bought online.')

/** The order or hold that has the piece, with what the trail knows of it: who has sold it, and whether it was a hold of the house. */
async function holding(payload: Payload, id: number) {
  const holder = await holderOf(payload, id, modeNow())
  if (!holder) return { holder, client: false, made: undefined as OrderEvent | undefined }
  const [x, root] = await Promise.all([orderNow(payload, { id: holder.id }), rootOf(holder) === holder.id ? null : orderNow(payload, { id: rootOf(holder) })])
  // Only a hold of the house is passed on to the order of its client.
  return { holder, client: root?.order.state === 'released' && !root.order.closedAt, made: x?.events.find((e) => e.kind === 'step' && ['sold', 'sold-to-client', 'hold'].includes(e.what)) }
}

/** The tab “Sold or held” (15.4): who has the piece, whether it can be bought online, and the buttons for it. Everybody who is signed in finds it, contributors without any name. */
export async function PieceNowTab({ doc, hasPublishedDoc, payload, searchParams, user }: DocumentViewServerProps) {
  const who = staffOf(user), id = Number(doc.id), now = new Date()
  if (!who || !id) return null
  const [piece, { holder, client, made }, site, rate] = await Promise.all([payload.findByID({ collection: 'pieces', id, depth: 0, draft: true }), holding(payload, id), siteNow(payload, now), payload.findGlobal({ slug: 'gold-rate', depth: 0 })])
  const names = who.role !== 'contributor', toOrder = piece.availability === 'made-to-order', quote = quoteOf({ piece, rate, facts: site.facts, shop: await shopOf(payload, site), lock: holder && lockOf(holder), hold: false, now })
  const asks = PIECE_STEPS.filter((step) => !(toOrder && ['sold', 'hold'].includes(step)) && !(step === 'hide' && !hasPublishedDoc) && canClaim(holder, step, who, now) === true)
    .flatMap((step) => askPiece(step, { holder, site, needsPan: quote.needsPan, staff: names }))
  // The link opens the order of a client without a password. Whoever has made the hold has to be able to give it to him.
  const link = holder?.state === 'held' && (names || made?.by === who.id) ? `${site.url}/order/${holder.token}` : null
  const code = searchParams?.said, step = typeof searchParams?.step === 'string' ? searchParams.step : '', fields = typeof searchParams?.fields === 'string' ? searchParams.fields : ''
  const [state, ...more] = holderSays(holder, now, { names, client, by: made && { who: made.byWhom, at: new Date(made.at) } })
  return (
    <div className="ko gutter--left gutter--right">
      <SetStepNav nav={[{ label: 'Pieces', url: '/admin/collections/pieces' }, { label: piece.name, url: `/admin/collections/pieces/${id}` }, { label: 'Sold or held' }]} />
      {isSaid(code, 'staff') ? <p className="ko-said" role="status">{said(code, 'staff', holder, { ...(names && holder?.buyerName ? { name: holder.buyerName } : {}), ...(fields ? { fields: labelled(askPiece(step, { holder, site, needsPan: true, staff: true }), fields) } : {}) })}</p> : null}
      <section className="ko-now">
        <h2 className="ko-state">{toOrder && !holder ? 'Made to order.' : state}</h2>
        {more.map((line) => <p key={line}><strong>{line}</strong></p>)}
        {toOrder && !holder ? <p>It can be ordered again and again, so nobody holds it. Its orders stand in the list of orders.</p> : null}
        {!holder || state === 'Free.' ? <p>{hasPublishedDoc ? online(quote.why) : 'It is not on the site.'}</p> : null}
        {!holder && quote.why === 'above-limit' && site.s.bankDetails?.trim() ? <p>A client for whom you hold it can order it and pay by bank transfer.</p> : null}
        {quote.gaps.length && !holder ? <><p>Before it can be bought online:</p><ul>{quote.gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul></> : null}
        {names && holder && state !== 'Free.' ? <p><a className="ko-link" href={`/admin/collections/orders/${holder.id}`}>Open the {holder.state === 'held' ? 'hold' : holder.state === 'sold' ? 'sale' : 'order'}</a></p> : null}
        {link ? <div className="ko-step"><p>{holder!.buyerEmail ? 'The client has this link by e-mail. It opens the hold without a password.' : 'Give this link to the client and to nobody else. It opens the hold without a password, and there the client can buy the piece.'}</p><Copy text={link} label="Copy the link for the client" /></div> : null}
        {asks.map((ask) => <Step key={ask.step} ask={ask} action={`/api/pieces/${id}/now`} />)}
        {holder?.state === 'awaiting' && state !== 'Free.' ? <p>Nothing can be pressed here while somebody is buying it.{names ? ' If the order has to end before it is paid, that is done on its own screen.' : ''}</p> : null}
      </section>
    </div>
  )
}
export default PieceNow
