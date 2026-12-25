import Link from 'next/link'
import type { Payload } from 'payload'
import { shownElsewhere } from '@/lib/consent'
import { TakeBackConsent } from './TakeBackConsent'

type Entry = { deletedAt?: string | null; consent?: { takenBackOn?: string | null } | null }
type Props = { payload: Payload; id?: number | string; collectionSlug?: string; data?: Entry; user?: { role?: string } | null }

/** An entry in the trash is off the site already, but its photographs are not, and what the house has noted about the consent goes with it. */
const TRASH = 'This entry lies in the trash and is deleted for good after a month, together with what it says about the consent. To keep that, restore it.'

/** Beneath the consent of a client: the way to take a story off the site when they no longer agree, and afterwards what is left to decide. */
export async function Consent({ payload, id, collectionSlug, data, user }: Props) {
  if (!id || (collectionSlug !== 'bridal-stories' && collectionSlug !== 'case-studies')) return null
  const trash = data?.deletedAt ? TRASH : null
  if (!data?.consent?.takenBackOn) return user?.role === 'contributor' ? null : <TakeBackConsent address={`/api/${collectionSlug}/${id}/consent-taken-back`} trash={trash} />
  const left = (await shownElsewhere(payload, collectionSlug, id)).filter((p) => p.places.length && !p.picture.withheld)
  return (
    <div className="kd-card kd-consent">
      <h3>This may no longer be shown</h3>
      <p>The page is off the site, and so is every photograph and film of it that no other page shows. {trash ?? 'If the client signs a new paper, choose it above and clear the date. Then untick “Take it off the site” on each photograph, and publish.'}</p>
      {left.length ? <><p>These are also shown elsewhere, and stay there until you decide:</p>
        <ul>{left.map(({ picture, places }) => <li key={picture.id}><Link href={`/admin/collections/media/${picture.id}`}>{picture.filename}<span>{places.map((p) => p.title).join(', ')}</span></Link></li>)}</ul></> : null}
    </div>
  )
}
export default Consent
