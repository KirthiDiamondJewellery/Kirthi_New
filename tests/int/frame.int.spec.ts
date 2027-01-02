import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import { dataOf, draw, each, words } from '../draw'

/** What surrounds the pages, and the boxes that had no effect: what a visitor, a search engine and an assistant get when somebody fills them in. */
vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font' }) }))
vi.mock('next/navigation', async (real) => ({ ...(await real<object>()), usePathname: () => '/', useRouter: () => ({}) }))
// The line for a page that is on its way is empty until a page is late. Here it says what it would say then; that it does is tried in a browser (scripts/verify/keys.ts).
vi.mock('@/components/Coming', () => ({ Coming: (words: object) => `{{${Object.values(words).join('|')}}}` }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { default: ArticlePage } = await import('@/app/(frontend)/journal/[slug]/page')
const { default: AnyPage, generateMetadata: aboutPage } = await import('@/app/(frontend)/[...slug]/page')
const { default: Layout } = await import('@/app/(frontend)/layout')
const { default: NotHere } = await import('@/app/(frontend)/not-found')
const { default: TakenDown } = await import('@/app/(frontend)/page-removed/page')
const { default: manifest } = await import('@/app/manifest')
const { GET: llms } = await import('@/app/(frontend)/llms.txt/route')

let payload: Payload, author: number, owner: never
const make = async (collection: string, data: object) => (await payload.create({ collection: collection as 'pages', data: { _status: 'published', ...data } as never })) as unknown as { id: number; slug: string }
const at = (slug: string) => ({ params: Promise.resolve({ slug }) })
const page = (slug: string) => draw(AnyPage({ params: Promise.resolve({ slug: [slug] }) }))
const article = (title: string, more = {}) => make('journal', { title, summary: 's', directAnswer: 'a', author, ...more })
const rich = (text: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text, format: 0, style: '', mode: 'normal', detail: 0, version: 1 }] }] } })
/** A plain ground, drawn here. Nobody took it, and it is nobody's picture. */
const picture = async (name: string, width = 300, height = 80, more = {}) => {
  const data = await sharp({ create: { width, height, channels: 4, background: { r: 200, g: 160, b: 90, alpha: 0.5 } } }).png().toBuffer()
  return payload.create({ collection: 'media', data: { alt: `A plain ground, ${name}`, provenance: 'original', source: 'Drawn by the tests', takenOn: '2026-01-01', ...more } as never, file: { data, mimetype: 'image/png', name: `${name}.png`, size: data.length } })
}
const set = (slug: 'site-settings' | 'navigation' | 'announcements', data: object) => payload.updateGlobal({ slug, data: data as never, overrideAccess: false, user: owner })
/** A whole page with everything that surrounds it. */
const whole = () => draw(Layout({ children: 'The page itself' }))
/** Everything of one kind that a page tells search engines. */
const allOf = (html: string, type: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])).filter((d) => d['@type'] === type)

beforeAll(async () => { payload = await getPayload({ config: await config }); author = (await make('authors', { name: 'A writer', credentials: 'Test' })).id; owner = { ...(await payload.create({ collection: 'users', data: { email: 'owner@test.invalid', password: 'a long made-up one', name: 'Test Owner', role: 'owner' } as never })), collection: 'users' } as never }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('the tags of an article', () => {
  it('choose what one reads next, and are told to search engines but not shown', async () => {
    await article('Far away', { tags: ['Solitaires ', 'GIA'], publishedOn: '2026-01-01' })
    for (const n of [1, 2, 3]) await article(`Newer ${n}`, { publishedOn: `2026-02-0${n}` })
    await article('The one', { tags: ['gia', 'solitaires', ' Kochi '], publishedOn: '2026-03-01' })
    const html = await draw(ArticlePage(at('the-one')))
    expect([...html.matchAll(/<a class="card[^"]*"[^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/journal/far-away', '/journal/newer-3', '/journal/newer-2'])
    expect(dataOf(html, 'BlogPosting')).toMatchObject({ keywords: ['gia', 'solitaires', 'Kochi'] })
    expect(words(html)).not.toMatch(/solitaires/i)
    expect(dataOf(await draw(ArticlePage(at('newer-1'))), 'BlogPosting')).not.toHaveProperty('keywords')
  })
})

describe('questions', () => {
  it('are told to search engines in one record for the whole page, each once', async () => {
    const q = async (n: number) => (await make('faqs', { question: `Question ${n}?`, answer: `Answer ${n}.`, detail: rich(`More about ${n}.`) })).id
    const [one, two, three] = [await q(1), await q(2), await q(3)], group = (...faqs: number[]) => ({ blockType: 'faqGroup', heading: 'Asked', faqs })
    await make('pages', { title: 'Two groups', layout: [group(one, two), group(two, three), { ...group(three), hidden: true }] })
    const html = await page('two-groups')
    expect(allOf(html, 'FAQPage').map((f) => f.mainEntity.map((x: { name: string }) => x.name))).toEqual([['Question 1?', 'Question 2?', 'Question 3?']])
    await article('With questions', { faqs: [one, three], layout: [group(two, three)] })
    const told = allOf(await draw(ArticlePage(at('with-questions'))), 'FAQPage')
    expect(told.map((f) => f.mainEntity.map((x: { name: string }) => x.name))).toEqual([['Question 2?', 'Question 3?', 'Question 1?']])
    await make('pages', { title: 'None' }); expect(allOf(await page('none'), 'FAQPage')).toEqual([])
  })
  it('have their detail beneath the answer, under an article too', async () => {
    expect(words(await draw(ArticlePage(at('with-questions'))))).toMatch(/Question 1\? Answer 1\. More about 1\. Question 3\? Answer 3\. More about 3\./)
  })
})

describe('a press mention', () => {
  const said = (more = {}) => ({ source: 'The Made Up Times', text: 'A quiet house.', kind: 'press', link: 'https://press.invalid/a', ...more })
  it('carries the logo of the publication, small and under its name, and nothing while there is none', async () => {
    const logo = await picture('press-logo'), plain = (await make('testimonials', said())).id, with_ = (await make('testimonials', said({ logo: logo.id }))).id
    await make('pages', { title: 'Plain press', layout: [{ blockType: 'testimonial', testimonial: plain }] }); await make('pages', { title: 'Logo press', layout: [{ blockType: 'testimonial', testimonial: with_ }] })
    expect(await page('plain-press')).not.toContain('press-logo')
    const html = await page('logo-press'), img = /<blockquote>.*?(<img[^>]*>).*?<p class="quote">/.exec(html)?.[1]
    expect(img).toContain('press-logo'); expect(img).toContain('alt="The Made Up Times"')
  })
  it('loses it when the picture may no longer be shown', async () => {
    const media = (await payload.find({ collection: 'media', where: { filename: { contains: 'press-logo' } } })).docs[0]
    await payload.update({ collection: 'media', id: media.id, data: { withheld: true } as never })
    const html = await page('logo-press'); expect(html).not.toContain('press-logo'); expect(each(html, 'p', 'class="quote"')).toEqual(['A quiet house.'])
  })
})

describe('boxes that did nothing', () => {
  const boxes = (fields: unknown[]): string[] => (fields as { name?: string; fields?: unknown[]; tabs?: { fields: unknown[] }[] }[]).flatMap((f) => [...(f.name ? [f.name] : []), ...boxes(f.fields ?? []), ...(f.tabs ?? []).flatMap((t) => boxes(t.fields))])
  const of = async (slug: string) => { const c = await config, x = [...c.globals, ...c.collections].find((g) => g.slug === slug)!; return boxes(x.fields as unknown[]) }
  it('are gone', async () => {
    const settings = await of('site-settings')
    for (const name of ['defaultTitle', 'analyticsId', 'allowedEmbedHosts']) expect(settings, name).not.toContain(name)
    expect(await of('facts')).not.toContain('exchangePolicyName'); expect(await of('faqs')).not.toContain('lastReviewed'); expect(await of('policies')).toContain('lastReviewed')
  })
  it('do no harm with what was once written in them', async () => {
    // As a page lies in the database that was saved while a line still had a caption.
    const { id } = await make('pages', { title: 'Old lines', layout: [{ blockType: 'divider', caption: 'For a private viewing', credit: '[name]' }, { blockType: 'divider' }] })
    const old = (await payload.findByID({ collection: 'pages', id, depth: 0 })).layout; expect(JSON.stringify(old)).toContain('private viewing')
    const save = (layout: unknown) => payload.update({ collection: 'pages', id, data: { layout, _status: 'published' } as never, overrideAccess: false, user: owner })
    await save(old); expect(await page('old-lines')).not.toContain('private viewing')
    // A box that somebody can see is read as before.
    await expect(save([{ blockType: 'richText', caption: 'For a private viewing', body: rich('Words.') }])).rejects.toThrow(/private viewing.*section 1 \(/)
    await expect(save([{ blockType: 'richText', body: rich('About [name].') }])).rejects.toThrow(/\[name\]/)
  })
  it('do not hide a word that was banned later in the tags of an article, and name none that nobody can see', async () => {
    const { bannedInPublished } = await import('@/lib/publishedTexts')
    await article('Tagged', { tags: ['Zirkonium'] }); await make('pages', { title: 'Old caption', layout: [{ blockType: 'divider', caption: 'Zirkonium' }] })
    expect((await bannedInPublished(payload, ['zirkonium'])).map((f) => f.title)).toEqual(['Tagged'])
  })
  it('a space and a line between two sections have one switch, and it hides them', async () => {
    const { blocks } = await import('@/blocks')
    expect(blocks.find((b) => b.slug === 'divider')!.fields).toMatchObject([{ label: 'Layout', fields: [{ name: 'hidden' }] }])
    expect(boxes(blocks.find((b) => b.slug === 'spacer')!.fields)).toEqual(['size', 'hidden'])
    await make('pages', { title: 'Lines', layout: [{ blockType: 'divider' }, { blockType: 'spacer', size: 'l' }, { blockType: 'divider', hidden: true }] })
    const html = await page('lines'); expect([html.split('<hr').length - 1, html.includes('space-l')]).toEqual([1, true])
  })
})

describe('the logo and the short name', () => {
  it('a logo from the library takes the place of the built-in one wherever the house shows it', async () => {
    const before = await whole(), marks = (html: string) => [...html.matchAll(/<img[^>]*>/g)].map((m) => m[0]).filter((i) => /logo/.test(i))
    expect(marks(before)).toHaveLength(3); expect(dataOf(before, 'Organization').logo).toMatch(/\/logo\.png$/)
    const wide = await picture('house-logo', 900, 200)
    await set('site-settings', { logo: wide.id })
    const html = await whole(), now = marks(html)
    expect(now).toHaveLength(3); for (const img of now) { expect(img).toContain('house-logo'); expect(img).toMatch(/width="900" height="200"/) }
    // Beside the name of the house it is silent. At the foot it stands for the name.
    expect(now.map((i) => /alt="([^"]*)"/.exec(i)?.[1])).toEqual(['', 'Kirthi Diamond Jewellery', ''])
    expect(html).not.toContain('/logo.png')
    expect(dataOf(html, 'Organization').logo).toMatch(/^https?:\/\/.*\/api\/media\/file\/house-logo[^/]*$/)
    await payload.update({ collection: 'media', id: wide.id, data: { withheld: true } as never })
    expect(await whole()).toContain('logo.png')
    await set('site-settings', { logo: null })
  })
  it('a logo that is too small for search engines, or too flat to be read, is refused with a sentence that says so', async () => {
    for (const [name, w, h] of [['tiny', 64, 64], ['flat', 2000, 90], ['thin', 90, 2000]] as const) {
      const { id } = await picture(`logo-${name}`, w, h)
      await expect(set('site-settings', { logo: id }), name).rejects.toMatchObject({ data: { errors: [{ path: 'logo', message: expect.stringMatching(/at least 112 pixels/) }] } })
    }
    const { id } = await picture('logo-enough', 112, 112); await set('site-settings', { logo: id }); await set('site-settings', { logo: null })
  })
  it('the short name stands beneath the icon on a phone, and in a title that is too long for the full one', async () => {
    expect(await manifest()).toMatchObject({ name: 'Kirthi Diamond Jewellery', short_name: 'Kirthi' })
    await set('site-settings', { shortName: 'KDJ' })
    expect(await manifest()).toMatchObject({ name: 'Kirthi Diamond Jewellery', short_name: 'KDJ' })
    await make('pages', { title: 'How a solitaire is set, from the first drawing', slug: 'long-title' })
    expect((await aboutPage({ params: Promise.resolve({ slug: ['long-title'] }) })).title).toEqual({ absolute: 'How a solitaire is set, from the first drawing. KDJ' })
    await set('site-settings', { shortName: null }); expect((await manifest()).short_name).toBe('Kirthi Diamond Jewellery')
    await set('site-settings', { shortName: 'Kirthi' })
  })
})

describe('an address without a page', () => {
  it('says what the house has written for it, and its own words until then', async () => {
    const says = async () => [await draw(NotHere()), await draw(TakenDown())].map((html) => [each(html, 'h1')[0], each(html, 'p', 'class="lede"')[0]])
    const own = [['This page is not here.', 'The address may have changed, or the page may have been removed.'], ['This page has been taken down.', 'It was removed on purpose and has not moved to another address.']]
    expect(await says()).toEqual(own)
    await set('navigation', { notHere: { title: 'Nothing stands here.', text: 'Ask us.' }, takenDown: { title: 'We took this away.', text: 'For good.' } })
    expect(await says()).toEqual([['Nothing stands here.', 'Ask us.'], ['We took this away.', 'For good.']])
    await set('navigation', { notHere: { title: '', text: null }, takenDown: { title: null, text: ' ' } })
    expect(await says()).toEqual(own)
  })
})

describe('a notice', () => {
  const day = (away: number) => new Date(Date.now() + away * 86_400_000).toISOString()
  it('stands above the header of every page on its days, and in the file for assistants', async () => {
    const before = await whole(); expect(before).not.toContain('class="notice"'); expect(await (await llms()).text()).not.toContain('At the moment')
    await set('announcements', { items: [{ text: 'Long over.', until: day(-2) }, { text: 'Both boutiques are closed today.', from: day(-1), until: day(1) }, { text: 'A second one.' }] })
    const html = await whole(), at = (s: string) => html.indexOf(s)
    expect(each(html, 'aside', 'class="notice"')).toEqual(['Both boutiques are closed today.'])
    expect(at('class="notice"')).toBeLessThan(at('<header')); expect(at('class="skip"')).toBeLessThan(at('class="notice"'))
    expect(html).not.toMatch(/Long over|A second one/)
    expect(await (await llms()).text()).toMatch(/## At the moment\n- Both boutiques are closed today\.\n/)
    await set('announcements', { items: [] }); expect(await whole()).toBe(before)
  })
  it('is one link when it leads somewhere, and plain words while that page is not there', async () => {
    const line = async () => /<aside class="notice"[^>]*>(.*?)<\/aside>/.exec(await whole())?.[1]
    await make('pages', { title: 'Vishu', slug: 'vishu' })
    await set('announcements', { items: [{ text: 'Closed for Vishu.', link: '/vishu' }] }); expect(await line()).toMatch(/^<a [^>]*href="\/vishu"[^>]*>Closed for Vishu\.<\/a>$/)
    await set('announcements', { items: [{ text: 'Closed for Vishu.', link: '/not-there' }] }); expect(await line()).toBe('<p>Closed for Vishu.</p>')
    await set('announcements', { items: [] })
  })
  it('has at most 90 characters, which are two lines on a phone', async () => {
    await expect(set('announcements', { items: [{ text: 'x'.repeat(91) }] })).rejects.toThrow()
  })
  it('cannot end before it begins, and may begin and end on one day', async () => {
    const save = (from: number | null, until: number | null) => set('announcements', { items: [{ text: 'Closed.', from: from === null ? null : day(from), until: until === null ? null : day(until) }] })
    await expect(save(3, 2)).rejects.toMatchObject({ data: { errors: [{ path: 'items.0.until', message: 'The last day is before the first. Choose the same day or a later one.' }] } })
    for (const [from, until] of [[2, 2], [2, 3], [null, 2], [2, null], [null, null]]) await save(from, until)
    await expect(set('announcements', { items: [{ text: 'Closed.', until: 'some day' }] })).rejects.toThrow()
    await set('announcements', { items: [] })
  })
})

describe('the menu', () => {
  const entries = (html: string) => /<ol class="menu-list[^>]*>(.*?)<\/ol>/.exec(html)![1]
  it('has the links of an entry beneath it, in their order, without those whose page is not there', async () => {
    const before = await whole(); expect(before).not.toMatch(/class="under"|menu-pic|pictured|deep/)
    await make('pages', { title: 'Rings', slug: 'rings' }); await make('pages', { title: 'Care', slug: 'care' })
    await set('navigation', { menu: [{ label: 'The Boutique', link: '/shop', description: 'Pieces', children: [{ label: 'Care', link: '/care' }, { label: 'Gone', link: '/not-there' }, { label: 'Rings', link: '/rings' }] }, { label: 'The Journal', link: '/journal' }] })
    const list = entries(await whole())
    expect([...list.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/shop', '/care', '/rings', '/journal'])
    expect(list).toMatch(/<\/a>\s*<ul class="under"><li><a [^>]*>Care<\/a><\/li>\s*<li><a [^>]*>Rings<\/a><\/li>\s*<\/ul><\/li>/)
  })
  it('has the picture of an entry beside the list, and loads it only when it is seen', async () => {
    const photo = await picture('menu-ring', 400, 500)
    await set('navigation', { menu: [{ label: 'The Boutique', link: '/shop', featuredMedia: photo.id }, { label: 'The Journal', link: '/journal' }] })
    const html = await whole(), img = /<span class="menu-pic"[^>]*>.*?(<img[^>]*>)/.exec(entries(html))?.[1]
    expect(img).toContain('menu-ring'); expect(img).toContain('loading="lazy"'); expect(html.match(/menu-pic/g)).toHaveLength(1)
    await set('navigation', { menu: [{ label: 'The Boutique', link: '/shop' }] })
  })
  it('a picture that stands only there is known to be seen', async () => {
    const { shownAt } = await import('@/lib/shownAt'), { createLocalReq } = await import('payload'), photo = (await payload.find({ collection: 'media', where: { filename: { contains: 'menu-ring' } } })).docs[0]
    await set('navigation', { menu: [{ label: 'The Boutique', link: '/shop', featuredMedia: photo.id }] })
    expect((await shownAt(payload, await createLocalReq({}, payload)))('media', photo.id)).toEqual(['/'])
  })
})

describe('while a page is on its way', () => {
  it('the house says it in its own words, and in those the site began with until then', async () => {
    const says = async () => /\{\{(.*?)\}\}/.exec(await whole())?.[1], own = 'One moment.|This is taking longer than it should.|Open the page'
    expect(await says()).toBe(own)
    await set('navigation', { onTheWay: { soon: 'It is coming.', late: 'Still coming.', open: 'Go there' } }); expect(await says()).toBe('It is coming.|Still coming.|Go there')
    await set('navigation', { onTheWay: { soon: ' ', late: null, open: '' } }); expect(await says()).toBe(own)
  })
})
