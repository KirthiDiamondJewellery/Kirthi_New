import { randomUUID } from 'node:crypto'
import { generateClientTokenFromReadWriteToken, getPayloadFromClientToken } from '@vercel/blob/client'
import type { CollectionAfterErrorHook, CollectionAfterOperationHook, CollectionBeforeOperationHook, Config, Endpoint, PayloadRequest, Where } from 'payload'
import { APIError, Forbidden, isolateObjectProperty } from 'payload'
import { kindOf, type Library, LIMITS, MB, MEDIA_TYPES, PAPER_TYPES, TAKES } from './fileKinds'
import { remember, sentIn, type Shelf, takeOut } from './leftovers'
import type { MediaLike } from './mediaRules'
import { oneAtATime } from './oneAtATime'

/** Where files are kept on a machine without storage. Tests name a folder of their own, so that nothing of theirs stays behind. */
export const folder = (name: string) => (process.env.FILES_DIR ? `${process.env.FILES_DIR}/${name}` : name)

const DOOR = '/file/:filename'
/** The storage plugin would hang the folder in storage behind this address, after a question mark. The image service takes none such, so no page would show the photograph. The name alone finds the file, at whatever address the site was opened. */
export const fileAddress = ({ collection, filename }: { collection: { slug: string }; filename: string }) => `/api/${collection.slug}/file/${encodeURIComponent(filename)}`
/** Payload's own way of handing out a file, from a folder or from storage. It stands behind the door below. */
const give = (req: PayloadRequest) => (req.payload.collections[req.routeParams!.collection as Shelf].config.endpoints || []).filter((e) => e.path === DOOR && e.method === 'get').at(-1)!.handler(req)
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
  answer ??= await give(req)
  // The plugin's words for “storage has the file, but does not give it out”. That reads as if all were well, to browsers and to the nightly check.
  if (answer.status === 204) answer = new Response(null, { status: 502 })
  // Storage writes a year of its own into the answer.
  answer.headers.delete('Cache-Control')
  return answer
} })

/** The file of an entry, for whoever is signed in. The site does not ask its own address for what it has itself. */
export async function storedFile(req: PayloadRequest, collection: Shelf, filename: string) {
  const own = isolateObjectProperty(req, ['headers', 'routeParams'])
  Object.assign(own, { headers: new Headers(), routeParams: { collection, filename } })
  const answer = await give(own)
  if (answer.status !== 200) throw new APIError('Nothing was saved, because the file store did not give out the file. Please try again in a few minutes. If it happens again, upload the file anew.', 503, undefined, true)
  return Buffer.from(await answer.arrayBuffer())
}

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
 * “image.jpg”. In storage each lies in a folder of its own, where Payload sees no other. The library has one of each name.
 */
async function freeName(req: PayloadRequest, name: string) {
  const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, end = name.slice(stem.length)
  // Two at the same moment would both find it free. “image” and “image-1” can end up with the same name, so they stand in one row.
  await oneAtATime(req, `photograph ${stem.replace(/(-\d+)+$/, '')}`)
  const { docs } = await req.payload.db.find<{ filename: string }>({ collection: 'media', where: { filename: { like: stem } }, select: { filename: true }, pagination: false, req })
  const taken = new Set(docs.map((d) => d.filename))
  let n = 0
  while (taken.has(`${stem}${n ? `-${n}` : ''}.webp`)) n++
  return n ? `${stem}-${n}${end}` : name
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
export const uploadRules = (library: Library): CollectionBeforeOperationHook => async ({ args, collection, operation, req }) => {
  if (req.file && ['create', 'update', 'updateByID'].includes(operation)) {
    const sent = (req.file as { clientUploadContext?: { prefix?: string; _objectKey?: string } }).clientUploadContext
    const kind = kindOf(library, req.file.mimetype)
    // What a browser has sent ahead already lies in storage under a plain name (see limitUploads).
    if (!sent) req.file.name = plainName(req.file.name, kind)
    // Only a file under a new key of its own: one that takes the place of another is still in use.
    if (sent?._objectKey) req.context[FRESH] = { path: [sent.prefix, sent._objectKey, req.file.name].filter(Boolean).join('/'), name: req.file.name } satisfies Fresh
    // Not 413, though that is what it means: the form for several files counts such an answer as a file that was saved.
    if (req.file.size > LIMITS[kind] * MB) throw new APIError(`The ${kind} “${req.file.name}” has ${Math.ceil(req.file.size / MB)} MB. The largest that can be uploaded has ${LIMITS[kind]} MB.`, 400, undefined, true)
    if (kind === 'photograph') req.file.name = await freeName(req, req.file.name)
  }
  // Last, because whoever has waited too long is refused, and it must be known by then where the file lies. A new picture made from a photograph holds its name first and then that photograph, so everybody does.
  if (operation === 'update' || operation === 'delete') await afterOthers(args, collection.slug as Shelf, req)
  return args
}

const freshIn = (req: PayloadRequest) => req.context[FRESH] as Fresh | undefined
/** What Payload says when a file is not what it should be, when the form comes without it, or when storage does not give out what a browser has sent there, means nothing to anybody here. */
export const sayPlainly = (library: Library): CollectionAfterErrorHook => ({ error, req }) => {
  const wrong = (error as { data?: { errors?: { path?: string }[] } }).data?.errors?.map((e) => e.path) ?? []
  const says = (message: string, status = 400) => ({ response: { errors: [{ message }] }, status })
  // Of several files each refusal is a message of its own, and without a name nobody knows which it means.
  const file = `“${req.file?.name}”`
  // A film or a paper is given its name before it travels, which can take minutes. The other of that name arrived first.
  if (wrong.includes('filename')) return says('Nothing was saved, because another file of this name was saved a moment ago. Please save again. This one then gets a name of its own.')
  if (wrong.includes('file')) return says(`${file} was not saved, because it is damaged, or of a kind that is not used here. ${TAKES[library]} If yours is one of these, open it in its own programme and save it anew.`)
  // It broke off on its way to whoever uploads it, or it has more pixels than can be opened here.
  if (error.name === 'FileUploadError') return says(`${file} cannot be read, so it was not saved. Open it in a photo programme, save it anew as a JPEG of at most 10,000 pixels a side, then upload that one.`)
  if (!/client upload reference|response from the upload handler/i.test(error.message)) return
  if (!req.user) return says('Nothing was saved, because you are no longer signed in. Please sign in, then upload the file again.', 401)
  return says(`Nothing was saved, because the file did not arrive. ${TAKES[library]} If yours is one of these, please try again in a few minutes.`)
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
 * and the hour in it, goes. A film is kept as it came, so nothing of it is removed.
 */
export const keepOnlyOurs: CollectionAfterOperationHook = async ({ collection, operation, req, result }) => {
  const kept = result as { filename?: string | null; mimeType?: string | null } | null, fresh = freshIn(req)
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
    return { ...e, custom: { ...e.custom, limited: true }, handler: async (req) => {
      if (req.searchParams.has('issue-client-upload')) {
        const asked = (await req.json?.().catch(() => null)) as { filename?: unknown; mimeType?: unknown } | null
        const own = isolateObjectProperty(req, 'json')
        const named = typeof asked?.filename === 'string' ? { filename: plainName(asked.filename, kindOf(library, String(asked.mimeType))) } : {}
        own.json = async () => ({ ...asked, ...named, docPrefix: randomUUID() })
        const answer = await e.handler(own), { pathname } = (await answer.clone().json()) as { pathname: string }
        // From here on a file can arrive for which no form ever comes: a line breaks, somebody closes the window.
        await remember(req, library === 'papers' ? 'documents' : 'media', [pathname])
        return answer
      }
      const answer = await e.handler(req)
      const given = (await answer.clone().json().catch(() => null)) as { clientToken?: string } | null
      if (!given?.clientToken) return answer
      const allowed = getPayloadFromClientToken(given.clientToken), type = allowed.allowedContentTypes?.[0]
      if (!type || !(library === 'papers' ? PAPER_TYPES : MEDIA_TYPES).includes(type)) throw new APIError('This kind of file is not used here.', 400, undefined, true)
      return Response.json({ ...given, clientToken: await generateClientTokenFromReadWriteToken({ ...allowed, maximumSizeInBytes: LIMITS[kindOf(library, type)] * MB, token: process.env.BLOB_READ_WRITE_TOKEN }) })
    } }
  }),
})
