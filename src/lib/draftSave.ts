import type { CollectionBeforeOperationHook, CollectionBeforeValidateHook, CollectionSlug, PayloadRequest } from 'payload'

/**
 * Whether a save only puts a draft aside and leaves the site as it is. Payload turns the flag of the request from text
 * into a yes or no before any rule sees it, so both are understood here.
 */
export const savesDraft = (req: PayloadRequest, status: unknown) => status === 'draft' && String(req.query?.draft) === 'true'

/**
 * A page comes off the site at any time, by hand, on the date set for it or by a rule. Payload reads the newest draft
 * for that and asks it for everything a published page needs, so a draft that is half written would keep the page
 * online. With this flag it asks only about what is changed, which is the state. A page without a waiting draft goes the
 * usual way, which keeps the version that was on the site in the list of versions; but when a client takes back their
 * consent, nothing is asked at all.
 */
export const comesDown: CollectionBeforeOperationHook = async ({ args, collection, context, operation, req }) => {
  const a = args as { id?: number | string; data?: { _status?: unknown }; draft?: boolean; unpublishAllLocales?: boolean }
  if (operation !== 'update' || !a.id || a.draft || a.data?._status !== 'draft') return args
  if (context.takenBack) return { ...args, unpublishAllLocales: true }
  const { docs } = await req.payload.findVersions({ collection: collection.slug as CollectionSlug, where: { parent: { equals: a.id } }, sort: '-updatedAt', limit: 1, depth: 0, overrideAccess: true, req })
  const newest = docs[0]?.version as { _status?: string } | undefined
  return newest?._status === 'draft' ? { ...args, unpublishAllLocales: true } : args
}

/**
 * “Restore as a draft”: Payload shows the rules the earlier version as it was, published, and makes a draft of it only
 * after they have spoken. It is a draft from the start here, so nothing is asked of it that is asked of a page.
 */
export const restoredAsDraft: CollectionBeforeValidateHook = ({ data, req, context }) => {
  if (context.isRestoringVersion && data && String(req.query?.draft) === 'true') data._status = 'draft'
  return data
}
