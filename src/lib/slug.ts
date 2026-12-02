export function slugify(input: string, max = 80): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
}

/** Addresses the site itself answers. A page, policy or boutique cannot take one. */
const RESERVED = ['gold-rate', 'site-index', 'page-not-found', 'shop', 'journal', 'admin', 'api', 'media', 'contact', 'preview', 'enquire', '_next', 'sitemap.xml', 'robots.txt', 'llms.txt', 'share.png', 'indexnow.txt', 'favicon.ico', 'icon.png', 'apple-icon.png', 'manifest.webmanifest']

/** A page address that may contain slashes: each part tidied, empty parts dropped. */
export const rootSlug = (input: string) => input.split('/').map((part) => slugify(part)).filter(Boolean).join('/')

/** A piece or article cannot be called "page" or "collections": those addresses hold the numbered pages and the collections. */
export const LIST_RESERVED = ['page', 'collections', 'feed.xml']

export function reservedProblem(slug: string): string | null {
  return RESERVED.includes(slug.split('/')[0]) ? `The address /${slug} is already used by the site itself. Choose another.` : null
}

