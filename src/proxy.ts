import { draftMode } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { cleanQuery, isFile, normalisePath, resolveRedirect, type RedirectRule } from '@/lib/redirects'

/**
 * Runs before any page. It sends old addresses to new ones, keeps one spelling per address, and answers
 * addresses that do not exist with the 404 page straight away. It works from a small list held in memory
 * and re-read every half minute, so a visit costs no database work here, and a flood of junk addresses
 * never reaches the pages at all.
 */
type Index = { paths: Set<string>; redirects: RedirectRule[] }
let index: Index = { paths: new Set(), redirects: [] }
let loadedAt = 0
let loading: Promise<Index> | null = null

async function load(origin: string, maxAge: number) {
  if (loadedAt && Date.now() - loadedAt < maxAge) return index
  // Everyone who arrives while the list is being read waits for the same read.
  loading ??= (async () => {
    try {
      // A preview may stand behind the host's own lock. The host gives its deployments a key for their own calls.
      const key = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
      const res = await fetch(`${origin}/site-index`, { cache: 'no-store', headers: key ? { 'x-vercel-protection-bypass': key } : {} })
      if (res.ok) {
        const j = (await res.json()) as { paths: string[]; redirects: RedirectRule[] }
        index = { paths: new Set(j.paths), redirects: j.redirects }
        loadedAt = Date.now()
      }
    } catch {
      /* keep the last list */
    } finally {
      loading = null
    }
    return index
  })()
  return loading
}

/** Addresses the site answers that are not documents. */
const BUILT_IN = /^\/(health|site-index|page-not-found|page-removed|preview|enquire(\/stamp)?|gold-rate\/refresh|housekeeping)$/
const HOUSE = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '')

export async function proxy(request: NextRequest) {
  const url = request.nextUrl
  const host = request.headers.get('host') ?? ''
  // One host only. www goes to the bare domain, together with whatever else is to change, in a single step.
  const www = host.startsWith('www.')
  const go = (to: string, status: number) => NextResponse.redirect(/^https?:/.test(to) ? to : new URL(to, www ? `https://${host.slice(4)}` : url.origin), status)
  const open = () => {
    if (www) return go(url.pathname + url.search, 301)
    const page = NextResponse.next()
    // The host also shows the site under addresses of its own. They work, and stay out of search. That is true as well
    // before the move, while such an address is the only one: the unfinished site must not stand beside the present one.
    if (HOUSE && (host !== HOUSE || HOUSE.endsWith('.vercel.app'))) page.headers.set('X-Robots-Tag', 'noindex')
    return page
  }
  if (BUILT_IN.test(url.pathname)) return open()

  const origin = process.env.INTERNAL_ORIGIN || url.origin
  const path = normalisePath(url.pathname)
  /** The answer for an address that is not a page: where it leads, that it was removed, or nothing. */
  const old = (list: Index) => {
    const hit = resolveRedirect(path, list.redirects, loadedAt ? list.paths : undefined)
    if (hit?.status === 410) return NextResponse.rewrite(new URL('/page-removed', url.origin), { status: 410 })
    if (hit?.to) return go(/^https?:/.test(hit.to) ? hit.to : hit.to + cleanQuery(hit.to, url.search), hit.status)
    return null
  }
  let list = await load(origin, 30_000)
  const known = old(list)
  if (known) return known

  // The site's own files are found, or not, by the server itself. An old page address such as /about.html is not one of them.
  if (isFile(url.pathname)) return open()
  // One spelling per address: no trailing slash, no capitals, nothing after the question mark that no longer means anything.
  const query = cleanQuery(path, url.search)
  if (www || path !== url.pathname || query !== url.search) return go(path + query, 301)

  // Someone previewing drafts may open a page that is not published yet. A cookie of that name is not enough: its value has to be right.
  if ((await draftMode()).isEnabled) return open()
  if (!loadedAt) return open() // the list could not be read: let the page decide
  if (!list.paths.has(path)) {
    // It may have been published a moment ago: look once more before saying no. Whoever publishes a page goes to see it at
    // once, so the list may be a second old and no more. That is still one reading a second, however much junk is asked for.
    list = await load(origin, 1_000)
    if (!list.paths.has(path)) return old(list) ?? NextResponse.rewrite(new URL('/page-not-found', url.origin), { status: 404 })
  }
  return open()
}

// Old addresses that end in .html or .php must still be redirected, so only the site's own machinery is skipped.
export const config = { matcher: ['/((?!api/|admin|_next/|media/).*)'] }
