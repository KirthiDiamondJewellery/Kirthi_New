import { randomUUID } from 'node:crypto'
import { open, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateClientTokenFromReadWriteToken, getPayloadFromClientToken } from '@vercel/blob/client'
import type { CollectionAfterErrorHook, CollectionAfterOperationHook, CollectionBeforeOperationHook, Config, Endpoint, PayloadRequest, Where } from 'payload'
import { APIError, CLIENT_UPLOAD_TEMP_FILE_PATH_CONTEXT_KEY, Forbidden, isolateObjectProperty } from 'payload'
import { kindOf, type Library, LIMITS, MB, MEDIA_TYPES, PAPER_TYPES } from './fileKinds'
import { lookInto, type Read } from './filmPlace'
import { cameTwice, type Filed, ownFolder, placeInOwn, remember, sentIn, type Shelf, takeOut } from './leftovers'
import type { MediaLike } from './mediaRules'
import { oneAtATime } from './oneAtATime'
import { hasStore, heldBack, isLocked, keyOf, newFolder, papersKey } from './stores'

/** Where files are kept on a machine without storage. Tests name a folder of their own, so that nothing of theirs stays behind. */
export const folder = (name: string) => (process.env.FILES_DIR ? `${process.env.FILES_DIR}/${name}` : name)

const DOOR = '/file/:filename'
/** The storage plugin would hang the folder in storage behind this address, after a question mark. The image service takes none such, so no page would show the photograph. The name alone finds the file, at whatever address the site was opened. */
export const fileAddress = ({ collection, filename }: { collection: { slug: string }; filename: string }) => `/api/${collection.slug}/file/${encodeURIComponent(filename)}`
/** Payload's own way of handing out a file, from a folder or from storage. It stands behind the door below. */
const give = (req: PayloadRequest) => (req.payload.collections[req.routeParams!.collection as Shelf].config.endpoints || []).filter((e) => e.path === DOOR && e.method === 'get').at(-1)!.handler(req)
/** What somebody reads who opens a paper and does not get it. It comes as a page of its own, because a phone lays out bare text for a wide screen, in letters that nobody can read. */
export const inWords = (why: string, status: number) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The paper was not opened</title></head><body style="max-width:34rem;margin:2rem auto;padding:0 1.25rem;font:1.125rem/1.5 system-ui,sans-serif"><p>${why}</p></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
/**
 * The address of a file. What a stranger may see at this moment, a browser may keep for four hours, and so may the copies
 * made of it for each width of screen: that long a deleted picture may still be seen. Nobody keeps anything else: a
 * refusal, a fault, a paper, or a picture that only staff can open. So a file is first asked for as a stranger would.
 */
export const fileDoor = (library: Library): Endpoint => ({ path: DOOR, method: 'get', handler: async (req) => {
  const headers = (req.responseHeaders ??= new Headers())
  headers.set('Cache-Control', 'private, no-store')
  // No file has such a name, and the database would stumble over it.
  if (/[\x00-\x1f\x7f]/.test(String(req.routeParams?.filename))) return new Response(null, { status: 404 })
  let answer: Response | undefined
  if (library === 'media') {
    const stranger = isolateObjectProperty(req, 'user')
    stranger.user = null
    try {
      answer = await give(stranger)
      // A film is asked for in pieces, and a browser asks whether what it kept is still good.
      if ([200, 206, 304].includes(answer.status)) headers.set('Cache-Control', 'public, max-age=14400')
    } catch (e) {
      if (!req.user || !(e instanceof Forbidden)) throw e
    }
  }
  try { answer ??= await give(req) } catch (e) {
    // The session has ended, and the page from which somebody opens the paper still stands there.
    if (library === 'papers' && e instanceof Forbidden && req.headers.get('accept')?.includes('text/html')) return inWords(e.message, 403)
    throw e
  }
  // The plugin's words for “storage has the file, but does not give it out”. That reads as if all were well, to browsers and to the nightly check.
  if (answer.status === 204) answer = new Response(null, { status: 502 })
  // Storage writes a year of its own into the answer.
  answer.headers.delete('Cache-Control')
  return answer
} })

/** The file of an entry, for whoever is signed in. The site does not ask its own address for what it has itself. */
async function handedOut<T>(req: PayloadRequest, collection: Shelf, filename: string, take: (file: Response) => Promise<T>) {
  const own = isolateObjectProperty(req, ['headers', 'routeParams'])
  Object.assign(own, { headers: new Headers(), routeParams: { collection, filename } })
  const answer = await give(own)
  // The store can also break off in the middle of a file.
  const taken = answer.status === 200 ? await take(answer).catch((e: Error) => req.payload.logger.error({ err: e.message }, 'A file could not be read to its end.')) : undefined
  if (!taken) throw new APIError('Nothing was saved, because the file store did not give out the file. Please try again in a few minutes. If it happens again, upload the file anew.', 503, undefined, true)
  return taken
}
export const storedFile = (req: PayloadRequest, collection: Shelf, filename: string) => handedOut(req, collection, filename, async (file) => Buffer.from(await file.arrayBuffer()))
/** A film can be larger than the memory of this machine. So it goes over its disk, where Payload reads it in small pieces and takes it away in the end, as it does with one that a browser has sent ahead. */
export const storedFilm = (req: PayloadRequest, filename: string) => handedOut(req, 'media', filename, async (file) => {
  const tempFilePath = (req.context[CLIENT_UPLOAD_TEMP_FILE_PATH_CONTEXT_KEY] = join(tmpdir(), `copy-${randomUUID()}`))
  // Not as a stream of Node's own: when the store breaks off before the file is open, that one throws where nobody catches it, and the whole site stops.
  await writeFile(tempFilePath, file.body as never)
  return { data: Buffer.alloc(0), tempFilePath }
})

/**
 * Storage writes the name of a file into its answer, where only Latin letters can stand: with others it answers nothing at
 * all. So those stay, with figures and spaces, and a name that has none becomes the kind of thing it is. A name that ends
 * as those of the smaller sizes do ("ring-320x400") is changed, so that it is never taken for the smaller size of another.
 */
export function plainName(name: string, kind: string) {
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name
  const plain = stem.normalize('NFKD').replace(/[\u0300-\u036f'‘’"“”]/g, '').replace(/[^A-Za-z0-9._()-]+/g, ' ').replace(/^[ .-]+|[ .-]+$/g, '').replace(/-(\d+x\d+)$/, ' $1')
  return (/[A-Za-z0-9]/.test(plain) ? plain : kind) + (dot > 0 ? name.slice(dot).replace(/[^.A-Za-z0-9]/g, '') : '')
}

/**
 * A photograph is kept as WebP, so “image.jpg” and “image.png” become the same name, and a phone calls every picture
 * “image.jpg”. In storage each lies in a folder of its own, where Payload sees no other. A library has one of each name.
 */
export async function freeName(req: PayloadRequest, shelf: Shelf, name: string, keptAs?: string) {
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, end = name.slice(stem.length)
  // Two at the same moment would both find it free. “image” and “image-1” can end up with the same name, so they stand in one row.
  await oneAtATime(req, `${shelf} named ${stem.replace(/(-\d+)+$/, '')}`)
  const { docs } = await req.payload.db.find<{ filename: string }>({ collection: shelf, where: { filename: { like: stem } }, select: { filename: true }, pagination: false, req })
  const taken = new Set(docs.map((d) => d.filename))
  let n = 0
  while (taken.has(`${stem}${n ? `-${n}` : ''}${keptAs ?? end}`)) n++
  return n ? `${stem}-${n}${end}` : name
}

/**
 * A film that came inside its form leaves the place and the hour behind here. One that a browser has sent ahead lies in
 * storage already, so it did that in the browser, or it is refused, and so is a copy of one that says it. Both lie on the
 * disk of this machine, where their table is read in small pieces. What a file calls itself does not count, only what is in it.
 */
async function noPlace({ data, tempFilePath, mimetype }: NonNullable<PayloadRequest['file']>) {
  const disk = tempFilePath ? await open(tempFilePath) : null
  const read: Read = disk ? async (at, length) => { const { buffer, bytesRead } = await disk.read(new Uint8Array(length), 0, length, at); return buffer.subarray(0, bytesRead) } : async (at, length) => data.subarray(at, at + length)
  const anew = (how: string) => `so nothing was saved. Save it anew in a film programme, as MP4${how}, then upload that one.`
  try {
    let film = await lookInto(read, disk ? (await disk.stat()).size : data.length)
    if (film ? !film.readable : mimetype.startsWith('video/')) throw new APIError(`This film cannot be read, ${anew('')}`, 400, undefined, true)
    if (film?.patches.length && !disk) {
      for (const { at, to, says } of film.patches) data.fill(0, at, to).set(says, at)
      film = await lookInto(read, data.length)
    }
    if (await film?.tells()) throw new APIError(`This film still says where it was taken, ${anew(' and without its location')}`, 400, undefined, true)
  } finally { await disk?.close() }
}

const FRESH = 'freshUpload'
type Fresh = { path: string; name: string }

/**
 * Whoever saves or deletes an entry waits until others who have the same one in hand are done, and then finds the file they
 * have put there. Otherwise a save would bring back a file that is gone, and a new one would lie in storage for ever.
 * A stranger is refused a moment later, and makes nobody wait.
 */
async function afterOthers({ id, overrideAccess, where }: { id?: number | string; overrideAccess?: boolean; where?: Where }, collection: Shelf, req: PayloadRequest) {
  if (!req.user && !overrideAccess) return
  const found: MediaLike[] = id ? [{ id }] : (await req.payload.find({ collection, where, select: { filename: true, provenance: true, sourceOriginal: true }, limit: 0, pagination: false, depth: 0, req, overrideAccess: true })).docs
  const from = (d: MediaLike) => d.provenance === 'ai-extended' && d.sourceOriginal
  // First what was made from a photograph, then the photograph. Whoever saves only the one holds them in this order too (see Media.ts), so no two wait for each other.
  await oneAtATime(req, ...found.filter(from).map((d) => `${collection} ${d.id}`))
  await oneAtATime(req, ...found.map((d) => `${collection} ${from(d) || d.id}`))
}

/** Says plainly when a file is too large, and notes where a file lies that the browser has sent to storage ahead of the form. */
export const uploadRules = (library: Library): CollectionBeforeOperationHook => async ({ args, collection, operation, overrideAccess, req }) => {
  // A paper stays as it was signed or given out. Payload would cut a scan, and keep nothing but the cut.
  if (library === 'papers') delete req.query?.uploadEdits
  const shelf = collection.slug as Shelf, staff = req.user || overrideAccess
  // A cut of the photograph that is there is sent by the site itself (edits.ts), and so is a copy, or a file that came inside its form.
  let ours = operation === 'update' && Boolean(req.query?.uploadEdits), photograph = false
  if (req.file && ['create', 'update', 'updateByID'].includes(operation)) {
    const sent = (req.file as { clientUploadContext?: { prefix?: string; _objectKey?: string } }).clientUploadContext
    const kind = kindOf(library, req.file.mimetype)
    ours = !sent
    photograph = kind === 'photograph'
    // What a browser has sent ahead already lies in storage under a plain name (see limitUploads).
    if (!sent) req.file.name = plainName(req.file.name, kind)
    const path = sent && [sent.prefix, sent._objectKey, req.file.name].filter(Boolean).join('/')
    // Only a file under a new key of its own: one that takes the place of another is still in use.
    if (path && sent._objectKey) req.context[FRESH] = { path, name: req.file.name } satisfies Fresh
    if (operation === 'update' && !(args as { id?: unknown }).id) throw new APIError('A file belongs to one entry, so nothing was saved. Open the entry it is for, and upload it there.', 400, undefined, true)
    // A permission counts for some hours. One from before there was a lock still leads into the open store.
    if (library === 'papers' && papersKey() && path && !isLocked('documents', path)) throw new APIError('Nothing was saved, because the locked file store was set up while this paper was on its way. Press “Save” once more.', 400, undefined, true)
    // Not 413, though that is what it means: the form for several files counts such an answer as a file that was saved.
    if (req.file.size > LIMITS[kind] * MB) throw new APIError(`This ${kind} has ${Math.ceil(req.file.size / MB)} MB. The largest that can be uploaded has ${LIMITS[kind]} MB.`, 400, undefined, true)
    // This comes before the question who may save. Whoever is not signed in is refused there, and the site does not work through a film for them.
    if (library === 'media' && staff) await noPlace(req.file)
    // A film that takes the place of a photograph would keep the measures of that, and the names of its small pictures, which are gone.
    if (kind === 'film' && operation === 'update') Object.assign(((args as { data?: object }).data ??= {}), { width: null, height: null, sizes: Object.fromEntries((collection.upload.imageSizes ?? []).map((s) => [s.name, { filename: null, filesize: null, height: null, mimeType: null, url: null, width: null }])) })
  }
  // Before anything is held for this entry: noting the folder ends the transaction (see atOnce), and would let it go.
  if (ours && staff && hasStore(shelf)) await ownFolder(req, shelf)
  if (req.file && (ours || photograph)) req.file.name = await freeName(req, shelf, req.file.name, photograph ? '.webp' : undefined)
  if (ours && req.file) {
    // Where a file lies is for the site to say, not for a form: of a paper it also tells which store has it. In the folder of the one it replaces it would be looked for in the wrong store, once the key for papers has been set or taken away in between.
    const data = ((args as { data?: Filed }).data ??= {})
    delete data.prefix
    Object.assign(data, placeInOwn(req))
  }
  // Last, because whoever has waited too long is refused, and it must be known by then where the file lies. A new picture made from a photograph holds its name first and then that photograph, so everybody does.
  if (operation === 'update' || operation === 'delete') await afterOthers(args, shelf, req)
  return args
}

const freshIn = (req: PayloadRequest) => req.context[FRESH] as Fresh | undefined
/** What Payload says when a file is not what it should be, when the form comes without it, when storage does not give out what a browser has sent there, or when two files get one name, means nothing to anybody here. */
export const sayPlainly = (library: Library): CollectionAfterErrorHook => ({ error, req }) => {
  const wrong = (error as { data?: { errors?: { path?: string }[] } }).data?.errors?.map((e) => e.path) ?? []
  const says = (message: string, status = 400) => ({ response: { errors: [{ message }] }, status })
  const kinds = library === 'papers' ? 'Papers can be PDF, JPEG or PNG files.' : 'Photographs can be JPEG, PNG, WebP, AVIF or TIFF files, and film MP4, MOV or WebM.'
  // A film or a paper is given its name before it travels, which can take minutes. The other of that name arrived first.
  if (wrong.includes('filename')) return says('Nothing was saved, because another file of this name was saved a moment ago. Please save again. This one then gets a name of its own.')
  if (wrong.includes('file')) return says(`Nothing was saved, because this file is damaged, or of a kind that is not used here. ${kinds} If yours is one of these, open it in its own programme and save it anew.`)
  // It broke off on its way to whoever uploads it, or it has more pixels than can be opened here.
  if (error.name === 'FileUploadError') return says('This picture cannot be read, so nothing was saved. Open it in a photo programme, save it anew as a JPEG of at most 10,000 pixels a side, then upload that one.')
  if (!/client upload reference|response from the upload handler/i.test(error.message)) return
  if (cameTwice(req)) return says('This form arrived twice, and it is saved only once. Look in the list whether the file is there. If it is not, upload it again.')
  // The browser did not even send it, because of its kind (see limitUploads).
  const held = library === 'papers' && req.user ? heldBack(req.data?.kind) : null
  if (held) return says(held)
  if (!req.user) return says('Nothing was saved, because you are no longer signed in. Please sign in, then upload the file again.', 401)
  return says(`Nothing was saved, because the file did not arrive. ${kinds} If yours is one of these, please try again in a few minutes.`)
}
/** The form was refused, so nothing in the library points to its files. They must not lie in storage for ever, least of all a paper. */
export const forgetUpload: CollectionAfterErrorHook = async ({ collection, req }) => {
  const fresh = freshIn(req)
  try {
    await takeOut(req, collection.slug as Shelf, [...(fresh ? [fresh.path] : []), ...sentIn(req)], true)
  } catch (e) { req.payload.logger.error({ err: (e as Error).message }, 'The files of an upload that was refused could not be taken out of storage.') }
}
/**
 * A photograph is kept as the version made for the site, under its own name. What the camera wrote, often with the place
 * and the hour in it, goes. A film is kept as the browser sent it, which has left the same out of it (filmPlace.ts).
 */
export const keepOnlyOurs: CollectionAfterOperationHook = async ({ collection, operation, req, result }) => {
  const kept = result as { filename?: string | null; mimeType?: string | null } | null, fresh = freshIn(req)
  // Its line on the list stays until the night, and leads to our version too, which lies beside it. So both are found, should the entry not be stored after all.
  if ((operation === 'create' || operation === 'updateByID') && fresh && !req.context.skipCloudStorage && kept?.mimeType?.startsWith('image/') && kept.filename !== fresh.name) await takeOut(req, collection.slug as Shelf, [fresh.path])
  return result
}

const ROUTE = '/vercel-blob-client-upload-route'
/**
 * Three things the storage plugin leaves open, put right in the permission it gives a browser. It stands after the plugin
 * whose uploads it limits.
 * A file may be called anything. So it gets a name that storage can hand out again.
 * A file whose name is already known would be written over the old one, under an address that can be guessed and at which
 * the site does not look for it. So every upload gets a folder of its own, whatever it is called.
 * A file could have any size and nearly any kind. So both are written into the permission, and storage itself refuses more.
 */
export const limitUploads = (library: Library) => (config: Config): Config => ({
  ...config,
  endpoints: config.endpoints?.map((e) => {
    if (!e.path.startsWith(ROUTE) || e.custom?.limited) return e
    const shelf: Shelf = library === 'papers' ? 'documents' : 'media'
    return { ...e, custom: { ...e.custom, limited: true }, handler: async (req) => {
      if (req.searchParams.get('issue-client-upload') === '1') {
        const asked = (await req.json?.().catch(() => null)) as { filename?: unknown; kind?: unknown; mimeType?: unknown } | null
        const held = library === 'papers' && req.user ? heldBack(asked?.kind) : null
        if (held) throw new APIError(held, 400, undefined, true)
        const own = isolateObjectProperty(req, 'json')
        const named = typeof asked?.filename === 'string' ? { filename: plainName(asked.filename, kindOf(library, String(asked.mimeType))) } : {}
        own.json = async () => ({ ...asked, ...named, docPrefix: newFolder(shelf) })
        const answer = await e.handler(own), { pathname } = (await answer.clone().json()) as { pathname: string }
        // From here on a file can arrive for which no form ever comes: a line breaks, somebody closes the window.
        await remember(req, shelf, [pathname])
        return answer
      }
      const answer = await e.handler(req)
      const given = (await answer.clone().json().catch(() => null)) as { clientToken?: string } | null
      if (!given?.clientToken) return answer
      const allowed = getPayloadFromClientToken(given.clientToken), type = allowed.allowedContentTypes?.[0]
      if (!type || !(library === 'papers' ? PAPER_TYPES : MEDIA_TYPES).includes(type)) throw new APIError('This kind of file is not used here.', 400, undefined, true)
      return Response.json({ ...given, clientToken: await generateClientTokenFromReadWriteToken({ ...allowed, maximumSizeInBytes: LIMITS[kindOf(library, type)] * MB, token: keyOf(shelf, allowed.pathname) }) })
    } }
  }),
})
