import Link from 'next/link'
import type { Payload } from 'payload'
import { liesOpen } from '@/lib/closedStore'
import { papersKey } from '@/lib/stores'
import { MovePaper } from './MovePaper'

type User = { role?: string } | null
const mayMove = (user?: User) => ['owner', 'editor'].includes(user?.role ?? '')

/** On the page of a paper from the time before there was a locked store: the way into it. */
export function OpenPaper({ id, data, user }: { id?: number | string; data?: { filename?: string | null; prefix?: string | null }; user?: User }) {
  return id && papersKey() && mayMove(user) && liesOpen(data) ? <MovePaper address={`/api/documents/${id}/lock-away`} /> : null
}

const SHOWN = 10
/** Above the list, as long as such papers are left. Nothing moves them behind the back of the house. */
export async function OpenPapers({ payload, user }: { payload: Payload; user?: User }) {
  if (!papersKey() || !mayMove(user)) return null
  const { docs } = await payload.find({ collection: 'documents', sort: 'filename', depth: 0, limit: 0, pagination: false, overrideAccess: true, select: { filename: true, kind: true, prefix: true } })
  const open = docs.filter(liesOpen).sort((a, b) => Number(b.kind === 'Consent') - Number(a.kind === 'Consent'))
  if (!open.length) return null
  return (
    <div className="kd-card kd-consent">
      <h3>Papers that lie in the open file store <b>{open.length}</b></h3>
      <p>They were uploaded before there was a locked store. Whoever has the exact address of one can open it. Open each, the signed ones first, and press “Move it into the locked store”.</p>
      <ul>{open.slice(0, SHOWN).map((d) => <li key={d.id}><Link href={`/admin/collections/documents/${d.id}`}>{d.filename}<span>{d.kind ?? 'No kind chosen'}</span></Link></li>)}</ul>
      {open.length > SHOWN ? <p>And {open.length - SHOWN} more.</p> : null}
    </div>
  )
}
export default OpenPaper
