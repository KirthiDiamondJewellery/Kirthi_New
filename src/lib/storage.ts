import { randomUUID } from 'node:crypto'
import { del } from '@vercel/blob'
import { generateClientTokenFromReadWriteToken, getPayloadFromClientToken } from '@vercel/blob/client'
import type { CollectionAfterErrorHook, CollectionAfterOperationHook, CollectionBeforeOperationHook, Config, PayloadRequest } from 'payload'
import { APIError, isolateObjectProperty } from 'payload'

/** Where files are kept on a machine without storage. Tests name a folder of their own, so that nothing of theirs stays behind. */
export const folder = (name: string) => (process.env.FILES_DIR ? `${process.env.FILES_DIR}/${name}` : name)

export const MB = 1024 * 1024
/** The largest files, in MB. A phone's photograph has 3 to 12, one from a camera up to 45. A minute of film for a page has 20 to 60. */
export const LIMITS = { photograph: 60, film: 200, paper: 15 }
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff', 'video/mp4', 'video/quicktime', 'video/webm']
export const PAPER_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
type Library = 'media' | 'papers'
const kindOf = (library: Library, type: string): keyof typeof LIMITS => (library === 'papers' ? 'paper' : type.startsWith('video/') ? 'film' : 'photograph')

const FRESH = 'freshUpload'
type Fresh = { path: string; name: string }

/** Says plainly when a file is too large, and notes where a file lies that the browser has sent to storage ahead of the form. */
export const uploadRules = (library: Library): CollectionBeforeOperationHook => ({ args, operation, req }) => {
  if (req.file && ['create', 'update', 'updateByID'].includes(operation)) {
    const sent = (req.file as { clientUploadContext?: { prefix?: string; _objectKey?: string } }).clientUploadContext
    // Only a file under a new key of its own: one that takes the place of another is still in use.
    if (sent?._objectKey) req.context[FRESH] = { path: [sent.prefix, sent._objectKey, req.file.name].filter(Boolean).join('/'), name: req.file.name } satisfies Fresh
    const kind = kindOf(library, req.file.mimetype)
    if (req.file.size > LIMITS[kind] * MB) throw new APIError(`This ${kind} has ${Math.ceil(req.file.size / MB)} MB. The largest that can be uploaded has ${LIMITS[kind]} MB.`, 413, undefined, true)
  }
  return args
}

async function takeOutOfStorage(req: Partial<PayloadRequest>, inUse?: string | null) {
  const fresh = req.context?.[FRESH] as Fresh | undefined, token = process.env.BLOB_READ_WRITE_TOKEN
  if (!fresh || !token) return
  delete req.context![FRESH]
  if (fresh.name !== inUse) await del(fresh.path, { token }).catch((err: Error) => req.payload?.logger.error({ err: err.message, path: fresh.path }, 'A file that nothing needs could not be removed from storage.'))
}
/** The form was refused, so nothing in the library points to the file. It must not lie in storage for ever, least of all a paper. */
export const forgetUpload: CollectionAfterErrorHook = async ({ req }) => { if (req) await takeOutOfStorage(req) }
/**
 * A photograph is kept as the version made for the site, under its own name. What the camera wrote, often with the place
 * and the hour in it, goes. A film is kept as it came, so nothing of it is removed.
 */
export const keepOnlyOurs: CollectionAfterOperationHook = async ({ operation, req, result }) => {
  const kept = result as { filename?: string | null; mimeType?: string | null } | null
  if ((operation === 'create' || operation === 'updateByID') && kept?.filename && kept.mimeType?.startsWith('image/')) await takeOutOfStorage(req, kept.filename)
  return result
}

const ROUTE = '/vercel-blob-client-upload-route'
/**
 * Two things the storage plugin leaves open, put right in the permission it gives a browser. It stands after the plugin
 * whose uploads it limits.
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
        const asked = (await req.json?.().catch(() => null)) as object | null
        const own = isolateObjectProperty(req, 'json')
        own.json = async () => ({ ...asked, docPrefix: randomUUID() })
        return e.handler(own)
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
