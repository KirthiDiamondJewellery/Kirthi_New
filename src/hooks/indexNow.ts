import type { CollectionAfterChangeHook } from 'payload'

/**
 * Tells IndexNow the moment a page is published or changed, so Bing (and the assistants that read
 * Bing's index) pick it up without waiting for a crawl. Runs only on the live site, with a key set.
 */
export const indexNow =
  (pathFor: (slug: string) => string): CollectionAfterChangeHook =>
  async ({ doc, req }) => {
    const key = process.env.INDEXNOW_KEY
    const site = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
    if (!key || !site.startsWith('https://') || process.env.VERCEL_ENV === 'preview' || doc._status !== 'published' || !doc.slug) return doc
    try {
      await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(4000),
        body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/indexnow.txt`, urlList: [site + pathFor(doc.slug), `${site}/sitemap.xml`] }),
      })
    } catch (e) {
      req.payload.logger.warn({ err: e }, 'IndexNow could not be reached')
    }
    return doc
  }
