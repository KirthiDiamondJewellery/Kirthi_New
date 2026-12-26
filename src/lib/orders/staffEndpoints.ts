import { APIError } from 'payload'
import { roleOf } from '@/access'
import { takeOffTheSite } from '@/hooks/pieces'
import { modeNow } from '@/lib/selling'
import type { StaffEndpoint } from './contract'
import { canClaim, holderOf } from './rules'

/**
 * Not built yet (builder D). The four addresses behind the buttons of staff, as the lists and the settings page name them:
 * POST /api/orders/:id/step, /api/pieces/:id/now, /api/globals/selling/proof and /api/globals/selling/run. Until then each says that
 * nothing was done. The configuration imports this file, so it must not import the configuration (src/lib/cms.ts does): `req.payload` is there.
 */
const notYet: StaffEndpoint = () => { throw new APIError('This is not possible yet. Nothing was changed.', 409, undefined, true) }
export const orderStep = notYet
export const sellingProof = notYet
export const sellingRun = notYet

/** Of the buttons on a piece only “Take it off the site” works so far: Payload's own button is refused and sends people to it (see staysWhileTaken). */
export const pieceNow: StaffEndpoint = async (req) => {
  const id = Number(req.routeParams?.id), role = roleOf(req), form = await req.formData?.().catch(() => null)
  if (form?.get('do') !== 'hide' || !req.user || !role) return notYet(req)
  const answer = canClaim(await holderOf(req.payload, id, modeNow()), 'hide', { kind: 'staff', id: req.user.id as number, name: '', role }, new Date())
  if (answer === true) await takeOffTheSite(req, id)
  return new Response(null, { status: 303, headers: { location: `/admin/collections/pieces/${id}/now?said=${answer === true ? 'hide' : answer}` } })
}
