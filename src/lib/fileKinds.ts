import { withoutPlace } from './filmPlace'

export const MB = 1024 * 1024
/** The largest files, in MB. A phone's photograph has 3 to 12, one from a camera up to 45. A minute of film for a page has 20 to 60. */
export const LIMITS = { photograph: 60, film: 200, paper: 15 }
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff', 'video/mp4', 'video/quicktime', 'video/webm']
export const PAPER_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export type Library = 'media' | 'papers'
/** What each library takes, for whoever has just been refused. */
export const TAKES: Record<Library, string> = { media: 'Photographs can be JPEG, PNG, WebP, AVIF or TIFF files, and film MP4, MOV or WebM.', papers: 'Papers can be PDF, JPEG or PNG files.' }
export const kindOf = (library: Library, type: string): keyof typeof LIMITS => (library === 'papers' ? 'paper' : type.startsWith('video/') ? 'film' : 'photograph')

export type Send = (asked: { file: File; docPrefix?: string; kind?: unknown; updateFilename: (name: string) => void }) => Promise<unknown>
/** What kind of paper each chosen file is said to be (PaperKind.tsx). The admin sends a file ahead of its form and does not hand this over. */
export const kindsChosen = new WeakMap<File, unknown>()
const siteAnswers = () => fetch('/robots.txt', { cache: 'no-store' }).then(() => true, () => false)
/**
 * Stands in the browser around the storage plugin's own way of sending a file ahead of its form. A film leaves the place and
 * the hour behind here. Of a film that cannot be read, and of any file that is too large, only one byte goes. The form names
 * its real size, so the site refuses it in its own words before it has travelled. When a file does not get through, its form
 * goes without it and is refused: the form for several files would count it as saved. It counts one as saved too that could
 * not be asked about at all. So without a connection it says so and waits, and when the site answers again the file is sent
 * once more.
 */
export const sending = (library: Library, send: Send, reachable: () => Promise<boolean> = siteAnswers, waits: (yes: boolean) => void = () => {}): Send => async (asked) => {
  const { file } = asked, { name, size, type } = file
  for (;;) {
    try {
      const ours = size > LIMITS[kindOf(library, type)] * MB ? null : library === 'media' ? await withoutPlace(file) : file
      return await send({ ...asked, kind: kindsChosen.get(file), file: ours ?? new File([' '], name, { type }) })
    } catch { if (await reachable()) return null }
    waits(true)
    while (!(await reachable())) await new Promise((r) => setTimeout(r, 2000))
    waits(false)
  }
}

/**
 * The form for several files counts one as saved, too, when no answer comes to its form, or none that the site has written:
 * the line broke, or the host gave up in the middle. So the form gets an answer here that says so. The form for one shows it
 * as well. An entry that is there already can simply be saved again. Its form shows the words of an error, and stays open for that.
 */
export const answered = (ask: typeof fetch): typeof fetch => async (to, init) => {
  const form = init?.body instanceof FormData && /\/api\/(?:media|documents)(\/\d+)?(?:\?|$)/.exec(String(to))
  if (!form) return ask(to, init)
  const answer = await ask(to, init).catch(() => null)
  if (answer?.headers.get('content-type')?.includes('json')) return answer
  if (form[1]) throw new Error('No answer came back, so this may not be saved. Please save it again in a moment.')
  const says = { errors: [{ message: 'No answer came back, so this may not be saved. Please look in the list first. If it is not saved, save it again.' }] }
  // Response.json() is not known to every phone that is still in use.
  return new Response(JSON.stringify(says), { status: 503, headers: { 'Content-Type': 'application/json' } })
}
