import type { CollectionAfterChangeHook } from 'payload'
import { wasLive } from '@/lib/live'

/**
 * Tells IndexNow the moment a page is published or changed, so Bing (and the assistants that read
 * Bing's index) pick it up without waiting for a crawl. Runs only on the live site, with a key set, and
 * not while the site stands at the address of its host, where every page tells search engines to stay away.
 */
export const indexNow =
  (pathFor: (slug: string) => string): CollectionAfterChangeHook =>
  async ({ doc, collection, req }) => {
    const key = process.env.INDEXNOW_KEY
    const site = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
    if (!key || !site.startsWith('https://') || site.endsWith('.vercel.app') || process.env.VERCEL_ENV === 'preview' || doc._status !== 'published' || !doc.slug) return doc
    // A page hidden from search engines is not announced, except when it is being hidden: they must come back once to see that.
    const before = wasLive(req, collection.slug, doc.id) as { seo?: { noindex?: boolean | null } } | null
    if (doc.seo?.noindex && (!before || before.seo?.noindex)) return doc
    const send = () =>
      fetch('https://api.indexnow.org/indexnow', {
        method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(4000),
        body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/indexnow.txt`, urlList: [site + pathFor(doc.slug)] }),
      }).then(() => undefined).catch((e) => { req.payload.logger.warn({ err: e }, 'IndexNow could not be reached') })
    // Sent after the response, so a slow reply never holds up the person publishing.
    try { (await import('next/server')).after(send) } catch { void send() }
    return doc
  }
