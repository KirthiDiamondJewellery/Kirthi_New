import Link from 'next/link'
import type { Payload } from 'payload'

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const DRAFTABLE = [['pieces', 'Piece', 'name'], ['journal', 'Article', 'title'], ['bridal-stories', 'Bridal story', 'title'], ['case-studies', 'Commission', 'title'], ['pages', 'Page', 'title'], ['boutiques', 'Boutique', 'name'], ['policies', 'Policy', 'title'], ['faqs', 'Question', 'question']] as const

/** The first thing staff see: what needs a reply, what is waiting to be published, and what cannot be shown yet. */
export async function Dashboard({ payload, user }: { payload: Payload; user?: { name?: string | null; email?: string; role?: string } | null }) {
  // Customers' names and numbers are for those who answer them.
  const answers = user?.role === 'owner' || user?.role === 'editor'
  const fresh = { status: { equals: 'new' } } as const
  const [rate, enquiries, unsure, media, verification] = await Promise.all([
    payload.findGlobal({ slug: 'gold-rate', depth: 0 }),
    answers ? payload.find({ collection: 'enquiries', where: { and: [fresh, { doubt: { exists: false } }] }, sort: '-createdAt', limit: 5, depth: 0 }) : null,
    answers ? payload.count({ collection: 'enquiries', where: { and: [fresh, { doubt: { exists: true } }] } }) : null,
    payload.find({ collection: 'media', where: { readyToPublish: { not_equals: true } }, sort: '-createdAt', limit: 5, depth: 0 }),
    payload.findGlobal({ slug: 'verification', depth: 0 }),
  ])
  const drafts = (await Promise.all(DRAFTABLE.map(async ([slug, label, title]) =>
    (await payload.find({ collection: slug, where: { _status: { equals: 'draft' } }, sort: '-updatedAt', limit: 5, depth: 0, draft: true })).docs.map((d) => ({ slug, label, id: d.id, title: String((d as unknown as Record<string, unknown>)[title] ?? 'Untitled'), updatedAt: d.updatedAt })),
  ))).flat().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  return (
    <div className="kd">
      <h2>{user?.name ? `Good day, ${user.name}.` : 'Good day.'}</h2>
      <div className="kd-grid">
        <section className="kd-card">
          <h3>Gold rate <b>{rate.rate22 ? `Rs ${rate.rate22.toLocaleString('en-IN')}` : 'Not set'}</b></h3>
          {rate.rate22 ? <p>22kt per gram{rate.rateDate ? `, for ${when(rate.rateDate)}` : ''}. 18kt: Rs {(rate.rate18 ?? 0).toLocaleString('en-IN')}.</p> : <p>No rate yet, so no piece shows a worked-out price.</p>}
          {rate.heldRate22 ? <p><strong>A reading of Rs {rate.heldRate22.toLocaleString('en-IN')} is waiting for you.</strong> {rate.heldReason} Prices are holding at the rate above.</p> : null}
          {rate.problem ? <p><strong>The rate could not be read.</strong> {rate.problem} Prices are holding.</p> : null}
          <Link className="kd-more" href="/admin/globals/gold-rate">Open the gold rate</Link>
        </section>
        {enquiries ? <section className="kd-card">
          <h3>New enquiries <b>{enquiries.totalDocs}</b></h3>
          {enquiries.docs.length ? <ul>{enquiries.docs.map((e) => <li key={e.id}><Link href={`/admin/collections/enquiries/${e.id}`}>{e.name}<span>{e.context ?? 'Enquiry'} · {when(e.createdAt)}</span></Link></li>)}</ul> : <p>Nothing waiting for a reply.</p>}
          {unsure?.totalDocs ? <p><Link href="/admin/collections/enquiries?where[or][0][and][0][doubt][exists]=true">{unsure.totalDocs} more may not be from a person</Link>. Please look: nothing is thrown away.</p> : null}
          <Link className="kd-more" href="/admin/collections/enquiries">All enquiries</Link>
        </section> : null}
        <section className="kd-card">
          <h3>Drafts not yet published <b>{drafts.length}</b></h3>
          {drafts.length ? <ul>{drafts.slice(0, 6).map((d) => <li key={d.slug + d.id}><Link href={`/admin/collections/${d.slug}/${d.id}`}>{d.title}<span>{d.label} · {when(d.updatedAt)}</span></Link></li>)}</ul> : <p>Everything written has been published.</p>}
        </section>
        <section className="kd-card">
          <h3>Media that cannot be shown yet <b>{media.totalDocs}</b></h3>
          {media.docs.length ? <ul>{media.docs.map((m) => <li key={m.id}><Link href={`/admin/collections/media/${m.id}`}>{m.filename}<span>{m.alt ? 'Provenance' : 'Alt text'} missing</span></Link></li>)}</ul> : <p>Every image and film has alt text and complete provenance.</p>}
          <p>An item appears on the site once it has alt text and its provenance is complete.</p>
        </section>
        <section className="kd-card">
          <h3>Last check of the site</h3>
          {verification.checkedAt
            ? <p>{when(verification.checkedAt)}: {verification.failed ? `${verification.failed} check${verification.failed === 1 ? '' : 's'} failed` : 'nothing failed'}, {verification.passed ?? 0} passed{verification.waiting ? `, ${verification.waiting} waiting` : ''}.</p>
            : <p>No check has been recorded yet. The nightly check starts at launch.</p>}
          {verification.reportUrl ? <a className="kd-more" href={verification.reportUrl}>Open the report</a> : null}
        </section>
      </div>
    </div>
  )
}
export default Dashboard
