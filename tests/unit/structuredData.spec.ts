import { describe, expect, it } from 'vitest'
import { breadcrumbList, faqPage, jewelryStore, organization, product, webSite } from '@/lib/structuredData'

const site = { url: 'https://kirthidiamonds.com', name: 'Kirthi Diamond Jewellery', sameAs: ['https://instagram.com/x', ''] }

describe('structured data', () => {
  it('builds Organization without empty values', () => {
    const o = organization({ ...site, logo: undefined })
    expect(o).toEqual({ '@context': 'https://schema.org', '@type': 'Organization', '@id': 'https://kirthidiamonds.com/#organization',
      name: 'Kirthi Diamond Jewellery', url: 'https://kirthidiamonds.com', sameAs: ['https://instagram.com/x'] })
  })
  it('builds WebSite', () => expect(webSite(site)['@type']).toBe('WebSite'))
  it('builds JewelryStore with opening hours from fields', () => {
    const s = jewelryStore(site, { name: 'Kirthi, Kochi', path: '/kochi', streetAddress: '34/572', locality: 'Kochi', region: 'Kerala',
      postalCode: '', country: 'IN', phone: '+919847086990', latitude: 10, longitude: 76,
      hours: [{ days: ['Monday', 'Tuesday'], opens: '10:00', closes: '19:00' }] })
    expect(s.telephone).toBe('+919847086990')
    expect(s.address).toEqual({ '@type': 'PostalAddress', streetAddress: '34/572', addressLocality: 'Kochi', addressRegion: 'Kerala', addressCountry: 'IN' })
    expect(s.geo).toEqual({ '@type': 'GeoCoordinates', latitude: 10, longitude: 76 })
    expect(s.openingHoursSpecification).toEqual([{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday'], opens: '10:00', closes: '19:00' }])
  })
  it('never emits a price, rating or review the piece does not have', () => {
    const p = product(site, { name: 'Ring', path: '/shop/ring', description: 'A ring', images: ['https://x/y.jpg'] })
    expect(p).not.toHaveProperty('offers')
    expect(p).not.toHaveProperty('aggregateRating')
    expect(p).not.toHaveProperty('review')
  })
  it('emits an offer only when a real price and currency exist', () => {
    const p = product(site, { name: 'Ring', path: '/shop/ring', price: 120000, currency: 'INR', availability: 'InStock' })
    expect(p.offers).toEqual({ '@type': 'Offer', price: 120000, priceCurrency: 'INR', availability: 'https://schema.org/InStock', url: 'https://kirthidiamonds.com/shop/ring' })
  })
  it('returns null for an FAQ page with no questions', () => expect(faqPage([])).toBeNull())
  it('builds BreadcrumbList with absolute URLs', () => {
    const b = breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Journal', path: '/journal' }])
    expect(b.itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'The Journal', item: 'https://kirthidiamonds.com/journal' })
  })
})
