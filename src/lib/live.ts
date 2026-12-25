import type { CollectionSlug, PayloadRequest } from 'payload'

type Doc = Record<string, unknown> & { id: number | string }
const key = (collection: string, id: number | string) => `live:${collection}:${id}`

/**
 * What visitors see of a document just now, whatever drafts were saved since; null when it is not on the site.
 * The admin hands its rules the newest version, which may be a draft, so the rules ask here instead.
 */
export async function readLive(req: PayloadRequest, collection: string, id: number | string): Promise<Doc | null> {
  const doc = (await req.payload.findByID({ collection: collection as CollectionSlug, id, depth: 0, draft: false, req, overrideAccess: true, disableErrors: true })) as Doc | null
  const live = doc?._status === 'published' ? doc : null
  req.context[key(collection, id)] = live
  return live
}

/** The same, as it was before the change now being saved. */
export const wasLive = (req: PayloadRequest, collection: string, id: number | string) => (req.context[key(collection, id)] as Doc | null | undefined) ?? null
