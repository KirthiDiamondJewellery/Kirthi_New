import Link from 'next/link'
import type { Payload, Where } from 'payload'
import { addressesNow } from '@/lib/addresses'
import { notTold, setApart } from '@/lib/enquiry'
import { warningAbout } from '@/lib/goldRate'
import { dayBegins, momentInWords } from '@/lib/india'
import { checkInWords, checkIsLate } from '@/lib/lastCheck'
import { IN_USE, overdue, undated } from '@/lib/marks'
import { originalProblems, provenanceProblems, soundProblems, UNHEARD } from '@/lib/mediaRules'
import { comingPlans, missedPlans } from '@/lib/plans'
import { isFile, normalisePath } from '@/lib/redirects'
import { LookLink } from './LookLink'
import { ShopCards } from './ShopCards'

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const DRAFTABLE = [['pieces', 'Piece', 'name'], ['collections', 'Collection', 'name'], ['journal', 'Article', 'title'], ['bridal-stories', 'Bridal story', 'title'], ['case-studies', 'Commission', 'title'], ['pages', 'Page', 'title'], ['boutiques', 'Boutique', 'name'], ['policies', 'Policy', 'title'], ['faqs', 'Question', 'question']] as const

/** A list, narrowed to the entries that were counted. */
const asQuery = (v: unknown, at = 'where'): string => (v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => asQuery(x, `${at}[${k}]`)).join('&') : `${at}=${encodeURIComponent(String(v))}`)
const requests = (where: Where) => `/admin/collections/enquiries?${asQuery(where)}`

/** A card names the next twelve of what is waiting. That there are more is said, and where they can be seen. */
const TWELVE = 12
const More = ({ n, href }: { n: number; href?: string }) => (n <= TWELVE ? null : href ? <Link className="kd-more" href={href}>And {n - TWELVE} more</Link> : <p>And {n - TWELVE} more.</p>)

/** The first thing staff see: what needs a reply, what is waiting to be published, and what cannot be shown yet. */
export async function Dashboard({ payload, user }: { payload: Payload; user?: { name?: string | null; email?: string; role?: string } | null }) {
  // Customers' names and numbers are for those who answer them.
  const answers = user?.role === 'owner' || user?.role === 'editor'
  const silent = notTold(), dayless = undated(), past = overdue(), today = dayBegins(new Date()), stillShown = { withheld: { not_equals: true } } as const
  const soon: Where = { or: [{ and: [{ rightsExpire: { greater_than_equal: today } }, { rightsExpire: { less_than: dayBegins(new Date(), 31) } }, stillShown] }] }, over: Where = { or: [{ and: [{ rightsExpire: { less_than: today } }, stillShown] }] }
  const [rate, enquiries, unsure, unsent, forgotten, stuck, media, unheard, rights, ended, verification] = await Promise.all([
    payload.findGlobal({ slug: 'gold-rate', depth: 0 }),
    answers ? payload.find({ collection: 'enquiries', where: { and: [{ status: { equals: 'new' } }, IN_USE, { or: [{ mail: { exists: false } }, { mail: { not_in: ['doubtful', 'many'] } }] }] }, sort: '-createdAt', limit: 5, depth: 0 }) : null,
    answers ? payload.count({ collection: 'enquiries', where: setApart }) : null,
    answers ? payload.count({ collection: 'enquiries', where: silent }) : null,
    answers ? payload.count({ collection: 'enquiries', where: dayless }) : null,
    answers ? payload.count({ collection: 'enquiries', where: past }) : null,
    // What was taken off the site on purpose is not waiting for anybody, nor what was made from it.
    payload.find({ collection: 'media', where: { and: [{ readyToPublish: { not_equals: true } }, { withheld: { not_equals: true } }, { 'sourceOriginal.withheld': { not_equals: true } }] }, sort: '-createdAt', limit: 5, depth: 1 }),
    // Films that were on the site before anybody asked for their words.
    payload.find({ collection: 'media', where: UNHEARD, sort: '-createdAt', limit: 5, depth: 0 }),
    payload.find({ collection: 'media', where: soon, sort: 'rightsExpire', limit: TWELVE, depth: 0 }),
    payload.count({ collection: 'media', where: over }),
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
  // Files that nothing uses any more, while storage still has them. A paper can carry a client's name and signature.
  const undeleted = user?.role === 'owner' ? (await payload.find({ collection: 'leftovers', where: { tries: { greater_than: 0 } }, limit: 0, pagination: false, depth: 0 })).docs : []
  const papers = undeleted.filter((f) => f.library === 'documents').length, pictures = undeleted.length - papers
  const [planned, late] = [await comingPlans(payload), await missedPlans(payload)]

  const warning = warningAbout(rate)
  // Old addresses whose new page is not there. Visitors who come by them find "This page is not here".
  const live = await addressesNow(payload), selling = await ShopCards({ payload, user })
  const resting = answers ? (await payload.find({ collection: 'redirects', where: { gone: { not_equals: true } }, limit: 0, pagination: false, depth: 0, sort: 'from' })).docs.filter((r) => r.to && !/^https?:/.test(r.to) && !isFile(r.to) && !live.has(normalisePath(r.to))) : []

  return (
    <div className="kd">
      <h2>{user?.name ? `Good day, ${user.name}.` : 'Good day.'}</h2>
      <div className="kd-grid">
        {selling}
        <section className="kd-card">
          <h3>Gold rate <b>{rate.rate22 ? `Rs ${rate.rate22.toLocaleString('en-IN')}` : 'Not set'}</b></h3>
          {rate.rate22 ? <p>22kt per gram{rate.rateDate ? `, for ${when(rate.rateDate)}` : ''}. 18kt: Rs {(rate.rate18 ?? 0).toLocaleString('en-IN')}.</p> : <p>No rate yet, so no piece shows a worked-out price.</p>}
          {warning ? <p><strong>{warning.title}.</strong> {warning.text}</p> : rate.problem ? <p>The last reading did not work: {rate.problem} It is tried again every hour until the evening.</p> : null}
          <Link className="kd-more" href="/admin/globals/gold-rate">Open the gold rate</Link>
        </section>
        {enquiries ? <section className="kd-card">
          <h3>New enquiries <b>{enquiries.totalDocs}</b></h3>
          {enquiries.docs.length ? <ul>{enquiries.docs.map((e) => <li key={e.id}><Link href={`/admin/collections/enquiries/${e.id}`}>{e.rightName || e.name}<span>{e.context ?? 'Enquiry'} · {when(e.createdAt)}</span></Link></li>)}</ul> : unsure?.totalDocs ? null : <p>Nothing waiting for a reply.</p>}
          {unsure?.totalDocs ? <p><Link href={requests(setApart)}>{unsure.totalDocs} more may not be from a person</Link>. Please look: nothing is thrown away.</p> : null}
          {unsent?.totalDocs ? <p><strong>{unsent.totalDocs} did not go out by mail.</strong> <Link href={requests(silent)}>Please look at them here</Link>.</p> : null}
          {forgotten?.totalDocs ? <p><Link href={requests(dayless)}>{forgotten.totalDocs === 1 ? 'One request that is' : `${forgotten.totalDocs} requests that are`} not used any more</Link> {forgotten.totalDocs === 1 ? 'has no day on which it is' : 'have no day on which they are'} deleted.</p> : null}
          {stuck?.totalDocs ? <p><Link href={requests(past)}>{stuck.totalDocs === 1 ? 'One request' : `${stuck.totalDocs} requests`} whose day has come</Link> could not be deleted. The site tries again every night. If {stuck.totalDocs === 1 ? 'it is' : 'they are'} still here in two days, tell whoever looks after the site.</p> : null}
          <div className="kd-ways"><Link className="kd-more" href="/admin/collections/enquiries">All enquiries</Link><LookLink /></div>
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
        {undeleted.length ? <section className="kd-card">
          <h3>Files that could not be deleted <b>{undeleted.length}</b></h3>
          <p>{[papers && `${papers} ${papers === 1 ? 'paper' : 'papers'}`, pictures && `${pictures} ${pictures === 1 ? 'file' : 'files'} of photographs and film`].filter(Boolean).join(' and ')} of deleted or exchanged entries. The file store did not answer. The site asks again every night, and this note goes by itself.</p>
          <Link className="kd-more" href="/admin/collections/leftovers">See the files</Link>
        </section> : null}
        <section className="kd-card">
          <h3>Media that cannot be shown yet <b>{media.totalDocs}</b></h3>
          {media.docs.length ? <ul>{media.docs.map((m) => <li key={m.id}><Link href={`/admin/collections/media/${m.id}`}>{m.filename}<span>{(provenanceProblems(m)[0] ?? soundProblems(m)[0] ?? (m.sourceOriginal && typeof m.sourceOriginal === 'object' && originalProblems(m.sourceOriginal).length ? 'Its original is not ready' : 'Open it and save it once')).replace(/\.$/, '')}</span></Link></li>)}</ul> : <p>Every image and film has alt text and complete provenance.</p>}
          {unheard.docs.length ? <><p>{unheard.totalDocs === 1 ? 'One film is' : `${unheard.totalDocs} films are`} on the site without captions. {unheard.totalDocs === 1 ? 'It stays' : 'They stay'}, but whoever cannot hear {unheard.totalDocs === 1 ? 'it' : 'them'} misses what is said:</p><ul>{unheard.docs.map((m) => <li key={m.id}><Link href={`/admin/collections/media/${m.id}`}>{m.filename}<span>Add captions, or tick “Nobody speaks in this film”</span></Link></li>)}</ul></> : null}
          <p>An item appears on the site once it has alt text and its provenance is complete.</p>
        </section>
        {rights.docs.length || ended.totalDocs ? <section className="kd-card">
          <h3>Pictures with a last day <b>{rights.totalDocs}</b></h3>
          {rights.docs.length ? <ul>{rights.docs.map((m) => <li key={m.id}><Link href={`/admin/collections/media/${m.id}`}>{m.filename}<span>until {when(m.rightsExpire!)}</span></Link></li>)}</ul> : <p>None ends within the next month.</p>}
          <More n={rights.totalDocs} href={`/admin/collections/media?sort=rightsExpire&${asQuery(soon)}`} />
          {rights.docs.length ? <p>After that day a picture is gone from every page by itself. Renew the right and enter the new date, or choose another picture.</p> : null}
          {ended.totalDocs ? <p><Link href={`/admin/collections/media?${asQuery(over)}`}>{ended.totalDocs}{rights.docs.length ? ' more' : ''} {ended.totalDocs === 1 ? 'has' : 'have'} ended</Link> and {ended.totalDocs === 1 ? 'is' : 'are'} off the site.</p> : null}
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
            ? <p>{when(verification.checkedAt)}: {checkInWords(verification)}.</p>
            : <p>No check has been recorded yet.</p>}
          {checkIsLate(verification) ? <p><strong>It should run every night, and has not reported since.</strong> Please tell whoever looks after the site.</p> : null}
          {verification.failed || verification.unfinished ? <Link className="kd-more" href="/admin/globals/verification">See what it found</Link> : null}
        </section>
      </div>
    </div>
  )
}
export default Dashboard
