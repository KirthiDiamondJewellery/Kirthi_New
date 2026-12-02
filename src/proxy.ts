import { NextResponse, type NextRequest } from 'next/server'
import { normalisePath, resolveRedirect, type RedirectRule } from '@/lib/redirects'

/** Redirects are edited in the admin. They are read every half minute and matched in memory, so a visit costs nothing extra. */
let rules: RedirectRule[] = []
let loadedAt = 0

async function load(origin: string) {
  if (Date.now() - loadedAt < 30_000) return rules
  loadedAt = Date.now()
  try {
    const res = await fetch(`${origin}/api/redirects?limit=5000&depth=0`, { cache: 'no-store' })
    if (res.ok) rules = ((await res.json()) as { docs: RedirectRule[] }).docs
  } catch {
    /* keep the last list */
  }
  return rules
}

export async function proxy(request: NextRequest) {
  const url = request.nextUrl
  const host = request.headers.get('host') ?? ''
  // One host only: www goes to the bare domain, in a single step.
  if (host.startsWith('www.')) return NextResponse.redirect(new URL(url.pathname + url.search, `https://${host.slice(4)}`), 301)

  const hit = resolveRedirect(url.pathname, await load(process.env.INTERNAL_ORIGIN || url.origin))
  if (hit?.status === 410) return new NextResponse('This page has been removed.', { status: 410, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex' } })
  if (hit?.to) return NextResponse.redirect(/^https?:/.test(hit.to) ? hit.to : new URL(hit.to, url.origin), hit.status)

  // One spelling per address: no trailing slash, no capitals.
  const clean = normalisePath(url.pathname)
  if (clean !== url.pathname) return NextResponse.redirect(new URL(clean + url.search, url.origin), 301)
  return NextResponse.next()
}

export const config = { matcher: ['/((?!api|admin|_next|media|.*\\.[a-z0-9]{2,5}$).*)'] }
