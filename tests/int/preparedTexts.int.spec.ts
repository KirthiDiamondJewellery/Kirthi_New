import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { addressesNow } from '@/lib/addresses'
import { readTexts, sectionsOf, type Texts } from '@/lib/preparedFiles'
import { loadTexts, type Report } from '@/lib/preparedTexts'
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
const media = async (name: string, mimetype: string, data: Buffer, rest = {}) => (await payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'Studio', takenOn: '2026-01-01', ...rest } as never, file: { data, mimetype, name, size: data.length } })).id
const photo = async (name: string, colour: string, rest = {}) => media(name, 'image/png', await sharp({ create: { width: 60, height: 40, channels: 3, background: colour } }).png().toBuffer(), rest)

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
const NEWER = 'What is prepared for it has changed since: put that in by hand'
const read = async (): Promise<Texts> => readTexts(folder, await config)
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
    // In the order of the file, and those of an article stand together under its name.
    expect([[where.sortOrder, where.category], [when.sortOrder, when.category], (await one('faqs', 'Is it so?')).category]).toEqual([[1, 'Visiting'], [2, 'Visiting'], 'Journal: The first article'])
    expect(faq.layout.map((b: Entry) => b.faqs ?? b.articles ?? b.action)).toEqual([[when.id, where.id], [second.id], 'link'])
    // A page that asks its visitor nothing ends with its next step. A boutique has its own invitation.
    expect((await one('pages', 'heritage')).layout.map((b: Entry) => b.blockType)).toEqual(['imageText', 'timeline', 'techniques', 'callToAction'])
    // The dates and techniques that a page writes out are all shown there.
    expect((await one('pages', 'heritage')).layout.slice(1, 3).map((b: Entry) => b.mode)).toEqual(['all', 'all'])
    expect(await one('boutiques', 'kochi')).toMatchObject({ name: 'The house, Kochi', introduction: 'A few words.', phone: '+91 484 123 4567', layout: [{ blockType: 'comparisonTable' }] })

    const privacy = await one('policies', 'pages/privacy')
    expect([privacy.summary, privacy.body.root.children.map((n: Entry) => n.tag ?? n.type)]).toEqual(['What we keep.', ['h2', 'paragraph']])
    expect(report.waits.find((w) => w.what === '/pages/privacy')?.for).toEqual([expect.stringContaining('Last reviewed'), expect.stringContaining('[13 months]')])

    expect(report.waits.find((w) => w.what === '/journal/first')?.for).toEqual([expect.stringContaining('Updated on'), 'Author: This field is required.'])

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
    // Changed by a person, then published and taken down by the site itself, because that was planned.
    const planned = await id('faqs', 'When are you open?')
    expect((await ask('PATCH', `/faqs/${planned}?draft=true`, { answer: 'As the house says it.', _status: 'draft' })).status).toBe(200)
    for (const type of ['publish', 'unpublish'] as const) {
      await payload.jobs.queue({ task: 'schedulePublish', waitUntil: new Date(Date.now() - 1000), input: { type, doc: { relationTo: 'faqs', value: String(planned) }, user: { relationTo: 'users', value: (await payload.find({ collection: 'users' })).docs[0].id } } as never })
      await payload.jobs.run()
      expect((await payload.findByID({ collection: 'faqs', id: planned }))._status).toBe(type === 'publish' ? 'published' : 'draft')
    }
    await changed('questions.json', (d) => { d.questions[1].answer = 'Newer words of ours.' })
    await changed('pages/faq.json', (d) => { d.introduction = 'Newer words of ours.' })
    await changed('journal/second.json', (d) => { d.summary = 'Shorter.' })
    await changed('pages/heritage.json', (d) => { d.blocks[1].entries[0].text = 'Somebody cuts it.' })
    const { left, made } = await loadTexts(payload, await read(), { write: true })
    expect(Object.fromEntries(left.map((l) => [l.what, l.why]))).toMatchObject({
      '/faq': `somebody in the house has written or changed it. ${NEWER}`, '/journal/second': `it is on the site, or has been. ${NEWER}`, 'Question: Where are you?': 'it is in the trash', 'Date: 1975, The first stone': `somebody in the house has written or changed it. ${NEWER}`, 'Question: When are you open?': `it is on the site, or has been. ${NEWER}`,
    })
    expect(made).toEqual([])
    expect([(await one('pages', 'faq')).introduction, (await one('journal', 'second')).summary, (await one('timeline', 'The first stone')).text, (await one('faqs', 'When are you open?')).answer]).toEqual(['Words of the house.', 'In short.', 'It was cut.', 'As the house says it.'])
  }, 60_000)

  it('do not make an entry a second time that somebody has written by hand', async () => {
    const mine = (await ask('POST', '/faqs?draft=true', { question: 'Do you test diamonds?', answer: 'Yes, free of charge.', _status: 'draft' })).json.doc.id, away = (await ask('POST', '/faqs?draft=true', { question: 'Do you buy gold?', answer: 'No.', _status: 'draft' })).json.doc.id
    expect((await ask('PATCH', `/faqs/${away}`, { deletedAt: new Date().toISOString() })).status).toBe(200)
    await ask('POST', '/pages?draft=true', { title: 'Calicut', slug: 'calicut', _status: 'draft' })
    await changed('questions.json', (d) => { d.questions.push({ id: 'q-4', question: 'Do you test diamonds?', answer: 'We do.' }, { id: 'q-5', question: 'Do you buy Gold', answer: 'We do.' }) })
    await writeFile(path.join(folder, 'pages/calicut.json'), JSON.stringify(page('/calicut', [{ block: 'faqGroup', questions: ['q-4'] }])))
    await writeFile(path.join(folder, 'pages/bespoke.json'), JSON.stringify(page('/bespoke', [{ block: 'faqGroup', questions: ['q-5', 'q-4'] }])))
    const { made, left } = await loadTexts(payload, await read(), { write: true })
    expect(made).toEqual(['/bespoke'])
    expect(left).toEqual(expect.arrayContaining([{ what: '/calicut', why: 'there is already an entry with this address' }, { what: 'Question: Do you test diamonds?', why: 'somebody in the house has entered it by hand' }, { what: 'Question: Do you buy Gold', why: 'one that somebody has entered by hand is in the trash' }]))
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
    await expect(read()).rejects.toThrow([
      'Nothing was loaded.', '/faq, section 1 (faqGroup): there is no question “q-9”.', '/faq, section 4 (carousel): there is no such section.', '/faq, section 5 (imageText): it has no box “picture”.',
      'policies/pages/privacy: a policy has no room for a table.', 'journal/first: “summary” is empty.', 'journal/first: there is no article “third”.',
    ].join('\n'))
    expect(await versions()).toBe(before)
    await writeFile(path.join(folder, 'journal/first.json'), '{ "slug": ')
    await expect(read()).rejects.toThrow(/^Nothing was loaded\.\njournal\/first\.json: /)
  })

  it('keep a table where it stands between two paragraphs, also as the first and the last thing', () => {
    const table = '| A | B |\n|---|:-:|\n| 1 | 2 |'
    expect(sectionsOf(`${table}\n\nWords | with a line.\n\n${table}`).map((s) => s.block)).toEqual(['comparisonTable', 'richText', 'comparisonTable'])
    expect(sectionsOf('Only words.')).toEqual([{ block: 'richText', body: 'Only words.' }])
  })
})

describe('texts that are loaded again', () => {
  const folders: string[] = []
  /** Files of their own, beside those above, loaded at once. */
  const load = async (own: Record<string, unknown>, options: { write?: boolean; again?: string[] } = {}) => {
    const at = await mkdtemp(path.join(tmpdir(), 'prepared-again-'))
    folders.push(at)
    for (const [name, d] of Object.entries(own)) { await mkdir(path.dirname(path.join(at, name)), { recursive: true }); await writeFile(path.join(at, name), JSON.stringify(d)) }
    return loadTexts(payload, await readTexts(at, await config), { write: true, ...options })
  }
  afterAll(async () => { for (const f of folders) await rm(f, { recursive: true, force: true }) })
  const question = (id: string, words: string, answer = 'Yes.', rest = {}) => ({ id, question: words, answer, ...rest }), asked = (...questions: unknown[]) => ({ 'questions.json': { questions } })
  const article = (slug: string, rest = {}) => ({ slug, title: `About ${slug}`, summary: 'In short.', directAnswer: 'Yes.', body: 'Words.', ...rest })
  const dates = (address: string, ...entries: unknown[]) => page(address, [{ block: 'timeline', entries }])
  const why = (r: Report, what: string) => r.left.find((l) => l.what === what)?.why
  const status = async (...sent: Parameters<typeof ask>) => (await ask(...sent)).status
  const some = async (collection: string, words: string) => (await newest(collection)).filter((d) => `${d.slug} ${d.question} ${d.title} ${d.name}`.includes(words))
  // From here on no page of the site shows the dates.
  beforeAll(async () => { for (const d of await some('pages', 'years')) await payload.update({ collection: 'pages', id: d.id, data: { _status: 'draft' } }) })

  it('are entered once, although two people load them at the same moment', async () => {
    const own = { ...asked(...[1, 2, 3].map((n) => question(`twin-${n}`, `Twin ${n}?`))), 'pages/a.json': page('/twin', [{ block: 'timeline', entries: [{ year: '1901', title: 'Twin' }] }, { block: 'faqGroup', questions: ['twin-1'] }]), 'journal/a.json': article('twin', { faqs: [{ question: 'Twin of an article?', answer: 'Yes.' }] }) }
    const both = await Promise.all([load(own), load(own)])
    expect(both.flatMap((r) => r.made).sort()).toEqual(['/journal/twin', '/twin', 'Date: 1901, Twin', 'Question: Twin 1?', 'Question: Twin 2?', 'Question: Twin 3?', 'Question: Twin of an article?'])
    expect(both.flatMap((r) => [...r.left, ...r.renewed])).toEqual([])
    expect(await Promise.all(['faqs', 'timeline', 'journal', 'pages'].map(async (c) => (await some(c, 'win')).length))).toEqual([4, 1, 1, 1])
    // One of them has looked at everything already, and is about to begin, when the other one does it all.
    const late = JSON.parse(JSON.stringify(own).replaceAll('win', 'wo').replaceAll('1901', '1907')), real = payload.find.bind(payload) as (o: unknown) => Promise<unknown>
    let before = true
    const spy = vi.spyOn(payload, 'find').mockImplementation((async (o: Loose) => { if (before && o.collection === 'media') { before = false; expect((await load(late)).made).toHaveLength(7) } return real(o) }) as never)
    const report = await load(late)
    spy.mockRestore()
    expect([report.made, report.renewed, report.left, report.same.length]).toEqual([[], [], [], 7])
  }, 60_000)

  it('know a question by its id, whatever signs it has', async () => {
    const ids = ['id\\1', 'id 50%', 'id_1', 'id "one"'], own = (answer: string) => asked(...ids.map((id, i) => question(id, `Id ${i}?`, answer)))
    expect([(await load(own('Yes.'))).made.length, (await load(own('Yes.'))).same.length, (await load(own('No.'))).renewed.length]).toEqual([4, 4, 4])
  }, 60_000)

  it('go on where they were stopped, and end as if nothing had been', async () => {
    const own = (n: number) => ({ ...asked(question(`stop${n}-1`, `Stop${n} one?`), question(`stop${n}-2`, `Stop${n} two?`)), 'journal/a.json': article(`stop${n}-a`, { related: [`stop${n}-b`] }), 'journal/b.json': article(`stop${n}-b`, { related: [`stop${n}-a`] }), 'pages/a.json': page(`/stop${n}`, [{ block: 'faqGroup', questions: [`stop${n}-1`, `stop${n}-2`] }, { block: 'timeline', entries: [{ year: '1902', title: `Stop${n}` }] }]) })
    /** The entries of one attempt: what they hold and what they point at, without their numbers and days. */
    const ends = async (n: number) => {
      const [questions, entries, articles, pages] = await Promise.all(['faqs', 'timeline', 'journal', 'pages'].map((c) => some(c, `top${n}`))), named = (all: Entry[], ids: number[]) => ids.map((id) => all.find((d) => d.id === id)?.prepared)
      return JSON.stringify([...questions, ...entries, ...articles, ...pages].map((d) => [d.prepared, d.slug, d._status, named(articles, d.relatedArticles ?? []), named(questions, d.layout?.flatMap((b: Loose) => b.faqs ?? []) ?? [])])).replaceAll(`top${n}`, 'top').replace(/ [0-9a-f]{12}"/g, '"')
    }
    await load(own(0))
    // Eight writes: two questions, a date, each article twice, and the page. The line goes dead right after one of them.
    for (let n = 1; n <= 8; n++) {
      let writes = 0
      const spies = (['create', 'update'] as const).map((does) => { const real = payload[does].bind(payload) as (o: unknown) => Promise<unknown>; return vi.spyOn(payload, does).mockImplementation((async (o: { collection: string }) => { const d = await real(o); if (o.collection !== 'audit-log' && ++writes === n) throw new Error('Connection terminated'); return d }) as never) })
      await expect(load(own(n)), `${n}`).rejects.toThrow(/^It stopped at “/)
      for (const s of spies) s.mockRestore()
      const { left, over } = await load(own(n))
      expect([left, over.filter((o) => o.includes(`top${n}`)), await ends(n)], `${n}`).toEqual([[], [], await ends(0)])
    }
  }, 120_000)

  it('do not go over what somebody writes, or has open, while they are loaded', async () => {
    const own = (answer: string) => asked(...['a', 'b', 'c'].map((x) => question(`busy-${x}`, `Busy ${x}?`, answer)))
    await load(own('Yes.'))
    const [a, b, c] = await some('faqs', 'Busy'), user = (await payload.find({ collection: 'users', limit: 1 })).docs[0].id
    await payload.create({ collection: 'payload-locked-documents', data: { document: { relationTo: 'faqs', value: b.id }, user: { relationTo: 'users', value: user } } as never })
    // The first of the three is being written when somebody saves the last.
    const real = payload.update.bind(payload) as (o: unknown) => Promise<unknown>
    const spy = vi.spyOn(payload, 'update').mockImplementationOnce((async (o: unknown) => { expect(await status('PATCH', `/faqs/${c.id}?draft=true&autosave=true`, { answer: 'Words of the house.', _status: 'draft' })).toBe(200); return real(o) }) as never)
    const report = await load(own('No.'))
    spy.mockRestore()
    expect([report.renewed, why(report, 'Question: Busy b?'), why(report, 'Question: Busy c?')]).toEqual([['Question: Busy a?'], 'somebody has it open in the admin. Load the texts again later', `somebody in the house has written or changed it. ${NEWER}`])
    expect((await some('faqs', 'Busy')).map((d) => [d.id, d.answer])).toEqual([[a.id, 'No.'], [b.id, 'Yes.'], [c.id, 'Words of the house.']])
    expect((await payload.find({ collection: 'payload-locked-documents', where: { 'document.value': { equals: b.id } } })).totalDocs).toBe(1)
    // Whoever has had the first one open all the time is told, and saves nothing over it.
    expect(await status('PATCH', `/faqs/${a.id}?draft=true&autosave=true`, { answer: 'From an older screen.', updatedAt: a.updatedAt, _status: 'draft' })).toBe(409)
    // The same when it is the very one that is being written.
    const again = vi.spyOn(payload, 'update').mockImplementationOnce((async (o: unknown) => { expect(await status('PATCH', `/faqs/${a.id}?draft=true&autosave=true`, { answer: 'Just now.', _status: 'draft' })).toBe(200); return real(o) }) as never)
    expect(why(await load(own('Perhaps.')), 'Question: Busy a?')).toBe(`somebody in the house has written or changed it. ${NEWER}`)
    again.mockRestore()
    expect((await one('faqs', 'Busy a?')).answer).toBe('Just now.')
    // A date has no draft. Whoever saves it at this moment waits until it is written, and has the last word.
    const dated = (text: string) => ({ 'pages/a.json': dates('/busy', { year: '1905', title: 'Busy', text }) })
    await load(dated('Yes.'))
    const { id } = await one('timeline', 'Busy')
    let sent: Promise<number> | undefined
    const third = vi.spyOn(payload, 'update').mockImplementationOnce((async (o: unknown) => { sent = status('PATCH', `/timeline/${id}`, { text: 'Words of the house.' }); await new Promise((r) => setTimeout(r, 1500)); return real(o) }) as never)
    expect((await load(dated('No.'))).renewed).toEqual(['Date: 1905, Busy'])
    third.mockRestore()
    expect([await sent, (await one('timeline', 'Busy')).text]).toEqual([200, 'Words of the house.'])
  }, 60_000)

  it('end with their report, although somebody throws one of them away while they are loaded', async () => {
    const real = payload.create.bind(payload) as (o: unknown) => Promise<unknown>
    /** While the first of the two questions is entered, the second one is deleted for good. */
    const meanwhile = (entered: string, gone: string) => vi.spyOn(payload, 'create').mockImplementation((async (o: Loose) => {
      if (o.data.question === entered) { const { id } = await one('faqs', gone); await status('PATCH', `/faqs/${id}`, { deletedAt: new Date().toISOString() }); await status('DELETE', `/faqs/${id}?trash=true`) }
      return real(o)
    }) as never)
    let spy = meanwhile('Away two?', 'Away one?')
    expect((await load(asked(question('away-1', 'Away one?'), question('away-2', 'Away two?')))).made).toEqual(['Question: Away one?', 'Question: Away two?'])
    spy.mockRestore()
    expect((await some('faqs', 'Away')).map((d) => d.question)).toEqual(['Away two?'])

    // It was still there at the beginning, and its turn has not come yet.
    spy = meanwhile('Away three?', 'Away two?')
    const report = await load(asked(question('away-3', 'Away three?'), question('away-2', 'Away two?', 'No.')))
    spy.mockRestore()
    expect([report.made, why(report, 'Question: Away two?')]).toEqual([['Question: Away three?'], expect.stringMatching(/^it has been deleted for good\. /)])
    expect((await some('faqs', 'Away')).map((d) => d.question)).toEqual(['Away three?'])
  }, 60_000)

  it('leave alone what a day is planned for, and what was on the site and was taken down by itself', async () => {
    const own = (answer: string) => asked(...['one', 'two', 'three'].map((n) => question(`plan-${n}`, `Planned ${n}?`, answer)))
    await load(own('Yes.'))
    const [one, two, three] = await some('faqs', 'Planned'), user = { relationTo: 'users', value: (await payload.find({ collection: 'users', limit: 1 })).docs[0].id }
    const plan = (type: string, value: number, inSeconds: number) => payload.jobs.queue({ task: 'schedulePublish', input: { type, user, doc: { relationTo: 'faqs', value } }, waitUntil: new Date(Date.now() + inSeconds * 1000) } as never)
    await plan('publish', one.id, 3600)
    // The third one has been changed by a person first. The last save, by the plan, tells nothing of that.
    expect(await status('PATCH', `/faqs/${three.id}?draft=true`, { answer: 'As the house says it.', _status: 'draft' })).toBe(200)
    for (const [type, now] of [['publish', 'published'], ['unpublish', 'draft']]) {
      for (const { id } of [two, three]) await plan(type, id, -1)
      await payload.jobs.run()
      expect((await some('faqs', 'Planned')).map((d) => d._status)).toEqual(['draft', now, now])
    }
    const report = await load(own('No.'))
    expect(['one', 'two', 'three'].map((n) => why(report, `Question: Planned ${n}?`))).toEqual([`a day is planned for it. ${NEWER}`, `it is on the site, or has been. ${NEWER}`, `it is on the site, or has been. ${NEWER}`])
    expect((await some('faqs', 'Planned')).map((d) => d.answer)).toEqual(['Yes.', 'Yes.', 'As the house says it.'])
  }, 60_000)

  it('do not bring back what was deleted for good, until somebody names it', async () => {
    const own = { 'journal/a.json': article('gone'), 'pages/a.json': dates('/gone', { year: '1903', title: 'Gone' }) }
    await load(own)
    for (const c of ['journal', 'pages', 'timeline']) for (const d of await some(c, 'one')) if (/gone/i.test(d.slug ?? d.title)) expect([await status('PATCH', `/${c}/${d.id}`, { deletedAt: new Date().toISOString() }), await status('DELETE', `/${c}/${d.id}?trash=true`)], c).toEqual([200, 200])
    const report = await load(own, { again: ['/elsewhere'] })
    expect([report.made, report.left.map((l) => l.what), why(report, '/gone')]).toEqual([[], ['Date: 1903, Gone', '/journal/gone', '/gone', '/elsewhere'], 'it has been deleted for good. It is made again when “/gone” is written behind “write”'])
    expect(why(report, '/elsewhere')).toBe('nothing in this folder with this name has been deleted')
    expect((await load(own, { again: ['/gone', 'Date: 1903, Gone'] })).made).toEqual(['Date: 1903, Gone', '/gone'])
    expect((await load(own)).same).toEqual(['Date: 1903, Gone', '/gone'])
  }, 60_000)

  it('say it before anything is written when an address is taken, also by something in the trash', async () => {
    // The address of the first comes from its title alone. In the trash both keep theirs.
    const hand = [(await ask('POST', '/pages?draft=true', { title: 'Taken', _status: 'draft' })).json.doc.id, (await ask('POST', '/policies?draft=true', { title: 'Another', slug: 'taken-too', _status: 'draft' })).json.doc.id]
    expect([await status('PATCH', `/pages/${hand[0]}`, { deletedAt: new Date().toISOString() }), await status('PATCH', `/policies/${hand[1]}`, { deletedAt: new Date().toISOString() })]).toEqual([200, 200])
    // This one is on the site at its address, and a change that waits gives it another.
    const moves = (await ask('POST', '/pages', { title: 'Moves', slug: 'moves', _status: 'published' })).json.doc.id
    expect(await status('PATCH', `/pages/${moves}?draft=true`, { slug: 'moved', _status: 'draft' })).toBe(200)
    const own = { 'pages/a.json': page('/taken', [], { title: 'Taken' }), 'pages/b.json': page('/taken-too', []), 'pages/c.json': page('/moves', []), 'pages/d.json': page('/moved', []) }
    for (const write of [false, true]) {
      expect((await load(own, { write })).left, `${write}`).toEqual([...['/taken', '/taken-too'].map((what) => ({ what, why: 'an entry in the trash has this address' })), ...['/moves', '/moved'].map((what) => ({ what, why: 'there is already an entry with this address' }))])
    }
    expect((await some('pages', 'taken')).map((d) => d.slug)).toEqual(['taken'])
  }, 60_000)

  it('empty a box that the files no longer fill', async () => {
    const boutique = { name: 'A shop', streetAddress: 'A road', locality: 'A town', phone: '+91 484 123 4567', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] }, own = (more: Loose) => ({
      ...asked(question('empty', 'Emptied?', 'Yes.', more.question)), 'journal/a.json': article('emptied', more.article), 'pages/a.json': page('/shop', [], more.page), 'pages/b.json': page('/emptied-shop', []), 'boutiques.json': { 'emptied-shop': { ...boutique, ...more.boutique } },
    })
    await load(own({ question: { detail: 'More.', category: 'Visiting' }, article: { category: 'Buying', tags: ['gold'], publishedOn: '2026-01-01', takeaways: ['Ask.'] }, page: { kicker: 'Before it', whenEmpty: { text: 'Nothing yet.' } }, boutique: { whatsapp: '+91 484 123 4567' } }))
    expect(await one('pages', 'shop')).toMatchObject({ kicker: 'Before it', whenEmpty: { text: 'Nothing yet.' }, seo: { title: 'For search engines' } })
    expect((await load(own({ page: { introduction: '', seo: {} } }))).renewed).toEqual(['Question: Emptied?', '/journal/emptied', '/shop', '/emptied-shop'])
    expect(await one('faqs', 'Emptied?')).toMatchObject({ detail: null, category: null })
    expect(await one('journal', 'emptied')).toMatchObject({ category: null, tags: [], publishedOn: null, takeaways: [] })
    expect(await one('pages', 'shop')).toMatchObject({ kicker: null, introduction: null, whenEmpty: { text: null }, seo: { title: null, description: null } })
    expect(await one('boutiques', 'emptied-shop')).toMatchObject({ whatsapp: null, streetAddress: 'A road' })
  }, 60_000)

  it('know a date and a technique by their words in every script, and leave what somebody has added to one', async () => {
    await photo('wire-1.png', '#102030')
    const own = (text: string) => ({ 'pages/a.json': page('/script', [{ block: 'timeline', entries: [{ year: '1980', title: 'ഒന്ന്', text }, { year: '1980', title: 'രണ്ട്', text }] }, { block: 'techniques', entries: [{ name: 'പാലക്ക', text, media: 'wire-1' }, { name: 'നാഗപടം', text, media: 'wire-1' }] }]) })
    expect((await load(own('So.'))).made).toHaveLength(5)
    expect((await load(own('So.'))).same).toHaveLength(5)
    const technique = await one('techniques', 'പാലക്ക')
    expect(await status('PATCH', `/techniques/${technique.id}`, { photographs: [{ ...technique.photographs[0], caption: 'At the bench', credit: 'Photo: Anna' }] })).toBe(200)
    // Where it stands in the list is no part of its words.
    expect(await status('PATCH', `/techniques/${(await one('techniques', 'നാഗപടം')).id}`, { sortOrder: 7 })).toBe(200)
    const report = await load(own('So it is.'))
    expect([report.renewed, why(report, 'Technique: പാലക്ക')]).toEqual([['Date: 1980, ഒന്ന്', 'Date: 1980, രണ്ട്', 'Technique: നാഗപടം'], `somebody in the house has written or changed it. ${NEWER}`])
    expect([(await one('techniques', 'പാലക്ക')).photographs[0].credit, (await one('techniques', 'നാഗപടം')).sortOrder]).toEqual(['Photo: Anna', 7])
  }, 60_000)

  it('name what they no longer hold, and show nothing of it on their pages', async () => {
    const own = (slug: string, words: string, held = {}) => ({ ...asked(question('left-1', 'Left one?'), question('left-2', 'Left two?', 'Yes.', held)), 'journal/a.json': article('left', { faqs: [{ question: words, answer: 'Yes.' }, { question: 'Left of an article, second?', answer: 'Yes.' }] }), 'pages/a.json': page(slug, [{ block: 'faqGroup', questions: ['left-2', 'left-1'] }]) })
    await load(own('/left', 'Left of an article, first?'))
    expect(await status('PATCH', `/faqs/${(await one('faqs', 'Left of an article, first?')).id}?draft=true`, { answer: 'Words of the house.', _status: 'draft' })).toBe(200)
    const report = await load(own('/left-now', 'Left of an article, in other words?', { heldBack: 'Later.' }))
    expect(report.over.filter((o) => /left/i.test(o)).sort()).toEqual(['/left', 'Question: Left of an article, first? (somebody in the house has written or changed it)', 'Question: Left two?'])
    // A folder with questions alone says nothing of the pages and articles.
    expect((await load(asked(question('left-1', 'Left one?')))).over.filter((o) => /left/i.test(o))).toEqual(['Question: Left two?'])
    expect((await one('pages', 'left-now')).layout[0].faqs).toEqual([(await one('faqs', 'Left one?')).id])
    expect((await one('journal', 'left')).faqs).toEqual([(await one('faqs', 'Left of an article, in other words?')).id, (await one('faqs', 'Left of an article, second?')).id])
  }, 60_000)

  it('put each picture and each film where one belongs, and say what is wrong with one', async () => {
    const front = await photo('Shop Front.png', '#203040'), tenth = await photo('bench-10.png', '#304050'), film = await media('bench-film.mp4', 'video/mp4', await readFile('tests/film.mp4'), { poster: front })
    await photo('ended.png', '#405060', { rightsExpire: '2020-01-01' })
    const own = { 'pages/a.json': page('/pictures', [{ block: 'image', media: 'shop front' }, { block: 'image', media: 'Shop_Front.PNG' }, { block: 'image', media: 'bench-1' }, { block: 'film', film: 'bench-film', poster: 'bench-film.mp4' }, { block: 'film', film: 'bench-10', poster: 'bench-10' }, { block: 'gallery', items: ['bench-10', 'bench-10', 'missing'] }, { block: 'timeline', entries: [{ year: '1904', title: 'Pictures', media: 'ended' }] }, { block: 'techniques', entries: [{ name: 'Filmed', text: 'So.', media: 'bench-film' }] }]) }
    const report = await load(own), { layout } = await one('pages', 'pictures')
    expect(layout.slice(0, 6).map((b: Loose) => (b.items ?? [b]).map((i: Loose) => (b.blockType === 'film' ? [i.film, i.poster] : (i.item ?? i.media))))).toEqual([[front], [front], [null], [[film, null]], [[null, tenth]], [tenth, tenth]])
    expect(await one('techniques', 'Filmed')).toMatchObject({ film, photographs: [] })
    expect(report.waits.find((w) => w.what === '/pictures')?.for).toEqual(expect.arrayContaining(['Not in the library yet: bench-1, missing.', '“bench-film.mp4” is a film, and a photograph belongs in its place.', '“bench-10” is a photograph, and a film belongs in its place.']))
    expect(report.waits.find((w) => w.what === '/pictures: Date: 1904, Pictures')?.for).toEqual([expect.stringContaining('at its picture'), expect.stringContaining('The right to use it ended on 1 January 2020.')])
    expect(await some('timeline', 'Pictures')).toEqual([])
    // The library puts a number behind a name that it has already. A number that the texts name themselves is another picture.
    await photo('hall-7.png', '#607080')
    const second = await photo('hall-2.png', '#708090'), numbered = { 'pages/a.json': page('/numbered', [{ block: 'image', media: 'hall-2' }, { block: 'image', media: 'hall' }, { block: 'image', media: 'arch' }, { block: 'image', media: 'arch-2' }]) }
    await photo('arch-2.png', '#8090a0', { rightsExpire: '2020-01-01' })
    const waits = (await load(numbered)).waits.find((w) => w.what === '/numbered')
    expect([waits?.for[0], waits?.for.join(' ')]).toEqual(['Not in the library yet: arch.', expect.stringContaining('The right to use it ended on 1 January 2020.')])
    expect((await one('pages', 'numbered')).layout.map((b: Loose) => b.media === second)).toEqual([true, false, false, false])
    expect((await one('pages', 'numbered')).layout.map((b: Loose) => Boolean(b.media))).toEqual([true, true, false, true])
    // A film and a photograph can have the same name, whichever came first.
    const reel = await media('reel.mp4', 'video/mp4', await readFile('tests/film.mp4'), { poster: front }), still = await photo('reel.png', '#90a0b0')
    await load({ 'pages/a.json': page('/reel', [{ block: 'image', media: 'reel' }, { block: 'image', media: 'reel.mp4' }, { block: 'film', film: 'reel', poster: 'reel' }, { block: 'techniques', entries: [{ name: 'Reeled', text: 'So.', media: 'reel' }] }]) })
    expect((await one('pages', 'reel')).layout.slice(0, 3).map((b: Loose) => [b.media, b.film, b.poster].filter(Boolean))).toEqual([[still], [reel], [reel, still]])
    expect((await one('techniques', 'Reeled')).photographs.map((p: Loose) => p.item)).toEqual([still])
    // “bench-1” is another picture than “bench-10”, and it is put in as soon as it is there.
    const first = await photo('bench-1.png', '#506070')
    expect((await load(own)).renewed).toEqual(['/pictures'])
    expect((await one('pages', 'pictures')).layout[2].media).toBe(first)
  }, 60_000)

  it('end with their next step, and not with the numbers of the boutiques a second time', async () => {
    const cards = { block: 'boutiqueCard' }, words = { block: 'richText', body: 'Words.' }, ends = (blocks: Record<string, unknown>[], action: string) => [blocks, { next: { label: 'Go on', action } }] as const
    const pages = [ends([cards], 'call'), ends([cards], 'consultation'), ends([cards, words], 'call'), ends([{ block: 'enquiryForm' }, words], 'call')].map(([blocks, rest], i) => page(`/end-${i}`, blocks, rest))
    await load(Object.fromEntries(pages.map((p, i) => [`pages/${i}.json`, p])))
    expect(await Promise.all(pages.map(async (_, i) => (await one('pages', `end-${i}`)).layout.map((b: Loose) => b.blockType).join()))).toEqual(['boutiqueCard', 'boutiqueCard,callToAction', 'boutiqueCard,richText,callToAction', 'enquiryForm,richText'])
  }, 60_000)

  it('say before they are written what they say afterwards', async () => {
    const own = { 'pages/a.json': page('/look', [{ block: 'richText', body: 'See [it](/journal/look), [this](/look-too), [that](/look-nowhere) and [the other](https://).' }, { block: 'image' as const, media: 'look-1' }]), 'pages/b.json': page('/look-too', [{ block: 'richText', body: 'About [months].' }]), 'journal/a.json': article('look', { updatedOn: '2026-01-02' }),
      'pages/c.json': dates('/look-dates', { year: '1906', title: 'Look', media: 'look-2' }), 'policies/a.json': { slug: 'look-policy', title: 'A policy', summary: 'In short.', body: 'Words.', lastReviewed: '2026-01-02' } }
    const before = await load(own, { write: false }), after = await load(own)
    expect(before.waits).toEqual(after.waits)
    expect(before.waits.map((w) => [w.what, w.for.length])).toEqual([['/journal/look', 1], ['/look', 4], ['/look-too', 1], ['/look-dates', 1]])
    expect(before.waits[3].for).toEqual(['Not in the library yet: look-2.'])
    expect(before.waits.find((w) => w.what === '/look')?.for).toEqual(['Not in the library yet: look-1.', expect.stringMatching(/^“https:\/\/” is no address, .*body/i), expect.stringMatching(/^There is no page at \/look-nowhere, .*body/i), expect.stringContaining('Image: This field is required.')])
    expect(before.made).toEqual(after.made)
  }, 60_000)
})
