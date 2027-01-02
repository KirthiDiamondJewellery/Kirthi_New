import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { addressesNow } from '@/lib/addresses'
import config from '@/payload.config'
import { dataOf, draw, each, words } from '../draw'
import { orderFor } from '../shop'

/** The kinds in the Boutique, from the day on which there are enough pieces until the day on which there are too few again. The tests follow each other, as the days do. */
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { BoutiqueList } = await import('@/components/Lists')
const { default: PiecePage } = await import('@/app/(frontend)/shop/[slug]/page')
const { default: KindPage, generateMetadata: aboutKind } = await import('@/app/(frontend)/shop/kinds/[kind]/page')
const { default: KindPages } = await import('@/app/(frontend)/shop/kinds/[kind]/page/[n]/page')
const { default: ReadyPage, generateMetadata: aboutReady } = await import('@/app/(frontend)/shop/ready/page')
const { GET: llms } = await import('@/app/(frontend)/llms.txt/route')
const { default: sitemap } = await import('@/app/sitemap')

let payload: Payload, n = 0
const made: Record<string, number> = {}
const add = async (category: string | null, count: number, x: object = {}) => { for (let i = 0; i < count; i++) { const slug = `p${++n}`; made[slug] = (await payload.create({ collection: 'pieces', data: { name: `Piece ${n}`, slug, category, _status: 'published', ...x } as never })).id as number } }
const change = (slug: string, data: object) => payload.update({ collection: 'pieces', id: made[slug], data: data as never })
const boutique = async (page = 1) => draw(await BoutiqueList({ page }))
const kind = async (slug: string) => draw(await KindPage({ params: Promise.resolve({ kind: slug }) }))
const about = (slug: string) => aboutKind({ params: Promise.resolve({ kind: slug }) })
/** Where a page sends whoever opens it, and how. */
const leads = async (page: Promise<unknown>) => page.then(() => 'nowhere', (e: { digest?: string }) => e.digest)
const entries = (html: string) => [...html.slice(html.indexOf('id="kinds"'), html.indexOf('</dialog>')).matchAll(/<a ([^>]*)>(.*?)<\/a>/g)].map((m) => `${words(m[2])} ${/href="([^"]*)"/.exec(m[1])![1]}${m[1].includes('aria-current="page"') ? ' here' : ''}`)
const listed = (html: string) => [...html.matchAll(/<a class="tile"[^>]*href="\/shop\/([^"]+)"/g)].map((m) => m[1])
const mapped = async () => (await sitemap()).map((e) => new URL(e.url).pathname).filter((p) => /kinds|ready/.test(p))
const live = async () => [...await addressesNow(payload)].filter((p) => /kinds|ready/.test(p))

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('with few pieces', () => {
  it('there are no kinds: no button, no page, and every address of one leads to the Boutique for the time being', async () => {
    await add('Ring', 6); await add('earrings', 5)
    const html = await boutique()
    expect(html).not.toMatch(/kinds|\/ready|Choose/)
    expect(html).toContain('<h2 class="sec">Pieces <span class="count">11</span></h2><div class="tiles">')
    for (const page of [() => KindPage({ params: Promise.resolve({ kind: 'rings' }) }), ReadyPage]) expect(await leads(page())).toBe('NEXT_REDIRECT;replace;/shop;307;')
    expect([await live(), await mapped(), (await (await llms()).text()).includes('kinds')]).toEqual([[], [], false])
    expect(await draw(await PiecePage({ params: Promise.resolve({ slug: 'p1' }) }))).not.toMatch(/kinds|All \d/)
  })
})

describe('with the twelfth piece', () => {
  it('a button opens the sheet with every kind, how many pieces it has, and which list is open', async () => {
    await add('Earrings ', 1)
    const html = await boutique()
    expect(html).toMatch(/<h2 class="sec">Pieces <span class="count">12<\/span><\/h2> <a class="btn" href="#kinds" data-open="kinds" role="button" aria-haspopup="dialog">Choose a kind<\/a>/)
    expect(entries(html)).toEqual(['All pieces 12 /shop here', 'Rings 6 /shop/kinds/rings', 'Earrings 6 /shop/kinds/earrings'])
  })
  it('each kind has a page with the same list, and with everything that the page of a list has', async () => {
    const html = await kind('rings')
    expect([each(html, 'h1'), listed(html), entries(html).filter((e) => e.endsWith(' here'))]).toEqual([['Rings'], ['p6', 'p5', 'p4', 'p3', 'p2', 'p1'], ['Rings 6 /shop/kinds/rings here']])
    expect(html).toMatch(/<nav aria-label="Breadcrumb"><a class="back mono" href="\/shop"><span aria-hidden="true">←<\/span> All pieces<\/a><\/nav>/)
    expect(words(html)).toContain('6 pieces. Ask us about any piece.')
    expect(dataOf(html, 'BreadcrumbList').itemListElement.map((e: { name: string }) => e.name)).toEqual(['Home', 'The Boutique', 'Rings'])
    expect(dataOf(html, 'CollectionPage').mainEntity.itemListElement).toHaveLength(6)
    const meta = await about('rings')
    expect(meta).toMatchObject({ title: { absolute: expect.stringMatching(/^Rings, with their prices\. /) }, alternates: { canonical: expect.stringMatching(/\/shop\/kinds\/rings$/) } })
    expect(meta.robots).toMatchObject({ index: true })
  })
  it('search engines and assistants hear of it, and a piece leads to it', async () => {
    expect([await live(), await mapped()]).toEqual([['/shop/kinds/rings', '/shop/kinds/earrings'], ['/shop/kinds/rings', '/shop/kinds/earrings']])
    expect(await (await llms()).text()).toMatch(/## Kinds of pieces\n- \[Rings\]\(\S+\/shop\/kinds\/rings\): 6 pieces\n/)
    const html = await draw(await PiecePage({ params: Promise.resolve({ slug: 'p1' }) }))
    expect(html).toMatch(/The Boutique<\/a> <a class="back mono" href="\/shop\/kinds\/rings">Rings<\/a><\/nav>/)
    expect(html).toContain('<p class="more"><a href="/shop/kinds/rings">All 6 rings</a></p>')
    expect(dataOf(html, 'BreadcrumbList').itemListElement.map((e: { name: string }) => e.name)).toEqual(['Home', 'The Boutique', 'Rings', 'Piece 1'])
  })
  it('one with two pieces opens, and is listed nowhere. Of one that nobody has there is no page', async () => {
    await add('Nose pin', 2)
    expect(await live()).toContain('/shop/kinds/nose-pins')
    expect([(await mapped()).includes('/shop/kinds/nose-pins'), (await (await llms()).text()).includes('nose-pins')]).toEqual([false, false])
    expect((await about('nose-pins')).robots).toMatchObject({ index: false })
    expect(entries(await kind('nose-pins'))).toContain('Nose pins 2 /shop/kinds/nose-pins here')
    expect(await draw(await PiecePage({ params: Promise.resolve({ slug: 'p13' }) }))).not.toContain('/shop/kinds/')
    expect(await leads(KindPage({ params: Promise.resolve({ kind: 'bangles' }) }))).toBe('NEXT_REDIRECT;replace;/shop;307;')
  })
  it('those that are ready have a list as soon as others are made to order', async () => {
    await add('Ring', 3, { availability: 'made-to-order' })
    expect(entries(await boutique()).at(-1)).toBe('Ready to take home 14 /shop/ready')
    const html = await draw(await ReadyPage())
    expect([each(html, 'h1'), listed(html).length, entries(html).at(-1)]).toEqual([['Ready to take home'], 14, 'Ready to take home 14 /shop/ready here'])
    expect([await aboutReady(), await mapped()]).toEqual([expect.objectContaining({ title: { absolute: expect.stringMatching(/^Pieces ready to take home, with their prices/) } }), ['/shop/kinds/rings', '/shop/kinds/earrings', '/shop/ready']])
  })
  it('a long list goes on over numbered pages, and a number that is too high is no page', async () => {
    await add('Ring', 16)
    expect(await live()).toContain('/shop/kinds/rings/page/2')
    const second = (x: string) => KindPages({ params: Promise.resolve({ kind: 'rings', n: x }) }), html = await draw(await second('2'))
    expect([listed(html), /href="\/shop\/kinds\/rings"[^>]*>[^<]*Previous/.test(html) || html.includes('rel="prev"')]).toEqual([['p1'], true])
    for (const no of ['1', '3', '02', 'x']) expect([no, await leads(second(no))]).toEqual([no, 'NEXT_HTTP_ERROR_FALLBACK;404'])
  })
  it('the house can write the name, two sentences and what search engines show, and hide the whole Boutique from them', async () => {
    const page = await payload.create({ collection: 'pages', data: { title: 'The Boutique', slug: 'shop', _status: 'published', kinds: [{ kind: 'rings', name: 'Rings for every day', text: 'The first sentence. The second.', seoTitle: 'Rings from Kochi', seoDescription: 'What is found.' }] } as never })
    const html = await kind('rings')
    expect([each(html, 'h1'), words(html).includes('The first sentence. The second.'), entries(html)[1]]).toEqual([['Rings for every day'], true, 'Rings for every day 25 /shop/kinds/rings here'])
    expect(await about('rings')).toMatchObject({ title: { absolute: expect.stringMatching(/^Rings from Kochi/) }, description: 'What is found.' })
    await expect(payload.update({ collection: 'pages', id: page.id, data: { kinds: [{ kind: 'Ring' }, { kind: 'rings ' }] } })).rejects.toThrow()
    await payload.update({ collection: 'pages', id: page.id, data: { seo: { noindex: true } } as never })
    expect([(await about('rings')).robots, await mapped(), (await (await llms()).text()).includes('/shop/kinds/')]).toEqual([expect.objectContaining({ index: false }), [], false])
  })
  it('a kind in other letters, or with signs in it, has its page as well', async () => {
    await add('മോതിരം', 3); await add('Ring & pendant', 1); await add('Half/half', 1)
    const of = (await live()).filter((p) => !/rings|earrings|nose-pins|ready/.test(p))
    expect(of).toEqual([expect.stringMatching(/^\/shop\/kinds\/half-half$/), expect.stringMatching(/^\/shop\/kinds\/ring-pendant$/), expect.stringMatching(/^\/shop\/kinds\/kind-[a-z0-9]+$/)])
    const html = await kind(of[2].split('/').pop()!)
    expect([each(html, 'h1'), /<h1 lang="ml">/.test(html)]).toEqual([['മോതിരം'], true])
    expect(await draw(await PiecePage({ params: Promise.resolve({ slug: 'p34' }) }))).toMatch(/<p class="more"><a href="\/shop\/kinds\/kind-[a-z0-9]+">മോതിരം: all 3<\/a>/)
  })
})

describe('when pieces go', () => {
  it('a sold one counts no more towards the twelve, and with too few everything is as before', async () => {
    for (let i = 7; i <= n; i++) await change(`p${i}`, { _status: 'draft' })
    await change('p7', { _status: 'published' }); await change('p8', { _status: 'published' }); await change('p9', { _status: 'published' })
    for (const p of ['p13', 'p14', 'p15']) await change(p, { _status: 'published' })
    expect(await live()).toContain('/shop/kinds/rings')
    await payload.create({ collection: 'orders', data: orderFor(made.p13, { state: 'sold', mode: 'live' }) as never })
    expect([await live(), await mapped()]).toEqual([[], []])
    expect(await boutique()).not.toMatch(/id="kinds"/)
  })
  it('the addresses of its lists belong to no piece', async () => {
    for (const slug of ['kinds', 'ready']) await expect(payload.create({ collection: 'pieces', data: { name: 'X', slug, _status: 'published' } as never })).rejects.toThrow()
  })
})
