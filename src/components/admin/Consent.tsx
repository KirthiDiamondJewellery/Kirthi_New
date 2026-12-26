import Link from 'next/link'
import type { Payload } from 'payload'
import { shownElsewhere } from '@/lib/consent'
import { TakeBackConsent } from './TakeBackConsent'

type Entry = { deletedAt?: string | null; consent?: { takenBackOn?: string | null } | null }
type Props = { payload: Payload; id?: number | string; collectionSlug?: string; data?: Entry; user?: { role?: string } | null }

/** An entry in the trash is off the site already, but its photographs are not, and what the house has noted about the consent goes with it. */
const TRASH = 'This entry lies in the trash and is deleted for good after a month, together with what it says about the consent. To keep that, restore it.'

/** Beneath the consent of a client: the way to take a story off the site when they no longer agree, and afterwards what is left to do and to decide. */
export async function Consent({ payload, id, collectionSlug, data, user }: Props) {
  if (!id || (collectionSlug !== 'bridal-stories' && collectionSlug !== 'case-studies')) return null
  const trash = data?.deletedAt ? TRASH : null, begun = Boolean(data?.consent?.takenBackOn)
  const button = user?.role === 'contributor' ? null : <TakeBackConsent address={`/api/${collectionSlug}/${id}/consent-taken-back`} begun={begun} trash={begun ? null : trash} />
  if (!begun) return button
  // Something may have broken off in the middle, or another page has stopped showing a picture since. Then it still answers at its own address.
  const still = (await shownElsewhere(payload, collectionSlug, id)).filter((p) => !p.picture.withheld), left = still.filter((p) => p.places.length), open = still.filter((p) => !p.places.length)
  const list = (pictures: typeof still) => <ul>{pictures.map(({ picture, places }) => <li key={picture.id}><Link href={`/admin/collections/media/${picture.id}`}>{picture.filename}<span>{places.map((p) => p.title).join(', ')}</span></Link></li>)}</ul>
  return (
    <div className="kd-card kd-consent">
      <h3>This may no longer be shown</h3>
      <p>The page is off the site{open.length ? '' : ', and so is every photograph and film of it that no other page shows'}.</p>
      {open.length ? <><p>No page shows these any more, but whoever kept the address of one can still open it:</p>{list(open)}{button ?? <p>An editor or the owner takes them off the site. Tell one of them now.</p>}</> : null}
      {left.length ? <><p>These are also shown elsewhere, and stay there until you decide:</p>{list(left)}</> : null}
      <p>{trash ?? 'If the client signs a new paper, choose it above and clear the date. Then untick “Take it off the site” on each photograph, and publish.'}</p>
    </div>
  )
}
export default Consent
