import { writeFile } from 'node:fs/promises'
import type { CollectionBeforeOperationHook } from 'payload'
import { APIError } from 'payload'
import { placeInOwn } from './leftovers'
import { freeName, plainName, storedFile, storedFilm } from './storage'

/** The longest side of a photograph, in pixels. No screen shows more of it. */
export const LONGEST = { width: 2880, height: 2880, fit: 'inside', withoutEnlargement: true } as const

type Asked = { crop?: Record<'x' | 'y' | 'width' | 'height', unknown>; focalPoint?: Record<'x' | 'y', unknown> }
const percent = (v: unknown, otherwise: number) => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? otherwise : Math.min(100, Math.max(0, Number(v))))

/**
 * In one window of the admin the edges of a photograph are cut and its middle is set. It always sends a cut, also when only
 * the middle was moved. Payload would then fetch the file from the site’s own address, as a stranger would, and make it
 * anew: worse each time, and no longer what the owner approved. Of a new photograph it would keep what the camera wrote.
 * So the middle alone is only noted, and a cut is made here, from the photograph as it stood on the screen.
 */
export const edges: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  const { data, id } = args as { data?: Record<string, unknown>; id?: number | string }, asked = req.query?.uploadEdits as Asked | undefined
  if (!asked || !req.user || (operation !== 'create' && operation !== 'update')) return args
  const stored = req.file || !id ? null : await req.payload.findByID({ collection: 'media', id, depth: 0, disableErrors: true, req, overrideAccess: true })
  if (!(req.file?.mimetype ?? stored?.mimeType)?.startsWith('image/')) {
    // A film has no edges to be cut, and many pictures at once have none in common.
    delete req.query.uploadEdits
    return args
  }
  const [x, y, width, height] = (['x', 'y', 'width', 'height'] as const).map((k, i) => percent(asked.crop?.[k], i < 2 ? 0 : 100)), whole = width > 99.9 && height > 99.9
  const [fx, fy] = (['x', 'y'] as const).map((k) => percent(asked.focalPoint?.[k], 50))
  // The middle is counted in the picture as it was before the cut.
  const middle = whole ? { x: fx, y: fy } : { x: percent(((fx - x) / width) * 100, 50), y: percent(((fy - y) / height) * 100, 50) }
  if (whole && stored) {
    delete req.query.uploadEdits
    return Object.assign(args, { data: { ...data, focalX: Math.round(middle.x), focalY: Math.round(middle.y) } })
  }
  req.query.uploadEdits = { focalPoint: middle }
  if (whole) return args
  // It gets a new name, so that no browser goes on showing what it kept under the old one, and a folder of its own.
  if (!req.file) Object.assign(data!, placeInOwn(req))
  const file = (req.file ??= { name: await freeName(req, 'media', plainName(stored!.filename!, 'photograph'), '.webp'), data: await storedFile(req, 'media', stored!.filename!), mimetype: stored!.mimeType!, size: 0 })
  const sharp = req.payload.config.sharp!, from = file.tempFilePath || file.data, { autoOrient: seen } = await sharp(from).metadata()
  const left = Math.min(seen.width - 1, Math.round((x / 100) * seen.width)), top = Math.min(seen.height - 1, Math.round((y / 100) * seen.height))
  // Without a loss: the version for the site is made from it afterwards.
  const cut = await sharp(from).autoOrient().extract({ left, top, width: Math.min(seen.width - left, Math.max(1, Math.round((width / 100) * seen.width))), height: Math.min(seen.height - top, Math.max(1, Math.round((height / 100) * seen.height))) }).resize(LONGEST).png({ compressionLevel: 1 }).toBuffer()
  if (file.tempFilePath) await writeFile(file.tempFilePath, cut)
  else file.data = cut
  Object.assign(file, { mimetype: 'image/png', size: cut.length })
  return args
}

/** What belongs to one file, and to one decision about it. */
const ITS_OWN = ['id', 'createdAt', 'updatedAt', 'url', 'thumbnailURL', 'filename', 'mimeType', 'filesize', 'width', 'height', 'sizes', 'prefix', '_objectKey', 'approved', 'approvedBy', 'approvedOn']
/**
 * A copy is made from the file as it lies here. Payload would fetch it from the site’s own address, which gives a stranger
 * nothing that is not finished. In storage it gets a folder of its own, as every upload does: nobody guesses where it lies.
 */
export const copyHere: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  const { duplicateFromID, ...rest } = args as { data?: object; duplicateFromID?: number | string }
  if (operation !== 'create' || !duplicateFromID || !req.user) return args
  const doc = await req.payload.findByID({ collection: 'media', id: duplicateFromID, depth: 0, req, overrideAccess: true })
  if (doc.withheld) throw new APIError('This was taken off the site, so no copy of it is made.', 400, undefined, true)
  const film = doc.mimeType?.startsWith('video/')
  req.file = { name: doc.filename!, ...(film ? await storedFilm(req, doc.filename!) : { data: await storedFile(req, 'media', doc.filename!) }), mimetype: doc.mimeType!, size: doc.filesize ?? 0 }
  return { ...rest, data: { ...Object.fromEntries(Object.entries(doc).filter(([k]) => !ITS_OWN.includes(k))), ...rest.data } } as typeof args
}
