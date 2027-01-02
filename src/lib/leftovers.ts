import { BlobError, del, list } from '@vercel/blob'
import { APIError, type CollectionAfterChangeHook, type CollectionAfterDeleteHook, type Config, type Payload, type PayloadRequest, type Where } from 'payload'
import { atOnce } from './oneAtATime'
import { hasStore, keyOf, newFolder } from './stores'

export type Shelf = 'media' | 'documents'
type Left = { id: number; path: string; library: Shelf; tries?: number | null }
export type Filed = { filename?: string | null; prefix?: string | null; _objectKey?: string | null; sizes?: Record<string, { filename?: string | null } | null> | null }

/** Where the file of an entry and its smaller sizes lie in storage. */
export const placesOf = (d: Filed) => [d.filename, ...Object.values(d.sizes ?? {}).map((s) => s?.filename)].filter(Boolean).map((name) => [d.prefix, d._objectKey, name].filter(Boolean).join('/'))

/** No file of an entry is ever taken away, whatever the list says. */
async function inUse(payload: Payload, { path, library }: Left, req?: PayloadRequest) {
  const sizes = payload.collections[library].config.upload.imageSizes ?? [], name = path.split('/').pop()
  const where = { or: ['filename', ...sizes.map((s) => `sizes.${s.name}.filename`)].map((f) => ({ [f]: { equals: name } })) }
  return (await payload.db.find<Filed>({ collection: library, where, pagination: false, req })).docs.some((d) => placesOf(d).includes(path))
}

/** Writes down files in storage that no entry uses, or not yet, so that none of them can lie there forgotten. Gives back their lines on the list. */
export async function remember(req: PayloadRequest, library: Shelf, paths: string[]) {
  const { db } = req.payload
  const lines = (await db.find<Left>({ collection: 'leftovers', where: { path: { in: paths } }, pagination: false, req })).docs
  for (const path of new Set(paths)) if (!lines.some((l) => l.path === path)) lines.push((await db.create({ collection: 'leftovers', data: { path, library, tries: 0 }, req })) as unknown as Left)
  return lines.map((l) => l.id)
}

const OWN = 'ownFolder'
/**
 * What the site itself sends gets a folder of its own, as an upload does. That stands on the list before anything is sent,
 * and until the entry is stored. Whoever holds something for the entry asks for the folder before: noting it ends the
 * transaction (see atOnce), and whatever was held would be let go.
 */
export async function ownFolder(req: PayloadRequest, library: Shelf) {
  const prefix = newFolder(library)
  await atOnce(req, () => remember(req, library, [`${prefix}/`]))
  req.context[OWN] = { prefix, _objectKey: null } satisfies Filed
}
export const placeInOwn = (req: PayloadRequest) => req.context[OWN] as Filed | undefined

/** A permission to send a file ahead counts for some hours, but for one form. Its line on the list has a number until that form arrives, and none from then on, whatever becomes of it. It stays there for a day, because so long another file could still be sent to the same place. */
const isFirst = async ({ db }: Payload, path: string) => Boolean(await db.updateOne({ collection: 'leftovers', where: { and: [{ path: { equals: path } }, { tries: { equals: 0 } }] }, data: { tries: null }, options: { atomic: true } }))

/**
 * The list names the file that a browser has sent, or a folder. What the site makes of a photograph lies beside it, and stays
 * there when the site is cut off before the entry is stored. Nothing of a form that is still on its way is an hour old. Where
 * an entry has its files nobody looks around: they are never judged by how the store spells their names.
 */
async function lyingAt(payload: Payload, { path, library }: Left, before: number) {
  const [folder] = path.match(/^.*[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}\//) ?? [], itself = path === folder ? [] : [path]
  const theirs = folder && (await payload.db.find<Filed>({ collection: library, where: { prefix: { in: [folder.slice(0, -1), folder.split('/').slice(0, -2).join('/')] } }, pagination: false })).docs.some((d) => placesOf(d).some((p) => p.startsWith(folder)))
  if (!folder || theirs) return itself
  return [...new Set([...itself, ...(await list({ prefix: folder, token: keyOf(library, path) })).blobs.filter((b) => b.uploadedAt.getTime() < before).map((b) => b.pathname)])]
}

/** Takes the files on the list out of storage, papers first. What storage does not delete now stays on the list, and the owner sees it. In the night it looks around them too. */
async function clearAway(payload: Payload, where: Where, { req, late, night }: { req?: PayloadRequest; late?: boolean; night?: Date } = {}) {
  const { docs } = await payload.db.find<Left>({ collection: 'leftovers', where, sort: 'library', pagination: false, req })
  const gone: Left[] = []
  for (let i = 0; i < docs.length; i += 20) await Promise.all(docs.slice(i, i + 20).map(async (left) => {
    try {
      const unused: string[] = []
      for (const path of night ? await lyingAt(payload, left, night.getTime() - 36e5) : [left.path]) if (!(await inUse(payload, { ...left, path }, req))) unused.push(path)
      if (unused.length) await del(unused, { token: keyOf(left.library, left.path) })
      gone.push(left)
    } catch (e) {
      // By day the place of a permission that was used has been put in order. That nobody could look at it again can wait for the next night.
      if (night && left.tries == null) return
      payload.logger.error({ err: (e as Error).message, library: left.library }, 'Storage did not delete a file. It is written down, and tried again every night.')
      await payload.db.updateOne({ collection: 'leftovers', id: left.id, data: { tries: (left.tries ?? 0) + 1, updatedAt: new Date().toISOString() }, req })
    }
  }))
  const done = gone.filter((l) => night || (!late && l.tries != null)).map((l) => l.id)
  if (done.length) await payload.db.deleteMany({ collection: 'leftovers', where: { id: { in: done } }, req })
  return docs.length - gone.length
}

/**
 * Takes files out of storage that nothing needs any more. They are written down in the same step as the change and taken
 * out once the change is stored, so a change that falls through leaves every file where it was. Files of an upload that
 * was broken off can still arrive a moment later: those stay on the list until the night.
 */
export async function takeOut(req: PayloadRequest, library: Shelf, paths: string[], late = false) {
  if (!hasStore(library) || !paths.length) return
  // By their lines, not by their names: what was written down for a change that fell through is not there any more.
  const { payload } = req, where = { id: { in: await remember(req, library, paths) } }, { after } = await import('next/server')
  // Outside a request, in a script or a test, there is no "after": the work is done at once.
  try { after(async () => { await clearAway(payload, where, { late }) }) } catch { await clearAway(payload, where, { req, late }) }
}

/** Every night: what storage would not delete, and every place to which a browser was allowed to send a file a day ago. */
export const clearLeftovers = (payload: Payload, now: Date) => hasStore('documents') ? clearAway(payload, { or: [{ tries: { greater_than: 0 } }, { createdAt: { less_than: new Date(now.getTime() - 864e5).toISOString() } }] }, { night: now }) : 0

const SENT = 'sentToStorage', TWICE = 'cameTwice'
/** The files the site itself was about to send to storage in this request. */
export const sentIn = (req: PayloadRequest) => (req.context[SENT] as string[] | undefined) ?? []
export const cameTwice = (req: PayloadRequest) => Boolean(req.context[TWICE])

/**
 * The storage plugin deletes at once: the old photograph is gone although the change can still fall through, and a file
 * that storage would not delete is forgotten. So its last hooks are taken over here. It stands after the plugin.
 */
export const keepTrack = (config: Config): Config => ({
  ...config,
  collections: config.collections?.map((c) => {
    if (typeof c.upload !== 'object' || !c.upload.adapter) return c
    const library = c.slug as Shelf, send = c.hooks!.afterChange!.at(-1)!
    const afterChange: CollectionAfterChangeHook = async (args) => {
      const { doc, previousDoc, req } = args
      if (!(req.file ?? (req.context._payloadCloudStorage as { file?: unknown } | undefined)?.file) || req.context.skipCloudStorage) return doc
      req.context[SENT] = placesOf(doc)
      // The plugin deletes the files of the entry as it was before. It is not told of any.
      const now = await Promise.resolve(send({ ...args, previousDoc: undefined })).catch((e) => {
        if (e instanceof BlobError || e instanceof TypeError) throw new APIError('Nothing was saved, because the file store did not take the file. Please try again in a few minutes.', 503, undefined, true)
        throw e
      })
      const places = placesOf(now)
      await req.payload.db.deleteMany({ collection: 'leftovers', where: { path: { equals: `${(now as Filed).prefix}/` } }, req })
      // It belongs to this entry now. Another file of the same request gets one of its own.
      delete req.context[OWN]
      await takeOut(req, library, placesOf(previousDoc ?? {}).filter((p) => !places.includes(p)))
      return now
    }
    const afterDelete: CollectionAfterDeleteHook = async ({ doc, req }) => { await takeOut(req, library, placesOf(doc)); return doc }
    const handlers = c.upload.handlers?.map((give): typeof give => async (req, asked) => {
      const { clientUploadContext: ahead, filename } = asked.params
      // A connection that breaks off can bring the same form a second time. That one is not saved: the file belongs to the entry of the first, or was taken out when that was refused.
      if (ahead && !(await isFirst(req.payload, placesOf({ ...(ahead as Filed), filename })[0]))) { req.context[TWICE] = true; return undefined as never }
      // What a browser has sent ahead is read back from storage. The text of a refusal must not be taken for the photograph.
      const answer = (await give(req, asked)) as Response
      return !ahead || [200, 206].includes(answer?.status) ? answer : (undefined as never)
    })
    // Whoever asks for a deletion may want only a few boxes in the answer. Where the files lie is read in any case.
    const forceSelect = { ...c.forceSelect, ...Object.fromEntries(['filename', 'prefix', '_objectKey', ...(c.upload.imageSizes ? ['sizes'] : [])].map((f) => [f, true as const])) }
    return { ...c, forceSelect, upload: { ...c.upload, handlers }, hooks: { ...c.hooks, afterChange: [...c.hooks!.afterChange!.slice(0, -1), afterChange], afterDelete: [...c.hooks!.afterDelete!.slice(0, -1), afterDelete] } }
  }),
})
