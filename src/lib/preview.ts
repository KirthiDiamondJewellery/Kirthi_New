import { signTime, verifyTime } from './enquiry'

/**
 * Says at the door (src/proxy.ts) that somebody who is signed in has opened a preview, so that a page nobody has published
 * yet is let through. Next.js has a cookie of its own for this, whose value the door cannot check. It opens nothing by
 * itself: the page asks again who is there.
 */
export const PREVIEW = 'kirthi-preview'
const key = () => `${process.env.PAYLOAD_SECRET}:preview`
export const previewMark = () => signTime(key())
/** As long as a sign-in. */
export const previews = (mark?: string) => { const at = verifyTime(key(), mark); return at !== null && Date.now() - at < 8 * 3600_000 }
