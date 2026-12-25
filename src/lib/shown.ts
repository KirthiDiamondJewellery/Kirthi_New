import { mayBeShown, type MediaLike } from './mediaRules'

type Doc = Record<string, unknown>

/**
 * What of an entry may be drawn. Payload hands a page everything an entry points to, finished or not. This takes out
 * pictures that are not complete, were taken off the site or whose rights have ended, entries that are not published
 * (a collection, a boutique, a piece), and every paper. Whatever is taken out is gone from the page and from its data.
 * With `drafts`, for somebody signed in who looks at a preview, unpublished entries stay.
 */
export function shown<T>(entry: T, { drafts = false, now = new Date() } = {}): T {
  const gone = (o: Doc) =>
    'readyToPublish' in o ? !mayBeShown(o as MediaLike, now)
    : typeof o.filename === 'string' && typeof o.mimeType === 'string' ? true
    : !drafts && typeof o._status === 'string' && o._status !== 'published'
  const look = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map((v) => ({ before: v, after: look(v) })).filter((v) => v.after !== null || v.before === null).map((v) => v.after)
    if (!value || typeof value !== 'object' || value instanceof Date) return value
    return gone(value as Doc) ? null : within(value as Doc)
  }
  // The smaller sizes of a picture have the name of a file and no state of their own, as a paper has. They go where the picture goes.
  const within = (o: Doc) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'sizes' && 'readyToPublish' in o ? v : look(v)]))
  // The entry itself was already asked for by its state; only what hangs on it is looked at.
  return (Array.isArray(entry) ? entry.map((e) => (e && typeof e === 'object' ? within(e as Doc) : e)) : entry && typeof entry === 'object' ? within(entry as Doc) : entry) as T
}
