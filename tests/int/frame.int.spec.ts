import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import { dataOf, draw, each, words } from '../draw'

/** What surrounds the pages, and the boxes that had no effect: what a visitor, a search engine and an assistant get when somebody fills them in. */
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { default: ArticlePage } = await import('@/app/(frontend)/journal/[slug]/page')
const { default: AnyPage } = await import('@/app/(frontend)/[...slug]/page')

let payload: Payload, author: number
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
/** Everything of one kind that a page tells search engines. */
const allOf = (html: string, type: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])).filter((d) => d['@type'] === type)

beforeAll(async () => { payload = await getPayload({ config: await config }); author = (await make('authors', { name: 'A writer', credentials: 'Test' })).id }, 120_000)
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
  it('a space and a line between two sections have one switch, and it hides them', async () => {
    const { blocks } = await import('@/blocks')
    expect(blocks.find((b) => b.slug === 'divider')!.fields).toMatchObject([{ label: 'Layout', fields: [{ name: 'hidden' }] }])
    expect(boxes(blocks.find((b) => b.slug === 'spacer')!.fields)).toEqual(['size', 'hidden'])
    await make('pages', { title: 'Lines', layout: [{ blockType: 'divider' }, { blockType: 'spacer', size: 'l' }, { blockType: 'divider', hidden: true }] })
    const html = await page('lines'); expect([html.split('<hr').length - 1, html.includes('space-l')]).toEqual([1, true])
  })
})
