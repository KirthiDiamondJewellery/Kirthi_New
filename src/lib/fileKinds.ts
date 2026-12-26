export const MB = 1024 * 1024
/** The largest files, in MB. A phone's photograph has 3 to 12, one from a camera up to 45. A minute of film for a page has 20 to 60. */
export const LIMITS = { photograph: 60, film: 200, paper: 15 }
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff', 'video/mp4', 'video/quicktime', 'video/webm']
export const PAPER_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export type Library = 'media' | 'papers'
export const kindOf = (library: Library, type: string): keyof typeof LIMITS => (library === 'papers' ? 'paper' : type.startsWith('video/') ? 'film' : 'photograph')

export type Send = (asked: { file: File; docPrefix?: string; updateFilename: (name: string) => void }) => Promise<unknown>
/** How the browser finds out whether the site can be reached, and what it tells whoever sits before it. */
type Line = { reachable?: () => Promise<boolean>; waits?: (yes: boolean) => void }
const siteAnswers = () => fetch('/robots.txt', { cache: 'no-store' }).then(() => true, () => false)
/**
 * Stands in the browser around the storage plugin's own way of sending a file ahead of its form. Of a file that is too large
 * only one byte goes. The form names its real size, so the site refuses it in its own words before it has travelled. When a
 * file does not get through, its form goes without it and is refused: the form for several files would count it as saved.
 * It counts one as saved too that could not be asked about at all. So without a connection it says so and waits, and when
 * the site answers again the file is sent once more.
 */
export const sending = (library: Library, send: Send, { reachable = siteAnswers, waits = () => {} }: Line = {}): Send => async (asked) => {
  const { name, size, type } = asked.file, tooLarge = size > LIMITS[kindOf(library, type)] * MB
  for (;;) {
    try {
      return await send(tooLarge ? { ...asked, file: new File([' '], name, { type }) } : asked)
    } catch { if (await reachable()) return null }
    waits(true)
    while (!(await reachable())) await new Promise((r) => setTimeout(r, 2000))
    waits(false)
  }
}
