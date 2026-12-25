import type { CollectionAfterChangeHook, GlobalAfterChangeHook, PayloadRequest } from 'payload'
import { savesDraft } from '@/lib/draftSave'
import { wasLive } from '@/lib/live'

/**
 * Tells IndexNow the moment a page is published, changed, moved or taken down, so Bing (and the assistants that read
 * Bing's index) look at it again without waiting for a crawl. Runs only on the live site, with a key set, and not while
 * the site stands at the address of its host, where every page tells search engines to stay away.
 */
async function announce(req: PayloadRequest, paths: string[]) {
  const key = process.env.INDEXNOW_KEY
  const site = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  if (!paths.length || !key || !site.startsWith('https://') || site.endsWith('.vercel.app') || process.env.VERCEL_ENV === 'preview') return
  const send = () =>
    fetch('https://api.indexnow.org/indexnow', {
      method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/indexnow.txt`, urlList: paths.map((p) => site + p) }),
    }).then(() => undefined).catch((e) => { req.payload.logger.warn({ err: e }, 'IndexNow could not be reached') })
  // Sent after the response, so a slow reply never holds up the person publishing.
  try { (await import('next/server')).after(send) } catch { void send() }
}

type Page = { slug?: string | null; seo?: { noindex?: boolean | null } | null }

export const indexNow =
  (pathFor: (slug: string) => string): CollectionAfterChangeHook =>
  async ({ doc, collection, req }) => {
    const live = doc._status === 'published' && !doc.deletedAt && Boolean(doc.slug)
    // A draft that is put aside leaves what visitors see as it is.
    if (!live && !doc.deletedAt && savesDraft(req, doc._status)) return doc
    const before = wasLive(req, collection.slug, doc.id) as Page | null, known = before && !before.seo?.noindex
    // A page hidden from search engines is not announced, except when it is being hidden: they must come back once to see that.
    const now = live && (!doc.seo?.noindex || known) ? pathFor(doc.slug) : null
    // Where it stood until now, if there is nothing left there: search engines then see that it has moved or is gone.
    const left = known && before.slug && (!live || before.slug !== doc.slug) ? pathFor(before.slug) : null
    await announce(req, [now, left].filter((p) => p !== null))
    return doc
  }

export const indexNowHome: GlobalAfterChangeHook = async ({ doc, req }) => {
  await announce(req, ['/'])
  return doc
}
