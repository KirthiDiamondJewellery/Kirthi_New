import type { AfterErrorHook, CollectionAfterOperationHook, CollectionSlug } from 'payload'
import { headingOf } from '@/lib/heading'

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
  return { response: { ...result, message: only.message } }
}

type Refused = { errors?: { id: number | string; message: string; isPublic?: boolean }[] } | undefined
const COUNTED = 'error:unableToUpdateCount'

/**
 * Several entries are changed from their list, and some are refused. The admin shows the reasons without a word about
 * whose they are, so each begins with the name of its entry. In the window where a box is changed it shows nothing but
 * the number of those that were refused. There the reasons follow the number.
 */
export const nameTheRefused: CollectionAfterOperationHook = async ({ args, collection, operation, req, result }) => {
  const { id, data } = args as { id?: unknown; data?: object }, errors = (result as Refused)?.errors?.filter((e) => e.isPublic) ?? []
  if ((operation !== 'update' && operation !== 'delete') || id || !errors.length) return result
  const { docs } = await req.payload.find({ collection: collection.slug as CollectionSlug, where: { id: { in: errors.map((e) => e.id) } }, draft: true, trash: true, pagination: false, depth: 0, overrideAccess: true, req })
  for (const e of errors) e.message = `“${headingOf(docs.find((d) => d.id === e.id) as never, String(e.id))}”: ${e.message}`
  if (Object.keys(data ?? {}).some((k) => k !== '_status' && k !== 'deletedAt')) {
    const t = req.t as (key: string, more?: object) => string
    req.t = ((key: string, more?: object) => (key === COUNTED ? [t(key, more), ...errors.map((e) => e.message)].join(' ') : t(key, more))) as typeof req.t
  }
  return result
}
