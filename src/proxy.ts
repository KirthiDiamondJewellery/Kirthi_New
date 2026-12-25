import { draftMode } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { normalisePath, resolveRedirect, type RedirectRule } from '@/lib/redirects'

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
      const res = await fetch(`${origin}/site-index`, { cache: 'no-store' })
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
const BUILT_IN = /^\/(site-index|page-not-found|preview|enquire(\/stamp)?|gold-rate\/refresh)$/

export async function proxy(request: NextRequest) {
  const url = request.nextUrl
  const host = request.headers.get('host') ?? ''
  // One host only: www goes to the bare domain, in a single step.
  if (host.startsWith('www.')) return NextResponse.redirect(new URL(url.pathname + url.search, `https://${host.slice(4)}`), 301)
  if (BUILT_IN.test(url.pathname)) return NextResponse.next()

  const origin = process.env.INTERNAL_ORIGIN || url.origin
  let list = await load(origin, 30_000)
  const hit = resolveRedirect(url.pathname, list.redirects)
  if (hit?.status === 410) return new NextResponse('This page has been removed.', { status: 410, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex' } })
  if (hit?.to) return NextResponse.redirect(/^https?:/.test(hit.to) ? hit.to : new URL(hit.to, url.origin), hit.status)

  // The site's own files are found, or not, by the server itself. An old page address such as /about.html is not one of them.
  if (/\.(png|jpe?g|webp|avif|gif|svg|ico|css|js|map|txt|xml|json|webmanifest|woff2?|mp4|webm|mov|pdf)$/i.test(url.pathname)) return NextResponse.next()
  // One spelling per address: no trailing slash, no capitals.
  const clean = normalisePath(url.pathname)
  if (clean !== url.pathname) return NextResponse.redirect(new URL(clean + url.search, url.origin), 301)

  // Someone previewing drafts may open a page that is not published yet. A cookie of that name is not enough: its value has to be right.
  if ((await draftMode()).isEnabled) return NextResponse.next()
  if (!loadedAt) return NextResponse.next() // the list could not be read: let the page decide
  if (!list.paths.has(clean)) {
    // It may have been published a moment ago: look once more before saying no.
    list = await load(origin, 3_000)
    if (!list.paths.has(clean)) return NextResponse.rewrite(new URL('/page-not-found', url.origin), { status: 404 })
  }
  return NextResponse.next()
}

// Old addresses that end in .html or .php must still be redirected, so only the site's own machinery is skipped.
export const config = { matcher: ['/((?!api/|admin|_next/|media/).*)'] }
