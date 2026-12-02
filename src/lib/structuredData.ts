/** JSON-LD builders. Every value comes from a CMS field; nothing is invented and empty values are dropped. */
type Json = Record<string, unknown>
export type SiteInfo = { url: string; name: string; logo?: string; sameAs?: (string | null | undefined)[] }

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
  clean({ '@context': 'https://schema.org', '@type': 'Organization', '@id': abs(site, '/') + '/#organization', name: site.name, url: abs(site, '/'), logo: site.logo, sameAs: site.sameAs })

export const webSite = (site: SiteInfo) =>
  clean({ '@context': 'https://schema.org', '@type': 'WebSite', '@id': abs(site, '/') + '/#website', name: site.name, url: abs(site, '/'), publisher: { '@id': abs(site, '/') + '/#organization' } })

export type BoutiqueInfo = {
  name: string; path: string; streetAddress?: string; locality?: string; region?: string; postalCode?: string; country?: string
  phone?: string; latitude?: number; longitude?: number; mapUrl?: string; image?: string
  hours?: { days: string[]; opens: string; closes: string }[]
}

export const jewelryStore = (site: SiteInfo, b: BoutiqueInfo) =>
  clean({
    '@context': 'https://schema.org', '@type': 'JewelryStore', '@id': abs(site, b.path) + '#store', name: b.name, url: abs(site, b.path),
    telephone: b.phone, image: b.image, hasMap: b.mapUrl, sameAs: site.sameAs,
    address: { '@type': 'PostalAddress', streetAddress: b.streetAddress, addressLocality: b.locality, addressRegion: b.region, postalCode: b.postalCode, addressCountry: b.country },
    geo: b.latitude != null && b.longitude != null ? { '@type': 'GeoCoordinates', latitude: b.latitude, longitude: b.longitude } : undefined,
    openingHoursSpecification: b.hours?.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.opens, closes: h.closes })),
    parentOrganization: { '@id': abs(site, '/') + '/#organization' },
  }) as Json & { telephone?: string; address?: Json; geo?: Json; openingHoursSpecification?: Json[] }

export type PieceInfo = {
  name: string; path: string; description?: string; images?: string[]; sku?: string; material?: string
  price?: number | null; currency?: string | null; availability?: 'InStock' | 'OutOfStock' | 'PreOrder' | 'MadeToOrder' | null
}

/** Product data with real attributes only. An offer appears only when the piece has a real price. */
export const product = (site: SiteInfo, p: PieceInfo) =>
  clean({
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, url: abs(site, p.path), description: p.description, image: p.images, sku: p.sku, material: p.material,
    brand: { '@type': 'Brand', name: site.name },
    offers: p.price != null && p.price > 0 && p.currency
      ? { '@type': 'Offer', price: p.price, priceCurrency: p.currency, availability: p.availability ? `https://schema.org/${p.availability}` : undefined, url: abs(site, p.path) }
      : undefined,
  }) as Json & { offers?: Json }

export type ArticleInfo = { title: string; path: string; description?: string; image?: string; author?: { name: string; path?: string }; published?: string; modified?: string }

export const blogPosting = (site: SiteInfo, a: ArticleInfo) =>
  clean({
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, url: abs(site, a.path), mainEntityOfPage: abs(site, a.path), description: a.description, image: a.image,
    datePublished: a.published, dateModified: a.modified ?? a.published,
    author: a.author ? { '@type': 'Person', name: a.author.name, url: a.author.path ? abs(site, a.author.path) : undefined } : undefined,
    publisher: { '@id': abs(site, '/') + '/#organization' },
  })

export const faqPage = (items: { question: string; answer: string }[]) =>
  items.length
    ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }
    : null

export const breadcrumbList = (site: SiteInfo, trail: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: abs(site, t.path) || site.url })),
})
