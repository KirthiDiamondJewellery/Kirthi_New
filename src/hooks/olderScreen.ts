import { isDeepStrictEqual } from 'node:util'
import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionBeforeChangeHook, type CollectionBeforeOperationHook, type CollectionConfig, type CollectionSlug, type Field, type GlobalConfig, type PayloadRequest } from 'payload'
import { UNSEEN } from '@/fields'
import { newestOf } from '@/lib/draftSave'
import { momentInWords } from '@/lib/india'
import { oneAtATime } from '@/lib/oneAtATime'
import { ONLY_NOTED } from '@/lib/record'

/** Who saved an entry last, and in which window. They are kept with every version, for the rule below. */
export const SAVER: Field[] = [
  { name: 'savedBy', type: 'number', admin: UNSEEN },
  { name: 'savedFrom', type: 'text', admin: UNSEEN },
]

/**
 * Two saves of one entry, or of one page of settings, wait for one another. “Publish” is often pressed while the letters typed
 * last are still on their way, and two people may save in the same moment. Without this neither save would know of the other:
 * the rules below would let both pass, and Payload would mark both versions as the latest, so that the entry stood in its list
 * twice. The database lets go by itself when the save is written, or has failed. For that a save must never wait for a second
 * one of the same entry, so whatever the hooks change on the way is changed with their `req`.
 */
async function itsTurn(req: PayloadRequest, list: string, id?: number | string) {
  // Settings, and several entries of a list, are held by their name. So is a photograph: whoever saves its original writes into its row as well (Media.ts), and the two would wait for one another.
  if (!id || list === 'media') return oneAtATime(req, id ? `${list} ${id}` : list)
  // Every other entry is held by its own row, as every other program holds it.
  const save = req.payload.db.sessions?.[String(await req.transactionID)]?.db as { execute: (question: unknown) => Promise<unknown> } | undefined
  await save?.execute(sql`SELECT 1 FROM ${sql.identifier(list.replaceAll('-', '_'))} WHERE id = ${id} FOR NO KEY UPDATE`)
}

/**
 * Nobody waits long for that. After four seconds, a second before the site gives up any question to its database, the person
 * is told. And a save that was cut off in the middle, with a connection that nobody closed, lets go after five minutes, when
 * the host has ended the request for certain.
 */
export async function itsTurnSoon(req: PayloadRequest, list: string, id?: number | string | (number | string)[]) {
  const save = req.payload.db.sessions?.[String(await req.transactionID)]?.db as { execute: (question: unknown) => Promise<unknown> } | undefined
  await save?.execute(sql`SELECT set_config('lock_timeout', '4s', true), set_config('idle_in_transaction_session_timeout', '5min', true)`)
  try {
    if (!Array.isArray(id)) await itsTurn(req, list, id)
    // Always in the same order, so that no two people wait for one another.
    else if (id.length) await save?.execute(sql`SELECT 1 FROM ${sql.identifier(list.replaceAll('-', '_'))} WHERE id IN ${id} ORDER BY id FOR NO KEY UPDATE`)
  } catch (e) {
    if (!['55P03', '40P01'].includes(String((e as { cause?: { code?: string } }).cause?.code))) throw e
    throw new APIError('This is still being saved from somewhere else, so nothing was saved from this screen. Try once more in a moment.', 409, undefined, true)
  }
}

/** Whoever may not change an entry waits for nobody and is refused by Payload: how long that takes would say that the entry is there. */
const mayNot = async (args: object, access: CollectionConfig['access'], req: PayloadRequest) => {
  const { id, data, overrideAccess } = args as { id?: number; data?: never; overrideAccess?: boolean }
  return !overrideAccess && !(access?.update ? await access.update({ id, data, req }) : req.user)
}

/** How long an answer may be on its way before the same person counts as sitting at another screen, where no name of a screen tells. */
const onItsWay = (since: string) => Date.now() - Date.parse(since) < 30_000
/** The name that KeepWork.tsx gives to a window. After “Unpublish” a time stands in its place (see below). */
const namesWindow = (from: unknown) => typeof from === 'string' && !/^\d{4}-\d\d-\d\dT/.test(from)
const plain = (v: unknown) => JSON.parse(JSON.stringify(v ?? null)) as Record<string, unknown> | null

/**
 * The same entry stands open on two screens, a phone and a desk or two people's. The admin sends the whole form with every
 * save, so the first letter typed on the older screen would put back everything the other one has changed. The form also
 * says when the entry it holds was saved. If somebody has saved since, nothing is written, and the person is told by whom.
 */
export const notOverNewer: CollectionBeforeOperationHook = async ({ args, collection, context, operation, req }) => {
  // In the middle of a save the rules look other entries up. That is none of this hook's business.
  if (operation !== 'create' && operation !== 'update') return args
  const { id, autosave, data: sent } = args as { id?: number | string; autosave?: boolean; data?: Record<string, unknown> }
  if (operation === 'update' && (await mayNot(args, collection.access, req))) return args
  const window = typeof sent?.savedFrom === 'string' && sent.savedFrom ? sent.savedFrom : null
  context.savedFrom = window
  if (operation === 'update') await itsTurnSoon(req, collection.slug, id)
  const newest = operation === 'update' && id && req.user ? await newestOf(req, collection.slug, id) : null
  if (!newest) return args

  // From here on notes go to `req.context`: whenever something is looked up, Payload puts a copy in the place of `context`.
  const own = newest.savedBy === req.user!.id
  // “Unpublish” sends the new state and nothing else, so it does not say on which screen it was pressed. The form there still
  // bears the time of the version it took down, and that time stands for the name.
  if (Object.keys(sent ?? {}).join() === '_status') req.context.savedFrom = newest.updatedAt
  if (typeof sent?.updatedAt !== 'string' || Date.parse(newest.updatedAt) <= Date.parse(sent.updatedAt)) {
    // Payload writes what saves itself over what saved itself before. When that was somebody else's, their words would be in no
    // version any more, and the log would not say who went on from there. So theirs is kept, and this begins a version of its own.
    // “Unpublish” puts whoever pressed it in the place of whoever wrote the draft that waits, so nothing is written over that either.
    req.context.takesOver = !own && Boolean(newest.savedBy) && newest._status === 'draft'
    return autosave && newest.savedItself && !(own && namesWindow(newest.savedFrom)) ? { ...args, autosave: false } : args
  }
  // “Revert to published” sends the entry back exactly as it is on the site, with the time of that. It is meant to go over
  // what was saved since, also over what the same person has typed. The window that published it does not count as this one.
  const live = plain(await req.payload.findByID({ collection: collection.slug as CollectionSlug, id: id!, depth: 0, overrideAccess: false, user: req.user, req, disableErrors: true }))
  if (live?._status === 'published' && isDeepStrictEqual(plain(sent), live)) { req.context.savedFrom = null; req.context.reverts = true; return args }
  // The answer to this window's own last save may still be on its way, or be lost with the connection. What the same person did
  // anywhere else, also in the list or by restoring a version, does not count as that.
  if (own && (window ? [window, sent.updatedAt].includes(newest.savedFrom as string) : onItsWay(newest.updatedAt))) return args
  const message = await tooLate(req, own, newest.savedBy, newest.updatedAt, Boolean(newest.deletedAt))
  // Noted at the name of the screen as well, so that KeepWork.tsx can leave it standing when the message has gone.
  throw new APIError(message, 409, { errors: [{ path: 'savedFrom', message }] }, true)
}

async function tooLate(req: PayloadRequest, own: boolean, savedBy: unknown, at: string, inTrash = false) {
  const other = !own && savedBy ? await req.payload.findByID({ collection: 'users', id: Number(savedBy), depth: 0, overrideAccess: true, req, disableErrors: true }) : null
  // Without a colon in the hour: the admin would cut the sentence there (see wholeSentence.ts).
  const when = momentInWords(at).replace(':', '.'), did = inTrash ? 'put this in the trash' : 'changed this'
  const what = own ? `You ${did} on ${when} on another screen` : savedBy ? `${other?.name || 'Somebody else'} ${did} on ${when}` : `This was ${inTrash ? 'put in the trash' : 'changed'} on ${when}`
  return `${what}, after it was opened here. Nothing was saved from this screen. Copy what you have typed, ${inTrash ? 'and have the entry brought back first' : 'open the page again and put it in there'}.`
}

/**
 * The same for settings, photographs and the short lists, which have no versions: there the log knows who saved last. What
 * the site writes down by itself, such as the hourly reading of the gold rate, puts nobody off. Without `grace` the same
 * person's own save of a moment ago counts as well (see marks.ts).
 */
export async function notOverTheLog(req: PayloadRequest, area: string, document: number | string, sent: Record<string, unknown> | undefined, grace = true) {
  if (!req.user || typeof sent?.updatedAt !== 'string') return
  // Lines of an earlier time bear the moment they were written, which is just after the save they tell of.
  const since = new Date(Date.parse(sent.updatedAt) + 2000).toISOString()
  const [last] = (await req.payload.find({ collection: 'audit-log', where: { and: [{ area: { equals: area } }, { document: { equals: String(document) } }, { userEmail: { not_equals: 'system' } }, { action: { not_in: ONLY_NOTED } }, { at: { greater_than: since } }] }, sort: '-at', limit: 1, pagination: false, depth: 0, overrideAccess: true, req })).docs
  if (!last?.at) return
  const own = last.user === req.user.id
  if (grace && own && onItsWay(last.at)) return
  throw new APIError(await tooLate(req, own, last.user, last.at), 409, undefined, true)
}
export const listNotOverNewer: CollectionBeforeOperationHook = async ({ args, collection, operation, req }) => {
  const { id, data } = args as { id?: number | string; data?: Record<string, unknown> }
  if (operation === 'update' && (await mayNot(args, collection.access, req))) return args
  if (operation === 'update') await itsTurnSoon(req, collection.slug, id)
  if (operation === 'update' && id) await notOverTheLog(req, collection.slug, id, data)
  return args
}
export const settingsNotOverNewer: NonNullable<NonNullable<GlobalConfig['hooks']>['beforeOperation']>[number] = async ({ args, global, operation, req }) => {
  if (operation === 'update') { await itsTurnSoon(req, global.slug); await notOverTheLog(req, global.slug, global.slug, args.data) }
  return args
}

/**
 * Several are all read before the first of them is written, and for a long list that takes seconds. What was saved in one
 * of them since would be covered by the older text, and nobody would be told. So that one stays as it is.
 */
function notCovered(read: { updatedAt: string }, now: { updatedAt: string } | null | undefined) {
  if (now && Date.parse(now.updatedAt) > Date.parse(read.updatedAt)) throw new APIError('This was saved from somewhere else in the same moment, so it stays as it is. Do it once more for this one.', 409, undefined, true)
}
export const listNotCovered: CollectionBeforeChangeHook = async ({ collection, data, originalDoc, req }) => {
  if (originalDoc?.id) {
    await itsTurnSoon(req, collection.slug, originalDoc.id)
    notCovered(originalDoc, await req.payload.db.findOne<{ id: number; updatedAt: string }>({ collection: collection.slug as CollectionSlug, where: { id: { equals: originalDoc.id } }, req }))
  }
  return data
}

/**
 * A person at a screen, not what the site does by itself in somebody's name, such as a plan that is carried out. Nor the end
 * of a consent: no form that was open before knows of it, not even their own, and each would put the consent back.
 */
export const noteSaver: CollectionBeforeChangeHook = async ({ data, collection, context, originalDoc, req }) => {
  // Which entries are among several that are changed at once, or which one an earlier version belongs to, is not known before this.
  if (originalDoc?.id) await itsTurnSoon(req, collection.slug, originalDoc.id)
  if ((context.several as { collection: string } | null | undefined)?.collection === collection.slug) notCovered(originalDoc, await newestOf(req, collection.slug, originalDoc.id))
  return { ...data, savedBy: req.payloadAPI === 'local' || context.takenBack ? null : (req.user?.id ?? null), savedFrom: context.savedFrom ?? null }
}
