import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { addressesNow } from '@/lib/addresses'
import { loadTexts, readTexts, sectionsOf, type Texts } from '@/lib/preparedTexts'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** Texts that were prepared outside the admin come into it as drafts. Nothing of them is on the site, and nobody's work is written over. */
let payload: Payload, token = '', folder = ''
const ask = async (method: string, at: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${at}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `JWT ${token}` } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }) })
  return { status: r.status, json: await r.json().catch(() => ({})) }
}
// Entries of many kinds are read here, down to the words in their sections.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any
type Entry = Record<string, Loose> & { id: number }
const newest = async (collection: string) => (await payload.find({ collection: collection as 'pages', draft: true, pagination: false, depth: 0, sort: 'id', trash: true })).docs as unknown as Entry[]
const one = async (collection: string, slug: string) => (await newest(collection)).find((d) => d.slug === slug || d.question === slug || d.name === slug || d.title === slug)!
const versions = async () => (await Promise.all((['pages', 'policies', 'journal', 'faqs', 'boutiques'] as const).map(async (collection) => (await payload.countVersions({ collection })).totalDocs))).reduce((a, b) => a + b)
/** The words of a running text, and the addresses its links lead to. */
const wordsOf = (n: Loose): string => (typeof n?.text === 'string' ? n.text : [...(n?.children ?? n?.root?.children ?? [])].map(wordsOf).join(n?.type === 'root' || n?.root ? '\n' : ''))
const photo = async (name: string, colour: string) => { const data = await sharp({ create: { width: 60, height: 40, channels: 3, background: colour } }).png().toBuffer(); return (await payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'Studio', takenOn: '2026-01-01' } as never, file: { data, mimetype: 'image/png', name, size: data.length } })).id }

const page = (address: string, blocks: Record<string, unknown>[], rest = {}) => ({ path: address, title: `About ${address}`, introduction: 'A few words.', seo: { title: 'For search engines', description: 'What it is about.' }, blocks, ...rest })
const files: Record<string, unknown> = {
  'pages/heritage.json': page('/heritage', [
    { block: 'imageText', heading: 'How it began', body: 'A factory, and [two boutiques](/kochi).', media: 'heritage-1', mediaSide: 'end' },
    { block: 'timeline', heading: 'What happened when', entries: [{ year: '1975', title: 'The first stone', text: 'It is cut.', media: 'heritage-1' }, { year: '[year]', title: 'The second house', text: 'It opens.' }] },
    { block: 'techniques', heading: 'How it is done', entries: [{ name: 'Drawing wire', text: 'Through a plate.' }] },
  ], { next: { label: 'See the boutiques', action: 'link', link: '/kochi' } }),
  'pages/kochi.json': page('/kochi', [{ block: 'comparisonTable', heading: 'How to reach us', columns: [{ label: 'By road' }], rows: [{ label: 'Airport', cells: [{ value: '30 km' }] }] }], { next: { label: 'Read on', action: 'link', link: '/heritage' } }),
  'pages/faq.json': page('/faq', [{ block: 'faqGroup', heading: 'Visiting', questions: ['q-2', 'q-1'] }, { block: 'journalSelection', heading: 'To read', mode: 'manual', ids: ['second'] }, { block: 'callToAction', action: 'link', link: '/nowhere', heading: 'Ask us' }]),
  'pages/home.json': page('/', [{ block: 'richText', body: 'Welcome.' }]),
  'journal/first.json': { slug: 'first', title: 'The first article', summary: 'In short.', directAnswer: 'Yes.', body: 'Read [the second](/journal/second).\n\n## A heading\n\n| Colour | What shows |\n| --- | --- |\n| **D** | [Nothing](https://example.com) |\n\n- one\n- two', takeaways: ['Ask.'], faqs: [{ question: 'Is it so?', answer: 'It is.' }], sources: [{ title: 'A paper', url: 'https://example.com/a_(b)' }], category: 'Buying', tags: ['gold'], related: ['second'], publishedOn: '2026-05-19' },
  'journal/second.json': { slug: 'second', title: 'The second article', summary: 'In short.', directAnswer: 'No.', body: 'Read [the first](/journal/first).', related: ['first'] },
  'policies/privacy.json': { slug: 'pages/privacy', title: 'Privacy', summary: 'What we keep.', body: '## What we keep\n\nYour name, [13 months] long. [More](/faq).' },
  'questions.json': { questions: [{ id: 'q-1', category: 'Visiting', question: 'Where are you?', answer: 'In Kochi.', detail: 'Opposite **the bank**.' }, { id: 'q-2', category: 'Visiting', question: 'When are you open?', answer: 'From ten to seven.' }, { id: 'q-3', question: 'May I return it?', answer: 'Ask.', heldBack: 'It waits for the terms.' }] },
  'boutiques.json': { kochi: { name: 'The house, Kochi', streetAddress: 'By Pass Road', locality: 'Kochi', region: 'Kerala', phone: '+91 484 123 4567', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] } },
}
const read = async (): Promise<Texts> => readTexts(folder)
const changed = async (name: string, change: (d: Loose) => void) => { const d = structuredClone(files[name]); change(d); await writeFile(path.join(folder, name), JSON.stringify(d)) }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const account = { email: 'editor@texts.invalid', password: 'a long enough pass phrase' }
  await payload.create({ collection: 'users', data: { ...account, role: 'owner' } })
  token = (await ask('POST', '/users/login', account)).json.token
  folder = await mkdtemp(path.join(tmpdir(), 'prepared-texts-'))
  for (const d of ['pages', 'journal', 'policies']) await mkdir(path.join(folder, d))
  for (const [name, d] of Object.entries(files)) await writeFile(path.join(folder, name), JSON.stringify(d))
}, 120_000)
afterAll(async () => { await rm(folder, { recursive: true, force: true }); await payload.db.destroy?.() })

describe('texts that were prepared outside the admin', () => {
  it('are only looked at until somebody says that they are to be written', async () => {
    const before = await versions(), report = await loadTexts(payload, await read())
    expect(report.made).toHaveLength(3 + 2 + 2 + 3 + 1)
    expect(report.waits.find((w) => w.what === '/heritage')?.for[0]).toBe('Not in the library yet: heritage-1.')
    expect([await versions(), (await newest('timeline')).length, (await newest('techniques')).length]).toEqual([before, 0, 0])
  })

  it('become drafts with everything that belongs to them, and nothing of them is on the site', async () => {
    const report = await loadTexts(payload, await read(), { write: true })
    expect(report.made.sort()).toEqual(['/faq', '/heritage', '/journal/first', '/journal/second', '/kochi', '/pages/privacy', 'Date: 1975, The first stone', 'Question: Is it so?', 'Question: When are you open?', 'Question: Where are you?', 'Technique: Drawing wire'])
    expect(report.left.map((l) => l.what)).toEqual(['Question: May I return it?', 'Home'])
    for (const c of ['pages', 'policies', 'journal', 'faqs', 'boutiques']) expect((await newest(c)).map((d) => d._status), c).not.toContain('published')
    expect([...(await addressesNow(payload))].filter((a) => /heritage|kochi|faq|privacy|journal\//.test(a))).toEqual([])
    expect((await payload.findGlobal({ slug: 'home', depth: 0 })).layout ?? []).toEqual([])

    const first = await one('journal', 'first'), second = await one('journal', 'second')
    expect(first.layout.map((b: Entry) => b.blockType)).toEqual(['richText', 'comparisonTable', 'richText'])
    expect(first.layout[1]).toMatchObject({ corner: 'Colour', columns: [{ label: 'What shows' }], rows: [{ label: 'D', cells: [{ value: 'Nothing' }] }] })
    expect(first.layout[0].body.root.children.map((n: Entry) => n.tag ?? n.type)).toEqual(['paragraph', 'h2'])
    expect(first.layout[0].body.root.children[0].children[1].fields.url).toBe('/journal/second')
    expect(first).toMatchObject({ takeaways: [{ text: 'Ask.' }], sources: [{ title: 'A paper', url: 'https://example.com/a_(b)' }], relatedArticles: [second.id], publishedOn: '2026-05-19T12:00:00.000Z', tags: ['gold'] })
    expect(second.relatedArticles).toEqual([first.id])
    expect(first.faqs).toEqual([(await one('faqs', 'Is it so?')).id])

    const [where, when] = [await one('faqs', 'Where are you?'), await one('faqs', 'When are you open?')], faq = await one('pages', 'faq')
    expect(wordsOf(where.detail)).toBe('Opposite the bank.')
    expect(faq.layout.map((b: Entry) => b.faqs ?? b.articles ?? b.action)).toEqual([[when.id, where.id], [second.id], 'link'])
    // A page that asks its visitor nothing ends with its next step. A boutique has its own invitation.
    expect((await one('pages', 'heritage')).layout.map((b: Entry) => b.blockType)).toEqual(['imageText', 'timeline', 'techniques', 'callToAction'])
    expect(await one('boutiques', 'kochi')).toMatchObject({ name: 'The house, Kochi', introduction: 'A few words.', phone: '+91 484 123 4567', layout: [{ blockType: 'comparisonTable' }] })

    const privacy = await one('policies', 'pages/privacy')
    expect([privacy.summary, privacy.body.root.children.map((n: Entry) => n.tag ?? n.type)]).toEqual(['What we keep.', ['h2', 'paragraph']])
    expect(report.waits.find((w) => w.what === '/pages/privacy')?.for).toEqual([expect.stringContaining('Last reviewed'), expect.stringContaining('[13 months]')])

    // The rules for publishing are asked at the end, so a link to a page that came later is no fault.
    expect(report.waits.find((w) => w.what === '/heritage')).toEqual({ what: '/heritage', for: ['Not in the library yet: heritage-1.'] })
    expect(report.waits.find((w) => w.what === '/faq')?.for.join()).toContain('There is no page at /nowhere')
    expect(report.waits.find((w) => w.what.includes('The second house'))?.for[1]).toContain('[year]')
  }, 60_000)

  it('are not written a second time, and a change in one of them renews that one alone', async () => {
    const before = await versions(), again = await loadTexts(payload, await read(), { write: true })
    expect([again.made, again.renewed, await versions()]).toEqual([[], [], before])
    await changed('pages/faq.json', (d) => { d.introduction = 'Other words.' })
    expect((await loadTexts(payload, await read(), { write: true })).renewed).toEqual(['/faq'])
    expect((await one('pages', 'faq')).introduction).toBe('Other words.')
    expect(await versions()).toBe(before + 1)
  }, 60_000)

  it('take up a picture as soon as it is in the library', async () => {
    const id = await photo('heritage-1.png', '#8a6a2c')
    await photo('heritage-10.png', '#1a120b')
    expect((await loadTexts(payload, await read(), { write: true })).renewed.sort()).toEqual(['/heritage', 'Date: 1975, The first stone'])
    expect([(await one('pages', 'heritage')).layout[0].media, (await one('timeline', 'The first stone')).media]).toEqual([id, id])
  }, 60_000)

  it('leave alone whatever somebody in the house has changed, published or thrown away', async () => {
    const id = async (c: string, name: string) => (await one(c, name)).id
    await payload.update({ collection: 'journal', id: await id('journal', 'second'), data: { author: (await payload.create({ collection: 'authors', data: { name: 'Anna', credentials: 'Gemmologist' } })).id } as never, draft: true })
    expect((await ask('PATCH', `/pages/${await id('pages', 'faq')}?draft=true`, { introduction: 'Words of the house.', _status: 'draft' })).status).toBe(200)
    expect((await ask('PATCH', `/journal/${await id('journal', 'second')}`, { _status: 'published' })).status).toBe(200)
    expect((await ask('PATCH', `/faqs/${await id('faqs', 'Where are you?')}`, { deletedAt: new Date().toISOString() })).status).toBe(200)
    expect((await ask('PATCH', `/timeline/${await id('timeline', 'The first stone')}`, { text: 'It was cut.' })).status).toBe(200)
    await changed('pages/faq.json', (d) => { d.introduction = 'Newer words of ours.' })
    await changed('journal/second.json', (d) => { d.summary = 'Shorter.' })
    await changed('pages/heritage.json', (d) => { d.blocks[1].entries[0].text = 'Somebody cuts it.' })
    const { left, made } = await loadTexts(payload, await read(), { write: true })
    expect(Object.fromEntries(left.map((l) => [l.what, l.why]))).toMatchObject({
      '/faq': 'somebody in the house has written or changed it', '/journal/second': 'it is on the site', 'Question: Where are you?': 'it is in the trash', 'Date: 1975, The first stone': 'somebody in the house has written or changed it',
    })
    expect(made).toEqual([])
    expect([(await one('pages', 'faq')).introduction, (await one('journal', 'second')).summary, (await one('timeline', 'The first stone')).text]).toEqual(['Words of the house.', 'In short.', 'It was cut.'])
  }, 60_000)

  it('do not make an entry a second time that somebody has written by hand', async () => {
    const mine = (await ask('POST', '/faqs?draft=true', { question: 'Do you test diamonds?', answer: 'Yes, free of charge.', _status: 'draft' })).json.doc.id
    await ask('POST', '/pages?draft=true', { title: 'Calicut', slug: 'calicut', _status: 'draft' })
    await changed('questions.json', (d) => { d.questions.push({ id: 'q-4', question: 'Do you test diamonds?', answer: 'We do.' }) })
    await writeFile(path.join(folder, 'pages/calicut.json'), JSON.stringify(page('/calicut', [{ block: 'faqGroup', questions: ['q-4'] }])))
    await writeFile(path.join(folder, 'pages/bespoke.json'), JSON.stringify(page('/bespoke', [{ block: 'faqGroup', questions: ['q-4'] }])))
    const { made, left } = await loadTexts(payload, await read(), { write: true })
    expect(made).toEqual(['/bespoke'])
    expect(left.map((l) => l.what)).toEqual(expect.arrayContaining(['/calicut', 'Question: Do you test diamonds?']))
    expect((await one('pages', 'bespoke')).layout[0].faqs).toEqual([mine])
  }, 60_000)

  it('say that nothing is listed only while nothing is, and name the numbers of the boutiques once', async () => {
    const texts = (pages: Loose[]): Texts => ({ pages, articles: [], policies: [], questions: [], boutiques: {} })
    const shop = page('/shop', [{ block: 'boutiqueCard' }], { whenEmpty: { title: 'Nothing is listed here today.', text: 'Ask in Kochi.' }, next: { label: 'Call', action: 'call' } })
    await loadTexts(payload, texts([shop, page('/journal', [], { next: { label: 'Questions', action: 'link', link: '/faq' } })]), { write: true })
    const made = await one('pages', 'shop')
    expect([made.whenEmpty, made.introduction]).toEqual([{ title: 'Nothing is listed here today.', text: 'Ask in Kochi.' }, 'A few words.'])
    // The card at its end has the buttons of both boutiques already.
    expect(made.layout.map((b: Entry) => b.blockType)).toEqual(['boutiqueCard'])
    expect((await one('pages', 'journal')).layout.map((b: Entry) => b.blockType)).toEqual(['callToAction'])
    await expect(loadTexts(payload, texts([{ ...shop, path: '/heritage' }, { ...shop, whenEmpty: { heading: 'x' } }]))).rejects.toThrow([
      'Nothing was loaded.', '/heritage: only the Boutique and the Journal have words for an empty list.', '/shop: the words for an empty list have no box “heading”.',
    ].join('\n'))
  }, 60_000)

  it('put no date or technique into a list that a page of the site is showing', async () => {
    await payload.create({ collection: 'pages', data: { title: 'Our years', slug: 'years', layout: [{ blockType: 'timeline', mode: 'all' }], _status: 'published' } as never })
    await changed('pages/heritage.json', (d) => { d.blocks[1].entries[1].year = '1998'; d.blocks[2].entries.push({ name: 'Filing', text: 'With a file.' }) })
    const { made, left } = await loadTexts(payload, await read(), { write: true })
    expect(made).toEqual(['Technique: Filing'])
    expect(left.find((l) => l.what === 'Date: 1998, The second house')?.why).toContain('a page of the site shows this list')
    expect((await newest('timeline')).map((d) => d.title)).toEqual(['The first stone'])
  }, 60_000)

  it('are not loaded at all while there is a mistake in the files, and every mistake is named', async () => {
    await changed('pages/faq.json', (d) => { d.blocks[0].questions.push('q-9'); d.blocks.push({ block: 'carousel' }, { block: 'imageText', picture: 'x' }) })
    await changed('journal/first.json', (d) => { d.related = ['third']; d.summary = '' })
    await changed('policies/privacy.json', (d) => { d.body = '| What | How long |\n| --- | --- |\n| Your name | A year |' })
    const before = await versions()
    await expect(loadTexts(payload, await read(), { write: true })).rejects.toThrow([
      'Nothing was loaded.', '/faq, section 1 (faqGroup): there is no question “q-9”.', '/faq, section 4 (carousel): there is no such section.', '/faq, section 5 (imageText): it has no box “picture”.',
      'policies/pages/privacy: a policy has no room for a table.', 'journal/first: “summary” is empty.', 'journal/first: there is no article “third”.',
    ].join('\n'))
    expect(await versions()).toBe(before)
    await writeFile(path.join(folder, 'journal/first.json'), '{ "slug": ')
    await expect(read()).rejects.toThrow(/^journal\/first\.json: /)
  })

  it('keep a table where it stands between two paragraphs, also as the first and the last thing', () => {
    const table = '| A | B |\n|---|:-:|\n| 1 | 2 |'
    expect(sectionsOf(`${table}\n\nWords | with a line.\n\n${table}`).map((s) => s.block)).toEqual(['comparisonTable', 'richText', 'comparisonTable'])
    expect(sectionsOf('Only words.')).toEqual([{ block: 'richText', body: 'Only words.' }])
  })
})
