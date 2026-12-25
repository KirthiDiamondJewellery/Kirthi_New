import type { PayloadRequest } from 'payload'

/**
 * Whether a save only puts a draft aside and leaves the site as it is. Payload turns the flag of the request from text
 * into a yes or no before any rule sees it, so both are understood here.
 */
export const savesDraft = (req: PayloadRequest, status: unknown) => status === 'draft' && String(req.query?.draft) === 'true'
