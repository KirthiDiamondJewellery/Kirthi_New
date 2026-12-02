export type RedirectRule = { from: string; to: string; permanent?: boolean | null; gone?: boolean | null }

/** One spelling per path: lower case, leading slash, no trailing slash, no query or hash. */
export function normalisePath(input: string): string {
  let p = input.trim().split('#')[0].split('?')[0].toLowerCase()
  if (!p.startsWith('/')) p = '/' + p
  if (p.length > 1) p = p.replace(/\/+$/, '')
  return p || '/'
}

const isExternal = (to: string) => /^https?:\/\//i.test(to)

export function resolveRedirect(path: string, rules: RedirectRule[]): { to: string | null; status: 301 | 302 | 410 } | null {
  const p = normalisePath(path)
  const rule = rules.find((r) => normalisePath(r.from) === p)
  if (!rule) return null
  if (rule.gone) return { to: null, status: 410 }
  return { to: isExternal(rule.to) ? rule.to : normalisePath(rule.to), status: rule.permanent === false ? 302 : 301 }
}

/** Returns a plain-language reason the rule cannot be saved, or null. Redirects must resolve in one hop. */
export function redirectProblem(rule: { from: string; to: string; gone?: boolean | null }, existing: RedirectRule[], site?: string): string | null {
  const from = normalisePath(rule.from)
  if (from === '/') return 'The home page cannot be redirected.'
  if (!rule.gone && /^\/\//.test(rule.to.trim())) return 'To send visitors to another site, write its full address, starting with https://.'
  if (!rule.gone && site && isExternal(rule.to)) {
    const base = site.replace(/\/$/, '')
    // A full address on this site is treated as the path it is.
    if (rule.to === base || rule.to.startsWith(base + '/')) return redirectProblem({ ...rule, to: rule.to.slice(base.length) || '/' }, existing)
  }
  if (existing.some((r) => normalisePath(r.from) === from)) return `A redirect from ${from} already exists.`
  if (rule.gone) return null
  if (isExternal(rule.to)) return null
  const to = normalisePath(rule.to)
  if (from === to) return 'A page cannot redirect to itself.'
  if (existing.some((r) => normalisePath(r.from) === to)) return `This would make a chain: ${to} is itself redirected. Point straight at the final page.`
  if (existing.some((r) => !r.gone && !isExternal(r.to) && normalisePath(r.to) === from))
    return `This would make a chain: another redirect already points at ${from}. Update that one first.`
  return null
}
