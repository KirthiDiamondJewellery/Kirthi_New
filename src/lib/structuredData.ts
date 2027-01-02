import { fullNumber } from './contact'
import { openingHours, type Opening, type SpecialDay } from './hours'

/** JSON-LD builders. The values come from the admin, except the logo, the country and the kind of contact a telephone number is for. Empty ones are dropped. */
type Json = Record<string, unknown>
export type SiteInfo = { url: string; name: string; logo?: string; sameAs?: (string | null | undefined)[]; description?: string; foundingDate?: string; email?: string; phones?: { number: string; languages?: string[] | null }[]; boutiquePaths?: string[] }

/** With the country code, as a machine has to be told it, however it is written on the page. */
const telephone = (typed?: string) => { const full = fullNumber(typed); return full ? `+${full}` : typed }
const abs = (site: SiteInfo, path: string) => (/^https?:/.test(path) ? path : site.url.replace(/\/$/, '') + (path === '/' ? '' : path))

function clean<T extends Json>(o: T): T {
  const out: Json = {}
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null || v === '') continue
    if (Array.isArray(v)) {
      const a = v.filter((x) => x !== undefined && x !== null && x !== '')
      if (a.length) out[k] = a
    } else if (typeof v === 'object') {
      const c = clean(v as Json)
      if (Object.keys(c).filter((x) => x !== '@type').length) out[k] = c
    } else out[k] = v
  }
  return out as T
}

export const organization = (site: SiteInfo) =>
  clean({ '@context': 'https://schema.org', '@type': 'Organization', '@id': abs(site, '/') + '/#organization', name: site.name, url: abs(site, '/'), logo: site.logo, description: site.description, foundingDate: site.foundingDate, email: site.email, sameAs: site.sameAs,
    contactPoint: site.phones?.map((p) => ({ '@type': 'ContactPoint', telephone: telephone(p.number), contactType: 'customer service', areaServed: 'IN', availableLanguage: p.languages?.length ? p.languages : undefined })),
    department: site.boutiquePaths?.map((p) => ({ '@id': abs(site, p) + '#store' })) })

export const webSite = (site: SiteInfo) =>
  clean({ '@context': 'https://schema.org', '@type': 'WebSite', '@id': abs(site, '/') + '/#website', name: site.name, url: abs(site, '/'), publisher: { '@id': abs(site, '/') + '/#organization' } })

export type BoutiqueInfo = {
  name: string; path: string; streetAddress?: string; locality?: string; region?: string; postalCode?: string; country?: string
  phone?: string; latitude?: number; longitude?: number; mapUrl?: string; image?: string
  hours?: Opening[] | null; special?: SpecialDay[]
}

export const jewelryStore = (site: SiteInfo, b: BoutiqueInfo) =>
  clean({
    '@context': 'https://schema.org', '@type': 'JewelryStore', '@id': abs(site, b.path) + '#store', name: b.name, url: abs(site, b.path),
    telephone: telephone(b.phone), image: b.image, hasMap: b.mapUrl, sameAs: site.sameAs,
    address: { '@type': 'PostalAddress', streetAddress: b.streetAddress, addressLocality: b.locality, addressRegion: b.region, postalCode: b.postalCode, addressCountry: b.country },
    geo: b.latitude != null && b.longitude != null ? { '@type': 'GeoCoordinates', latitude: b.latitude, longitude: b.longitude } : undefined,
    openingHoursSpecification: openingHours(b.hours, b.special),
    parentOrganization: { '@id': abs(site, '/') + '/#organization' },
  }) as Json & { telephone?: string; address?: Json; geo?: Json; openingHoursSpecification?: Json[] }

export type PieceInfo = {
  name: string; path: string; description?: string; images?: string[]; sku?: string; material?: string
  price?: number | null; currency?: string | null; availability?: 'InStock' | 'InStoreOnly' | 'OutOfStock' | null
}

/** Product data with real attributes only. Without a price there is no offer, and Google takes no product without one: then there is none. */
export const product = (site: SiteInfo, p: PieceInfo) =>
  p.price != null && p.price > 0 && p.currency ? clean({
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, url: abs(site, p.path), description: p.description, image: p.images, sku: p.sku, material: p.material,
    brand: { '@type': 'Brand', name: site.name },
    offers: { '@type': 'Offer', price: p.price, priceCurrency: p.currency, availability: p.availability ? `https://schema.org/${p.availability}` : undefined, url: abs(site, p.path) },
  }) as Json & { offers: Json } : null

export type ArticleInfo = { title: string; path: string; description?: string; image?: string; author?: { name: string; path?: string }; published?: string; modified?: string; keywords?: string[] }

export const blogPosting = (site: SiteInfo, a: ArticleInfo) =>
  clean({
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, url: abs(site, a.path), mainEntityOfPage: abs(site, a.path), description: a.description, image: a.image ? abs(site, a.image) : undefined,
    datePublished: a.published, dateModified: a.modified ?? a.published, keywords: a.keywords,
    author: a.author ? { '@type': 'Person', name: a.author.name, url: a.author.path ? abs(site, a.author.path) : undefined } : undefined,
    publisher: { '@id': abs(site, '/') + '/#organization' },
  })

/** A bridal story or a commission. Neither has a writer or a publishing date among its fields, so none is claimed. */
export const article = (site: SiteInfo, a: Omit<ArticleInfo, 'author' | 'published'>) => ({ ...blogPosting(site, a), '@type': 'Article' })

/** The questions of a whole page. One that stands on it twice is told once. */
export const faqPage = (items: { question: string; answer: string }[]) =>
  items.length
    ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.filter((q, i) => items.findIndex((x) => x.question === q.question) === i).map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }
    : null

export const breadcrumbList = (site: SiteInfo, trail: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: abs(site, t.path) || site.url })),
})

/** A list page: The Boutique, The Journal. Returns null when there is nothing to list. */
export const collectionPage = (site: SiteInfo, page: { name: string; path: string; description?: string }, items: { name: string; path: string }[]) =>
  items.length
    ? { '@context': 'https://schema.org', '@type': 'CollectionPage', name: page.name, url: abs(site, page.path), description: page.description,
        mainEntity: { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: abs(site, it.path) })) } }
    : null

export type FilmInfo = { name: string; description: string; thumbnail: string; uploaded: string; contentUrl?: string; embedUrl?: string; durationSeconds?: number }

/** A film on a page. Search engines need a name, a description, a real poster frame and an upload date. */
export const videoObject = (site: SiteInfo, v: FilmInfo) =>
  clean({ '@context': 'https://schema.org', '@type': 'VideoObject', name: v.name, description: v.description, thumbnailUrl: abs(site, v.thumbnail), uploadDate: v.uploaded,
    contentUrl: v.contentUrl ? abs(site, v.contentUrl) : undefined, embedUrl: v.embedUrl, duration: v.durationSeconds ? `PT${Math.floor(v.durationSeconds / 60)}M${Math.round(v.durationSeconds % 60)}S` : undefined })

/** An author or a member of the house, with real credentials. */
export const person = (site: SiteInfo, p: { name: string; path?: string; role?: string; credentials?: string; image?: string }) =>
  clean({ '@context': 'https://schema.org', '@type': 'Person', name: p.name, url: p.path ? abs(site, p.path) : undefined, jobTitle: p.role, description: p.credentials, image: p.image ? abs(site, p.image) : undefined, worksFor: { '@id': abs(site, '/') + '/#organization' } })

