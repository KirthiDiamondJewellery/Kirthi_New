export function slugify(input: string, max = 80): string {
  const whole = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (whole.length <= max) return whole
  // Cut between words where there is one to cut at.
  const cut = whole.slice(0, max + 1)
  return (cut.lastIndexOf('-') > 0 ? cut.slice(0, cut.lastIndexOf('-')) : whole.slice(0, max)).replace(/-+$/g, '')
}
/** An address typed by hand is kept as it is; only its spelling is tidied. */
export const TYPED_MAX = 200

/** Addresses the site itself answers. A page, policy or boutique cannot take one. */
const RESERVED = ['gold-rate', 'housekeeping', 'site-index', 'page-not-found', 'page-removed', 'health', 'shop', 'journal', 'admin', 'api', 'media', 'contact', 'preview', 'enquire', 'buy', 'order', 'orders', 'complaints', 'who-you-buy-from', '_next', 'sitemap.xml', 'robots.txt', 'llms.txt', 'share.png', 'indexnow.txt', 'favicon.ico', 'icon.png', 'apple-icon.png', 'manifest.webmanifest']

/** Pages the site makes itself whose words can be written in the admin: an entry in Pages with exactly this address holds them. */
export const FRAMES = ['shop', 'journal', 'contact'] as const
export const isFrame = (slug?: string | null) => (FRAMES as readonly string[]).includes(slug ?? '')

/** A page address that may contain slashes: each part tidied, empty parts dropped. */
export const rootSlug = (input: string, max?: number) => input.split('/').map((part) => slugify(part, max)).filter(Boolean).join('/')

/**
 * The address given to an entry whose title has no Latin letters, or no title yet: its kind and a short code. The code is
 * drawn and not taken from the clock, because two entries that are begun in the same moment must not get the same one.
 */
export function codedSlug(kind: string) {
  let code = '' // eight signs, the first from m to z, and a figure among them, so that no word is ever taken for one
  while (!/\d/.test(code)) code = Math.floor((22 + Math.random() * 14) * 36 ** 7).toString(36)
  return `${kind}-${code}`
}
/** What an entry is called in the address the site makes for it, where that is not the name of its list. */
const KIND: Record<string, string> = { 'bridal-stories': 'story', 'case-studies': 'commission', policies: 'policy' }
export const kindOf = (collection?: string) => KIND[collection ?? ''] ?? (collection ?? 'item').replace(/s$/, '')
const isCoded = (slug: string, kind: string) => slug.startsWith(`${kind}-`) && /^(?=.*\d)[m-z][a-z0-9]{7}$/.test(slug.slice(kind.length + 1))

/** Whether an address was made from this title by the site, numbered perhaps, and not by a person. */
export const madeFrom = (slug: string, fromTitle: string, kind: string) =>
  isCoded(slug, kind) || (fromTitle !== '' && (slug === fromTitle || (slug.startsWith(`${fromTitle}-`) && /^\d{1,3}$/.test(slug.slice(fromTitle.length + 1)))))

/** A piece or article cannot be called "page" or "collections": those addresses hold the numbered pages and the collections. So it is with the kinds of pieces, and with those that are ready. */
export const LIST_RESERVED = ['page', 'collections', 'kinds', 'ready', 'feed.xml']
/** The address of the list of a kind, or of what is ready, without the number of a page in it. */
export const ofKinds = (path: string) => /^(\/shop\/(?:kinds\/[a-z0-9-]+|ready))(?:\/page\/\d+)?$/.exec(path)?.[1]

/** The addresses beneath these two pages belong to the entries they list. */
const BENEATH: Record<string, string> = { brides: 'bridal stories', bespoke: 'custom commissions' }

export function reservedProblem(slug: string, collection?: string): string | null {
  if (collection === 'pages' && isFrame(slug)) return null
  const [first, ...rest] = slug.split('/')
  if (rest.length && BENEATH[first]) return `Addresses that begin with /${first}/ are already used by the site itself, for ${BENEATH[first]}. Choose another.`
  return RESERVED.includes(first) ? `The address /${slug} is already used by the site itself. Choose another.` : null
}

