import Link from 'next/link'
import type { Payload } from 'payload'
import { addressesNow } from '@/lib/addresses'
import { notTold } from '@/lib/enquiry'
import { warningAbout } from '@/lib/goldRate'
import { dayBegins, momentInWords } from '@/lib/india'
import { detailProblems } from '@/lib/mediaRules'
import { comingPlans, missedPlans } from '@/lib/plans'
import { isFile, normalisePath } from '@/lib/redirects'

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const DRAFTABLE = [['pieces', 'Piece', 'name'], ['collections', 'Collection', 'name'], ['journal', 'Article', 'title'], ['bridal-stories', 'Bridal story', 'title'], ['case-studies', 'Commission', 'title'], ['pages', 'Page', 'title'], ['boutiques', 'Boutique', 'name'], ['policies', 'Policy', 'title'], ['faqs', 'Question', 'question']] as const

/** A card names the next twelve of what is waiting. That there are more is said, and where they can be seen. */
const TWELVE = 12
const More = ({ n, href }: { n: number; href?: string }) => (n <= TWELVE ? null : href ? <Link className="kd-more" href={href}>And {n - TWELVE} more</Link> : <p>And {n - TWELVE} more.</p>)

/** The first thing staff see: what needs a reply, what is waiting to be published, and what cannot be shown yet. */
export async function Dashboard({ payload, user }: { payload: Payload; user?: { name?: string | null; email?: string; role?: string } | null }) {
  // Customers' names and numbers are for those who answer them.
  const answers = user?.role === 'owner' || user?.role === 'editor'
  const fresh = { status: { equals: 'new' } } as const
  const today = dayBegins(new Date()), month = dayBegins(new Date(), 31), stillShown = { withheld: { not_equals: true } } as const
  const [rate, enquiries, unsure, unsent, media, rights, ended, verification] = await Promise.all([
    payload.findGlobal({ slug: 'gold-rate', depth: 0 }),
    answers ? payload.find({ collection: 'enquiries', where: { and: [fresh, { doubt: { exists: false } }] }, sort: '-createdAt', limit: 5, depth: 0 }) : null,
    answers ? payload.count({ collection: 'enquiries', where: { and: [fresh, { doubt: { exists: true } }] } }) : null,
    answers ? payload.count({ collection: 'enquiries', where: { and: [fresh, notTold()] } }) : null,
    // What was taken off the site on purpose is not waiting for anybody.
    payload.find({ collection: 'media', where: { and: [{ readyToPublish: { not_equals: true } }, { withheld: { not_equals: true } }] }, sort: '-createdAt', limit: 5, depth: 0 }),
    payload.find({ collection: 'media', where: { and: [{ rightsExpire: { greater_than_equal: today } }, { rightsExpire: { less_than: month } }, stillShown] }, sort: 'rightsExpire', limit: TWELVE, depth: 0 }),
    payload.count({ collection: 'media', where: { and: [{ rightsExpire: { less_than: today } }, stillShown] } }),
    payload.findGlobal({ slug: 'verification', depth: 0 }),
  ])
  // One without a name was opened and not written yet. If it stays that way, the night clears it away.
  const kinds = await Promise.all(DRAFTABLE.map(async ([slug, label, title]) => {
    const { docs, totalDocs } = await payload.find({ collection: slug, where: { and: [{ _status: { equals: 'draft' } }, { [title]: { exists: true } }, { [title]: { not_equals: '' } }] }, sort: '-updatedAt', limit: 6, depth: 0, draft: true })
    return { totalDocs, docs: docs.map((d) => ({ slug, label, id: d.id, title: String((d as unknown as Record<string, unknown>)[title]), updatedAt: d.updatedAt })) }
  }))
  const drafts = kinds.flatMap((k) => k.docs).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6), waiting = kinds.reduce((n, k) => n + k.totalDocs, 0)

  // What went wrong lately. The faults are for the owner; a publication that did not happen is for everybody who writes.
  const faults = user?.role === 'owner' ? await payload.find({ collection: 'problems', sort: '-lastAt', limit: 4, depth: 0 }) : null
  const [planned, late] = [await comingPlans(payload), await missedPlans(payload)]

  const warning = warningAbout(rate)
  // Old addresses whose new page is not there. Visitors who come by them find "This page is not here".
  const live = await addressesNow(payload)
  const resting = answers ? (await payload.find({ collection: 'redirects', where: { gone: { not_equals: true } }, limit: 0, pagination: false, depth: 0, sort: 'from' })).docs.filter((r) => r.to && !/^https?:/.test(r.to) && !isFile(r.to) && !live.has(normalisePath(r.to))) : []

  return (
    <div className="kd">
      <h2>{user?.name ? `Good day, ${user.name}.` : 'Good day.'}</h2>
      <div className="kd-grid">
        <section className="kd-card">
          <h3>Gold rate <b>{rate.rate22 ? `Rs ${rate.rate22.toLocaleString('en-IN')}` : 'Not set'}</b></h3>
          {rate.rate22 ? <p>22kt per gram{rate.rateDate ? `, for ${when(rate.rateDate)}` : ''}. 18kt: Rs {(rate.rate18 ?? 0).toLocaleString('en-IN')}.</p> : <p>No rate yet, so no piece shows a worked-out price.</p>}
          {warning ? <p><strong>{warning.title}.</strong> {warning.text}</p> : rate.problem ? <p>The last reading did not work: {rate.problem} It is tried again every hour until the evening.</p> : null}
          <Link className="kd-more" href="/admin/globals/gold-rate">Open the gold rate</Link>
        </section>
        {enquiries ? <section className="kd-card">
          <h3>New enquiries <b>{enquiries.totalDocs}</b></h3>
          {enquiries.docs.length ? <ul>{enquiries.docs.map((e) => <li key={e.id}><Link href={`/admin/collections/enquiries/${e.id}`}>{e.name}<span>{e.context ?? 'Enquiry'} · {when(e.createdAt)}</span></Link></li>)}</ul> : <p>Nothing waiting for a reply.</p>}
          {unsure?.totalDocs ? <p><Link href="/admin/collections/enquiries?where[or][0][and][0][doubt][exists]=true">{unsure.totalDocs} more may not be from a person</Link>. Please look: nothing is thrown away.</p> : null}
          {unsent?.totalDocs ? <p><strong>{unsent.totalDocs} of them did not go out by mail.</strong> <Link href="/admin/collections/enquiries?sort=mail">Please look at them here</Link>.</p> : null}
          <Link className="kd-more" href="/admin/collections/enquiries">All enquiries</Link>
        </section> : null}
        <section className="kd-card">
          <h3>Drafts not yet published <b>{waiting}</b></h3>
          {drafts.length ? <ul>{drafts.map((d) => <li key={d.slug + d.id}><Link href={`/admin/collections/${d.slug}/${d.id}`}>{d.title}<span>{d.label} · {when(d.updatedAt)}</span></Link></li>)}</ul> : <p>Everything written has been published.</p>}
        </section>
        {planned.length ? <section className="kd-card">
          <h3>Planned <b>{planned.length}</b></h3>
          <ul>{planned.slice(0, TWELVE).map((p) => <li key={p.id}><Link href={p.href}>{p.title}<span>{p.idle ? `planned to come off the site on ${momentInWords(p.at, 'short')}, but it is ${p.idle}` : `${p.type === 'unpublish' ? 'comes off the site' : 'goes online'} on ${momentInWords(p.at, 'short')}`}</span></Link></li>)}</ul>
          <More n={planned.length} />
          <p>These happen by themselves, in the time of India. To change one, open the entry, press the arrow beside “Publish changes” and choose “Schedule Publish”.</p>
        </section> : null}
        {late.length ? <section className="kd-card">
          <h3>Plans that did not happen <b>{late.length}</b></h3>
          <ul>{late.slice(0, TWELVE).map((l) => <li key={l.id}><Link href={l.href}>{l.title}<span>was not {l.type === 'unpublish' ? 'taken down' : 'published'} at its time. {l.reason}</span></Link></li>)}</ul>
          <More n={late.length} />
          <p>Open the entry, put right what is named here, and publish it or plan it again. This note then goes by itself.</p>
        </section> : null}
        {faults?.totalDocs ? <section className="kd-card">
          <h3>Faults the site noted <b>{faults.totalDocs}</b></h3>
          <ul>{faults.docs.map((f) => <li key={f.id}><Link href={`/admin/collections/problems/${f.id}`}>{f.page}<span>{f.times === 1 ? 'once' : `${f.times} times`} · {when(f.lastAt ?? f.createdAt)}</span></Link></li>)}</ul>
          <p>Show these to whoever looks after the site, and delete them once they are dealt with.</p>
        </section> : null}
        <section className="kd-card">
          <h3>Media that cannot be shown yet <b>{media.totalDocs}</b></h3>
          {media.docs.length ? <ul>{media.docs.map((m) => <li key={m.id}><Link href={`/admin/collections/media/${m.id}`}>{m.filename}<span>{(detailProblems(m)[0] ?? 'Open it and save it once.').replace(/\.$/, '')}</span></Link></li>)}</ul> : <p>Every image and film has alt text and complete provenance.</p>}
          <p>An item appears on the site once it has alt text and its provenance is complete.</p>
        </section>
        {rights.docs.length || ended.totalDocs ? <section className="kd-card">
          <h3>Pictures with a last day <b>{rights.totalDocs}</b></h3>
          {rights.docs.length ? <ul>{rights.docs.map((m) => <li key={m.id}><Link href={`/admin/collections/media/${m.id}`}>{m.filename}<span>until {when(m.rightsExpire!)}</span></Link></li>)}</ul> : <p>None ends within the next month.</p>}
          <More n={rights.totalDocs} href={`/admin/collections/media?sort=rightsExpire&where[or][0][and][0][rightsExpire][greater_than_equal]=${encodeURIComponent(today)}&where[or][0][and][1][rightsExpire][less_than]=${encodeURIComponent(month)}&where[or][0][and][2][withheld][not_equals]=true`} />
          {rights.docs.length ? <p>After that day a picture is gone from every page by itself. Renew the right and enter the new date, or choose another picture.</p> : null}
          {ended.totalDocs ? <p><Link href={`/admin/collections/media?where[or][0][and][0][rightsExpire][less_than]=${encodeURIComponent(today)}&where[or][0][and][1][withheld][not_equals]=true`}>{ended.totalDocs}{rights.docs.length ? ' more' : ''} {ended.totalDocs === 1 ? 'has' : 'have'} ended</Link> and {ended.totalDocs === 1 ? 'is' : 'are'} off the site.</p> : null}
        </section> : null}
        {resting.length ? <section className="kd-card">
          <h3>Old addresses that lead nowhere yet <b>{resting.length}</b></h3>
          <ul>{resting.slice(0, 6).map((r) => <li key={r.id}><Link href={`/admin/collections/redirects/${r.id}`}>{r.from}<span>{r.to} is not published</span></Link></li>)}</ul>
          <p>Each starts to work by itself once its page is published.</p>
          <Link className="kd-more" href="/admin/collections/redirects">All redirects</Link>
        </section> : null}
        <section className="kd-card">
          <h3>Last check of the site</h3>
          {verification.checkedAt
            ? <p>{when(verification.checkedAt)}: {verification.failed ? `${verification.failed} check${verification.failed === 1 ? '' : 's'} failed` : 'nothing failed'}, {verification.passed ?? 0} passed{verification.waiting ? `, ${verification.waiting} waiting` : ''}.</p>
            : <p>No check has been recorded yet.</p>}
          {verification.reportUrl ? <a className="kd-more" href={verification.reportUrl}>Open the report</a> : null}
        </section>
      </div>
    </div>
  )
}
export default Dashboard
