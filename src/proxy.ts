import { type NextFetchEvent, NextResponse, type NextRequest } from 'next/server'
import { PREVIEW, previews } from '@/lib/preview'
import { cleanQuery, isExternal, isFile, normalisePath, readable, resolveRedirect, type RedirectRule } from '@/lib/redirects'
import { siteOrigin } from '@/lib/site'
import { ofKinds } from '@/lib/slug'

/**
 * Runs before any page. It sends old addresses to new ones, keeps one spelling per address, and answers addresses that do
 * not exist with the 404 page straight away. It works from a small list held in memory, which each running copy of the
 * site reads anew after half a minute, and after one second when an address is not on it. So however many visitors or
 * junk addresses arrive, the database is asked once a second at most, and junk never reaches the pages at all.
 */
type Index = { paths: Set<string>; redirects: RedirectRule[] }
let index: Index = { paths: new Set(), redirects: [] }
let loadedAt = 0, failedAt = 0
let loading: Promise<void> | null = null, begunAt = 0

/** A list that does not come in this time is not waited for, and for a while after that nobody asks again. */
const LIMIT = 3_000, PAUSE = 5_000

async function read(origin: string) {
  try {
    // A preview may stand behind the host's own lock. The host gives its deployments a key for their own calls.
    const key = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
    const res = await fetch(`${origin}/site-index`, { cache: 'no-store', signal: AbortSignal.timeout(LIMIT), headers: key ? { 'x-vercel-protection-bypass': key } : {} })
    if (!res.ok) throw new Error(String(res.status))
    const j = (await res.json()) as { paths: string[]; redirects: RedirectRule[] }
    index = { paths: new Set(j.paths), redirects: j.redirects }
    loadedAt = Date.now()
  } catch {
    failedAt = Date.now() // keep the last list
  }
}

/** The list, no older than `maxAge` if that can be had within `patience`. Otherwise the last one goes on being used while the new one is read. */
async function load(origin: string, maxAge: number, patience: number, event?: NextFetchEvent) {
  if ((loadedAt && Date.now() - loadedAt < maxAge) || Date.now() - failedAt < PAUSE) return index
  // Everyone who arrives while the list is being read waits for the same read, and for what is left of the same patience.
  if (!loading) { begunAt = Date.now(); loading = read(origin).finally(() => { loading = null }) }
  event?.waitUntil(loading)
  await Promise.race([loading, new Promise((r) => setTimeout(r, begunAt + (loadedAt ? patience : LIMIT) - Date.now()))])
  return index
}

/** Addresses the site answers that are not documents. That of an order or a complaint is known to one person, so it stands on no list. */
const BUILT_IN = /^\/(health|site-index|page-not-found|page-removed|preview|enquire(\/stamp)?|buy\/[^/]+|order\/(return|unknown|[0-9a-f]{40}(\/step)?)|complaints\/[^/]+|orders\/tidy|gold-rate\/refresh|housekeeping|admin(\/.*)?)$/
const HOUSE = siteOrigin().replace(/^https?:\/\//, '')

export async function proxy(request: NextRequest, event?: NextFetchEvent) {
  const url = request.nextUrl
  const host = request.headers.get('host') ?? ''
  // One host only. www goes to the bare domain, together with whatever else is to change, in a single step.
  const www = host.startsWith('www.')
  // An address of ours is put behind the site's name as it stands. Read as a link, two slashes would begin the name of another site.
  const go = (to: string, status: number) => NextResponse.redirect(isExternal(to) ? to : (www ? `https://${host.slice(4)}` : url.origin) + to, status)
  const open = () => {
    if (www) return go(url.pathname + url.search, 301)
    const page = NextResponse.next()
    // The host also shows the site under addresses of its own. They work, and stay out of search, as a preview does under
    // any name. That is true as well before the move, while such an address is the only one: the unfinished site must not
    // stand beside the present one.
    if (process.env.VERCEL_ENV === 'preview' || (HOUSE && (host !== HOUSE || HOUSE.endsWith('.vercel.app')))) page.headers.set('X-Robots-Tag', 'noindex')
    return page
  }
  if (BUILT_IN.test(url.pathname)) return open()

  const origin = process.env.INTERNAL_ORIGIN || url.origin
  const path = normalisePath(url.pathname)
  /** The answer for an address that is not a page: where it leads, that it was removed, or nothing. */
  const old = (list: Index) => {
    const hit = resolveRedirect(url.pathname, list.redirects, loadedAt ? list.paths : undefined)
    if (hit?.status === 410) return NextResponse.rewrite(new URL('/page-removed', url.origin), { status: 410 })
    if (hit?.to) return go(isExternal(hit.to) ? hit.to : hit.to + cleanQuery(hit.to, url.search), hit.status)
    return null
  }
  let list = await load(origin, 30_000, 500, event)
  const known = old(list)
  if (known) return known

  // The site's own files are found, or not, by the server itself. An old page address such as /about.html is not one of them.
  if (isFile(url.pathname)) return open()
  // One spelling per address: no slash too many, no capitals, nothing after the question mark that no longer means anything.
  const query = cleanQuery(path, url.search)
  // Written with signs again, or a backslash would become a slash on the way.
  if (www || path !== readable(url.pathname) || query !== url.search) return go(encodeURI(path) + query, 301)

  if (previews(request.cookies.get(PREVIEW)?.value)) return open()
  if (!loadedAt) return open() // the list could not be read: let the page decide
  if (!list.paths.has(path)) {
    // It may have been published a moment ago: look once more before saying no. Whoever publishes a page goes to see it at
    // once, so the list may be a second old and no more. That is still one reading a second, however much junk is asked for.
    list = await load(origin, 1_000, LIMIT, event)
    // A kind of piece that is not there just now may be there again tomorrow, so its address leads to the Boutique for the time being.
    const kind = ofKinds(path)
    if (!list.paths.has(path)) return old(list) ?? (kind && !list.paths.has(kind) ? go('/shop', 307) : null) ?? NextResponse.rewrite(new URL('/page-not-found', url.origin), { status: 404 })
  }
  return open()
}

// Old addresses that end in .html or .php must still be redirected, so only the site's own machinery is skipped. The admin
// has the same one address as the rest.
export const config = { matcher: ['/((?!api/|admin|_next/|media/).*)', { source: '/admin/:path*', has: [{ type: 'host', value: 'www\\..+' }] }] }
