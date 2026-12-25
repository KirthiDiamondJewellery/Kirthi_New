export type RedirectRule = { from: string; to: string; permanent?: boolean | null; gone?: boolean | null }

/** One spelling per path: lower case, leading slash, no trailing slash, no query or hash. */
export function normalisePath(input: string): string {
  let p = input.trim().split('#')[0].split('?')[0].toLowerCase()
  if (!p.startsWith('/')) p = '/' + p
  if (p.length > 1) p = p.replace(/\/+$/, '')
  return p || '/'
}

const isExternal = (to: string) => /^https?:\/\//i.test(to)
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
  if (isExternal(rule.to)) return { to: rule.to, status }
  const to = normalisePath(rule.to)
  return live && !live.has(to) && !isFile(to) ? null : { to, status }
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
  const from = normalisePath(rule.from)
  if (/[?#]/.test(rule.from)) return `Write the old address only up to the question mark. As it stands, this would send every visitor of ${from} away. Old Boutique links such as /shop?product=… already lead to the Boutique.`
  if (from === '/' || from === '/*') return 'The home page cannot be redirected.'
  if (from.replace(/\/\*$/, '').includes('*')) return 'A star stands only at the end, after a slash: /post/* covers every old address that begins with /post/.'
  if (live?.has(from)) return `There is a page at ${from}, so nothing can be sent away from there. Take that page down first, or change its own address.`
  if (existing.some((r) => normalisePath(r.from) === from)) return `A redirect from ${from} already exists.`
  if (rule.gone) return null
  if (/^\/\//.test(rule.to.trim())) return 'To send visitors to another site, write its full address, starting with https://.'
  if (site && isExternal(rule.to)) {
    const base = site.replace(/\/$/, '')
    // A full address on this site is treated as the path it is.
    if (rule.to === base || rule.to.startsWith(base + '/')) return redirectProblem({ ...rule, to: rule.to.slice(base.length) || '/' }, existing, { live })
  }
  if (isExternal(rule.to)) return null
  const to = normalisePath(rule.to)
  if (/[?#]/.test(rule.to)) return 'Write the new address without a question mark, a # and what follows them.'
  if (to.includes('*')) return 'The new address is one page, so it has no star.'
  if (from === to) return 'A page cannot redirect to itself.'
  if (existing.some((r) => normalisePath(r.from) === to)) return `This would make a chain: ${to} is itself redirected. Point straight at the final page.`
  if (existing.some((r) => !r.gone && !isExternal(r.to) && normalisePath(r.to) === from))
    return `This would make a chain: another redirect already points at ${from}. Update that one first.`
  if (live && !live.has(to) && !isFile(to)) return `There is no published page at ${to} yet. Publish it first, or lead to a page that is there.`
  return null
}
