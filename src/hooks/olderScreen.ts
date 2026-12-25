import { isDeepStrictEqual } from 'node:util'
import { APIError, type CollectionBeforeChangeHook, type CollectionBeforeOperationHook, type CollectionSlug, type Field } from 'payload'
import { newestOf } from '@/lib/draftSave'
import { momentInWords } from '@/lib/india'

const unseen = { hidden: true, disableBulkEdit: true, disableListColumn: true, disableListFilter: true, components: { Diff: '@/components/admin/Nothing#Nothing' } }
/** Who saved an entry last, and in which window. They are kept with every version, for the rule below. */
export const SAVER: Field[] = [
  { name: 'savedBy', type: 'number', admin: unseen },
  { name: 'savedFrom', type: 'text', admin: unseen },
]

/** How long an answer may be on its way, or lost with the connection, before the same person counts as sitting at another screen. */
const ON_ITS_WAY = 30_000
const plain = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Record<string, unknown> | null

/**
 * The same entry stands open on two screens, a phone and a desk or two people's. The admin sends the whole form with every
 * save, so the first letter typed on the older screen would put back everything the other one has changed. The form also
 * says when the entry it holds was saved. If somebody has saved since, nothing is written, and the person is told by whom.
 */
export const notOverNewer: CollectionBeforeOperationHook = async ({ args, collection, context, operation, req }) => {
  // In the middle of a save the rules look other entries up. That is none of this hook's business.
  if (operation !== 'create' && operation !== 'update') return args
  const { id, data: sent } = args as { id?: number | string; data?: Record<string, unknown> }
  const window = typeof sent?.savedFrom === 'string' && sent.savedFrom ? sent.savedFrom : null
  context.savedFrom = window
  if (operation !== 'update' || !id || !req.user || typeof sent?.updatedAt !== 'string') return args
  const newest = await newestOf(req, collection.slug, id)
  if (!newest || Date.parse(newest.updatedAt) <= Date.parse(sent.updatedAt)) return args

  const own = newest.savedBy === req.user.id
  if (own && (window && newest.savedFrom ? window === newest.savedFrom : Date.now() - Date.parse(newest.updatedAt) < ON_ITS_WAY)) return args
  // “Revert to published” sends the entry back exactly as it is on the site, with the time of that. It is meant to go over what was saved since.
  const live = plain(await req.payload.findByID({ collection: collection.slug as CollectionSlug, id, depth: 0, overrideAccess: false, user: req.user, req, disableErrors: true }))
  if (live?._status === 'published' && isDeepStrictEqual(plain(sent), live)) { context.savedFrom = null; return args }

  const other = !own && newest.savedBy ? await req.payload.findByID({ collection: 'users', id: Number(newest.savedBy), depth: 0, overrideAccess: true, req, disableErrors: true }) : null
  // Without a colon in the hour: the admin would cut the sentence there (see wholeSentence.ts).
  const when = momentInWords(newest.updatedAt).replace(':', '.')
  const what = own ? `You changed this on ${when} on another screen` : newest.savedBy ? `${other?.name || 'Somebody else'} changed this on ${when}` : `This was changed on ${when}`
  const message = `${what}, after it was opened here. Nothing was saved from this screen. Copy what you have typed, open the page again and put it in there.`
  // Noted at the name of the screen as well, so that KeepWork.tsx can leave it standing when the message has gone.
  throw new APIError(message, 409, { errors: [{ path: 'savedFrom', message }] }, true)
}

/** A person at a screen, not what the site does by itself in somebody's name, such as a plan that is carried out. */
export const noteSaver: CollectionBeforeChangeHook = ({ data, context, req }) => ({ ...data, savedBy: req.payloadAPI === 'local' ? null : (req.user?.id ?? null), savedFrom: context.isRestoringVersion ? null : (context.savedFrom ?? null) })
