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

/** The addresses beneath these two pages belong to the entries they list. */
const BENEATH: Record<string, string> = { brides: 'bridal stories', bespoke: 'custom commissions' }

export function reservedProblem(slug: string): string | null {
  const [first, ...rest] = slug.split('/')
  if (rest.length && BENEATH[first]) return `Addresses that begin with /${first}/ are already used by the site itself, for ${BENEATH[first]}. Choose another.`
  return RESERVED.includes(first) ? `The address /${slug} is already used by the site itself. Choose another.` : null
}

