import { ONE_NUMBER, phoneProblem, readable, tel } from './contact'
import { isFile, normalisePath, type RedirectRule, resolveRedirect } from './redirects'
import { ownPath, siteOrigin } from './site'

const halves = (to: string) => { const [, path, rest] = /^([^?#]*)([^]*)$/.exec(to)!; return { path, rest } }
/** An address without its question mark, its # and what follows them. */
export const pathOnly = (to: string) => halves(to).path
/** A path of this site as every link writes it. What follows it is kept, and only a file has capital letters in its name. */
const ours = (to: string) => { const { path, rest } = halves(to); return (isFile(path) ? path.replace(/^\/?/, '/') : normalisePath(path)) + rest }

/** The number in what was typed as a telephone number, or null. A helpline's three to six figures are one only behind “tel:”. */
const dialled = (raw: string) => (/^tel:/i.test(raw) ? raw.slice(4).trim() : /^\+?[\d\s().[\]\p{Pd}\u2212]+$/u.test(raw) && raw.replace(/\D/g, '').length > 6 ? raw : null)

/**
 * A link as the house keeps it, however it was typed: “/Faq ”, “faq”, “www.instagram.com/kirthi”, the full address of a page
 * of this site, a mail address, a telephone number. What can be no link at all comes back as it was, so that it can be refused.
 */
export function tidyLink(typed: string | null | undefined, site = siteOrigin()): string {
  const raw = (typed ?? '').trim()
  if (!raw || /^(#|\/\/)/.test(raw)) return raw
  const number = dialled(raw)
  if (number !== null) return number && (/^\d{3,6}$/.test(number) || phoneProblem(number) === true) ? tel(number) : raw
  if (/^(mailto:)?[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/i.test(raw)) return 'mailto:' + raw.replace(/^mailto:/i, '')
  const own = ownPath(raw, site)
  if (own !== null) return ours(own)
  if (/^https?:\/\//i.test(raw)) return raw.replace(/^https?:\/\/[^/?#]*/i, (name) => name.toLowerCase())
  if (/^[a-z][a-z\d+.-]*:/i.test(raw)) return raw
  // “www.gia.edu/report” is another website, “sitemap.xml” a file of this one.
  const first = halves(raw).path.split('/')[0]
  return first.includes('.') && !(isFile(first) && !raw.includes('/')) ? tidyLink(`https://${raw}`, site) : ours(raw)
}

export const isWeb = (to: string) => /^https?:\/\/[^\s/?#]+\.[^\s/?#]+([/?#]\S*)?$/i.test(to) || /^https?:\/\/localhost(:\d+)?([/?#]\S*)?$/i.test(to)
const isOurs = (to: string) => /^\/(?!\/)\S*$/.test(to)
/** Whether something can be a link at all. */
export const isAddress = (to: string) => isOurs(to) || isWeb(to) || /^(mailto:\S+@\S+|tel:\+?\d+|#\S+)$/i.test(to)
export const NO_ADDRESS = 'This is no address. Write /bespoke for a page of this site, or the full address of another website, starting with https://.'
/** True for a link, or what to write instead. */
export const linkProblem = (to: string): true | string => isAddress(to) || (dialled(to) === null ? NO_ADDRESS : ONE_NUMBER)
/** The number behind a link that starts a call, the way it is read out. */
export const numberIn = (to: string) => readable(to.slice(4))

/** What a visitor can be led to just now: the pages that are there, and the redirects of the house. Whoever asks for a person also says which files are there. */
export type Ways = { live: ReadonlySet<string>; rules: RedirectRule[]; files?: ReadonlySet<string> }

/** Where a link leads now: past the redirects to the page itself, or nowhere while that page is not there. */
export function leadsTo(link: string | null | undefined, { live, rules, files }: Ways): string | null {
  const to = tidyLink(link)
  if (!isAddress(to)) return null
  if (!isOurs(to)) return to
  const { path, rest } = halves(to)
  if (live.has(path) || (files ? files.has(path) : isFile(path))) return to
  const on = resolveRedirect(path, rules, live)?.to
  return on ? on + (isWeb(on) ? '' : rest) : null
}

type Doc = Record<string, unknown>
const isLink = (o: Doc) => (o.type === 'link' || o.type === 'autolink') && o.fields && (o.fields as Doc).linkType !== 'internal'
/** The entry that a link in a text was given instead of an address. */
const entryOf = (o: Doc) => { const f = o.type === 'link' ? (o.fields as Doc | undefined) : null; return f?.linkType === 'internal' ? (f.doc as LinkedEntry['doc'] | null) : null }
/** The box of a section, or of a step in it, that holds the address of its button or link. */
const button = (o: Doc) => (o.blockType === 'hero' && o.actionLabel ? 'actionLink' : o.blockType === 'callToAction' && o.action === 'link' ? 'link' : o.moreLabel ? 'moreLink' : null)

/** Every address that was typed into a running text or for a button, with its place in the entry. */
export function linksIn(value: unknown, path = ''): { path: string; link: string }[] {
  const at = (k: string | number) => (path ? `${path}.${k}` : String(k))
  if (Array.isArray(value)) return value.flatMap((v, i) => linksIn(v, at(i)))
  if (!value || typeof value !== 'object' || value instanceof Date) return []
  const o = value as Doc, box = button(o), own = isLink(o) ? (o.fields as Doc).url : box ? o[box] : null
  return [...(typeof own === 'string' && own.trim() ? [{ path: box ? at(box) : path, link: own }] : []), ...Object.entries(o).flatMap(([k, v]) => linksIn(v, at(k)))]
}

export type LinkedEntry = { path: string; doc: { relationTo: string; value: unknown } }
/** Every entry that a link in a running text was given, with the place of the link. */
export function entriesIn(value: unknown, path = ''): LinkedEntry[] {
  const at = (k: string | number) => (path ? `${path}.${k}` : String(k))
  if (Array.isArray(value)) return value.flatMap((v, i) => entriesIn(v, at(i)))
  if (!value || typeof value !== 'object' || value instanceof Date) return []
  const doc = entryOf(value as Doc)
  return [...(doc ? [{ path, doc }] : []), ...Object.entries(value).flatMap(([k, v]) => entriesIn(v, at(k)))]
}

/** The same text or entry, with every address in it as `turn` writes it. */
function withLinks<T>(value: T, turn: (link: string) => string | null): T {
  if (Array.isArray(value)) return value.map((v) => withLinks(v, turn)) as T
  if (!value || typeof value !== 'object' || value instanceof Date) return value
  const o = value as Doc, box = button(o)
  const out: Doc = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, withLinks(v, turn)]))
  if (isLink(o)) out.fields = { ...(out.fields as Doc), url: turn((o.fields as Doc).url as string) }
  if (box) out[box] = turn(o[box] as string)
  return out as T
}
/** An entry whose links lead to where their pages are now. One that leads nowhere is taken out, and its words stay. */
export const followLinks = <T>(value: T, ways: Ways): T => withLinks(value, (link) => leadsTo(link, ways))
/** A running text whose links are kept in one form, however they were typed. */
export const tidyLinks = <T>(value: T): T => withLinks(value, (link) => tidyLink(link))
