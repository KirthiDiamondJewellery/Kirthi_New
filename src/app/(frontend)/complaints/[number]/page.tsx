import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AskUs } from '@/components/shop/AskUs'
import { cms } from '@/lib/cms'
import type { Complaint } from '@/lib/orders/contract'
import { day } from '@/lib/orders/words'
import { tie } from '@/lib/text'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Complaint', robots: { index: false, follow: false }, formatDetection: { telephone: false } }

/** How far a complaint has come (13.8). Whoever has the number may have it from somebody else, so nothing here says who complained, or of what. */
export default async function OneComplaint({ params }: { params: Promise<{ number: string }> }) {
  const number = (await params).number.toUpperCase()
  if (!/^[0-9A-Z]{10}$/.test(number)) notFound()
  const payload = await cms()
  const c = (await payload.find({ collection: 'complaints', where: { number: { equals: number } }, limit: 1, depth: 0, select: { receivedAt: true, settleBy: true, settledAt: true, state: true } })).docs[0] as Complaint | undefined
  if (!c) notFound()
  const settled = c.state === 'settled' && c.settledAt ? day(new Date(c.settledAt)) : null
  // Said only once it is true: a mail can be on its way, and without an address there is none.
  const sent = settled && (await payload.count({ collection: 'order-events', where: { and: [{ complaint: { equals: c.id } }, { what: { equals: 'complaint-answer' } }, { doneAt: { exists: true } }, { problem: { exists: false } }] } })).totalDocs
  return (
    <article className="buying" data-ground="stone">
      <div className="page-head"><div className="wrap"><h1>Complaint {number}</h1></div></div>
      <section className="wrap">
        <p>{tie(settled ? `It was settled on ${settled}${sent ? ', and the answer was sent to you' : ''}.` : 'It is being looked at.')}</p>
        <dl className="given">
          <div><dt>Received</dt><dd>{day(new Date(c.receivedAt!))}</dd></div>
          {settled ? null : <div><dt>To be settled by</dt><dd>{day(new Date(c.settleBy!))}</dd></div>}
        </dl>
        <p>You can also call the National Consumer Helpline, <a href="tel:1915">1915</a>.</p>
      </section>
      <AskUs />
    </article>
  )
}
