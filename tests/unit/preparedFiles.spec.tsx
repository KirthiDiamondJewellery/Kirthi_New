import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, describe, expect, it } from 'vitest'
import { Rich } from '@/components/Rich'
import { forEditor, formsOf, readTexts } from '@/lib/preparedFiles'
import config from '@/payload.config'

/** Texts are prepared outside the admin, in files. Whatever is wrong with a file is said before anything is loaded, and no word of a text is lost on the way to the page. */
// Sections of many kinds are looked into here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any
const c = await config, folders: string[] = []
/** What is said of a folder with these files. What is not a text already is written as one. */
async function saidOf(files: Record<string, unknown>) {
  const folder = await mkdtemp(path.join(tmpdir(), 'prepared-files-'))
  folders.push(folder)
  for (const [name, d] of Object.entries(files)) { await mkdir(path.dirname(path.join(folder, name)), { recursive: true }); await writeFile(path.join(folder, name), typeof d === 'string' || Buffer.isBuffer(d) ? d : JSON.stringify(d)) }
  return readTexts(folder, c).then((texts) => ({ texts, wrong: [] as string[] }), (e: Error) => ({ texts: null, wrong: e.message.replaceAll(folder, 'the folder').split('\n') }))
}
afterAll(async () => { for (const f of folders) await rm(f, { recursive: true, force: true }) })
const page = (address: string, blocks: unknown = [{ block: 'richText', body: 'Words.' }], rest = {}) => ({ path: address, title: 'A page', blocks, ...rest })
const article = (body: string, rest = {}) => ({ slug: 'a', title: 'An article', summary: 'In short.', directAnswer: 'Yes.', body, ...rest })

/** What a visitor sees of the body of an article, or why it is not loaded. Whether a figure is tied to its unit is not asked here. */
async function drawn(body: string) {
  const form = await formsOf(c, { picture: () => undefined, entry: () => null }), { layout } = form.article(article(body), 'journal/a')
  if (form.wrong.length) return form.wrong
  return (form.finished(layout) as Loose[]).map((s) => (s.blockType === 'richText'
    ? renderToStaticMarkup(<Rich data={s.body} />).replace(/^<div[^>]*>|<\/div>$/g, '').replace(/ (class|style|value)="[^"]*"/g, '').replaceAll('\u00a0', ' ')
    : [[s.corner, ...s.columns.map((x: Loose) => x.label)], ...s.rows.map((r: Loose) => [r.label, ...(r.cells ?? []).map((x: Loose) => x.value)])].map((r) => r.join(' / ')).join('; '))).join('')
}

describe('a folder of prepared texts', () => {
  it.each<[string, Record<string, unknown>, string[]]>([
    ['is empty', {}, ['There are no texts in the folder.']],
    ['holds files that are broken, and each is named', { 'pages/a.json': '{ "path": ', 'pages/b.json': '', 'policies/c.json': [page('/c')], 'questions.json': [], 'boutiques.json': 'null' },
      ['Nothing was loaded.', 'boutiques.json: it has to begin with { and end with }.', expect.stringMatching(/^pages\/a\.json: /), expect.stringMatching(/^pages\/b\.json: /), 'policies/c.json: it has to begin with { and end with }.', 'questions.json: it has to begin with { and end with }.'] as string[]],
    ['was saved in another writing than UTF-8', { 'pages/a.json': Buffer.from('{ "path": "/caf\xe9" }', 'latin1'), 'pages/b.json': Buffer.from('\uFEFF{ "path": "/b" }', 'utf16le') }, ['Nothing was loaded.', ...['a', 'b'].map((n) => `pages/${n}.json: some of its signs cannot be read. Save it as UTF-8.`)]],
    ['holds questions in another form', { 'questions.json': { questions: { id: 'q' } } }, ['Nothing was loaded.', 'questions.json: it has to be { "questions": [ … ] }, with each question in { }.']],
    ['holds something that nobody would read', { 'Pages/a.json': page('/a'), 'questions 2.json': {}, 'notes/remarks.txt': 'Remarks.', 'pages/b.json': page('/b') }, ['Nothing was loaded.', ...['Pages', 'questions 2.json'].map((n) => `${n} is not read. The texts lie in the folders pages, journal and policies, in questions.json and in boutiques.json.`)]],
  ])('%s', async (_, files, wrong) => { expect((await saidOf(files)).wrong).toEqual(wrong) })

  it('is not there, or is a file', async () => {
    await expect(readTexts('/nowhere/at/all', c)).rejects.toThrow('There is no folder /nowhere/at/all.')
    await expect(readTexts('nowhere', c)).rejects.toThrow(`There is no folder ${path.resolve('nowhere')}.`)
    await expect(readTexts('package.json', c)).rejects.toThrow('package.json is a file. Name the folder that the texts lie in.')
  })

  it('may be tidied into folders of its own, and what is hidden in them is no text', async () => {
    expect((await saidOf({ 'pages/about/a.json': page('/a'), 'pages/about/._a.json': 'x', 'pages/about/.old/a.json': page('/a'), 'journal/2026/a.json': article('Words.') })).texts).toMatchObject({ pages: [{ path: '/a' }], articles: [{ slug: 'a' }] })
    expect((await saidOf({ 'pages/old/a.json': page('/a'), 'pages/a.json': page('/a') })).wrong).toEqual(['Nothing was loaded.', 'The address /a is there twice.'])
  })

  it('was saved on Windows: the mark at the beginning and the line ends are no part of the words', async () => {
    const { texts, wrong } = await saidOf({ 'journal/a.json': `\uFEFF${JSON.stringify(article('One.\r\n\r\n- two\r\n- three')).replaceAll(',', ',\r\n')}`, 'questions.JSON': 'not read' })
    expect(wrong).toEqual(['Nothing was loaded.', expect.stringContaining('questions.JSON is not read')])
    expect(texts).toBeNull()
    expect((await saidOf({ 'journal/a.json': `\uFEFF${JSON.stringify(article('One.\r\n\r\n- two\r\n- three')).replaceAll(',', ',\r\n')}` })).texts?.articles[0].body).toBe('One.\n\n- two\n- three')
  })
})

describe('a mistake in the texts', () => {
  const timeline = (text: string) => [{ block: 'timeline', entries: [{ year: '1980', title: 'A shop', text }] }]
  const boutique = { name: 'A shop', streetAddress: 'A road', locality: 'A town', phone: '+91 484 123 4567', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] }
  it.each<[string, Record<string, unknown>, string[]]>([
    ['addresses', { 'pages/a.json': page('/A Page/'), 'pages/b.json': page('b'), 'pages/c.json': page('/admin'), 'pages/d.json': page('/d'), 'pages/e.json': page('/d'), 'pages/f.json': { blocks: [] }, 'policies/a.json': { slug: 'My Policy', title: 'P', summary: 'S', body: 'B' }, 'journal/a.json': article('B', { slug: 'page' }) }, [
      'The address /d is there twice.', '/A Page/: its address has to have small letters, figures and hyphens only, such as /a-page.', 'b: its address has to have small letters, figures and hyphens only.', '/admin: The address /admin is already used by the site itself. Choose another.',
      'pages/f.json: its address has to have small letters, figures and hyphens only.', 'pages/f.json: “title” is empty.', 'policies/My Policy: its address has to have small letters, figures and hyphens only, such as my-policy.', 'journal/page: The address /journal/page is already used by the site itself. Choose another.']],
    ['boxes', { 'pages/a.json': page('/a', [{ block: 'callToAction', action: 'jump', heading: ['x'] }, { block: 'comparisonTable', columns: [{ label: 'x' }], rows: [{ label: 'y', cells: [{ value: '1' }, { value: '2' }] }] }, { block: 'film', loop: 'yes' }, 'words', { block: 'carousel' }, null], { subtitle: 'x', savedBy: 1, next: { action: 'link', labl: 'x' }, seo: { title: 'x'.repeat(71) } }), 'pages/b.json': { path: '/b', title: 'B' },
      'pages/c.json': page('/c', [{ block: 'comparisonTable', columns: Array(7).fill({ label: 'x' }), rows: [{ label: 'y', cells: [] }] }, { block: 'timeline', mode: 'manual', entries: [] }], { whenEmpty: { title: 'Nothing yet.' } }), 'pages/shop.json': page('/shop', [], { whenEmpty: { heading: 'x' } }) }, [
      '/a, seo: “title” has 71 characters, and 70 is the most.', '/a: it has no box “subtitle”.', '/a: it has no box “savedBy”.', '/a, section 1 (callToAction): “action” can be consultation, whatsapp, call, directions, link, and not “jump”.', '/a, section 1 (callToAction): “heading” has to be words.', '/a, section 2 (comparisonTable): a row of the table has more cells than its heading.',
      '/a, section 3 (film): “loop” has to be true or false.', '/a, section 4: it needs the name of its section under “block”.', '/a, section 5 (carousel): there is no such section.', '/a, section 6: it needs the name of its section under “block”.', '/a, next: it has no box “labl”.', '/b: “blocks” has to be the list of its sections.', '/c, section 1 (comparisonTable): “columns” holds 7, and 4 is the most.',
      '/c, section 2 (timeline): “mode” can only be all. Which of them are shown is chosen in the admin.', '/c: only the Boutique and the Journal have words for an empty list.', '/shop, whenEmpty: it has no box “heading”.']],
    ['articles and questions', { 'journal/a.json': article('', { publishedOn: '19.5.2026', tags: 'gold', faqs: [{ question: 'Is it so?' }, { question: 'Is it so?', answer: 'Yes.', heldBack: 'Later.' }] }), 'questions.json': { questions: [{ id: 'q', question: 'Q?', answer: 'A.', details: 'x' }, { id: 'q', question: '', answer: 'A.' }, { question: 'R?', answer: 'A.' }] } }, [
      'The question q is there twice.', 'questions.json, q: it has no box “details”.', 'questions.json, q: “question” is empty.', 'questions.json, a question without an id: a page names it by its id.', 'journal/a: “body” is empty.', 'journal/a: “tags” has to be a list.',
      'journal/a: “publishedOn” has to be a day such as 2026-05-19.', 'journal/a: the question Is it so? is there twice.', 'journal/a, question 1: “answer” is empty.', 'journal/a, question 2: it has no box “heldBack”.']],
    ['boutiques', { 'pages/kochi.json': page('/kochi'), 'boutiques.json': { kochi: { ...boutique, name: '', fone: '1', hours: 'ten to seven' }, calicut: boutique } }, [
      '/kochi with boutiques.json: “name” is empty.', '/kochi with boutiques.json: “hours” has to be a list.', '/kochi with boutiques.json: it has no box “fone”.', 'boutiques.json: there is no page /calicut.']],
    ['a date in two wordings', { 'pages/a.json': page('/a', timeline('It opens.')), 'pages/b.json': page('/b', timeline('It opened.')), 'pages/c.json': page('/c', timeline('It opens.')) }, ['/b: “1980, a shop” stands on another page in other words.', '/c: “1980, a shop” stands on another page in other words.']],
  ])('is named: %s', async (_, files, wrong) => { expect((await saidOf(files)).wrong).toEqual(['Nothing was loaded.', ...wrong]) })

  it('is not made of a box that the admin has, of a note of the writer, or of a figure where words belong', async () => {
    const { wrong } = await saidOf({
      'pages/shop.json': page('/shop', [], { whenEmpty: { title: 'Nothing yet.', text: 'Ask us.' }, facts: [1], sources: [2], media: [3], sequence: 'x' }),
      'pages/a.json': page('/a', timeline('It opens.').map((b) => ({ ...b, entries: [{ year: 1980, title: 'A shop', text: 'It opens.' }] }))), 'pages/b.json': page('/b', timeline('It opens.')),
      'questions.json': { questions: [{ id: 5, question: 'Q?', answer: 'A.', facts: [], sources: [], pages: [] }] }, 'pages/c.json': page('/c', [{ block: 'faqGroup', questions: [5] }]),
    })
    expect(wrong).toEqual([])
  })
})

describe('a running text', () => {
  it.each([
    ['headings, bold, slanted and struck words, and links', '## One\n\n**Bold *and* slanted**, ~~struck~~, _so_ and ***both***.\n### Two\n[**Here**](/a), [the [old] page](https://example.com/a_(b)_c).', '<h2>One</h2><p><strong>Bold </strong><em><strong>and</strong></em><strong> slanted</strong>, <span>struck</span>, <em>so</em> and <em><strong>both</strong></em>.</p><h3>Two</h3><p><a href="/a"><strong>Here</strong></a>, <a href="https://example.com/a_%28b%29_c">the [old] page</a>.</p>'],
    ['lists within lists, by two blanks or by a tab', '1. a\n   1. b\n2. c\n\nThen:\n\n* d\n\t* e\n+ f', '<ol><li>a</li><li><ol><li>b</li></ol></li><li>c</li></ol><p>Then:</p><ul><li>d</li><li><ul><li>e</li></ul></li><li>f</li></ul>'],
    ['a quotation over several lines, and one of two paragraphs', '> One\n> goes on.\n>\n> Two.\n\nAfter.', '<blockquote>One goes on.</blockquote><blockquote>Two.</blockquote><p>After.</p>'],
    ['lines, breaks and paragraphs', 'One\ngoes on.  \nNew line.\n   \nTwo.\n\n***\n\nThree.', '<p>One goes on.<br/>New line.</p><p>Two.</p><hr/><p>Three.</p>'],
    ['stars and figures that are no marks', 'The price* is for 5 * 3 g.\n\n*Without tax, until\n1980. After that\\* \\[so\\] \\_\\_.', '<p>The price* is for 5 * 3 g.</p><p>*Without tax, until 1980. After that* [so] __.</p>'],
    ['gaps, notes and brackets', 'About ₹[amount] (note: for a gram) [1], see [the page of [months]](/a).', '<p>About ₹[amount] (note: for a gram) [1], see <a href="/a">the page of [months]</a>.</p>'],
    ['an address that is written out', 'See https://example.com/a__b_(c)_*d.', '<p>See https://example.com/a__b_(c)_*d.</p>'],
    ['Malayalam', 'ഒരു **പാലക്ക** മാല, [കാണുക](/a).\n\n- ഒന്ന്\n- രണ്ട്', '<p>ഒരു <strong>പാലക്ക</strong> മാല, <a href="/a">കാണുക</a>.</p><ul><li>ഒന്ന്</li><li>രണ്ട്</li></ul>'],
    ['tables between texts, with a bar in a cell, and without bars at their sides', 'Before:\n| What | How much |\n|:--|--:|\n| **a \\| b** | [so](/a_(b)) much* |\nAfter.\n\nWhat | How much | Why\n--- | --- | ---\nc | 5_g', '<p>Before:</p>What / How much; a | b / so much*<p>After.</p>What / How much / Why; c / 5_g'],
  ])('keeps %s', async (_, markdown, html) => {
    expect(await drawn(markdown)).toBe(html)
    expect(forEditor(forEditor(markdown))).toBe(forEditor(markdown))
  })

  it.each([
    ['# One', '# One'], ['#### Four', '#### Four'], ['## Two ##', 'Two ##'], ['Title\n=====', 'Title ====='], ['Words.\n---\nMore.', 'Words. --- More.'], ['Some `code`.', 'Some `code`.'], ['One<br>two.', 'One<br>two.'], ['One&nbsp;two.', 'One&nbsp;two.'],
    ['![A ring](/a.jpg)', '![A ring](/a.jpg)'], ['A fact.[^1]', 'A fact.[^1]'], ['See [it][1].', 'See [it][1].'], ['See [it] (/a).', 'See [it] (/a).'], ['See [it](/a b).', 'See [it](/a b).'], ['See <https://example.com>.', 'See <https://example.com>.'],
    ['Some **bold words.', 'Some **bold words.'], ['Some *slanted words.', 'Some *slanted words.'], ['Some _slanted words.', 'Some _slanted words.'], ['- [x] done', '[x] done'], ['> - one\n> - two', '- one'], ['| one line |', '| one line |'],
    ['| A | B |\n| --- | --- |\n| `a` | b |', '`a`', 'journal/a, rows 1, label'],
  ])('is refused when somebody would see the marks in it: %j', async (markdown, seen, at = 'journal/a') => {
    expect(await drawn(markdown)).toEqual([`${at}: the marks in “${seen}” would be seen.`])
  })

  it('is refused when its table would not be shown whole', async () => {
    expect(await drawn('| A |\n| --- |\n| 1 |')).toEqual(['journal/a: a table needs a second column, and a row beneath its heading.'])
    expect(await drawn('| A | B |\n| --- | --- |')).toEqual(['journal/a: a table needs a second column, and a row beneath its heading.'])
    expect(await drawn('| A | B |\n| --- | --- |\n| 1 | 2 | 3 |')).toEqual(['journal/a: a row of the table has more cells than its heading.'])
  })

  it('stands only where the page has one: every other box takes plain words, and what is known is said once', async () => {
    const { wrong } = await saidOf({ 'pages/a.json': page('/a', [{ block: 'callToAction', action: 'link', link: '/a__b__c', heading: 'Ask **us**' }], { title: 'Prices* and more', introduction: 'See [it](/b).' }) })
    expect(wrong).toEqual(['Nothing was loaded.', '/a, introduction: the marks in “See [it](/b).” would be seen.', '/a, section 1 (callToAction), heading: the marks in “Ask **us**” would be seen.', expect.stringMatching(/^A running text can have headings with ## and ###.*Every other box takes plain words\.$/)])
  })
})
