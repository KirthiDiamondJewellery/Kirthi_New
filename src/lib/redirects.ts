import { ownPath, siteOrigin } from './site'

export type RedirectRule = { from: string; to: string; permanent?: boolean | null; gone?: boolean | null }

/** A path the way people write it: é and not %C3%A9. What cannot be read that way stays as it came. */
export const readable = (path: string) => { try { return decodeURI(path).normalize('NFC') } catch { return path } }

/** One spelling per path: lower case, one slash in front and none at the end or twice, no query or hash, and letters instead of signs for them. */
export const normalisePath = (input: string): string => `/${readable(input.trim().split('#')[0].split('?')[0]).toLowerCase()}/`.replace(/\/{2,}/g, '/').slice(0, -1) || '/'

export const isExternal = (to: string) => /^https?:\/\//i.test(to)
/** An address as a rule keeps it: the path when it is one of this site, and the full address as a browser writes it when it is not. A telephone begins it with a capital letter. */
export const tidyAddress = (typed: string, site = siteOrigin()) => {
  const own = ownPath(typed, site), address = typed.trim()
  if (own !== null || !isExternal(address)) return normalisePath(own ?? typed)
  return URL.canParse(address) ? new URL(address).href : address
}
/** For a rule such as /post/*, the part that every address of the family begins with. */
const stem = (from: string) => (from.endsWith('/*') ? normalisePath(from).slice(0, -1) : null)

/**
 * Where an old address leads. A rule for that very address comes first, then the closest family.
 * With the list of pages that exist, a page always wins over a rule, and a rule whose page is not there sleeps until it is:
 * an old address never takes the place of a page and never leads to an empty one.
 */
export function resolveRedirect(path: string, rules: RedirectRule[], live?: ReadonlySet<string>): { to: string | null; status: 301 | 302 | 410 } | null {
  const p = normalisePath(path)
  if (live?.has(p)) return null
  const rule = rules.find((r) => normalisePath(r.from) === p)
    ?? rules.filter((r) => { const s = stem(r.from); return s !== null && (p + '/').startsWith(s) }).sort((a, b) => b.from.length - a.from.length)[0]
  if (!rule) return null
  if (rule.gone) return { to: null, status: 410 }
  const status = rule.permanent === false ? 302 : 301
  // A rule may be older than the site's present name, and lead to it with its full address: even to the very page that was asked for.
  const to = tidyAddress(rule.to)
  if (isExternal(to)) return { to, status }
  return to === p || (live && !live.has(to) && !isFile(to)) ? null : { to, status }
}

/** The site's own files, such as the sitemap. They are not on the list of pages. */
export const isFile = (path: string) => /\.(png|jpe?g|webp|avif|gif|svg|ico|css|js|map|txt|xml|json|webmanifest|woff2?|mp4|webm|mov|pdf)$/i.test(path)

/** What the old site put after the question mark to make pages of their own. They are part of the page itself now. */
const RETIRED: Record<string, string[]> = { '/shop': ['product'], '/brides': ['gallery'] }
export function cleanQuery(path: string, search: string): string {
  const names = RETIRED[path]
  if (!search || !names) return search
  const q = new URLSearchParams(search)
  if (!names.some((n) => q.has(n))) return search
  for (const n of names) q.delete(n)
  return q.size ? `?${q}` : ''
}

/** Returns a plain-language reason the rule cannot be saved, or null. Redirects must resolve in one hop. */
export function redirectProblem(rule: { from: string; to: string; gone?: boolean | null }, existing: RedirectRule[], { site, live }: { site?: string; live?: ReadonlySet<string> } = {}): string | null {
  const from = tidyAddress(rule.from, site)
  if (isExternal(from)) return 'The old address belongs to another site. Write only what stood behind the name of this one, such as /old-page.'
  if (/[?#]/.test(rule.from)) return `Write the old address only up to the question mark. As it stands, this would send every visitor of ${from} away. Old Boutique links such as /shop?product=… already lead to the Boutique.`
  if (from === '/' || from === '/*') return 'The home page cannot be redirected.'
  if (from.replace(/\/\*$/, '').includes('*')) return 'A star stands only at the end, after a slash: /post/* covers every old address that begins with /post/.'
  if (live?.has(from)) return `There is a page at ${from}, so nothing can be sent away from there. Take that page down first, or change its own address.`
  if (existing.some((r) => normalisePath(r.from) === from)) return `A redirect from ${from} already exists.`
  if (rule.gone) return null
  const to = tidyAddress(rule.to, site)
  if (/^\/\//.test(rule.to.trim()) || (isExternal(to) && !URL.canParse(to))) return 'To send visitors to another site, write its full address, starting with https://.'
  if (isExternal(to)) return null
  if (/[?#]/.test(rule.to)) return 'Write the new address without a question mark, a # and what follows them.'
  if (to.includes('*')) return 'The new address is one page, so it has no star.'
  if (from === to) return 'A page cannot redirect to itself.'
  if (existing.some((r) => normalisePath(r.from) === to)) return `This would make a chain: ${to} is itself redirected. Point straight at the final page.`
  if (existing.some((r) => !r.gone && tidyAddress(r.to, site) === from))
    return `This would make a chain: another redirect already points at ${from}. Update that one first.`
  if (live && !live.has(to) && !isFile(to)) return `There is no published page at ${to} yet. Publish it first, or lead to a page that is there.`
  return null
}
