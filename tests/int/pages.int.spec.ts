import { getPayload, type Payload } from 'payload'
import type { ReactNode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import { runTogether } from '../../scripts/verify/reading'
import { sameEverywhere } from '../../scripts/verify/vocabulary'
import type { Order } from '@/payload-types'
import { orderFor } from '../shop'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { default: PiecePage } = await import('@/app/(frontend)/shop/[slug]/page')
const { default: CollectionPage } = await import('@/app/(frontend)/shop/collections/[slug]/page')
const { default: ArticlePage, generateMetadata: aboutArticle } = await import('@/app/(frontend)/journal/[slug]/page')
const { default: AnyPage, generateMetadata: aboutPage } = await import('@/app/(frontend)/[...slug]/page')
const { GET: llms } = await import('@/app/(frontend)/llms.txt/route')
const { Footer } = await import('@/components/Chrome')
const { BoutiqueList, JournalList } = await import('@/components/Lists')

/** The pages as a visitor gets them, drawn from the database. */
let payload: Payload
type Name = 'pieces' | 'collections' | 'journal' | 'authors' | 'boutiques' | 'pages' | 'faqs' | 'timeline'
const make = (collection: Name, data: object) => payload.create({ collection, data: { _status: 'published', ...data } as never }) as unknown as Promise<{ id: number; slug: string }>
const draw = async (page: ReactNode | Promise<ReactNode>) => { let html = ''; for await (const part of (await prerenderToNodeStream(await page)).prelude) html += part; return html.replaceAll('<!-- -->', '') }
const at = (slug: string) => ({ params: Promise.resolve({ slug }) })
const page = (slug: string) => ({ params: Promise.resolve({ slug: [slug] }) })
const words = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
/** The entries a page leads to, in the order of the page. */
const tiles = (html: string) => [...html.matchAll(/<a class="(?:tile|card[^"]*)"[^>]*href="([^"]+)"/g)].map((m) => m[1])
const said = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])) as Record<string, never>[]

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('a collection', () => {
  it('holds the pieces chosen in it, in their order, and then those that name it themselves', async () => {
    const hidden = await make('collections', { name: 'Not ready', _status: 'draft' })
    const sets = await make('collections', { name: 'Bridal sets', season: '2026' })
    const [a, , c] = [await make('pieces', { name: 'A' }), await make('pieces', { name: 'B', collection: sets.id, sortOrder: 2 }), await make('pieces', { name: 'C', collection: sets.id }), await make('pieces', { name: 'D', collection: sets.id, sortOrder: 1 })]
    await make('pieces', { name: 'E', collection: sets.id, _status: 'draft' }); await make('pieces', { name: 'F', collection: hidden.id })
    await payload.update({ collection: 'collections', id: sets.id, data: { pieces: [c.id, a.id] } })
    const page = await draw(CollectionPage(at('bridal-sets')))
    expect(tiles(page)).toEqual(['/shop/c', '/shop/a', '/shop/d', '/shop/b'])
    expect(words(page)).toMatch(/Pieces 4 /)
    expect(JSON.stringify(said(page))).toMatch(/\/shop\/c".*\/shop\/a".*\/shop\/d".*\/shop\/b"/)
    // The list of the Boutique counts the same ones, and a piece leads to its collection, unless that is not published.
    expect(words(await draw(BoutiqueList({ page: 1 })))).toContain('Bridal sets 2026, 4 pieces')
    const piece = await draw(PiecePage(at('d')))
    expect(piece).toMatch(/<nav[^>]*Breadcrumb.*<a [^>]*href="\/shop\/collections\/bridal-sets"[^>]*>Bridal sets<\/a><\/nav>/)
    expect(JSON.stringify(said(piece))).toContain('/shop/collections/bridal-sets')
    expect(await draw(PiecePage(at('f')))).not.toMatch(/Not ready|collections/)
  })
})


describe('a piece', () => {
  const has = (piece: { id: number }, state: Order['state'], mode: Order['mode'] = 'live') => payload.create({ collection: 'orders', data: orderFor(piece.id, { state, mode }) })
  it('says that it is sold, whatever else is known of it, as soon as an order says so', async () => {
    const line = async (slug: string) => (await draw(PiecePage(at(slug)))).match(/<\/h1><p class="meta">([^<]*)</)?.[1]
    await has(await make('pieces', { name: 'Sold ring', category: 'Ring', reference: 'KD-0301' }), 'sold'); await has(await make('pieces', { name: 'Sold and no more' }), 'delivered')
    expect([await line('sold-ring'), await line('sold-and-no-more'), await line('a')]).toEqual(['Ring, ref. KD-0301, sold', 'Sold', undefined])
    const page = words(await draw(PiecePage(at('sold-and-no-more'))))
    expect([page.includes('Ask for one like it'), page.includes('Enquire about this piece')]).toEqual([true, false])
  })
  it('is told in the words of the house, whichever way it was typed', async () => {
    await make('pieces', { name: 'Typed at the counter', metal: '22k gold', goldPurity: '22kt', certificateLab: 'Other', certificateNumber: 'SGL 204417', availability: 'made-to-order', customisable: 'also in white gold.',
      stones: [{ type: 'DIAMOND', shape: 'Round brilliant', count: 22, carat: 0.5, origin: 'natural', setting: 'prong setting' }, { type: 'South Sea Pearl', treatment: 'none' }] })
    const page = await draw(PiecePage(at('typed-at-the-counter'))), said = words(page).replaceAll('\u00a0', ' ')
    expect([...page.matchAll(/<dt class="mono">([^<]*)<\/dt><dd>([^<]*)</g)].map((m) => `${m[1]}: ${m[2].replaceAll('\u00a0', ' ')}`)).toEqual(['Metal: Gold, 22 carat (916)', 'Availability: Made to order', 'On request: Also in white gold.'])
    for (const part of [' 22 × round brilliant diamond 0.50 ct Natural, Prong setting South Sea pearl Certificate Report SGL 204417 ']) expect(said).toContain(part)
  })
  it('is marked as sold in every list, and not while it is only held, nor because of a trial', async () => {
    const names = ['Gone', 'Held for somebody', 'Tried', 'Made again'], [gone, held, tried, again] = [await make('pieces', { name: names[0], reference: 'KD-0302' }), await make('pieces', { name: names[1] }), await make('pieces', { name: names[2] }), await make('pieces', { name: names[3], availability: 'made-to-order' })]
    await has(gone, 'paid'); await has(held, 'held'); await has(tried, 'sold', 'test')
    const shown = await make('collections', { name: 'Four of them' })
    await payload.update({ collection: 'collections', id: shown.id, data: { pieces: [gone, held, tried, again].map((p) => p.id) } })
    const page = await draw(CollectionPage(at('four-of-them')))
    expect([...page.matchAll(/<h3>([^<]*)<\/h3><p class="meta">([^<]*)</g)].map((m) => `${m[1].replaceAll('\u00a0', ' ')}: ${m[2]}`)).toEqual(['Gone: Ref. KD-0302, sold', 'Held for somebody: Available', 'Tried: Available', 'Made again: Made to order'])
  })
})

describe('a certificate', () => {
  it('is named by its report in a line of its own, beneath one heading, and leaves no heading empty', async () => {
    await make('pieces', { name: 'With a report', certificateLab: 'GIA', certificateNumber: '2141438171' })
    expect(await draw(PiecePage(at('with-a-report')))).toContain('<h2 class="sec">Certificate</h2><p class="report">GIA report 2141438171</p></section>')
    await make('pages', { title: 'Papers', slug: 'papers', layout: [{ blockType: 'certificate', heading: 'What comes with it', text: 'A report of its own.' }, { blockType: 'certificate', laboratory: 'IGI', number: 'LG123456789' }] })
    const html = await draw(AnyPage(page('papers')))
    expect(html).toContain('A report of its own.'); expect(html).toContain('<p class="report">IGI report LG123456789</p>')
    expect(html).not.toMatch(/<h\d[^>]*>\s*<\/h\d>/)
  })
})

describe('a timeline', () => {
  it('lets a long year break between its two dates, and holds together the numbers in its text', async () => {
    const { id } = await make('timeline', { year: '2006 to 2010', title: 'The workshop grows', text: 'From 2 to 4 benches.' })
    for (const [slug, chosen] of [['every-date', { mode: 'all' }], ['one-date', { mode: 'manual', entries: [id] }]] as const) {
      await make('pages', { title: 'Dates', slug, layout: [{ blockType: 'timeline', ...chosen }] })
      const html = await draw(AnyPage(page(slug)))
      expect(html).toContain('<b class="words">2006 to 2010</b>')
      expect(html).toContain('From 2\u00a0to\u00a04\u00a0benches.')
    }
  })
})

describe('a list', () => {
  it('has a way to the pages beside it that is true of any order', async () => {
    for (let i = 0; i < 25; i++) await make('pieces', { name: `Piece ${i}` })
    // Read without its styles, as assistants do, “Page 1 of 2” is not one word with “Next page”.
    for (const page of [1, 2]) expect(runTogether(await draw(BoutiqueList({ page })))).toEqual([])
    const ways = async (page: number) => [...(await draw(BoutiqueList({ page }))).matchAll(/<a class="btn" [^>]*href="([^"]+)"[^>]*>([^<]*page)</g)].map((m) => `${m[2]}: ${m[1]}`)
    expect([await ways(1), await ways(2)]).toEqual([['Next page: /shop/page/2'], ['Previous page: /shop']])
  })
  it('of the latest entries leaves out the page it stands on, and what was chosen by hand stays as it was chosen', async () => {
    const author = await make('authors', { name: 'A writer', credentials: 'Test' })
    const article = (title: string, more = {}) => make('journal', { title, summary: 's', directAnswer: 'a', author: author.id, ...more })
    const [one, two, three] = [await article('One'), await article('Two'), await article('Three')]
    const lists = (own: number, other: number) => [{ blockType: 'journalSelection', mode: 'latest', limit: 2 }, { blockType: 'journalSelection', mode: 'manual', articles: [own, other] }]
    await payload.update({ collection: 'journal', id: three.id, data: { layout: lists(three.id, one.id), relatedArticles: [three.id, two.id] } as never })
    expect(tiles(await draw(ArticlePage(at('three'))))).toEqual(['/journal/two', '/journal/one', '/journal/three', '/journal/one', '/journal/two'])
    const [x, y] = [await make('pieces', { name: 'X' }), await make('pieces', { name: 'Y' })]
    await payload.update({ collection: 'pieces', id: y.id, data: { layout: [{ blockType: 'pieceSelection', mode: 'latest', limit: 1 }, { blockType: 'pieceSelection', mode: 'manual', pieces: [y.id, x.id] }], relatedPieces: [y.id, x.id] } as never })
    expect(tiles(await draw(PiecePage(at('y'))))).toEqual(['/shop/x', '/shop/y', '/shop/x', '/shop/x'])
    expect(tiles(await draw(JournalList({ page: 1 })))).toEqual(['/journal/three', '/journal/two', '/journal/one'])
  })
})

describe('questions', () => {
  it('that are many have their answers folded, the first of each group open; a few stand open', async () => {
    const asked: number[] = []
    for (let i = 1; i <= 9; i++) asked.push((await make('faqs', { question: `Question ${i}?`, answer: `Answer ${i}.` })).id)
    const group = (heading: string, faqs: number[]) => ({ blockType: 'faqGroup', heading, faqs })
    await make('pages', { title: 'Questions', slug: 'faq', layout: [group('Visiting', asked.slice(0, 5)), group('Price', asked.slice(5))] }); await make('pages', { title: 'A few', slug: 'a-few', layout: [group('Price', asked.slice(0, 8))] })
    const [many, few] = [await draw(AnyPage(page('faq'))), await draw(AnyPage(page('a-few')))]
    expect([...many.matchAll(/<details( open="")?>/g)].map((m) => Boolean(m[1]))).toEqual([true, false, false, false, false, true, false, false, false])
    for (const html of [many, few]) expect(words(html)).toMatch(/Question 1\? Answer 1\. .*Question 8\? Answer 8\./)
    expect(few).not.toContain('<details')
  })
  it('in three groups or more have links to them, each to its own, also when two have the same heading', async () => {
    const group = async (heading: string) => { const faqs: number[] = []; for (const n of [1, 2, 3]) faqs.push((await make('faqs', { question: `${heading}, question ${n}?`, answer: 'An answer.' })).id); return { blockType: 'faqGroup', heading, faqs } }
    await make('pages', { title: 'Groups', slug: 'groups', layout: [await group('Visiting us'), await group('Price'), await group('Price')] })
    const html = await draw(AnyPage(page('groups'))), places = [...html.matchAll(/<section[^>]* id="([^"]+)"/g)].map((m) => m[1])
    expect([...html.matchAll(/<a href="#([^"]+)">([^<]+)</g)].map((m) => [m[1], m[2]])).toEqual([[places[0], 'Visiting us'], [places[1], 'Price'], [places[2], 'Price']])
    expect(places.slice(0, 2)).toEqual(['questions-visiting-us', 'questions-price'])
    expect(new Set(places).size).toBe(3)
  })
})

describe('a title', () => {
  it('lets a long range break on a narrow phone, while the text beneath it holds the same one together', async () => {
    const words = 'With 3 to 12 diamonds', author = await make('authors', { name: 'Another writer', credentials: 'Test' }), slug = 'with-3-to-12-diamonds'
    await make('pieces', { name: words, slug, shortDescription: words }); await make('collections', { name: words, slug })
    await make('journal', { title: words, slug, summary: 's', directAnswer: words, author: author.id }); await make('pages', { title: words, slug, introduction: words })
    const pages = [await draw(PiecePage(at(slug))), await draw(CollectionPage(at(slug))), await draw(ArticlePage(at(slug))), await draw(AnyPage(page(slug)))]
    for (const html of pages) expect(html).toContain('<h1>With 3 to 12\u00a0diamonds</h1>')
    for (const html of [pages[0], pages[2], pages[3]]) expect(html).toMatch(/<p[^>]*>With 3\u00a0to\u00a012\u00a0diamonds<\/p>/)
  })
})

describe('words that come from several boxes', () => {
  it('a title that ends with a question mark has no full stop behind it', async () => {
    const author = await make('authors', { name: 'Another writer', credentials: 'Test' })
    await make('journal', { title: 'GIA or IGI: which should you choose?', slug: 'gia-or-igi', summary: 's', directAnswer: 'a', author: author.id })
    const { title, openGraph } = await aboutArticle(at('gia-or-igi'))
    expect([title, openGraph?.title]).toEqual([{ absolute: 'GIA or IGI: which should you choose? Kirthi Diamond Jewellery' }, 'GIA or IGI: which should you choose?'])
  })
  it('pages that say nothing themselves are described by the sentence for the whole site, each behind its own name', async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { defaultDescription: 'Diamond jewellery in Kochi and Calicut.' } as never })
    await make('pages', { title: 'Kirthi Brides', slug: 'brides', layout: [{ blockType: 'bridalSelection', heading: 'Stories', mode: 'latest' }] }); await make('pages', { title: 'How long does it take?', slug: 'how-long' })
    const about = async (slug: string) => (await aboutPage(page(slug))).description
    expect([await about('brides'), await about('how-long')]).toEqual(['Kirthi Brides. Diamond jewellery in Kochi and Calicut.', 'How long does it take? Diamond jewellery in Kochi and Calicut.'])
    await payload.updateGlobal({ slug: 'site-settings', data: { defaultDescription: null } as never })
    expect(await about('how-long')).toBe('How long does it take? Kirthi Diamond Jewellery.')
  })
  it('the lines of an address are told apart wherever it stands on one line', async () => {
    const shop = await make('boutiques', { name: 'Kirthi, Calicut', slug: 'calicut', streetAddress: '61/11508A, Opposite Federal Bank\nPuthiyara', locality: 'Calicut', postalCode: '673004', phone: '+91 98470 00002', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] })
    await make('pages', { title: 'Visit', slug: 'visit', layout: [{ blockType: 'boutiqueCard' }, { blockType: 'map', boutique: shop.id }] })
    const whole = '61/11508A, Opposite Federal Bank, Puthiyara, Calicut'
    expect(words(await draw(Footer()))).toContain(`${whole} 673004`)
    expect(words(await draw(AnyPage(page('visit')))).split(`${whole} 673004`)).toHaveLength(3)
    expect((await aboutPage(page('calicut'))).description).toContain(whole)
    expect(said(await draw(AnyPage(page('calicut'))))[0]).toMatchObject({ address: { streetAddress: '61/11508A, Opposite Federal Bank, Puthiyara' } })
    expect(await (await llms()).text()).toContain(`${whole} 673004.`)
  })
  it('the check that a boutique has one name, one address and one number reads the foot, the cards and its own page as they are drawn', async () => {
    const [foot, visit, own] = [await draw(Footer()), await draw(AnyPage(page('visit'))), await draw(AnyPage(page('calicut')))], as = (path: string, html: string) => ({ path, html, jsonld: said(html) })
    for (const html of [foot, visit]) expect(sameEverywhere([as('/', html)])).toEqual({ wrong: [], places: 1 })
    expect(sameEverywhere([as('/', foot), as('/visit', visit), as('/calicut', own)])).toEqual({ wrong: [], places: 1 })
    expect(sameEverywhere([as('/', foot), as('/calicut', own.replace('</h1><address class="sub"', '</h1><address class="sub" lang="en"').replaceAll('673004', '673001'))]).wrong).toEqual([expect.stringContaining('“673001”, and at / the address is')])
    expect(sameEverywhere([as('/', foot), as('/calicut', own.replace(/(<address class="sub"[^>]*>)[^<]*/, '$1Somewhere else'))]).wrong).toHaveLength(3)
  })
})

describe('an invitation', () => {
  it('whose button leads nowhere yet is left out when nothing but its heading would remain', async () => {
    const ask = (heading: string, action: string, more = {}) => ({ blockType: 'callToAction', heading, action, ...more }), doors = page('two-doors')
    await payload.update({ collection: 'boutiques', where: { id: { exists: true } }, data: { directionsUrl: null } })
    await make('pages', { title: 'Two doors', slug: 'two-doors', layout: [ask('Choose a door', 'directions'), ask('Read on', 'link', { label: 'Read' }), ask('Both are open', 'directions', { text: 'Monday to Saturday.' })] })
    const without = await draw(AnyPage(doors))
    expect(words(without)).not.toMatch(/Choose a door|Read on/)
    expect(words(without)).toContain('Both are open Monday to Saturday.')
    expect(without).not.toMatch(/<p class="actions">\s*<\/p>/)
    await payload.update({ collection: 'boutiques', where: { slug: { equals: 'calicut' } }, data: { directionsUrl: 'https://maps.app.goo.gl/AbCdEf123' } })
    expect(words(await draw(AnyPage(doors)))).toMatch(/Choose a door Directions to Calicut .*Both are open Monday to Saturday\. Directions to Calicut/)
  })
})

describe('The Boutique without a piece', () => {
  it('still leads to a collection, because nothing else does', async () => {
    await make('collections', { name: 'Before the first piece' })
    // A piece with an order is not deleted, so the orders go first.
    for (const collection of ['orders', 'pieces'] as const) await payload.delete({ collection, where: { id: { exists: true } }, context: { internal: true } })
    const page = await draw(BoutiqueList({ page: 1 }))
    expect(words(page)).toContain('No piece is listed here yet.')
    expect(page).toContain('href="/shop/collections/before-the-first-piece"')
    await payload.delete({ collection: 'collections', where: { id: { exists: true } }, context: { internal: true } })
    expect(words(await draw(BoutiqueList({ page: 1 })))).toContain('Nothing is listed here yet.')
  })
})
