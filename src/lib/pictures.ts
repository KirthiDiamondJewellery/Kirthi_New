import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, Payload } from 'payload'
import { mayBeShown, type MediaLike } from './mediaRules'

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
/** The address under which a page asks the image service for a photograph. */
export const sourceOf = (url: string) => (SITE && url.startsWith(SITE + '/') ? url.slice(SITE.length) : url)
/** The image service makes each width on first request, in AVIF or WebP as the browser prefers and as JPEG for whoever asks for neither, and keeps it. */
export const sized = (url: string, w: number, q: 75 | 90 = 75) => `/_next/image?url=${encodeURIComponent(sourceOf(url))}&w=${w}&q=${q}`

type Purge = { dangerouslyDeleteBySrcImage: (source: string[]) => Promise<void> }
/** What the host offers a running function. Its own package for this, @vercel/functions, reads the same place and brings 17 others with it. */
const host = () => (globalThis as unknown as Record<symbol, { get?: () => { purge?: Purge } } | undefined>)[Symbol.for('@vercel/request-context')]?.get?.()?.purge

type Picture = MediaLike & { url?: string | null }
/** On a server of our own the copies lie beside the build. They are made again when they are next asked for. */
async function emptyOwn() {
  const [{ rm }, path] = await Promise.all([import('node:fs/promises'), import('node:path')])
  for (const build of ['.next', '.next/dev']) await rm(path.join(/* turbopackIgnore: true */ process.cwd(), build, 'cache', 'images'), { recursive: true, force: true }).catch(() => undefined)
}

/**
 * Whoever makes the smaller sizes of a photograph keeps them, the host for up to a month, and hands them to anybody with
 * the address, also when the page no longer shows it. This takes those copies away, once the change is stored: a moment
 * earlier a visitor could still have the photograph fetched anew. A copy that was just being made arrives after that, so
 * they are taken away once more a little later.
 */
export async function forgetCopies(payload: Payload, pictures: Picture[]) {
  const gone = pictures.filter((p) => p.url && !p.mimeType?.startsWith('video/')), purge = host()
  if (!gone.length) return
  const work = async () => {
    try {
      if (!purge && !process.env.VERCEL) return await emptyOwn()
      if (!purge) throw new Error('the host offers no way to do it')
      await purge.dangerouslyDeleteBySrcImage(gone.map((p) => sourceOf(p.url!)))
    } catch (e) {
      payload.logger.error({ err: (e as Error).message }, 'The host could not be told to forget a photograph.')
      const { noteProblem } = await import('./problems')
      await noteProblem(new Error(`The host may still hand out ${gone.slice(0, 5).map((p) => `“${p.filename}”`).join(', ')}, which the site no longer shows. The runbook says how to remove it by hand.`), { page: 'Media library', path: `/admin/collections/media/${gone[0].id}` })
    }
  }
  const { after } = await import('next/server')
  // Outside a request, in a script or a test, there is no "after": the work is done at once.
  try { after(async () => { await work(); await new Promise((done) => setTimeout(done, 5000)); await work() }) } catch { await work() }
}

export const forgetHidden: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  if (operation !== 'update' || !previousDoc?.url) return doc
  const exchanged = ['filename', 'filesize', 'width', 'height'].some((k) => previousDoc[k] !== doc[k])
  if (exchanged || !mayBeShown(doc)) await forgetCopies(req.payload, [previousDoc])
  return doc
}
export const forgetDeleted: CollectionAfterDeleteHook = async ({ doc, req }) => {
  await forgetCopies(req.payload, [doc])
  return doc
}
