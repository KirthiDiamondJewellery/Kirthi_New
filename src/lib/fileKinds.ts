import { withoutPlace } from './filmPlace'

export const MB = 1024 * 1024
/** The largest files, in MB. A phone's photograph has 3 to 12, one from a camera up to 45. A minute of film for a page has 20 to 60. */
export const LIMITS = { photograph: 60, film: 200, paper: 15 }
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff', 'video/mp4', 'video/quicktime', 'video/webm']
export const PAPER_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export type Library = 'media' | 'papers'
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
 * not be asked about at all, so without a connection it waits.
 */
export const sending = (library: Library, send: Send, reachable: () => Promise<boolean> = siteAnswers): Send => async (asked) => {
  const { file } = asked, { name, size, type } = file
  try {
    const ours = size > LIMITS[kindOf(library, type)] * MB ? null : library === 'media' ? await withoutPlace(file) : file
    return await send({ ...asked, kind: kindsChosen.get(file), file: ours ?? new File([' '], name, { type }) })
  } catch {
    while (!(await reachable())) await new Promise((r) => setTimeout(r, 2000))
    return null
  }
}
