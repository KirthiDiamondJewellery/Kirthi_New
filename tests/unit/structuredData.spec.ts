import { describe, expect, it } from 'vitest'
import { breadcrumbList, collectionPage, faqPage, jewelryStore, organization, person, product, videoObject, webSite } from '@/lib/structuredData'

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
    const closed = jewelryStore(site, { name: 'Kirthi, Kochi', path: '/kochi', hours: [], special: [{ date: '2027-01-26T12:00:00.000Z', closed: true }] })
    expect(closed.openingHoursSpecification).toEqual([{ '@type': 'OpeningHoursSpecification', validFrom: '2027-01-26', validThrough: '2027-01-26', opens: '00:00', closes: '00:00' }])
  })
  it('speaks of a product only with a real price, and never of a rating or review it does not have', () => {
    const ring = { name: 'Ring', path: '/shop/ring', description: 'A ring', images: ['https://x/y.jpg'] }
    expect([product(site, ring), product(site, { ...ring, price: 0, currency: 'INR' }), product(site, { ...ring, price: 120000 })]).toEqual([null, null, null])
    const p = product(site, { ...ring, price: 120000, currency: 'INR', availability: 'InStock' })!
    expect(p.offers).toEqual({ '@type': 'Offer', price: 120000, priceCurrency: 'INR', availability: 'https://schema.org/InStock', url: 'https://kirthidiamonds.com/shop/ring' })
    expect([p.aggregateRating, p.review]).toEqual([undefined, undefined])
    // What no word of Google's list says truly is left out.
    expect(product(site, { ...ring, price: 120000, currency: 'INR', availability: null })!.offers).not.toHaveProperty('availability')
  })
  it('returns null for an FAQ page with no questions', () => expect(faqPage([])).toBeNull())
  it('builds BreadcrumbList with absolute URLs', () => {
    const b = breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Journal', path: '/journal' }])
    expect(b.itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'The Journal', item: 'https://kirthidiamonds.com/journal' })
  })
  it('names a telephone with its country code, however it is written on the page', () => {
    expect(jewelryStore(site, { name: 'Kochi', path: '/kochi', phone: '098470 86990' }).telephone).toBe('+919847086990')
    expect(jewelryStore(site, { name: 'Kochi', path: '/kochi', phone: '1800 123 4567' }).telephone).toBe('1800 123 4567')
    expect((organization({ ...site, phones: [{ number: '+91 (0)484 234 5678' }] }) as { contactPoint: { telephone: string }[] }).contactPoint[0].telephone).toBe('+914842345678')
  })
  it('adds founding date, phones and boutiques to Organization when they exist', () => {
    const o = organization({ ...site, foundingDate: '2006', phones: [{ number: '+919847086990', languages: ['English', 'Malayalam'] }, { number: '+919847086002', languages: [] }], boutiquePaths: ['/kochi'] }) as Record<string, unknown>
    expect(o.foundingDate).toBe('2006')
    // The languages are those written for each boutique. Where none are written, none are claimed.
    const point = { '@type': 'ContactPoint', contactType: 'customer service', areaServed: 'IN' }
    expect(o.contactPoint).toEqual([{ ...point, telephone: '+919847086990', availableLanguage: ['English', 'Malayalam'] }, { ...point, telephone: '+919847086002' }])
    expect(o.department).toEqual([{ '@id': 'https://kirthidiamonds.com/kochi#store' }])
  })
  it('lists nothing for an empty collection page', () => expect(collectionPage(site, { name: 'The Boutique', path: '/shop' }, [])).toBeNull())
  it('lists items in order on a collection page', () => {
    const c = collectionPage(site, { name: 'The Journal', path: '/journal' }, [{ name: 'A', path: '/journal/a' }, { name: 'B', path: '/journal/b' }])!
    expect(c.mainEntity.numberOfItems).toBe(2)
    expect(c.mainEntity.itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'B', url: 'https://kirthidiamonds.com/journal/b' })
  })
  it('builds a film with an ISO duration and absolute addresses', () => {
    const v = videoObject(site, { name: 'The process', description: 'From stone to finished piece', thumbnail: '/media/poster.webp', uploaded: '2026-12-01', contentUrl: '/media/film.mp4', durationSeconds: 95 }) as Record<string, unknown>
    expect(v.duration).toBe('PT1M35S')
    expect(v.thumbnailUrl).toBe('https://kirthidiamonds.com/media/poster.webp')
  })
  it('builds a person tied to the house', () => {
    const x = person(site, { name: 'A Name', role: 'Gemologist', credentials: 'GIA Graduate Gemologist' }) as Record<string, unknown>
    expect(x.jobTitle).toBe('Gemologist')
    expect(x.worksFor).toEqual({ '@id': 'https://kirthidiamonds.com/#organization' })
  })
})
