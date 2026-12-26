import { getPayload, type Payload } from 'payload'
import { text as read } from 'node:stream/consumers'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import config from '@/payload.config'

/** Fills the house with published, hidden and unpublished things, asks the real sitemap, robots.txt, llms.txt and pages, and compares what a visitor, Google and an assistant get with what they should get. */
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
let payload: Payload
const lines: string[] = [], say = (what: string, r: unknown) => { lines.push(`${what}: ${typeof r === 'string' ? r : JSON.stringify(r)}`) }
const draw = async (node: unknown) => (await read((await prerenderToNodeStream(node as never)).prelude as never)).replace(/<!--.*?-->/g, '')
const words = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\s+/g, ' ').replace(/&#x27;|&rsquo;/g, '’').trim()
const make = (collection: string, data: object) => payload.create({ collection: collection as 'pieces', data: data as never, draft: (data as { _status?: string })._status === 'draft' })
const RATE = { rate22: 12000, rate18: 10000, rate24: 13000 }
const running = (text: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: null, textFormat: 0, children: [{ type: 'text', text, detail: 0, format: 0, mode: 'normal', style: '', version: 1 }] }] } })

beforeAll(async () => {
  process.env.VERCEL_ENV = 'production'
  payload = await getPayload({ config: await config })
  const shop = { streetAddress: 'A road', locality: 'Kochi', phone: '+91 90000 00000', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] }
  await make('boutiques', { name: 'Kochi boutique', slug: 'kochi', ...shop, _status: 'published' })
  await make('boutiques', { name: 'Thrissur boutique, not decided yet', slug: 'thrissur', ...shop, locality: 'Thrissur', _status: 'draft' })
  await make('pages', { title: 'Shown page', slug: 'shown-page', layout: [{ blockType: 'divider' }, { blockType: 'richText', hidden: true, body: running('Kept back.') }, { blockType: 'richText', body: running('The first words of the page.') }], _status: 'published' })
  await make('pages', { title: 'Hidden page', slug: 'hidden-page', seo: { noindex: true }, _status: 'published' })
  await make('pages', { title: 'Unfinished page', slug: 'unfinished-page', introduction: 'Words nobody has read yet.', _status: 'draft' })
  await make('collections', { name: 'Monsoon', slug: 'monsoon', season: '2026', _status: 'published' })
  await make('collections', { name: 'Harvest, not decided yet', slug: 'harvest', _status: 'draft' })
  await make('faqs', { question: 'Is this answer agreed?', answer: 'Nobody has agreed to it yet.', _status: 'draft' })
  await make('bridal-stories', { title: 'Devika and Arjun', slug: 'devika-and-arjun', location: 'Kochi', _status: 'draft' })
  await payload.updateGlobal({ slug: 'gold-rate', data: { rateDate: new Date().toISOString(), ...RATE } as never, context: { internal: true } })
  await payload.updateGlobal({ slug: 'facts', data: { gstPercent: 5 } as never })
  const gold = { goldWeight: 10, labour: 20000 }
  for (const p of [
    { name: 'Coin of 24kt', slug: 'coin-24', goldPurity: '24kt', ...gold }, { name: 'Ring of 22kt', slug: 'ring-22', goldPurity: '22kt', ...gold },
    { name: 'Ring that is sold', slug: 'ring-sold', goldPurity: '22kt', availability: 'sold', ...gold }, { name: 'Ring to ask for', slug: 'ring-ask', goldPurity: '22kt', sellingMode: 'enquire', ...gold },
    { name: 'Ring at a fixed price', slug: 'ring-fixed', goldPurity: '22kt', price: 99000, ...gold }, { name: 'Ring made to order', slug: 'ring-made', goldPurity: '22kt', availability: 'made-to-order', ...gold }, { name: 'Dear ring', slug: 'ring-dear', goldPurity: '22kt', goldWeight: 10, labour: 130000 },
  ]) await make('pieces', { ...p, _status: 'published' })
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

it('what search engines and assistants are told', async () => {
  const map = await (await import('@/app/sitemap')).default()
  say('sitemap.xml', map.map((m) => new URL(m.url).pathname).filter((p) => !/^\/(shop|journal|contact)?(\/ring.*|\/coin.*)?$/.test(p)).join(' '))
  const robots = await (await import('@/app/robots')).default(); const first = [robots.rules].flat()[0]
  say('robots.txt of the live site (VERCEL_ENV=production), for everybody', { allow: first.allow, disallow: first.disallow })
  const { pageMeta } = await import('@/lib/meta')
  const open = await pageMeta('/shown-page', { title: 'Shown page' }), hidden = await pageMeta('/hidden-page', { title: 'Hidden page' }, { noindex: true })
  const short = (m: typeof open) => { const r = m.robots as { index: boolean; googleBot?: { index: boolean } }; return `robots index=${r.index}, googlebot index=${r.googleBot?.index ?? 'as robots'}, canonical ${new URL(String(m.alternates!.canonical)).pathname}` }
  say('/shown-page', short(open)); say('/hidden-page, which staff keep out of search', short(hidden))
  const llms = await (await (await import('@/app/(frontend)/llms.txt/route')).GET()).text()
  say('llms.txt speaks of', ['Thrissur boutique, not decided yet', 'Unfinished page', 'Harvest, not decided yet', 'Words nobody has read yet.', 'Is this answer agreed?'].filter((w) => llms.includes(w)).join(' | ') || 'nothing unpublished')
  say('llms.txt leaves out, of the sitemap', map.filter((m) => !llms.includes(`(${m.url})`)).map((m) => m.url).join(' ') || 'nothing')
  say('and says of a collection', llms.split('\n').find((l) => l.includes('/monsoon)'))?.replace(/\(http[^)]*\)/, '') ?? 'nothing')
  say('and of a page without an introduction', llms.split('\n').find((l) => l.includes('/shown-page)'))?.replace(/\(http[^)]*\)/, '') ?? 'nothing')
  say('which a search result reads as', (await (await import('@/app/(frontend)/[...slug]/page')).generateMetadata({ params: Promise.resolve({ slug: ['shown-page'] }) })).description)
  say('and a page of photographs alone, while the house has no description', open.description)
  const { siteInfo, boutiques } = await import('@/lib/cms')
  say('boutiques on Contact and in the footer', (await boutiques()).map((b) => b.name).join(' | ')); say('boutiques in the data of the house', (await siteInfo()).boutiquePaths)
  expect(lines.splice(0)).toEqual([
    'sitemap.xml: /shown-page /kochi /shop/collections/monsoon',
    'robots.txt of the live site (VERCEL_ENV=production), for everybody: {"allow":["/","/api/media/file/"],"disallow":["/admin","/api/"]}',
    '/shown-page: robots index=true, googlebot index=true, canonical /shown-page',
    '/hidden-page, which staff keep out of search: robots index=false, googlebot index=as robots, canonical /hidden-page',
    'llms.txt speaks of: nothing unpublished',
    'llms.txt leaves out, of the sitemap: nothing',
    'and says of a collection: - [Monsoon]: Monsoon, a collection by Kirthi Diamond Jewellery, 2026.',
    'and of a page without an introduction: - [Shown page]: The first words of the page.',
    'which a search result reads as: The first words of the page.',
    'and a page of photographs alone, while the house has no description: Shown page. Kirthi Diamond Jewellery.',
    'boutiques on Contact and in the footer: Kochi boutique',
    'boutiques in the data of the house: ["/kochi"]',
  ])
})
it('a preview is closed to every search engine', async () => {
  vi.resetModules(); vi.stubEnv('VERCEL_ENV', 'preview')
  const { rules, sitemap } = await (await import('@/app/robots')).default()
  vi.unstubAllEnvs(); vi.resetModules()
  expect([rules, sitemap]).toEqual([[{ userAgent: '*', disallow: '/' }], undefined])
})
it('one line tells every company that the texts are not for training, and only once the owner has said so', async () => {
  const { default: robots } = await import('@/app/robots'), said = async () => [(await robots()).rules].flat().filter((r) => r.userAgent === '__usage_ai-training')
  expect(await said()).toEqual([])
  await payload.updateGlobal({ slug: 'site-settings', data: { aiTraining: false } as never })
  const off = await said()
  await payload.updateGlobal({ slug: 'site-settings', data: { aiTraining: true } as never })
  expect([off, await said()]).toEqual([[{ userAgent: '__usage_ai-training', disallow: '/' }], []])
})
it('a picture has one caption: the words written for its place, or else its own', async () => {
  const { Blocks } = await import('@/components/Blocks'), media = { url: '/api/media/file/ring.jpg', alt: 'A ring', caption: 'A ring, seen from above', credit: 'Its photographer', width: 800, height: 1000 }
  const beneath = async (own: object) => words(await draw(await Blocks({ blocks: [{ id: 'p', blockType: 'image', media, ...own }] })))
  expect([await beneath({}), await beneath({ caption: 'On the hand' }), await beneath({ caption: 'On the hand', credit: 'Another' })]).toEqual(['A ring, seen from above Its photographer', 'On the hand Its photographer', 'On the hand Another'])
})
it('what a visitor reads', async () => {
  const { Blocks } = await import('@/components/Blocks')
  say('the list of bridal stories', words(await draw(await Blocks({ blocks: [{ id: 'a', blockType: 'bridalSelection', heading: 'Our brides' }] }))) || 'nothing')
  const quote = (consentConfirmed: boolean) => [{ id: 'q', blockType: 'testimonial', testimonial: { id: 1, kind: 'testimonial', source: 'Anita', text: 'Lovely work.', consentConfirmed } }]
  say('words of a customer who agreed', words(await draw(await Blocks({ blocks: quote(true) }))) || 'nothing'); say('words of a customer who no longer agrees', words(await draw(await Blocks({ blocks: quote(false) }))) || 'nothing')
  const { default: Piece } = await import('@/app/(frontend)/shop/[slug]/page')
  for (const slug of ['coin-24', 'ring-22', 'ring-sold', 'ring-ask', 'ring-fixed', 'ring-made', 'ring-dear']) {
    const html = await draw(await Piece({ params: Promise.resolve({ slug }) }))
    const price = html.match(/class="price"[^>]*>([^<]*)/)?.[1].trim() ?? 'no price', gst = html.match(/GST at [\d.]+%/)?.[0] ?? 'no line for GST', data = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])).find((d) => d['@type'] === 'Product')
    say(`/shop/${slug}`, `${price}, ${gst}${/your PAN/.test(html) ? ', note about PAN' : ''}; for Google: ${data?.offers ? `offer ${data.offers.price} ${String(data.offers.availability).split('/').pop()}` : 'no offer'}`)
  }
  // As long as nothing can be bought online, a price is for the boutique, and search engines are told so.
  expect(lines).toEqual([
    'the list of bridal stories: nothing',
    'words of a customer who agreed: Lovely work. Anita',
    'words of a customer who no longer agrees: nothing',
    '/shop/coin-24: ₹1,58,550, GST at 5%; for Google: offer 158550 InStoreOnly',
    '/shop/ring-22: ₹1,47,000, GST at 5%; for Google: offer 147000 InStoreOnly',
    '/shop/ring-sold: no price, no line for GST; for Google: no offer',
    '/shop/ring-ask: ₹1,47,000, GST at 5%; for Google: offer 147000 InStoreOnly',
    '/shop/ring-fixed: ₹99,000, no line for GST; for Google: offer 99000 InStoreOnly',
    '/shop/ring-made: ₹1,47,000, GST at 5%; for Google: offer 147000 InStoreOnly',
    '/shop/ring-dear: ₹2,62,500, GST at 5%, note about PAN; for Google: offer 262500 InStoreOnly',
  ])
})
