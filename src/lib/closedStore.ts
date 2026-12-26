import { BlobNotFoundError, head, type HeadBlobResult, put } from '@vercel/blob'
import { APIError, type CollectionAfterOperationHook, type CollectionBeforeValidateHook, commitTransaction, type Config, type Endpoint, initTransaction, isolateObjectProperty, killTransaction, type UploadConfig } from 'payload'
import { getRangeRequestInfo } from 'payload/internal'
import { isEditorOrOwner } from '@/access'
import { write } from '@/hooks/audit'
import { type Filed, placesOf, remember, takeOut } from './leftovers'
import { onlyOurPapers } from './liveStore'
import { fileAddress } from './storage'
import { hasStore, heldBack, isLocked, keyOf, LOCKED, newFolder, NO_LOCK, papersKey, PRIVATE } from './stores'

const refuse = (message: string, status = 400) => new APIError(message, status, undefined, true)

/** Whether the file of a paper lies where whoever has its exact address can open it. */
export const liesOpen = (paper: Filed | null | undefined) => Boolean(paper?.filename) && !isLocked('documents', placesOf(paper!)[0])

/**
 * A signed paper lies in the locked store, or in a folder of a computer that has no store, and nowhere else. So none comes
 * in while there is no lock, and a paper that lies in the open store does not become one by a change of its kind. One that
 * has been there since before anybody thought of a lock can still be put right in its other boxes.
 */
export const signedOnlyLocked: CollectionBeforeValidateHook = ({ data, originalDoc, req }) => {
  if (!hasStore('documents')) return data
  const why = req.file ? heldBack(data?.kind) : null
  if (why) throw refuse(why)
  if (req.file || data?.kind !== 'Consent' || originalDoc?.kind === 'Consent' || !liesOpen(originalDoc)) return data
  throw refuse(papersKey() ? 'This paper still lies in the open file store, where a signed one must not lie. Press “Move it into the locked store” first, then choose “Consent” again.'
    : 'Signed papers need the locked file store, and that is not set up yet. If this is a signed paper, delete it here and keep it in the house until whoever looks after the site has set the store up.')
}

/** A paper that came inside its form gets a name from the store that nobody can guess. The answer to the form still held the address of the old one, where nothing lies. */
export const addressOfNow: CollectionAfterOperationHook = ({ operation, result }) => {
  const paper = result as { filename?: string | null; url?: string | null }
  if ((operation === 'create' || operation === 'updateByID') && paper.filename && paper.url) paper.url = fileAddress({ collection: { slug: 'documents' }, filename: paper.filename })
  return result
}

/** The bytes of a paper. The key goes only to the store that has a lock, and nothing on the way may keep a copy. */
const load = (path: string, { url, uploadedAt }: HeadBlobResult, range?: string) => fetch(`${url}?${isLocked('documents', path) ? 'cache=0' : uploadedAt.toISOString()}`, {
  cache: 'no-store', headers: { ...(isLocked('documents', path) ? { Authorization: `Bearer ${keyOf('documents', path)}` } : {}), ...(range ? { Range: range } : {}) },
})

/**
 * Hands out a paper as the storage plugin's own reader does, in pieces when it is asked for pieces. That one knows open
 * stores alone, and answers with nothing when a store refuses. Who may read has been asked before (src/access/index.ts), and
 * is asked again when the entry is looked up.
 */
export const readPaper: NonNullable<UploadConfig['handlers']>[number] = async (req, { doc, headers: given, params: { clientUploadContext, filename } }) => {
  const entry = (clientUploadContext ?? doc ?? (await req.payload.find({ collection: 'documents', where: { filename: { equals: filename } }, limit: 1, depth: 0, req, overrideAccess: false })).docs[0]) as Filed | undefined
  if (!entry) return new Response(null, { status: 404 })
  const [path] = placesOf({ filename, prefix: entry.prefix, _objectKey: entry._objectKey })
  try {
    const file = await head(path, { token: keyOf('documents', path) }), part = getRangeRequestInfo({ fileSize: file.size, rangeHeader: req.headers.get('range') }), headers = new Headers(given)
    for (const [k, v] of Object.entries(part.headers)) headers.set(k, v)
    if (part.type === 'invalid') return new Response(null, { status: part.status, headers })
    const etag = `"${path}-${file.uploadedAt.toISOString()}"`
    for (const [k, v] of Object.entries({ 'Content-Type': file.contentType, 'Content-Disposition': file.contentDisposition, ETag: etag, 'Last-Modified': file.uploadedAt.toUTCString() })) headers.set(k, v)
    if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers })
    const answer = await load(path, file, part.type === 'partial' ? `bytes=${part.rangeStart}-${part.rangeEnd}` : undefined)
    if (answer.status !== part.status) throw new Error(`The store answered ${answer.status} instead of ${part.status}.`)
    return new Response(answer.body, { status: part.status, headers })
  } catch (e) {
    if (e instanceof BlobNotFoundError) return new Response(null, { status: 404 })
    req.payload.logger.error({ err: (e as Error).message }, 'A paper could not be read from its store.')
    return new Response('This paper cannot be opened at the moment. Please try again in a few minutes. If it happens again, tell whoever looks after the site.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }
}

/**
 * Takes one paper out of the open store and into the locked one. The house does this paper by paper, because nothing is
 * moved behind its back. It may be the only copy there is, so the old file goes only when the new one has been read again.
 * Until the entry names the new place, that stands on the list of leftovers: whatever goes wrong here, no copy is forgotten.
 */
export const lockAway: Endpoint = { path: '/:id/lock-away', method: 'post', handler: async (req) => {
  if (!isEditorOrOwner({ req })) throw refuse('An editor or the owner does this.', 403)
  if (!papersKey()) throw refuse(NO_LOCK)
  const { payload } = req, id = String(req.routeParams?.id), find = () => payload.findByID({ collection: 'documents', id, depth: 0, disableErrors: true, req, overrideAccess: true }), paper = await find()
  if (!paper?.filename) throw refuse('This paper is not there any more.', 404)
  // When somebody else was faster, what was asked for is done. The page then shows how it is.
  if (!liesOpen(paper)) return Response.json({ moved: false })
  const [old] = placesOf(paper), prefix = newFolder('documents'), path = `${prefix}/${paper.filename}`
  const read = async (at: string) => {
    const answer = await load(at, await head(at, { token: keyOf('documents', at) }))
    if (!answer.ok) throw new Error(`The store answered ${answer.status}.`)
    return Buffer.from(await answer.arrayBuffer())
  }
  await remember(req, 'documents', [path])
  try {
    const data = await read(old)
    await put(path, data, { ...PRIVATE, token: keyOf('documents', path), contentType: paper.mimeType ?? undefined, addRandomSuffix: false })
    if (!data.equals(await read(path))) throw new Error('The store gave back another file.')
  } catch (e) {
    payload.logger.error({ err: (e as Error).message }, 'A paper could not be moved into the locked store.')
    throw refuse('Nothing was moved, because one of the two file stores did not answer as it should. Please try again in a few minutes. If it happens again, tell whoever looks after the site.', 503)
  }
  const own = isolateObjectProperty(req, 'context')
  own.context = { skipCloudStorage: true }
  let moved = false
  await initTransaction(req)
  try {
    // Somebody may have changed the paper, or exchanged its file, while this was on its way. Then theirs stands.
    const { docs, errors } = await payload.update({ collection: 'documents', where: { and: [{ id: { equals: id } }, { updatedAt: { equals: paper.updatedAt } }] }, data: { prefix, _objectKey: null }, depth: 0, req: own, overrideAccess: true })
    if (errors.length) throw new Error(errors[0].message)
    if ((moved = Boolean(docs.length))) {
      // In the same step the new file leaves the list and the old one goes on it, so none is forgotten when the site is cut off now.
      await payload.db.deleteMany({ collection: 'leftovers', where: { path: { equals: path } }, req })
      await remember(req, 'documents', [old])
      await write(req, { at: docs[0].updatedAt, action: 'moved into the locked store', area: 'documents', document: id, title: `Paper ${id}` })
    }
    await commitTransaction(req)
  } catch (e) {
    await killTransaction(req)
    // The new file goes at once. When it is the database that does not answer, it goes in the night: it stands on the list.
    await takeOut(req, 'documents', [path]).catch(() => {})
    throw e
  }
  await takeOut(req, 'documents', [moved ? old : path])
  if (!liesOpen(await find())) return Response.json({ moved })
  // Payload says nothing when the database does not take the last step.
  if (moved) throw refuse('Nothing was moved, because the database did not take the change. Press the button once more.', 503)
  throw refuse('Somebody changed this paper while it was being moved, so it stays where it was. Open it again and press the button once more.', 409)
} }

/** How the storage plugin keeps papers: in the locked store once its key is there, and until then in the open one, under names that nobody can guess. */
export const papersStorage = () => ({
  enabled: hasStore('documents'), token: papersKey() ?? process.env.BLOB_READ_WRITE_TOKEN, addRandomSuffix: true,
  // The plugin hands this word on to the store, though its own list of words knows only the other one.
  ...(papersKey() ? { ...PRIVATE, access: PRIVATE.access as unknown as 'public' } : {}),
  collections: { documents: { generateFileURL: fileAddress, ...(papersKey() ? { prefix: LOCKED } : {}) } },
})

const OURS = '@/components/admin/PapersUpload#PapersUpload'
/**
 * Stands after the storage plugin for papers and puts our own reader, and our own way of sending a paper from the browser, in
 * the place of its ready-made ones: both know open stores alone.
 */
export const closedStore = ({ admin, collections, onInit, ...config }: Config): Config => ({
  ...config,
  onInit: async (payload) => { await onInit?.(payload); await onlyOurPapers() },
  admin: {
    ...admin, dependencies: { ...admin?.dependencies, [OURS]: { type: 'function', path: OURS } },
    components: { ...admin?.components, providers: admin?.components?.providers?.map((p) => {
      const props = typeof p === 'object' && (p.clientProps as { collectionSlug?: string } | undefined)
      return props && props.collectionSlug === 'documents' ? { path: OURS, clientProps: props } : p
    }) },
  },
  collections: collections?.map((c) => (c.slug !== 'documents' ? c : {
    ...c,
    // The plugin writes its folder into the table as what stands there by itself. The tables do not depend on a setting.
    fields: c.fields.map((f) => ('name' in f && f.name === 'prefix' ? { ...f, defaultValue: '' } as typeof f : f)),
    upload: typeof c.upload === 'object' && c.upload.handlers ? { ...c.upload, handlers: [...c.upload.handlers.slice(0, -1), readPaper] } : c.upload,
  })),
})
