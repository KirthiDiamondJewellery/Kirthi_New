import type { CollectionBeforeOperationHook, CollectionBeforeValidateHook, CollectionSlug, PayloadRequest, Where } from 'payload'

/**
 * Whether a save only puts a draft aside and leaves the site as it is. Payload turns the flag of the request from text
 * into a yes or no before any rule sees it, so both are understood here.
 */
export const savesDraft = (req: PayloadRequest, status: unknown) => status === 'draft' && String(req.query?.draft) === 'true'

/**
 * A page comes off the site at any time, by hand, on the date set for it or by a rule. Payload reads the newest draft for
 * that and asks it for everything a published page needs, so a draft that is half written, or a box that was not needed
 * when the page was published, would keep it online. With the first flag it asks only about what is changed, which is the
 * state. It would then write over the newest version. That is right for a waiting draft, which goes on; the version that
 * was on the site is kept in the list with the second flag, because Payload writes only over what saved itself.
 */
export const comesDown: CollectionBeforeOperationHook = async ({ args, collection, operation, req }) => {
  const a = args as { id?: number | string; data?: { _status?: unknown; deletedAt?: unknown }; draft?: boolean; trash?: boolean; where?: Where }
  if (operation !== 'update' || !a.data) return args
  // The trash holds an entry, never a draft of it. With the mark of a draft it would be gone from the lists and still stand on the site.
  // Every form sends an empty deletedAt along: only a day, or a request that looks into the trash, is about throwing away and bringing back.
  if (a.data.deletedAt || (a.trash && 'deletedAt' in a.data)) { req.query = { ...req.query, draft: 'false' }; return { ...args, draft: false, autosave: false } }
  if (a.draft || !('_status' in a.data) || a.data._status === 'published' || 'deletedAt' in a.data) return args
  // From the list only pages without a waiting draft are taken down (see publishRules). What is not on the site is left out here, as
  // the button above the list does it: several come as they stand in the list, and that older state would go over the newest draft.
  if (!a.id) return { ...args, ...(a.where && { where: { and: [a.where, { _status: { equals: 'published' } }] } }), unpublishAllLocales: true, autosave: true }
  return { ...args, unpublishAllLocales: true, autosave: (await newestOf(req, collection.slug, a.id))?._status !== 'draft' }
}

export type Version = Record<string, unknown> & { _status?: string | null; updatedAt: string; savedItself: boolean }
/** An entry as it was saved last, whether that is on the site or only a draft, and whether it was saved while somebody typed. */
export async function newestOf(req: PayloadRequest, collection: string, id: number | string): Promise<Version | undefined> {
  const [last] = (await req.payload.findVersions({ collection: collection as CollectionSlug, where: { parent: { equals: id } }, sort: '-updatedAt', limit: 1, depth: 0, trash: true, overrideAccess: true, req })).docs
  return last && ({ ...(last.version as object), savedItself: Boolean((last as { autosave?: boolean }).autosave) } as Version)
}

/** An entry is a draft or it is published. Whatever else is sent as its state would be neither, and no rule would know what to do with it. */
export const knownState: CollectionBeforeValidateHook = ({ data }) => {
  if (data && data._status !== undefined && data._status !== 'published') data._status = 'draft'
  return data
}

/**
 * “Restore as a draft”: Payload shows the rules the earlier version as it was, published, and makes a draft of it only
 * after they have spoken. It is a draft from the start here, so nothing is asked of it that is asked of a page.
 */
export const restoredAsDraft: CollectionBeforeValidateHook = ({ data, req, context }) => {
  if (context.isRestoringVersion && data && String(req.query?.draft) === 'true') data._status = 'draft'
  return data
}
