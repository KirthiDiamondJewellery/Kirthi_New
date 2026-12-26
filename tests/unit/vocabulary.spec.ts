import { describe, expect, it } from 'vitest'
import { article, blogPosting, breadcrumbList, collectionPage, faqPage, jewelryStore, organization, person, product, videoObject, webSite } from '@/lib/structuredData'
import { judge, sameEverywhere } from '../../scripts/verify/vocabulary'

const site = { url: 'https://kirthidiamonds.com', name: 'Kirthi Diamond Jewellery', logo: 'https://kirthidiamonds.com/logo.png', description: 'A bespoke house.', foundingDate: '2006', email: 'info@kirthidiamonds.com', sameAs: ['https://instagram.com/x'], phones: [{ number: '+91 98470 86990', languages: ['Malayalam'] }], boutiquePaths: ['/kochi'] }
const kochi = { name: 'Kirthi, Kochi', path: '/kochi', streetAddress: '34/572, By Pass Road, Palarivattom', locality: 'Kochi', region: 'Kerala', postalCode: '682024', country: 'IN', phone: '+91 98470 86990', latitude: 10, longitude: 76.3, mapUrl: 'https://maps.google.com/x', image: 'https://kirthidiamonds.com/a.webp',
  hours: [{ days: ['Monday' as const], opens: '10:00', closes: '19:00' }], special: [{ date: '2027-01-26T12:00:00.000Z', closed: true }] }
/** As it stands on the page, where what is empty is gone. */
const wrong = (block: object | null) => judge(JSON.parse(JSON.stringify(block))).wrong
const top = { '@context': 'https://schema.org' }

describe('what the site tells machines, read by the vocabulary of schema.org and by what Google asks for', () => {
  it('has nothing wrong with it, whatever the page', () => {
    const written = { organization: organization(site), webSite: webSite(site), jewelryStore: jewelryStore(site, kochi), breadcrumbs: breadcrumbList(site, [{ name: 'Home', path: '/' }, { name: 'The Boutique', path: '/shop' }]),
      product: product(site, { name: 'Ring', path: '/shop/ring', description: 'A ring', images: ['https://kirthidiamonds.com/a.webp'], sku: 'KD-1', material: 'Gold 18kt', price: 120000, currency: 'INR', availability: 'InStoreOnly' }),
      madeToOrder: product(site, { name: 'Ring', path: '/shop/ring', images: ['https://kirthidiamonds.com/a.webp'], price: 120000, currency: 'INR', availability: null }),
      blogPosting: blogPosting(site, { title: 'GIA or IGI', path: '/journal/gia', description: 'x', image: '/share.png', author: { name: 'A Name' }, published: '2026-12-25T12:00:00.000Z', modified: '2026-12-26T12:00:00.000Z' }), article: article(site, { title: 'A story', path: '/brides/a' }),
      faqPage: faqPage([{ question: 'Why?', answer: 'Because.' }]), collectionPage: collectionPage(site, { name: 'The Boutique', path: '/shop' }, [{ name: 'A', path: '/shop/a' }, { name: 'B', path: '/shop/b' }]),
      videoObject: videoObject(site, { name: 'The process', description: 'x', thumbnail: '/a.webp', uploaded: '2026-12-01T10:00:00.000Z', contentUrl: '/film.mp4', durationSeconds: 95 }), person: person(site, { name: 'A Name', role: 'Gemologist', credentials: 'GIA Graduate Gemologist', image: '/a.webp' }) }
    for (const [name, block] of Object.entries(written)) expect([name, wrong(block)]).toEqual([name, []])
  })
  it('says what is wrong, and where', () => {
    expect(wrong({ '@type': 'WebSite', name: 'x', url: site.url })).toEqual(['JSON-LD without the schema.org context'])
    expect(wrong({ ...top, '@type': 'Ring', name: 'x' })).toEqual(['unexpected type Ring'])
    expect(wrong({ ...top, '@type': 'Person', name: 'x', colour: 'gold', worksFor: { name: 'x' } })).toEqual(['Person: schema.org knows no “colour” of a Person', 'Person, worksFor does not say what it is'])
    expect(wrong({ ...top, '@type': 'Person', name: 'x', worksFor: { '@type': 'Brand', name: 'x' } })).toEqual(['Person, worksFor is a Brand, and has to be Organization'])
    // A JewelryStore is an Organization as well.
    expect(wrong({ ...top, '@type': 'Person', name: 'x', worksFor: jewelryStore(site, kochi) })).toEqual([])
    const offer = { '@type': 'Offer', price: 0, priceCurrency: '₹', url: '/shop/ring', availability: 'https://schema.org/Soon' }
    expect(wrong({ ...top, '@type': 'Product', name: 'Ring', image: '/a.webp', offers: offer })).toEqual(['Product, image is “/a.webp”, and has to be a whole address', 'Product, offers, price is “0”, and has to be a number above nothing', 'Product, offers, priceCurrency is “₹”, and has to be three capital letters',
      'Product, offers, url is “/shop/ring”, and has to be a whole address', 'Product, offers, availability is “https://schema.org/Soon”, and has to be ItemAvailability'])
    expect(wrong({ ...top, '@type': 'Product', name: 'Ring' })).toEqual(['Product is missing offers'])
    // A photograph is asked for only of what can be bought online.
    const bare = (availability: string | null) => wrong(product(site, { name: 'Ring', path: '/shop/ring', images: [], price: 120000, currency: 'INR', availability } as never))
    expect([bare('InStoreOnly'), bare('InStock'), bare(null)]).toEqual([[], ['Product can be bought online and is missing image'], ['Product can be bought online and is missing image']])
    expect(wrong(jewelryStore(site, { ...kochi, phone: '12345', hours: [{ days: ['Monday'], opens: '10 am', closes: '25:00' }], special: [] }))).toEqual(['JewelryStore, telephone is “12345”, and has to be a number with its country code',
      'JewelryStore, openingHoursSpecification, opens is “10 am”, and has to be Time', 'JewelryStore, openingHoursSpecification, closes is “25:00”, and has to be Time'])
    expect(wrong(videoObject(site, { name: 'x', description: 'x', thumbnail: '/a.webp', uploaded: '2026-12-01', durationSeconds: 5 }))).toEqual(['VideoObject, uploadDate is “2026-12-01”, and has to be a day with its hour and time zone'])
    const row = (position: number) => ({ '@type': 'ListItem', position, name: 'x', item: site.url })
    expect(wrong({ ...top, '@type': 'BreadcrumbList', numberOfItems: 3, itemListElement: [row(1), row(3)] })).toEqual(['BreadcrumbList: its rows are numbered 1, 3', 'BreadcrumbList says 3 rows and has 2'])
    expect(wrong({ ...top, '@type': 'BreadcrumbList', itemListElement: [row(1), { '@type': 'ListItem', position: 2 }] })).toEqual(['BreadcrumbList is missing itemListElement.name', 'BreadcrumbList is missing itemListElement.item'])
  })
  it('names what Google would like to have as well, the things that are spoken of and every address', () => {
    const v = judge(blogPosting(site, { title: 'x', path: '/journal/x', author: { name: 'A Name' }, published: '2026-12-25T12:00:00.000Z' }))
    expect(v).toEqual({ wrong: [], better: ['BlogPosting without image', 'BlogPosting without description'], named: [], meant: ['https://kirthidiamonds.com/#organization'], addresses: ['https://kirthidiamonds.com/journal/x', 'https://kirthidiamonds.com/journal/x'] })
    expect(judge(organization(site))).toMatchObject({ better: [], named: ['https://kirthidiamonds.com/#organization'], meant: ['https://kirthidiamonds.com/kochi#store'] })
  })
})

describe('name, address and number of a boutique', () => {
  const foot = (address = '34/572, By Pass Road, Palarivattom, Kochi 682024', number = '+919847086990', shown = '+91\u00a098470\u00a086990') => `<address><strong>Kirthi, Kochi</strong> <span>${address}</span> <a href="tel:${number}">${shown}</a></address>`
  const card = (address = '34/572, By Pass Road, Palarivattom, Kochi 682024') => `<div class="place"><h3><a href="/kochi">Kirthi, Kochi</a></h3><p class="sub">${address}</p><div><p class="mono">Monday</p></div><a href="tel:+919847086990">+91 98470 86990</a></div>`
  const page = (path: string, html: string, jsonld: unknown[] = []) => ({ path, html, jsonld })
  it('are the same in the foot, on the cards and in the data', () => {
    expect(sameEverywhere([page('/', foot(), [organization(site)]), page('/contact', foot() + card()), page('/kochi', foot('34/572, By Pass Road,\nPalarivattom, Kochi&nbsp;682024'), [jewelryStore(site, kochi)])])).toEqual({ wrong: [], places: 1 })
    expect(sameEverywhere([page('/', '<p>Nothing yet.</p>', [organization(site)])])).toEqual({ wrong: [], places: 0 })
  })
  it('are named where they differ', () => {
    expect(sameEverywhere([page('/', foot()), page('/contact', foot() + card('1 Other Road, Kochi 682024'))]).wrong).toEqual(['/contact: on its card the address of kirthi kochi is “1 other road kochi 682024”, and at / it is “34 572 by pass road palarivattom kochi 682024”'])
    expect(sameEverywhere([page('/', foot()), page('/shop', foot(undefined, '+919847086002'))]).wrong).toEqual(['/shop: “91 98470 86990” calls +919847086002', '/shop: in the foot the number of kirthi kochi is +919847086002, and at / it is +919847086990'].sort((a, b) => (a.includes('calls') ? 1 : 0) - (b.includes('calls') ? 1 : 0)))
    expect(sameEverywhere([page('/kochi', foot(), [jewelryStore(site, { ...kochi, postalCode: '682025', phone: '+919847086002' }), organization({ ...site, phones: [{ number: '+914842345678' }] })])]).wrong).toEqual(['/kochi: in the data the number of kirthi kochi is +919847086002, and at /kochi it is +919847086990',
      '/kochi: in the data postalCode of kirthi kochi is “682025”, and at /kochi the address is “34 572 by pass road palarivattom kochi 682024”', '/kochi: Organization names the number +914842345678, which stands on no page'])
    expect(sameEverywhere([page('/kochi', foot(), [jewelryStore(site, { ...kochi, name: 'Another name' })])]).wrong).toEqual(['/kochi: the data speak of “Another name”, a name that no page shows'])
  })
  it('are numbers that are called as they are read, however they are written', () => {
    expect(sameEverywhere([page('/faq', '<a href="tel:1915">1915</a> <a href="tel:+919847086990">098470 86990</a> <a class="btn" href="tel:+919847086990">Call +91&nbsp;98470&nbsp;86990</a> <a href="tel:+919847086990">Call us</a>')]).wrong).toEqual([])
    expect(sameEverywhere([page('/faq', '<a href="tel:1915">1800 11 4000</a>')]).wrong).toEqual(['/faq: “1800 11 4000” calls 1915'])
  })
})
