import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { FlattenedBlock, FlattenedField, SanitizedConfig } from 'payload'
import { editor } from '@/fields/editor'
import { LIST_RESERVED, reservedProblem, rootSlug, slugify, TYPED_MAX } from './slug'

/**
 * Texts that are prepared outside the admin lie in a folder that is never part of this repository:
 *
 *   pages/*.json     one page each: { path, title, kicker, introduction, seo: { title, description },
 *                    blocks: [{ block, … }], next: { label, action, link } }, and for /shop and /journal
 *                    whenEmpty: { title, text }, shown in place of the list as long as nothing is in it. The next step
 *                    ends a page that has no invitation and no form of its own. A boutique has its own, and a page that
 *                    ends with the cards of the boutiques has their numbers already
 *   journal/*.json   one article each: { slug, title, summary, directAnswer, body, takeaways, faqs: [{ question, answer }],
 *                    sources: [{ title, url }], category, tags, related, publishedOn }
 *   policies/*.json  one policy each: { slug, title, summary, body }
 *   questions.json   { questions: [{ id, category, question, answer, detail, heldBack }] }: a page names them by their id
 *   boutiques.json   { kochi: { name, streetAddress, …, hours } }: a page with that address is the text of that boutique,
 *                    whose name is its title
 *
 * Every other box of the admin can be written under its name there as well. A section has the name and the boxes it has in
 * the admin (src/blocks). It names its questions by their id under “questions” and its articles by their address under
 * “ids”; the dates and techniques it shows are written out under “entries”. Running texts are written in Markdown,
 * everything else in plain words. A picture is named by its file, “heritage-1” for heritage-1.jpg. When a film has the same
 * name, “heritage-1.mp4” puts that one in the place of a photograph. What the writer of a page notes beside it, under facts,
 * sources, media or sequence, is not read, nor facts, sources and pages of a question.
 */
export type Row = Record<string, unknown>
export type Section = Row & { block: string }
/** Where a text was read, so that a mistake in it can be found. */
type Read = { file?: string }
export type PageText = Read & { path: string; title: string; kicker?: string; introduction?: string; whenEmpty?: Row; seo?: Row; blocks: Section[]; next?: { label: string; action: string; link?: string } }
export type ArticleText = Read & { slug: string; title: string; summary: string; directAnswer: string; body: string; takeaways?: string[]; faqs?: { question: string; answer: string }[]; sources?: Row[]; category?: string; tags?: string[]; related?: string[]; publishedOn?: string }
export type PolicyText = Read & { slug: string; title: string; summary: string; body: string }
export type QuestionText = { id: string; category?: string; question: string; answer: string; detail?: string; heldBack?: string }
export type Texts = { pages: PageText[]; articles: ArticleText[]; policies: PolicyText[]; questions: QuestionText[]; boutiques: Record<string, Row> }

/** Two lists without drafts: what is entered there is there at once. */
export const AT_ONCE = ['timeline', 'techniques'] as const
export type AtOnce = (typeof AT_ONCE)[number]
const isAtOnce = (kind: unknown): kind is AtOnce => AT_ONCE.includes(kind as AtOnce)
/** Sections that show a whole list of the house. */
const LISTED: string[] = [...AT_ONCE, 'people']
const isRow = (v: unknown): v is Row => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const without = (d: object, names: string): Row => Object.fromEntries(Object.entries(d).filter(([name]) => !names.split(' ').includes(name)))

/** Everything in the folder, or, as long as there is a mistake in any of it, nothing but the list of all mistakes. */
export async function readTexts(folder: string, config: SanitizedConfig): Promise<Texts> {
  const texts = await filesIn(folder), wrong = await mistakesIn(texts, config)
  if (wrong.length) throw new Error(`Nothing was loaded.\n${wrong.join('\n')}`)
  return texts
}

/** The files as they are. One that cannot be read, or that nothing would read, is named. */
async function filesIn(folder: string): Promise<Texts> {
  const wrong: string[] = [], isJson = (f: string) => /\.json$/i.test(f) && !/(^|[\\/])\./.test(f)
  const names = await readdir(folder).catch((e: NodeJS.ErrnoException) => { throw new Error(e.code === 'ENOENT' ? `There is no folder ${path.resolve(folder)}.` : e.code === 'ENOTDIR' ? `${folder} is a file. Name the folder that the texts lie in.` : e.message) })
  // Some editors put a mark at the beginning of a file, and end its lines in two signs.
  const read = async (file: string): Promise<Row | null> => {
    try {
      const text = (await readFile(path.join(folder, file), 'utf8')).replace(/^\uFEFF/, '')
      if (text.includes('\uFFFD')) throw new Error('some of its signs cannot be read. Save it as UTF-8.')
      const d = JSON.parse(text, (_, v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n') : v))
      if (isRow(d)) return d
      wrong.push(`${file}: it has to begin with { and end with }.`)
    } catch (e) { wrong.push(`${file}: ${(e as Error).message}`) }
    return null
  }
  const texts: Texts = { pages: [], articles: [], policies: [], questions: [], boutiques: {} }, folders: Record<string, Row[]> = { pages: texts.pages, journal: texts.articles, policies: texts.policies }
  for (const name of names.sort()) {
    const files = await readdir(path.join(folder, name), { recursive: Object.hasOwn(folders, name) }).then((all) => all.filter(isJson).sort(), (e: NodeJS.ErrnoException) => { if (e.code !== 'ENOTDIR') throw e; return null })
    if (files && Object.hasOwn(folders, name)) for (const f of files) { const d = await read(`${name}/${f}`); if (d) folders[name].push({ ...d, file: `${name}/${f}` }) }
    else if (name === 'questions.json') {
      const d = await read(name)
      if (d && Array.isArray(d.questions) && d.questions.every(isRow)) texts.questions = d.questions as QuestionText[]
      else if (d) wrong.push(`${name}: it has to be { "questions": [ … ] }, with each question in { }.`)
    } else if (name === 'boutiques.json') texts.boutiques = ((await read(name)) ?? {}) as Texts['boutiques']
    else if (files ? files.length && !name.startsWith('.') : isJson(name)) wrong.push(`${name} is not read. The texts lie in the folders pages, journal and policies, in questions.json and in boutiques.json.`)
  }
  if (wrong.length) throw new Error(`Nothing was loaded.\n${wrong.join('\n')}`)
  if (!texts.pages.length && !texts.articles.length && !texts.policies.length && !texts.questions.length) throw new Error(`There are no texts in ${folder}.`)
  return texts
}

/** What is to be read as it stands, a star behind a price or a mark with a backslash before it, is hidden from the editor until its text is finished. */
const hidden = (c: string) => String.fromCharCode(0xe000 + c.charCodeAt(0))
const shown = (s: string) => s.replace(/[\ue021-\ue07e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000))
/** A star behind a word, before a line or between blanks is no mark, as in “the price*” or 5 * 3. */
const withoutLoneStars = (s: string): string => s.replace(/(\*{1,3})(?=[^\s*])((?:(?!\n\s*\n)[^])*?[^\s*])\1(?!\*)|((?<=\S|^)\*(?!\*)|\*(?=\s|$))|\*+/gm, (all, mark: string | undefined, words: string, lone?: string) => (lone ? hidden('*') : !mark ? all : mark === '***' ? `**_${withoutLoneStars(words)}_**` : mark + withoutLoneStars(words) + mark))
const LINK = /\[((?:[^[\]]|\[[^[\]]*\])+)\]\(\s*<?((?:[^()<>\s]|\([^()\s]*\))+)>?(?:\s+"[^"]*")?\s*\)/g

/**
 * Markdown the way the editor of the admin reads it whole. By itself it knows a list within a list only by four spaces for
 * every step, a quotation only as one line, and a link only without brackets in its words or its address.
 */
export function forEditor(markdown: string): string {
  const steps: number[] = []
  let quoted = false
  const lines = markdown.replace(/\\([!-/:-@[-`{-~])/g, (_, c) => hidden(c)).split('\n').map((line, i, all) => {
    const goesOn = quoted
    quoted = /^\s*>\s*\S/.test(line)
    if (/^[\s>]*$/.test(line)) return ''
    if (/^\s*([*_-])(\s*\1){2,}\s*$/.test(line)) return '---'
    if (quoted && goesOn) return line.replace(/^\s*>\s*/, '')
    const [, space, sign, words] = /^(\s*)([-*+]|\d+[.)])(\s.*)$/.exec(line) ?? []
    if (!sign) { if (/^\S/.test(line)) steps.length = 0; return line }
    // “… until\n1980. After that …” goes on with its text. Only the first item of a list can stand right under one.
    if (/^(?!1[.)]$)\d/.test(sign) && !steps.length && all[i - 1]?.trim()) return space + sign.slice(0, -1) + hidden(sign.slice(-1)) + words
    const at = space.replace(/\t/g, '    ').length
    while (steps.length && steps[steps.length - 1] >= at) steps.pop()
    steps.push(at)
    return '    '.repeat(steps.length - 1) + (/\d/.test(sign) ? sign.replace(')', '.') : '-') + words
  })
  return withoutLoneStars(lines.join('\n')).replace(LINK, (_, words: string, to: string) => `[${words.replace(/[[\]]/g, hidden)}](${to.replace(/\(/g, '%28').replace(/\)/g, '%29')})`)
}

/** A cell holds plain words: the words of a link stay, and the marks for bold and slanted go. */
const plain = (s: string): string => { const t = s.replace(LINK, '$1').replace(/(?<![\w*])(\*\*|\*|__|_|~~)(?=\S)(.*?\S)\1(?![\w*])/g, '$2'); return t === s ? s : plain(t) }
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => plain(c.trim()))
/** A long text as sections. Its tables stand between its texts, because the text editor has none. */
export function sectionsOf(markdown: string): Section[] {
  const out: Section[] = [], lines = forEditor(markdown).split('\n')
  let text: string[] = []
  const close = () => { const body = text.join('\n').trim(); if (body) out.push({ block: 'richText', body }); text = [] }
  for (let i = 0; i < lines.length; i++) {
    const beneath = lines[i + 1] ?? ''
    if (!lines[i].includes('|') || !beneath.includes('|') || !/^[\s|]*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(beneath)) { text.push(lines[i]); continue }
    close()
    const [corner, ...columns] = cells(lines[i]), rows: string[][] = []
    for (i += 2; lines[i]?.includes('|'); i++) rows.push(cells(lines[i]))
    i--
    out.push({ block: 'comparisonTable', corner, columns: columns.map((label) => ({ label })), rows: rows.map(([label, ...rest]) => ({ label, cells: rest.map((value) => ({ value })) })) })
  }
  close()
  return out
}

/** Marks that somebody would see: Markdown the editor does not know, or that does not close, and any at all in a box for plain words. */
const MARKS = new RegExp([
  String.raw`(?:^|\n)\s*(?:[>|]|(?:[-+]|\d+\)|\[[ x]\])(?!\S))|(?:\s-|\|)\s*$`, // a line of a quotation, a table or a list
  String.raw`(?<!\S)(?:#{1,6}|-{2,})(?!\S)|[_~=]{2,}|[*\`\\]|(?<![\w/])_\S|\S_(?!\w)`, // headings and lines, code, bold, slanted and struck words
  String.raw`!\[|\[\^|\](?:[([]|\s+\((?:\/|#|(?:https?|mailto|tel):)|:\s*(?:https?:|\/|<))`, // pictures, footnotes and links
  String.raw`<\/?[a-z!][^>]*>|&(?:#\w+|[a-z]{2,8});`, // the language of web pages
].join('|'), 'i')
const KNOWN_MARKS = 'A running text can have headings with ## and ###, **bold**, *slanted* and ~~struck~~ words, lists with - or 1., a quotation with >, a line with --- between two empty lines, links as [words](address) and, in an article, tables. A mark with a backslash before it is shown as it is. Every other box takes plain words.'
type Node = { type?: string; text?: string; children?: Node[] }
const isWords = (n: Node) => n.type === 'text' || n.type === 'link' || n.type === 'autolink'
const wordsOf = (n: Node): string => n.text ?? (n.type === 'linebreak' ? '\n' : (n.children ?? []).map(wordsOf).join(''))
/** The words of every paragraph, heading, line of a list and quotation. */
const paragraphs = (n: Node): string[] => (n.children?.some(isWords) ? [wordsOf(n)] : (n.children ?? []).flatMap(paragraphs))

/** A running text. It takes the form of the editor only when it is written, because that form has a new number in it every time. */
class Running { constructor(readonly markdown: string) {} }
export type Picture = { id: number; film: boolean }
type Lists = 'faqs' | 'journal'
type Ways = {
  /** The film or the photograph with this name. The other one is found as well, when only that is there. */
  picture: (name: string, film: boolean) => Picture | undefined
  /** The number of a question or an article, nothing as long as it has no entry, and undefined when the files do not hold it. */
  entry: (list: Lists, key: string) => number | null | undefined
}
/** What the files call a box that has another name in the admin. */
const CALLED: Record<string, string> = { questions: 'faqs', ids: 'articles', related: 'relatedArticles' }
/** Boxes that are emptied when a text no longer fills them. The others hold a choice, and have one already before anybody makes it. */
const EMPTIED = ['text', 'textarea', 'email', 'number', 'date', 'array', 'richText', 'upload', 'group', 'tab']

/**
 * Puts the texts into the boxes of the admin. Whatever has no box there, is no choice that a box offers, or would be seen with
 * marks in it, is noted in `wrong`. Pictures that are not in the library yet are noted in `away`, and in `unfit` a film where a photograph belongs.
 */
export async function formsOf(config: SanitizedConfig, { picture, entry }: Ways) {
  const editorConfig = await editorConfigFactory.fromEditor({ config, editor }), wrong: string[] = [], away: string[] = [], unfit: string[] = []
  const written = (markdown: string) => convertMarkdownToLexical({ editorConfig, markdown })
  const boxes = (collection: string) => config.collections.find((c) => c.slug === collection)!.flattenedFields
  const sections = (boxes('pages').find((f) => f.name === 'layout') as unknown as { blocks: FlattenedBlock[] }).blocks
  const marked = (text: string, at: string) => {
    const found = MARKS.exec(text.replace(/(https?:\/\/)([^\s<>]+)/gi, (_, a, b) => a + 'x'.repeat(b.length)))
    if (found) wrong.push(`${at}: the marks in “${shown(text.slice(Math.max(0, found.index - 20), found.index + 40)).replace(/\s+/g, ' ').trim()}” would be seen.`)
  }

  function filled(f: FlattenedField, name: string, v: unknown, at: string): unknown {
    const no = (why: string) => { wrong.push(`${at}: “${name}” ${why}.`); return null }
    const list = () => (Array.isArray(v) ? (v as unknown[]) : (no('has to be a list'), []))
    if (f.type === 'group' || f.type === 'tab') return within(f.flattenedFields, v ?? {}, `${at}, ${name}`, true)
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return 'required' in f && f.required ? no('is empty') : null
    switch (f.type) {
      case 'text': case 'textarea': case 'email': {
        const many = f.type === 'text' && f.hasMany, all = many ? list() : [v]
        if (!all.every((x) => typeof x === 'string' || typeof x === 'number')) return no('has to be words')
        const said = all.map(String), most = 'maxLength' in f ? f.maxLength : undefined
        for (const s of said) {
          if (most && s.length > most) no(`has ${s.length} characters, and ${most} is the most`)
          if (!/(url|link)$/i.test(f.name)) marked(withoutLoneStars(s), `${at}, ${name}`)
        }
        return many ? said : said[0]
      }
      case 'richText': {
        if (typeof v !== 'string') return no('has to be words')
        const markdown = forEditor(v)
        for (const p of paragraphs(written(markdown).root as Node)) marked(p, at)
        return new Running(markdown)
      }
      case 'select': {
        const may = f.options.map((o) => (typeof o === 'string' ? o : o.value)), other = (f.hasMany ? list() : [v]).find((x) => !may.includes(x as string))
        return other === undefined ? v : no(`can be ${may.join(', ')}, and not “${other}”`)
      }
      case 'checkbox': return typeof v === 'boolean' ? v : no('has to be true or false')
      case 'number': return typeof v === 'number' ? v : no('has to be a number')
      case 'date': { const day = new Date(`${v}T12:00:00.000Z`); return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(String(v)) ? day.toISOString() : no('has to be a day such as 2026-05-19') }
      case 'upload': {
        if (typeof v !== 'string' || f.relationTo !== 'media') return no('has to be the name of a picture')
        const file = picture(v, f.name === 'film')
        if (!file) { away.push(v); return null }
        if (file.film ? f.name !== 'poster' : f.name !== 'film') return file.id
        unfit.push(file.film ? `“${v}” is a film, and a photograph belongs in its place.` : `“${v}” is a photograph, and a film belongs in its place.`)
        return null
      }
      case 'relationship': {
        const to = f.relationTo
        if (to !== 'faqs' && to !== 'journal') return no('is chosen in the admin')
        return list().flatMap((key) => {
          const id = entry(to, String(key))
          if (id === undefined) wrong.push(`${at}: there is no ${to === 'faqs' ? 'question' : 'article'} “${key}”.`)
          return id ?? []
        })
      }
      case 'array': {
        const rows = list(), [first] = f.flattenedFields
        if (f.maxRows && rows.length > f.maxRows) no(`holds ${rows.length}, and ${f.maxRows} is the most`)
        // A line with one box is written as its words. A line whose picture is not there yet waits for it.
        return rows.map((r, i) => within(f.flattenedFields, typeof r === 'string' ? { [first.name]: r } : r, `${at}, ${name} ${i + 1}`)).filter((r) => first.type !== 'upload' || r[first.name])
      }
      default: return no('is written in the admin')
    }
  }
  /** The boxes of a form. Those that have to be filled are asked for, and with `every` each one that is left out is emptied: an earlier run may have filled it. */
  function within(fields: FlattenedField[], given: unknown, at: string, every = false): Row {
    if (!isRow(given)) { wrong.push(`${at}: it has to stand in { }, each box with its name.`); return {} }
    const asked = fields.filter((f) => !f.admin?.hidden && (every ? EMPTIED.includes(f.type) && !['slug', 'sortOrder'].includes(f.name) : 'required' in f && f.required)).map((f) => [f.name, undefined])
    return Object.fromEntries(Object.entries({ ...Object.fromEntries(asked), ...given }).flatMap(([name, v]) => {
      const f = fields.find((x) => x.name === (CALLED[name] ?? name) && !x.admin?.hidden)
      if (!f) wrong.push(`${at}: it has no box “${name}”.`)
      return f ? [[f.name, filled(f, name, v, at)]] : []
    }))
  }

  const section = (given: unknown, at: string): Row => {
    const { block, entries, ...rest } = (isRow(given) ? given : {}) as Section, form = sections.find((b) => b.slug === block)
    if (!form) { wrong.push(`${at}: ${block ? 'there is no such section' : 'it needs the name of its section under “block”'}.`); return {} }
    const out: Row = { blockType: block, ...within(form.flattenedFields, { ...rest, ...(entries && !isAtOnce(block) ? { entries } : {}) }, at) }
    if ('mode' in rest && rest.mode !== 'all' && LISTED.includes(block)) wrong.push(`${at}: “mode” can only be all. Which of them are shown is chosen in the admin.`)
    // A table is drawn as wide as its heading.
    const wide = (out.columns as Row[] | null)?.length ?? 0, long = ((out.rows ?? []) as Row[]).map((r) => ((r.cells ?? []) as Row[]).length)
    if (block === 'comparisonTable' && (!wide || !long.length)) wrong.push(`${at}: a table needs a second column, and a row beneath its heading.`)
    if (block === 'comparisonTable' && wide && long.some((n) => n > wide)) wrong.push(`${at}: a row of the table has more cells than its heading.`)
    return out
  }
  /** The boxes as they are written: running texts in the form of the editor, and what was hidden from it in its place again. */
  function finished(v: unknown): unknown {
    if (v instanceof Running) return finished(written(v.markdown))
    return typeof v === 'string' ? shown(v) : Array.isArray(v) ? v.map(finished) : isRow(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, finished(x)])) : v
  }
  return {
    wrong, away, unfit, section, finished,
    question: (q: object, at: string) => within(boxes('faqs'), q, at, true),
    /** The dates and techniques a page writes out. They are entries of their own, known by their words. */
    entries: ({ path: at, blocks }: PageText) => blocks.filter(isRow).flatMap(({ block, entries }) => (!isAtOnce(block) || !entries ? [] : [entries].flat().map((e, i) => {
      const { text, media, ...rest } = (isRow(e) ? e : {}) as Row
      const data = within(boxes(block), block === 'timeline' ? { ...rest, text, media } : { ...rest, explanation: text, ...(picture(String(media), false)?.film ? { film: media } : { photographs: media && [media] }) }, `${at}, ${block} ${i + 1}`, true)
      return { list: block, key: String(block === 'timeline' ? `${data.year}/${data.title}` : data.name).toLowerCase(), data }
    }))),
    article: (a: ArticleText, at: string): Row => {
      if (!a.body) wrong.push(`${at}: “body” is empty.`)
      return { ...within(boxes('journal'), without(a, 'slug body faqs file'), at, true), slug: a.slug, layout: sectionsOf(String(a.body ?? '')).map((s) => section(s, at)) }
    },
    policy: (p: PolicyText, at: string): Row => {
      if (!p.summary) wrong.push(`${at}: “summary” is empty.`)
      if (sectionsOf(String(p.body ?? '')).some((s) => s.block !== 'richText')) { wrong.push(`${at}: a policy has no room for a table.`); return {} }
      return { ...within(boxes('policies'), without(p, 'slug file'), at, true), slug: p.slug }
    },
    page: (p: PageText, boutique?: Row): Row => {
      const rest = without(p, `path blocks next file facts sources media sequence${boutique ? ' title' : ''}`)
      return {
        ...within(boxes(boutique ? 'boutiques' : 'pages'), { ...rest, ...boutique }, boutique ? `${p.path} with boutiques.json` : p.path, true),
        slug: p.path.slice(1), layout: p.blocks.map((b, i) => section(b, `${p.path}, section ${i + 1}${b?.block ? ` (${b.block})` : ''}`)),
      }
    },
  }
}

/** The boxes of a question, without what only the files know of it. */
export const asQuestion = (q: QuestionText) => without(q, 'id heldBack facts sources pages')

/** What is wrong with the texts themselves. */
export async function mistakesIn({ pages, articles, policies, questions, boutiques }: Texts, config: SanitizedConfig): Promise<string[]> {
  const known = { faqs: new Set(questions.map((q) => String(q.id))), journal: new Set(articles.map((a) => a.slug)) }
  const form = await formsOf(config, { picture: () => undefined, entry: (list, key) => (known[list].has(key) ? null : undefined) }), out = form.wrong
  const twice = (what: string, names: unknown[]) => { for (const n of new Set(names.filter((x, i) => x && names.indexOf(x) !== i))) out.push(`${what} ${n} is there twice.`) }
  twice('The address', [...pages.map((p) => p.path), ...policies.map((p) => p.slug && `/${p.slug}`), ...articles.map((a) => a.slug && `/journal/${a.slug}`)])
  twice('The question', questions.map((q) => q.id))
  /** An address in the form the site gives it, that the site does not answer itself. */
  const address = (at: string, list: string, before: string, slug: unknown) => {
    const right = (list === 'journal' ? slugify : rootSlug)(String(slug ?? ''), TYPED_MAX)
    const why = !slug || slug !== right ? `its address has to have small letters, figures and hyphens only${right ? `, such as ${before}${right}` : ''}.` : list !== 'journal' ? reservedProblem(right, list) : LIST_RESERVED.includes(right) ? `The address /journal/${right} is already used by the site itself. Choose another.` : null
    if (why) out.push(`${at}: ${why}`)
  }

  const dates = new Map<string, string>()
  for (const p of pages) {
    const at = typeof p.path === 'string' && p.path ? p.path : (p.file ?? 'A page'), boutique = boutiques[at.slice(1)]
    if (at !== '/') address(at, boutique ? 'boutiques' : 'pages', '/', at.startsWith('/') ? at.slice(1) : null)
    if (!Array.isArray(p.blocks)) { out.push(`${at}: “blocks” has to be the list of its sections.`); continue }
    form.page({ ...p, path: at }, boutique)
    if (p.whenEmpty && !['/shop', '/journal'].includes(at)) out.push(`${at}: only the Boutique and the Journal have words for an empty list.`)
    if (p.next) form.section({ block: 'callToAction', ...p.next }, `${at}, next`)
    for (const { list, key, data } of form.entries({ ...p, path: at })) {
      const said = JSON.stringify(data), before = dates.get(`${list}/${key}`)
      if (before && before !== said) out.push(`${at}: “${key.replace('/', ', ')}” stands on another page in other words.`)
      dates.set(`${list}/${key}`, said)
    }
  }
  for (const p of policies) {
    const at = p.slug ? `policies/${p.slug}` : (p.file ?? 'A policy')
    address(at, 'policies', '', p.slug)
    form.policy(p, at)
  }
  for (const q of questions) {
    const at = `questions.json, ${q.id ?? 'a question without an id'}`
    if (!q.id) out.push(`${at}: a page names it by its id.`)
    form.question(asQuestion(q), at)
  }
  for (const a of articles) {
    const at = a.slug ? `journal/${a.slug}` : (a.file ?? 'An article'), asked = a.faqs ?? []
    address(at, 'journal', '', a.slug)
    form.article(a, at)
    if (!Array.isArray(asked) || !asked.every(isRow)) { out.push(`${at}: “faqs” has to be a list, with each question in { }.`); continue }
    twice(`${at}: the question`, asked.map((q) => q.question))
    for (const [i, q] of asked.entries()) form.question(q, `${at}, question ${i + 1}`)
  }
  for (const [slug, b] of Object.entries(boutiques)) if (!isRow(b) || !pages.some((p) => p.path === `/${slug}`)) out.push(`boutiques.json: ${isRow(b) ? `there is no page /${slug}` : `“${slug}” has to stand in { }`}.`)
  return out.some((m) => m.endsWith('would be seen.')) ? [...out, KNOWN_MARKS] : out
}
