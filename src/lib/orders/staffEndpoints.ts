import { APIError } from 'payload'
import type { StaffEndpoint } from './contract'

/**
 * Not built yet (builder D). The four addresses behind the buttons of staff, as the lists and the settings page name them:
 * POST /api/orders/:id/step, /api/pieces/:id/now, /api/globals/selling/proof and /api/globals/selling/run. Until then each says that
 * nothing was done. The configuration imports this file, so it must not import the configuration (src/lib/cms.ts does): `req.payload` is there.
 */
const notYet: StaffEndpoint = () => { throw new APIError('This is not possible yet. Nothing was changed.', 409, undefined, true) }
export const orderStep = notYet
export const pieceNow = notYet
export const sellingProof = notYet
export const sellingRun = notYet
