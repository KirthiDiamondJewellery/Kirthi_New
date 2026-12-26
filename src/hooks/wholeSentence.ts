import type { AfterErrorHook, CollectionAfterOperationHook, CollectionSlug } from 'payload'
import { headingOf } from '@/lib/heading'

/** Where the reason is not known, Payload says only that something went wrong. */
export const UNKNOWN = 'The site could not do this. Try once more. If it happens again, tell whoever looks after the site.'

type Told = { errors?: { message?: string; data?: { errors?: unknown } | null }[] } | undefined

/**
 * What the site has to say about a save reaches the screen as it was written. The admin takes a message for a list of boxes:
 * it cuts it at the first colon and at every comma after that. “Take it down on its own page: the change is kept there” and
 * every hour of the day would arrive in pieces. A sentence named as the message of the whole answer is shown as it is.
 * Where single boxes are at fault the admin marks them, and that stays.
 */
export const wholeSentence: AfterErrorHook = ({ result }) => {
  const [only, more] = (result as Told)?.errors ?? []
  if (!only?.message || more || only.data?.errors) return
  return { response: { ...result, message: only.message === 'Something went wrong.' ? UNKNOWN : only.message } }
}

type Several = { docs: unknown[]; errors: { id: number | string; message: string; isPublic?: boolean }[] }
const COUNTED = ['error:unableToUpdateCount', 'error:unableToDeleteCount']
/** A name as long as a paragraph is known by its beginning. */
const short = (name: string) => (name.length > 60 ? `${name.slice(0, 59).trimEnd()}…` : name)
/** Entries by their names. What nobody has named yet is counted: a bare number would read like a name. */
const listed = (names: string[]) => {
  const named = names.filter(Boolean), rest = names.length - named.length
  return [...named.map((n) => `“${short(n)}”`), ...(rest ? [`${rest} without a name`] : [])].join(', ')
}

/**
 * Several entries are changed from their list, and some are refused. For each of them the admin shows a message of its own,
 * without a word about whose it is, and never more than five at a time. In the window where a box is changed it shows nothing
 * but their number. So there is one message here: each reason once, after the names of all the entries it holds for. A
 * script of the house that asks for the same gets the whole list, entry by entry.
 */
export const nameTheRefused: CollectionAfterOperationHook = async ({ args, collection, operation, req, result }) => {
  const { id, data } = args as { id?: unknown; data?: object }, several = result as Several, refused = several?.errors ?? []
  if ((operation !== 'update' && operation !== 'delete') || id || !refused.length || req.payloadAPI === 'local') return result
  const { docs } = await req.payload.find({ collection: collection.slug as CollectionSlug, where: { id: { in: refused.map((e) => e.id) } }, draft: true, trash: true, pagination: false, depth: 0, overrideAccess: true, req })
  const reasons = new Map<string, string[]>(), total = several.docs.length + refused.length
  for (const e of refused) {
    const why = e.isPublic ? e.message : UNKNOWN
    reasons.set(why, [...(reasons.get(why) ?? []), headingOf(docs.find((d) => d.id === e.id) as never, '')])
  }
  const message = [...reasons].map(([why, names]) => `${listed(names)}: ${why}`).join('\n')
  several.errors = [{ ...refused[0], message, isPublic: true }]
  // Payload counts the list of refusals for the sentence that gives their number, and that has only one entry now.
  const boxes = Object.keys(data ?? {}).some((k) => k !== '_status' && k !== 'deletedAt'), t = req.t as (key: string, more?: object) => string
  req.t = ((key: string, more?: object) => (COUNTED.includes(key) ? t(key, { count: refused.length, total, label: collection.labels[total === 1 ? 'singular' : 'plural'] }) + (boxes ? `\n${message}` : '') : t(key, more))) as typeof req.t
  return result
}
