import { SetStepNav } from '@payloadcms/ui'
import Link from 'next/link'
import type { DocumentViewServerProps, UIFieldServerProps } from 'payload'
import type { Kept, OrderEvent } from '@/lib/orders/contract'
import { alarmSays } from '@/lib/orders/needs'
import { DONE_BY_HAND } from '@/lib/orders/rules'
import { CHECKED, type Checked, RAN, type Ran } from '@/lib/orders/staffEndpoints'
import { type Ask, staffOf } from '@/lib/orders/staffSteps'
import { moment } from '@/lib/orders/words'
import { KV, mailServer, shopNow, shopOf, siteNow } from '@/lib/selling'
import { Copy } from './Press'
import { lasting, shopTroubles, STATE, TryAgain, whyClosed } from './ShopCards'
import { Step } from './Steps'

const CHECK = '/admin/globals/selling/check'
const List = ({ title, lines }: { title: string; lines: string[] }) => (lines.length ? <><h3>{title}</h3><ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul></> : null)

/** On the page “Selling online”: open, closed or in trial, and what is missing (15.6). It stands in Payload's form, so it has no button. */
export async function SellingPanel({ payload }: UIFieldServerProps) {
  const shop = await shopNow(payload), why = whyClosed(shop)
  return (
    <div className="ko-panel">
      <p className="ko-state">Online buying is {STATE[shop.state]}.</p>
      {shop.pause ? <p>{why} When the matter is settled, press “Try again” on the tab <Link href={CHECK}>Check</Link>.</p> : null}
      <List title={shop.state === 'closed' ? 'Missing before it can open' : 'Missing'} lines={shop.missing} />
      {shop.state === 'closed' && !shop.missing.length && !shop.pause && !shop.s.on ? <p>Nothing is missing. Set the tick below and save, and online buying is open.</p> : null}
      <List title="Good to know" lines={shop.warnings} />
    </div>
  )
}

/** What Razorpay has to report, as it calls it. The page of its settings has a box to tick for each. */
const EVENTS = ['payment_link.paid', 'payment_link.expired', 'payment_link.cancelled', 'order.paid', 'payment.captured', 'payment.authorized', 'payment.failed', 'refund.created', 'refund.processed', 'refund.failed']
const PROOF = '/api/globals/selling/proof', RUN = '/api/globals/selling/run'
const SEND: Ask = { step: 'send', button: 'Send a test mail', says: [], boxes: [] }
const confirm = (stamp: string): Ask => ({ step: 'confirm', button: 'This is the code', says: ['The code holds for one hour.'], send: { stamp }, boxes: [{ kind: 'text', keys: 'numeric', name: 'code', label: 'The code from the mail', must: true, like: ['\\s*[0-9]{3}\\s*[0-9]{3}\\s*', 'The code has six digits.'] }] })
const TIDY: Ask = { step: 'tidy', button: 'Run it now', says: [], boxes: [] }
const BOOKS: Ask = { step: 'books', button: 'Compare', says: [], boxes: [{ kind: 'text', keys: 'numeric', name: 'days', label: 'How many days back?', value: '7', must: true, hint: 'At most 60.', like: ['\\s*[0-9]{1,2}\\s*', 'Please give a number of days, at most 60.'] }] }
const numbered = (value?: string | null): Ask => ({ step: 'number', button: 'Set the last order number', says: ['Only after a backup was restored. The orders between the backup and today are not in the list any more, and their numbers must not be given out again. The buyers have them on their papers.'], boxes: [{ kind: 'text', name: 'number', label: 'The last order number that was used', value: value ?? undefined, hint: 'It stands on the last receipt that was sent. Leave it empty to take the entry away.' }] })

/** How many payments there were. Where none was seen, a line beneath says why, and a number would claim more than is known. */
const found = ({ seen, odd }: { seen: number; odd: string[] }) => (seen || !odd.length ? `: ${seen} ${seen === 1 ? 'payment' : 'payments'}${seen && !odd.length ? ', all known' : ''}` : '')

/** The tab “Check” of the settings: whether mail, timer and Razorpay do their work, each with its button. */
export async function SellingCheck({ payload, searchParams, user }: DocumentViewServerProps) {
  const who = staffOf(user)
  if (!who || who.role === 'contributor') return <div className="ko gutter--left gutter--right"><p>This is for the owner and for editors.</p></div>
  const site = await siteNow(payload, new Date()), [shop, trouble, ran, number, last] = await Promise.all([shopOf(payload, site), shopTroubles(payload, site), payload.kv.get<Ran>(RAN), payload.kv.get<Kept['number']>(KV.number),
    payload.find({ collection: 'order-events', where: { kind: { equals: 'message' } }, sort: '-at', limit: 1, depth: 0, overrideAccess: true })])
  const code = searchParams?.said, says = typeof code === 'string' && Object.hasOwn(CHECKED, code) ? CHECKED[code as Checked] : null, stamp = typeof searchParams?.stamp === 'string' ? searchParams.stamp : null
  const message = (last.docs[0] as OrderEvent | undefined)?.at, { mailProvenAt: proven, mailProvenFor } = site.s, address = `${site.url}/api/razorpay/webhook`
  const done = Object.entries(ran?.tidy?.done ?? {}).filter(([, n]) => n > 0)
  return (
    <div className="ko gutter--left gutter--right">
      <SetStepNav nav={[{ label: 'Selling online', url: '/admin/globals/selling' }, { label: 'Check' }]} />
      {says ? <p className="ko-said" role="status">{says}</p> : null}
      <section className="ko-now">
        <h2>Online buying is {STATE[shop.state]}.</h2>
        {shop.pause ? <><p>{whyClosed(shop)}</p><TryAgain /></> : null}
        {trouble.alarms.length ? <ul>{trouble.alarms.map(({ code: alarm, e }) => (
          <li key={e.id} className="ko-urgent"><p>{alarmSays(alarm, e, null, site)}</p>
            {DONE_BY_HAND.includes(alarm) ? <Step ask={{ step: 'done', button: 'Done', says: ['Press this when it has been dealt with. The line then goes.'], boxes: [], send: { alarm: String(e.id) } }} action={RUN} /> : null}</li>))}</ul> : null}
        <List title={shop.state === 'closed' ? 'Missing before it can open' : 'Missing'} lines={shop.missing} />
        <List title="Good to know" lines={shop.warnings} />
      </section>
      <section>
        <h2>Does mail arrive?</h2>
        <p>{proven ? `A test mail arrived at ${moment(new Date(proven))}.${mailProvenFor === mailServer() ? '' : ' The mail server was changed after that, so please send another one.'}` : 'No test mail has arrived yet.'} It goes to whoever gets the mails about new orders, and holds a code. When you type the code here, it is certain that mail arrives.</p>
        <Step ask={SEND} action={PROOF} open first={!stamp && !proven} />
        {stamp ? <Step ask={confirm(stamp)} action={PROOF} open first /> : null}
      </section>
      <section>
        <h2>Does the timer run?</h2>
        <p>{trouble.ago === null ? 'It has not run yet.' : `It last finished ${lasting(trouble.ago)} ago.`} It comes every ten minutes, asks Razorpay about open orders, sends the mails that wait, and deletes what is no longer needed.</p>
        {trouble.left.length ? <List title="Not done the last time" lines={trouble.left} /> : null}
        <Step ask={TIDY} action={RUN} open />
        {ran?.tidy ? <><p>Run by hand at {moment(new Date(ran.tidy.at))}: {done.length ? done.map(([what, n]) => `${what}: ${n}`).join(', ') : 'nothing was waiting'}.</p><List title="Not done" lines={ran.tidy.left} /></> : null}
      </section>
      <section>
        <h2>Do our orders and Razorpay’s payments agree?</h2>
        <p>This compares every payment at Razorpay with the orders here. The site does it once a night by itself.</p>
        <Step ask={BOOKS} action={RUN} open />
        {ran?.books ? <><p>Asked at {moment(new Date(ran.books.at))}, {ran.books.days} {ran.books.days === 1 ? 'day' : 'days'} back{found(ran.books)}.</p><List title="What was found" lines={ran.books.odd} /></> : null}
        {who.role === 'owner' ? <Step ask={numbered(number)} action={RUN} /> : null}
      </section>
      <section>
        <h2>Razorpay’s messages</h2>
        <p>Last message from Razorpay: {message ? moment(new Date(message)) : 'never'}.</p>
        <p>In Razorpay, under Account &amp; Settings, Webhooks, this address is entered:</p>
        <p>{address}</p>
        <Copy text={address} label="Copy the address" />
        <p>These events are ticked there:</p>
        <ul>{EVENTS.map((e) => <li key={e}>{e}</li>)}<li>everything that begins with payment.dispute</li></ul>
      </section>
    </div>
  )
}
export default SellingPanel
