import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { indiaDate } from '@/lib/india'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { articlesPage, frame, journalTitle, publishedArticles, shopTitle } = await import('@/lib/cms')
const { default: sitemap } = await import('@/app/sitemap')
const { GET: llms } = await import('@/app/(frontend)/llms.txt/route')
const { GET: feed } = await import('@/app/(frontend)/journal/feed.xml/route')

/** The Boutique, The Journal and Contact are made by the site. An entry in Pages with their address holds their words. */
let payload: Payload
const page = (data: object, draft = false) => payload.create({ collection: 'pages', data: { _status: draft ? 'draft' : 'published', ...data } as never, draft })
const said = async (p: Promise<unknown>) => p.then(() => 'nothing was refused', (e: Error) => e.message)
const listed = async (path: string) => (await sitemap()).filter((x) => new URL(x.url).pathname === path)
const day = (away: number) => `${indiaDate(new Date(Date.now() + away * 86_400_000))}T12:00:00.000Z`

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['redirects', 'pieces', 'pages', 'policies', 'boutiques', 'journal', 'authors'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('the words of The Boutique, The Journal and Contact', () => {
  it('can be written in Pages, and only there', async () => {
    const shop = await page({ title: 'Our pieces', slug: 'shop', introduction: 'Finished in Kochi.' })
    expect(shop.slug).toBe('shop')
    expect(await said(page({ title: 'A second one', slug: 'shop' }))).toMatch(/already in use/)
    expect(await said(page({ title: 'Beneath it', slug: 'shop/rings' }))).toMatch(/already used by the site/)
    const at = { slug: 'journal', _status: 'draft' }
    expect(await said(payload.create({ collection: 'policies', data: { title: 'Not here', body: { root: { type: 'root', children: [], direction: 'ltr', format: '', indent: 0, version: 1 } }, ...at } as never, draft: true }))).toMatch(/already used by the site/)
    expect(await said(payload.create({ collection: 'boutiques', data: { name: 'Not here', ...at } as never, draft: true }))).toMatch(/already used by the site/)
  })
  it('take the place of the standard ones once they are published, and not before', async () => {
    expect(await shopTitle()).toBe('Our pieces')
    expect((await frame('shop'))?.introduction).toBe('Finished in Kochi.')
    await page({ title: 'Notes', slug: 'journal' }, true)
    expect(await journalTitle()).toBe('The Journal')
    const [journal] = (await payload.find({ collection: 'pages', where: { slug: { equals: 'journal' } }, draft: true })).docs
    await payload.update({ collection: 'pages', id: journal.id, data: { _status: 'published' } })
    expect(await journalTitle()).toBe('Notes')
  })
  it('go back to the standard ones when the entry moves to another address, and nobody is sent away from the page', async () => {
    const [shop] = (await payload.find({ collection: 'pages', where: { slug: { equals: 'shop' } } })).docs
    await payload.create({ collection: 'redirects', data: { from: '/old-shop', to: '/shop' } })
    await payload.update({ collection: 'pages', id: shop.id, data: { slug: 'our-pieces', _status: 'published' } })
    expect(await shopTitle()).toBe('The Boutique')
    expect((await payload.find({ collection: 'redirects', depth: 0 })).docs.map((r) => `${r.from} ${r.to}`)).toEqual(['/old-shop /shop'])
    await payload.update({ collection: 'pages', id: shop.id, data: { slug: 'shop', _status: 'published' } })
    expect(await shopTitle()).toBe('Our pieces')
  })
})

describe('the title of a page', () => {
  it('reads in a search result as the preview in the admin shows it', async () => {
    const { pageMeta } = await import('@/lib/meta')
    const title = async (path: string, own: string, typed?: string) => (await pageMeta(path, { title: own }, { title: typed })).title
    expect([await title('/journal/x', 'Which one should you choose?'), await title('/bespoke', 'Custom Jewellery', 'Diamonds in Kochi'), await title('/', 'Celebrated craftsmanship.'), await title('/', 'Celebrated craftsmanship.', 'Diamonds in Kochi')])
      .toEqual(['Which one should you choose? Kirthi Diamond Jewellery', 'Diamonds in Kochi. Kirthi Diamond Jewellery', 'Celebrated craftsmanship. Kirthi Diamond Jewellery', 'Diamonds in Kochi'].map((absolute) => ({ absolute })))
  })
})

describe('the order of the articles', () => {
  it('is the newest first, after those that carry a number', async () => {
    const author = await payload.create({ collection: 'authors', data: { name: 'A writer', credentials: 'Test' } })
    const article = (title: string, publishedOn: string, sortOrder?: number) => payload.create({ collection: 'journal', data: { title, summary: 's', directAnswer: 'a', author: author.id, publishedOn: `${publishedOn}T12:00:00.000Z`, sortOrder, _status: 'published' } as never })
    await article('Old', '2026-01-10'); await article('New', '2026-03-10'); await article('Second', '2026-01-01', 2); await article('First', '2025-01-01', 1)
    const names = (d: { title: string }[]) => d.map((a) => a.title)
    expect(names((await articlesPage(1)).docs)).toEqual(['First', 'Second', 'New', 'Old'])
    expect(names(await publishedArticles())).toEqual(['New', 'Old', 'Second', 'First'])
    await payload.delete({ collection: 'journal', where: { id: { exists: true } }, context: { internal: true } })
  })
})

describe('what search engines and assistants are told', () => {
  it('each page once, with the date of its newest change', async () => {
    const piece = await payload.create({ collection: 'pieces', data: { name: 'Listed ring', _status: 'published' } as never })
    const [shop, ...twice] = await listed('/shop')
    expect(twice).toEqual([])
    expect(shop.lastModified).toBe(piece.updatedAt)
    expect(await listed('/contact')).toHaveLength(1)
    const text = await (await llms()).text()
    expect(text.match(/\/shop\)/g)).toHaveLength(1)
    expect(text).toContain('/shop): Finished in Kochi.')
    expect(text).toMatch(/- \[Notes\]\([^)]*\/journal\): articles on diamonds and craft; none is listed yet/)
  })
  it('nothing that somebody has hidden from search engines', async () => {
    const author = await payload.create({ collection: 'authors', data: { name: 'A. Writer', credentials: 'Gemmologist', _status: 'published' } as never })
    const article = (title: string, noindex: boolean) => payload.create({ collection: 'journal', data: { title, author: author.id, summary: `${title}.`, directAnswer: `${title}.`, seo: { noindex }, _status: 'published' } as never })
    await article('Open article', false)
    await article('Hidden article', true)
    for (const text of [await (await llms()).text(), await (await feed()).text(), JSON.stringify(await sitemap())]) {
      expect(text).toContain('open-article')
      expect(text).not.toContain('hidden-article')
    }
    const [shop] = (await payload.find({ collection: 'pages', where: { slug: { equals: 'shop' } } })).docs
    await payload.update({ collection: 'pages', id: shop.id, data: { seo: { noindex: true }, _status: 'published' } })
    expect(await listed('/shop')).toEqual([])
    expect(await (await llms()).text()).not.toContain('/shop)')
  })
  it('the hours as they are, and a holiday from two weeks before', async () => {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
    await payload.create({ collection: 'boutiques', data: { name: 'Kirthi, Kochi', slug: 'kochi', phone: '+91 98470 86990', whatsapp: '98470 86990', streetAddress: 'Test', locality: 'Kochi', _status: 'published',
      hours: [{ days, opens: '10:00', closes: '19:00' }, { days: ['Saturday'], opens: '10:00', closes: '17:00' }],
      exceptions: [{ date: day(3), closed: true, note: 'A holiday' }, { date: day(40), closed: true }] } as never })
    const text = await (await llms()).text()
    expect(text).toContain('Open Monday to Friday, 10:00 to 19:00; Saturday, 10:00 to 17:00.')
    expect(text.match(/: closed/g)).toHaveLength(1)
    expect(text).toContain('Dealing in diamonds since 1975, first as diamond cutters, and in jewellery since 2006.')
  })
})

describe('opening times and numbers, as staff may enter them', () => {
  const shop = (data: object) => said(payload.create({ collection: 'boutiques', data: { name: 'Tried', slug: 'tried', phone: '0484 234 5678', streetAddress: 'x', locality: 'Kochi', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published', ...data } as never }))
  // The message for the field, not only its name.
  const why = async (data: object) => payload.create({ collection: 'boutiques', data: { name: 'Tried', slug: 'tried', phone: '0484 234 5678', streetAddress: 'x', locality: 'Kochi', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published', ...data } as never })
    .then(() => 'nothing was refused', (e: { data?: { errors?: { message: string }[] } }) => (e.data?.errors ?? []).map((x) => x.message).join(' '))
  it('a day is written once, and closes after it opens', async () => {
    expect(await why({ hours: [{ days: ['Monday', 'Tuesday'], opens: '10:00', closes: '19:00' }, { days: ['Tuesday'], opens: '11:00', closes: '15:00' }] })).toMatch(/Tuesday stands on two lines/)
    expect(await why({ hours: [{ days: ['Monday'], opens: '19:00', closes: '10:00' }] })).toMatch(/not later than the time the boutique opens/)
    expect(await why({ hours: [] })).toMatch(/at least 1|requires/i)
  })
  it('a special day says closed, or from when to when', async () => {
    expect(await why({ exceptions: [{ date: day(5) }] })).toMatch(/or tick Closed/)
    expect(await why({ exceptions: [{ date: day(5), opens: '10:00', closes: '9:00' }] })).toMatch(/Write the time as 10:00/)
  })
  it('a number that cannot be dialled is refused, and so are two in one box', async () => {
    for (const field of ['phone', 'whatsapp']) for (const wrong of ['12345', '98470 86990, 98470 86991', '484 234 5678', '+91 98470 8699', 'ask at the desk'])
      expect(await why({ [field]: wrong }), `${field} ${wrong}`).toBe('Write one number with its country code, for example +91 98765 43210.')
    expect(await why({ phone: '' })).toBe('This field is required.')
    // The number of the house, for the time when no boutique has one of its own.
    const ofTheHouse = (number: string) => payload.updateGlobal({ slug: 'site-settings', data: { whatsapp: number } }).then(() => 'nothing was refused', (e: { data?: { errors?: { message: string }[] } }) => e.data?.errors?.[0].message)
    expect(await ofTheHouse('98470 86990, 98470 86991')).toMatch(/^Write one number with its country code/)
    expect(await ofTheHouse('')).toBe('nothing was refused')
  })
  it('and everything that is right is taken', async () => {
    for (const [i, phone] of ['+91 (0)484 234 5678', '1800 123 4567', '\u202d98470\u00a086990\u202c'].entries()) expect(await shop({ slug: `tried-${i}`, phone }), phone).toBe('nothing was refused')
    expect(await shop({ whatsapp: '98470 86990', hours: [{ days: ['Monday'], opens: '10:00', closes: '13:00' }, { days: ['Monday'], opens: '15:00', closes: '19:00' }], exceptions: [{ date: day(5), opens: '10:00', closes: '14:00' }, { date: day(6), closed: true, opens: 'x' }] })).toBe('nothing was refused')
  })
})
