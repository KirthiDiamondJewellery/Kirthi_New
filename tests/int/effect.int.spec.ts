import { createHash } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { blocks } from '@/blocks'
import { mailFoot } from '@/lib/mailFoot'
import config from '@/payload.config'
import { draw } from '../draw'
import { boxesOf, type Fill, rich, silent } from '../effect'

/**
 * Every box does something. A word that occurs nowhere else is written into each of them, the entry is published, and the word has to
 * turn up in something that a visitor or a program can read. Of a picture, a tick, a choice or a day the difference counts that it makes.
 * A new box that does nothing makes this fail, and so does a new list, setting or section that nobody has thought of here.
 */
vi.mock('next/cache', async (real) => ({ ...(await real<object>()), revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font' }) }))
vi.mock('next/navigation', async (real) => ({ ...(await real<object>()), usePathname: () => '/', useRouter: () => ({}) }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }))
// The line for a page that is on its way is empty until a page is late, so it says here at once what it would say then.
vi.mock('@/components/Coming', () => ({ Coming: (words: object) => Object.values(words).join(' ') }))
const [Home, Any, Article, Journal, Contact, Complaints, Layout, NotHere, TakenDown, share, feed, llms, manifest, robots, sitemap] = await Promise.all([
  import('@/app/(frontend)/page'), import('@/app/(frontend)/[...slug]/page'), import('@/app/(frontend)/journal/[slug]/page'), import('@/app/(frontend)/journal/page'), import('@/app/(frontend)/contact/page'), import('@/app/(frontend)/complaints/page'),
  import('@/app/(frontend)/layout'), import('@/app/(frontend)/not-found'), import('@/app/(frontend)/page-removed/page'), import('@/app/(frontend)/share.png/route'), import('@/app/(frontend)/journal/feed.xml/route'), import('@/app/(frontend)/llms.txt/route'), import('@/app/manifest'), import('@/app/robots'), import('@/app/sitemap')])

let payload: Payload, owner: never, author: number, picture: number
const ids: Record<string, number> = {}
const make = async (collection: string, data: object) => (await payload.create({ collection: collection as 'pages', data: { _status: 'published', ...data } as never })) as unknown as { id: number; slug: string }
const ground = async (name: string, r: number) => (await payload.create({ collection: 'media', data: { alt: `A plain ground, ${name}`, provenance: 'original', source: 'Drawn by the tests', takenOn: '2026-01-01' } as never, file: { data: await sharp({ create: { width: 640, height: 800, channels: 3, background: { r, g: 120, b: 60 } } }).jpeg().toBuffer(), mimetype: 'image/jpeg', name: `${name}.jpg`, size: 1 } })).id as number

/** What can be read of the site, one way after the other. A page that is not there says so, which is an answer as well. */
const there = async (what: () => unknown) => { try { return String(await what()) } catch (e) { const { digest } = e as { digest?: string }; if (!digest) throw e; return `none: ${digest}` } }
const said = async (r: unknown) => (await (r as Promise<Response>)).text(), at = (slug: string) => ({ params: Promise.resolve({ slug }) }), json = async (x: unknown) => JSON.stringify(await x)
const READ = {
  frame: async () => (await there(() => draw(Layout.default({ children: 'The page' })))) + (await there(() => json(Layout.generateMetadata()))),
  home: async () => (await there(() => draw(Home.default()))) + (await there(() => json(Home.generateMetadata()))),
  nowhere: async () => (await there(() => draw(NotHere.default()))) + (await there(() => draw(TakenDown.default()))),
  contact: () => there(() => draw(Contact.default({ searchParams: Promise.resolve({ sent: '1' }) }))), complaints: () => there(() => draw(Complaints.default())),
  journal: () => there(() => draw(Journal.default())), feed: () => there(() => said(feed.GET())), assistants: () => there(() => said(llms.GET())),
  programs: async () => (await there(() => json(manifest.default()))) + (await there(() => json(robots.default()))) + (await there(() => json(sitemap.default()))),
  card: () => there(async () => createHash('sha1').update(Buffer.from(await (await share.GET()).arrayBuffer())).digest('hex')),
  mail: () => there(() => mailFoot(payload)),
}
/** Without the moment of the last change, and the one a form was drawn at: they differ each time, whatever was filled in. */
const TODAY = new Date(), still = (s: string) => s.replace(new RegExp(`${TODAY.toISOString().slice(0, 10)}T[\\d:.]+Z?`, 'g'), 'now').replace(/name="t" value="[^"]*"/g, '').replaceAll(TODAY.toUTCString().slice(0, 16), 'today').replace(/today \d\d:\d\d:\d\d/g, 'today')
const page = (slug: string) => async () => (await there(() => draw(Any.default({ params: Promise.resolve({ slug: [slug] }) })))) + (await there(() => json(Any.generateMetadata({ params: Promise.resolve({ slug: [slug] }) }))))
const all = (...ways: (() => Promise<string>)[]) => async () => { let out = ''; for (const way of ways) out += await way(); return still(out) }
const fieldsOf = async (slug: string) => { const c = await config; return [...c.globals, ...c.collections].find((x) => x.slug === slug)!.fields }
const setting = (slug: string) => (data: object) => payload.updateGlobal({ slug: slug as 'facts', data: data as never, overrideAccess: false, user: owner })
/** A page with this section alone, and its boxes. */
const section = (slug: string, more: Partial<Fill> = {}): Fill => ({ fields: blocks.find((b) => b.slug === slug)!.fields, base: {}, read: page('effect'), save: (data) => payload.update({ collection: 'pages', id: ids.page, data: { layout: [{ blockType: 'richText', body: rich('Before.') }, { blockType: slug, ...data }, { blockType: 'richText', body: rich('After.') }], _status: 'published' } as never }), picture, ...more })
const entry = (list: string, id: number) => (data: object) => payload.update({ collection: list as 'pages', id, data: { ...data, _status: 'published' } as never })

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  owner = { ...(await payload.create({ collection: 'users', data: { email: 'owner@test.invalid', password: 'a long made-up one', name: 'Test Owner', role: 'owner' } as never })), collection: 'users' } as never
  picture = await ground('effect-one', 200); ids.other = await ground('effect-two', 20)
  author = (await make('authors', { name: 'A writer', credentials: 'Test' })).id
  ids.page = (await make('pages', { title: 'Effect', slug: 'effect' })).id; ids.place = (await make('pages', { title: 'Another', slug: 'another' })).id
  for (const [n, category] of [[1, 'x'], [2, 'y'], [3, 'z'], [4, 'z']] as const) ids[`article${n}`] = (await make('journal', { title: `Other ${n}`, summary: 's', directAnswer: 'a', author, category, tags: n === 1 ? ['near'] : [], publishedOn: `2026-01-0${n}` })).id
  ids.piece = (await make('pieces', { name: 'A plain ring', slug: 'a-plain-ring' })).id
  ids.faq = (await make('faqs', { question: 'Asked?', answer: 'Answered.' })).id; await make('faqs', { question: 'Asked as well?', answer: 'Answered.', sortOrder: 5 })
  ids.said = (await make('testimonials', { source: 'A paper', text: 'Good.', kind: 'press', link: 'https://press.invalid/a' })).id; ids.press = (await make('testimonials', { source: 'Another paper', text: 'Better.', kind: 'press', link: 'https://press.invalid/c' })).id
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('every box does something', () => {
  const nothing = async (fill: Fill) => expect(await silent(fill)).toEqual([])

  it('in Navigation', async () => nothing({
    fields: await fieldsOf('navigation'), picture, save: setting('navigation'), read: all(READ.frame, READ.nowhere, READ.contact),
    base: { menu: [{ label: 'One', link: '/another', children: [{ label: 'Beneath', link: '/another' }] }], footer: [{ label: 'Foot', link: '/another' }] },
    given: { 'menu.0.link': { value: '/effect' }, 'menu.0.children.0.link': { value: '/effect' }, 'footer.0.link': { value: '/effect' } },
    staff: Object.fromEntries(['endOfStory', 'endOfCommission', 'endOfBoutique'].flatMap((g) => ['title', 'button', 'text'].map((b) => [`${g}.${b}`, 'Tried in stories.int.spec.ts and place.int.spec.ts, where there is a story, a commission and a boutique.']))),
  }), 240_000)
  it('in Announcements', async () => nothing({
    fields: await fieldsOf('announcements'), save: setting('announcements'), read: all(READ.frame, READ.assistants), base: { items: [{ text: 'Closed today.' }] },
    given: { 'items.0.link': { value: '/another' }, 'items.0.from': { value: '2099-01-01T00:00:00.000Z' }, 'items.0.until': { value: '2020-01-01T00:00:00.000Z' } },
  }), 120_000)
  it('in Site settings', async () => nothing({
    fields: await fieldsOf('site-settings'), picture, save: setting('site-settings'), read: all(READ.frame, READ.contact, READ.complaints, page('a-title-that-is-too-long'), page('effect'), READ.assistants, READ.programs, READ.card, READ.mail),
    base: { name: 'Test House of Jewellery', shortName: 'Test House', email: 'house@test.invalid', complaints: { name: 'Test Officer', title: 'Officer', phone: '+91 98000 00003', email: 'help@test.invalid' }, social: [{ network: 'A net', url: 'https://net.invalid/a' }], aiCrawlers: true, aiTraining: true },
    given: { whatsapp: { value: '+91 98000 00009' }, 'complaints.phone': { value: '+91 98000 00008' }, 'complaints.landline': { value: '0495 2700001' }, 'social.0.url': { value: 'https://net.invalid/b' } },
    staff: { 'social.0.network': 'The name of a link in the admin. The note says that visitors do not see it.', secondStep: 'Asks the staff for a code. Tried in secondStep.int.spec.ts.', recordMonths: 'How long the record of changes is kept. Tried in record.int.spec.ts.' },
  }), 300_000)
  it('in Facts', async () => nothing({
    fields: await fieldsOf('facts'), save: setting('facts'), read: all(READ.frame, page('effect'), READ.assistants, READ.contact), base: { leadTimes: [{ item: 'Solitaires', duration: '2 weeks' }] },
    staff: Object.fromEntries([['gstPercent', 'the price of a piece'], ['idThreshold', 'the form of somebody who buys'], ['orderTerms', 'the page of a piece that can be bought'], ['madeToOrderTerms', 'the page of a piece that can be bought'], ['certification', 'the page of a piece with a certificate'], ['answerTime', 'the answer to a request']].map(([box, where]) => [box, `Changes ${where}, which the tests of the pieces and of buying look at.`])),
  }), 120_000)
  it('in an article', async () => { await section('journalSelection').save({ heading: 'Featured', mode: 'featured' }); await nothing({
    fields: await fieldsOf('journal'), picture, save: entry('journal', (ids.article ??= (await make('journal', { title: 'The article', summary: 's', directAnswer: 'a', author })).id)),
    read: async () => { const { slug } = await payload.findByID({ collection: 'journal', id: ids.article, depth: 0 }) as unknown as { slug: string }; return all(async () => (await there(() => draw(Article.default(at(slug))))) + (await there(() => json(Article.generateMetadata(at(slug))))), READ.journal, page('effect'), READ.feed, READ.assistants, READ.programs)() },
    base: { title: 'The article', slug: 'the-article', summary: 'In short.', directAnswer: 'An answer.', author, cover: null, category: 'Craft', publishedOn: '2026-02-02T00:00:00.000Z', films: [], takeaways: [], sources: [], layout: [] },
    given: {
      slug: { value: 'another-address' }, 'films.0.item': { value: picture }, 'films.0.caption': { with: { films: [{ item: picture }] } }, 'films.0.credit': { with: { films: [{ item: picture }] } }, author: { value: (ids.author ??= (await make('authors', { name: 'Another writer', credentials: 'Test' })).id) }, 'sources.0.title': { with: { sources: [{ title: 'A source' }] } }, 'sources.0.url': { value: 'https://source.invalid/a', with: { sources: [{ title: 'A source' }] } }, layout: { value: [{ blockType: 'richText', body: rich('Words of the article.') }] },
      tags: { value: ['near'] }, faqs: { value: [ids.faq] }, relatedPieces: { value: [ids.piece] }, relatedArticles: { value: [ids.article1] }, 'seo.canonical': { value: '/another' }, readingTime: { value: 42 }, category: { value: 'z' },
    },
  }) }, 300_000)
  it('in a question', async () => {
    await section('faqGroup').save({ faqs: [ids.faq] })
    await nothing({ fields: await fieldsOf('faqs'), save: entry('faqs', ids.faq), read: all(page('effect'), READ.assistants), base: { question: 'Asked?', answer: 'Answered.', sortOrder: 2 }, staff: { category: 'For finding it in the list. The note says that it is not shown.' } })
  }, 120_000)
  it('in the words of a client or a newspaper', async () => {
    await section('testimonial').save({ testimonial: ids.said })
    const press = { kind: 'press', source: 'A paper', text: 'Good.', link: 'https://press.invalid/a', logo: null, consentConfirmed: false }
    await nothing({ fields: await fieldsOf('testimonials'), picture, save: entry('testimonials', ids.said), read: page('effect'), base: press, given: { link: { value: 'https://press.invalid/b' }, consentConfirmed: { with: { kind: 'testimonial', link: null } } } })
  }, 120_000)
  it('in the sections for a space, a line, questions and the words of others', async () => {
    await nothing(section('spacer')); await nothing(section('divider'))
    await nothing(section('faqGroup', { base: { faqs: [ids.faq] }, given: { faqs: { value: [] } } })); await nothing(section('testimonial', { base: { testimonial: ids.said }, given: { testimonial: { value: ids.press } } }))
  }, 240_000)
})

describe('a list, a setting or a section that nobody has thought of here', () => {
  const sections = (names: string) => names.split(' ').map((n) => `the section ${n}`)
  /** Tried above. */
  const HERE = ['navigation', 'announcements', 'site-settings', 'facts', 'journal', 'faqs', 'testimonials', ...sections('spacer divider faqGroup testimonial')]
  /** For the staff, or filled in by the site itself. */
  const OURS = ['banned-vocabulary', 'verification', 'gold-rate', 'selling', 'users', 'enquiries', 'audit-log', 'problems', 'redirects', 'documents', 'leftovers', 'second-steps', 'orders', 'order-events', 'complaints']
  /** Not tried box by box yet. Whoever joins the parts of the package puts their halves in here, and then this is empty. */
  const ELSEWHERE = ['home', 'pages', 'pieces', 'collections', 'bridal-stories', 'case-studies', 'boutiques', 'policies', 'people', 'authors', 'timeline', 'techniques', 'media', ...sections('hero richText image imagePair gallery film imageText pullQuote scrollSequence processSteps beforeAfter certificate specTable comparisonTable pieceSelection journalSelection bridalSelection commissionSelection people timeline techniques boutiqueCard map callToAction enquiryForm facts embed')]
  it('is noticed', async () => {
    const c = await config, known = new Set([...HERE, ...OURS, ...ELSEWHERE]), names = [...c.globals.map((g) => g.slug), ...c.collections.map((x) => x.slug).filter((s) => !s.startsWith('payload-')), ...sections(blocks.map((b) => b.slug).join(' '))]
    expect(names.filter((n) => !known.has(n))).toEqual([]); expect([...known].filter((n) => !names.includes(n))).toEqual([])
  })
  it('and a box that does nothing is named', async () => {
    const quiet = { name: 'quiet', type: 'text' as const }, tick = { name: 'tick', type: 'checkbox' as const }, loud = { name: 'loud', type: 'text' as const }
    let kept: Record<string, unknown> = {}
    const fill = { fields: [quiet, loud, { type: 'row' as const, fields: [tick] }], base: {}, save: async (d: Record<string, unknown>) => { kept = d }, read: async () => String(kept.loud) }
    expect(await silent(fill)).toEqual(['quiet', 'tick']); expect(await silent({ ...fill, staff: { quiet: 'For us.', gone: 'Was once.' } })).toEqual(['gone stands on the list and is no box any more', 'tick'])
    expect(boxesOf([{ name: 'rows', type: 'array', fields: [quiet] }]).map((b) => b.at)).toEqual(['rows.0.quiet'])
  })
})
