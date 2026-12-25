import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { APIError, type CollectionSlug, createLocalReq, type Field, type Payload } from 'payload'
import { editor } from '@/fields/editor'
import { checkPublishable } from '@/hooks/publishRules'
import { entryAt, PREFIX } from './addresses'

/**
 * Texts that were prepared outside the admin are put into it as drafts. There the house reads them, changes them and
 * publishes them. They lie in a folder that is never part of this repository:
 *
 *   pages/*.json     one page each: { path, title, kicker, introduction, seo: { title, description },
 *                    blocks: [{ block, … }], next: { label, action, link } }, and for /shop and /journal
 *                    whenEmpty: { title, text }, shown in place of the list as long as nothing is in it
 *   journal/*.json   one article each: { slug, title, summary, directAnswer, body, takeaways, faqs: [{ question, answer }],
 *                    sources: [{ title, url }], category, tags, related, publishedOn }
 *   policies/*.json  one policy each: { slug, title, summary, body }
 *   questions.json   { questions: [{ id, category, question, answer, detail }] }: a page names them by their id
 *   boutiques.json   { kochi: { name, streetAddress, …, hours } }: a page with that address is the text of that boutique
 *
 * Running texts are written in Markdown. A picture is named by the beginning of its file's name, “heritage-1” for
 * heritage-1.jpg. Until it is in the library its box stays empty, and the next run fills it.
 *
 * Nothing goes on the site by this, and nobody's work is written over: whatever somebody in the house has written,
 * changed, published or put into the trash is left as it is.
 */
type Row = Record<string, unknown>
type Section = Row & { block: string }
type PageText = { path: string; title: string; kicker?: string; introduction?: string; whenEmpty?: { title?: string; text?: string }; seo?: Row; blocks: Section[]; next?: { label: string; action: string; link?: string } }
type ArticleText = { slug: string; title: string; summary: string; directAnswer: string; body: string; takeaways?: string[]; faqs?: { question: string; answer: string }[]; sources?: Row[]; category?: string; tags?: string[]; related?: string[]; publishedOn?: string }
type PolicyText = { slug: string; title: string; summary: string; body: string }
type QuestionText = { id: string; category?: string; question: string; answer: string; detail?: string; heldBack?: string }
export type Texts = { pages: PageText[]; articles: ArticleText[]; policies: PolicyText[]; questions: QuestionText[]; boutiques: Record<string, Row> }

/** The boxes a prepared section may fill, by the name of the section. */
const BOXES: Record<string, string[]> = {
  richText: ['body'], imageText: ['heading', 'body', 'media', 'mediaSide'], image: ['media'], imagePair: ['first', 'second'], gallery: ['style', 'items'], film: ['film', 'poster', 'loop'],
  scrollSequence: ['heading', 'steps'], processSteps: ['heading', 'text', 'steps'], beforeAfter: ['heading', 'before', 'beforeLabel', 'after', 'afterLabel'], specTable: ['heading', 'rows'],
  comparisonTable: ['heading', 'corner', 'columns', 'rows'], facts: ['heading', 'show'], faqGroup: ['heading', 'questions'], timeline: ['heading', 'entries'], people: ['heading'], techniques: ['heading', 'entries'],
  pieceSelection: ['heading', 'mode'], journalSelection: ['heading', 'mode', 'ids'], bridalSelection: ['heading', 'mode'], commissionSelection: ['heading', 'mode'], boutiqueCard: [], map: [],
  callToAction: ['heading', 'text', 'action', 'label', 'link'], enquiryForm: ['heading', 'text', 'context'], pullQuote: ['quote', 'attribution'], divider: [],
}
const EVERYWHERE = ['block', 'caption', 'credit', 'width', 'alignment', 'tone']
/** Boxes that hold the name of a picture. */
const PICTURES = ['media', 'first', 'second', 'film', 'poster', 'before', 'after']
/** Lists with drafts, and two without: what is entered there is there at once. */
const DRAFTS = ['faqs', 'journal', 'pages', 'policies', 'boutiques'] as const, AT_ONCE = ['timeline', 'techniques'] as const
type Drafted = (typeof DRAFTS)[number]
type AtOnce = (typeof AT_ONCE)[number]

export async function readTexts(folder: string): Promise<Texts> {
  const json = async (name: string) => { try { return JSON.parse(await readFile(path.join(folder, name), 'utf8')) } catch (e) { throw new Error(`${name}: ${(e as Error).message}`) } }
  const there = new Set(await readdir(folder))
  const all = async (sub: string) => (there.has(sub) ? Promise.all((await readdir(path.join(folder, sub))).filter((f) => f.endsWith('.json')).sort().map((f) => json(`${sub}/${f}`))) : [])
  const texts = { pages: await all('pages'), articles: await all('journal'), policies: await all('policies'), questions: there.has('questions.json') ? (await json('questions.json')).questions : [], boutiques: there.has('boutiques.json') ? await json('boutiques.json') : {} }
  if (!texts.pages.length && !texts.articles.length && !texts.policies.length && !texts.questions.length) throw new Error(`There are no texts in ${folder}.`)
  return texts
}

/** What is wrong with the files themselves. As long as there is anything, nothing is loaded. */
export function mistakesIn({ pages, articles, policies, questions, boutiques }: Texts): string[] {
  const out: string[] = [], known = new Set(questions.map((q) => q.id)), written = new Set(articles.map((a) => a.slug))
  const twice = (what: string, names: string[]) => { for (const n of new Set(names.filter((x, i) => names.indexOf(x) !== i))) out.push(`${what} ${n} is there twice.`) }
  twice('The address', [...pages.map((p) => p.path), ...policies.map((p) => `/${p.slug}`), ...articles.map((a) => `/journal/${a.slug}`)])
  twice('The question', questions.map((q) => q.id))
  for (const p of pages) {
    if (!p.title || !/^\/[a-z0-9/-]*$/.test(p.path ?? '')) out.push(`${p.path ?? 'A page'}: it needs a title and an address.`)
    if (String(p.seo?.title ?? '').length > 70 || String(p.seo?.description ?? '').length > 200) out.push(`${p.path}: the text for search engines is too long.`)
    if (p.whenEmpty && p.path !== '/shop' && p.path !== '/journal') out.push(`${p.path}: only the Boutique and the Journal have words for an empty list.`)
    else for (const k of Object.keys(p.whenEmpty ?? {})) if (k !== 'title' && k !== 'text') out.push(`${p.path}: the words for an empty list have no box “${k}”.`)
    for (const [i, b] of (p.blocks ?? []).entries()) {
      const at = `${p.path}, section ${i + 1} (${b.block})`
      if (!BOXES[b.block]) { out.push(`${at}: there is no such section.`); continue }
      for (const k of Object.keys(b)) if (![...EVERYWHERE, ...BOXES[b.block]].includes(k)) out.push(`${at}: it has no box “${k}”.`)
      for (const q of (b.block === 'faqGroup' ? (b.questions ?? []) : []) as string[]) if (!known.has(q)) out.push(`${at}: there is no question “${q}”.`)
      for (const a of (b.ids ?? []) as string[]) if (!written.has(a)) out.push(`${at}: there is no article “${a}”.`)
    }
  }
  for (const p of policies) {
    for (const k of ['slug', 'title', 'summary', 'body'] as const) if (!p[k]) out.push(`policies/${p.slug}: “${k}” is empty.`)
    if (sectionsOf(p.body ?? '').some((s) => s.block !== 'richText')) out.push(`policies/${p.slug}: a policy has no room for a table.`)
  }
  for (const q of questions) if (!q.id || !q.question || !q.answer) out.push(`questions.json, ${q.id ?? 'a question without an id'}: it needs a question and an answer.`)
  for (const a of articles) {
    for (const k of ['slug', 'title', 'summary', 'directAnswer', 'body'] as const) if (!a[k]) out.push(`journal/${a.slug}: “${k}” is empty.`)
    for (const r of a.related ?? []) if (!written.has(r)) out.push(`journal/${a.slug}: there is no article “${r}”.`)
  }
  for (const b of Object.keys(boutiques)) if (!pages.some((p) => p.path === `/${b}`)) out.push(`boutiques.json: there is no page /${b}.`)
  return out
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
/** A cell holds plain words: the words of a link stay, and the marks for bold and italic go. */
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*?|`/g, '')
/** A long text as sections. Its tables stand between its texts, because the text editor has none. */
export function sectionsOf(markdown: string): Section[] {
  const out: Section[] = [], lines = markdown.split('\n')
  let text: string[] = []
  const close = () => { const body = text.join('\n').trim(); if (body) out.push({ block: 'richText', body }); text = [] }
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('|') || !/^\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) { text.push(lines[i]); continue }
    close()
    const [corner, ...columns] = cells(plain(lines[i])), rows: string[][] = []
    for (i += 2; lines[i]?.startsWith('|'); i++) rows.push(cells(plain(lines[i])))
    i--
    out.push({ block: 'comparisonTable', corner, columns: columns.map((label) => ({ label })), rows: rows.map(([label, ...rest]) => ({ label, cells: rest.map((value) => ({ value })) })) })
  }
  close()
  return out
}

/** A running text. It takes the form of the editor only when it is written, because that form has a new number in it every time. */
class Running { constructor(readonly markdown: string) {} }
const markOf = (value: unknown) => createHash('sha256').update(JSON.stringify([1, value])).digest('hex').slice(0, 12)
/** What stands in an entry of the two lists without drafts. They do not note who saved them, so their words have to tell whether somebody has. */
const inside = (kind: AtOnce, d: Row) => (kind === 'timeline' ? [d.year, d.title, d.text, d.media] : [d.name, d.explanation, ((d.photographs ?? []) as Row[]).map((p) => p.item), d.film]).map((v) => v ?? null)

export type Report = { made: string[]; renewed: string[]; same: string[]; left: { what: string; why: string }[]; waits: { what: string; for: string[] }[] }
type Known = { id: number; mark: string; byHand: boolean; live: boolean; trashed: boolean }

/**
 * Puts the texts into the admin, or only says what it would do as long as `write` is not set. It can be run again: what has
 * not changed is not written a second time.
 */
export async function loadTexts(payload: Payload, texts: Texts, { write = false } = {}): Promise<Report> {
  const mistakes = mistakesIn(texts)
  if (mistakes.length) throw new Error(`Nothing was loaded.\n${mistakes.join('\n')}`)
  const report: Report = { made: [], renewed: [], same: [], left: [], waits: [] }
  const req = await createLocalReq({}, payload)
  const editorConfig = await editorConfigFactory.fromEditor({ config: payload.config, editor })
  const words = (markdown: unknown) => (markdown ? new Running(String(markdown)) : undefined)
  const finished = (v: unknown): unknown => (v instanceof Running ? convertMarkdownToLexical({ editorConfig, markdown: v.markdown })
    : Array.isArray(v) ? v.map(finished) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, finished(x)])) : v)

  // What an earlier run has made, and whether somebody in the house has had it in hand since.
  const known = new Map<string, Known>()
  const made = async (collection: Drafted | AtOnce, draft: boolean) => (await payload.find({ collection: collection as 'pages', draft, where: { prepared: { exists: true } }, pagination: false, depth: 0, trash: true })).docs as unknown as (Row & { id: number })[]
  for (const collection of DRAFTS) {
    const live = new Set((await made(collection, false)).filter((d) => d._status === 'published').map((d) => d.id))
    for (const d of await made(collection, true)) {
      const [key, mark] = String(d.prepared).split(' ')
      known.set(`${collection}/${key}`, { id: d.id, mark, byHand: Boolean(d.savedBy), live: live.has(d.id), trashed: Boolean(d.deletedAt) })
    }
  }
  for (const kind of AT_ONCE) for (const d of await made(kind, false)) {
    const [key, mark] = String(d.prepared).split(' ')
    known.set(`${kind}/${key}`, { id: d.id, mark, byHand: markOf(inside(kind, d)) !== mark, live: false, trashed: Boolean(d.deletedAt) })
  }
  const pictures = (await payload.find({ collection: 'media', pagination: false, depth: 0, select: { filename: true } })).docs
  /** The picture whose file has this name, with nothing but a number and its ending after it. */
  const picture = (name: unknown) => (name ? pictures.find((m) => new RegExp(`^${String(name).replace(/[^\w-]/g, '')}(-\\d+)?\\.[a-z0-9]+$`, 'i').test(m.filename ?? '')) : undefined)
  const lacking = (value: unknown) => { const names = [...new Set(namesIn(value))].filter((n) => !picture(n)); return names.length ? [`Not in the library yet: ${names.join(', ')}.`] : [] }
  const ids = (collection: Drafted, keys: unknown) => ((keys ?? []) as string[]).map((k) => known.get(`${collection}/${k}`)).filter((k) => k && !k.trashed).map((k) => k!.id)

  /** What is written and what would keep it from being published, to be asked for once everything is there. */
  const asked: { collection: Drafted; key: string; what: string; data: Row; wants: string[] }[] = []
  /** Writes one entry, or notes why it is left alone. One that is refused does not keep the others from being written. */
  const put = async (collection: Drafted | AtOnce, key: string, what: string, mark: string, data: Row, hold?: string) => {
    const had = known.get(`${collection}/${key}`)
    const why = had?.trashed ? 'it is in the trash' : had?.live ? 'it is on the site' : had?.byHand ? 'somebody in the house has written or changed it' : had?.mark === mark ? null : hold
    if (why) { report.left.push({ what, why }); return false }
    if (had?.mark === mark) { report.same.push(what); return true }
    const all = { ...(finished(data) as Row), prepared: `${key} ${mark}` } as never, draft = (DRAFTS as readonly string[]).includes(collection)
    try {
      const id = !write ? (had?.id ?? 0) : had ? (await payload.update({ collection: collection as 'pages', id: had.id, data: all, draft, req })).id : (await payload.create({ collection: collection as 'pages', data: all, draft, req })).id
      known.set(`${collection}/${key}`, { id: id as number, mark, byHand: false, live: false, trashed: false })
    } catch (e) {
      if (!(e instanceof APIError)) throw e
      report.left.push({ what, why: e.message })
      return false
    }
    report[had && had.mark !== 'new' ? 'renewed' : 'made'].push(what)
    return true
  }
  const draft = async (collection: Drafted, key: string, what: string, data: Row, wants: string[] = []) => {
    const all = { ...data, _status: 'draft' }
    if (await put(collection, key, what, markOf(all), all)) asked.push({ collection, key, what, data, wants })
  }

  // 1. Questions. Pages and articles name them.
  for (const q of texts.questions.filter((x) => x.heldBack)) report.left.push({ what: `Question: ${q.question}`, why: `it is held back. ${q.heldBack}` })
  const questions = [
    ...texts.questions.filter((q) => !q.heldBack).map((q, i) => ({ ...q, sortOrder: i + 1 })),
    ...texts.articles.flatMap((a) => (a.faqs ?? []).map((q, i) => ({ ...q, id: `${a.slug}/${i + 1}`, category: `Journal: ${a.title}`, detail: undefined, sortOrder: undefined }))),
  ]
  const typed = new Map((await payload.find({ collection: 'faqs', draft: true, pagination: false, depth: 0, select: { question: true, prepared: true } })).docs.filter((d) => !d.prepared).map((d) => [d.question, d.id]))
  for (const { id, question, answer, detail, category, sortOrder } of questions) {
    // Somebody has entered the same question by hand: theirs is the one the pages show.
    if (!known.has(`faqs/${id}`) && typed.has(question)) known.set(`faqs/${id}`, { id: typed.get(question)!, mark: '', byHand: true, live: false, trashed: false })
    await draft('faqs', id, `Question: ${question}`, { question, answer, detail: words(detail), category, sortOrder })
  }

  // 2. Dates and techniques. A page of the site that shows the list would show a new one at once, so then they are entered by hand.
  const live = async (collection: CollectionSlug) => (await payload.find({ collection: collection as 'pages', where: { _status: { equals: 'published' } }, pagination: false, depth: 0, select: { layout: true } })).docs
  const layouts = [await payload.findGlobal({ slug: 'home', depth: 0 }), ...(await Promise.all((Object.keys(PREFIX) as CollectionSlug[]).map(live))).flat()].map((d) => (d.layout ?? []) as unknown as Row[])
  const shown = (kind: AtOnce, id?: number) => layouts.some((l) => l.some((b) => b.blockType === kind && !b.hidden && (b.mode !== 'manual' || ((b[kind === 'timeline' ? 'entries' : 'techniques'] ?? []) as unknown[]).includes(id))))
  for (const { page, block } of texts.pages.flatMap((page) => (page.blocks ?? []).map((block) => ({ page, block })))) {
    const kind = AT_ONCE.find((k) => k === block.block)
    if (!kind) continue
    for (const e of (block.entries ?? []) as Row[]) {
      const what = kind === 'timeline' ? `Date: ${e.year}, ${e.title}` : `Technique: ${e.name}`, key = String(kind === 'timeline' ? `${e.year}/${e.title}` : e.name).toLowerCase().replace(/[^a-z0-9/]+/g, '-')
      const file = picture(e.media), film = file && /\.(mp4|mov|webm)$/i.test(file.filename ?? '') ? file.id : undefined
      const data: Row = kind === 'timeline' ? { year: e.year, title: e.title, text: e.text, media: file?.id } : { name: e.name, explanation: e.text, photographs: file && !film ? [{ item: file.id }] : [], film }
      try { await checkPublishable(req, payload.collections[kind].config.fields as Field[], data) } catch (x) {
        if (!(x instanceof APIError)) throw x
        report.waits.push({ what: `${page.path}: ${what}`, for: ['It is entered as soon as this is settled in the prepared text.', ...(x.data as { problems: string[] }).problems] })
        continue
      }
      await put(kind, key, what, markOf(inside(kind, data)), data, shown(kind, known.get(`${kind}/${key}`)?.id) ? 'a page of the site shows this list, and it would be seen there at once' : undefined)
    }
  }

  // 3. Articles. They point at one another, so each has to be there before the first one is written in full.
  for (const a of texts.articles) {
    if (known.has(`journal/${a.slug}`)) continue
    const own = await entryAt(payload, `/journal/${a.slug}`, req)
    if (own) { known.set(`journal/${a.slug}`, { id: own.id as number, mark: '', byHand: true, live: false, trashed: false }); continue }
    try {
      const id = write ? (await payload.create({ collection: 'journal', data: { title: a.title, slug: a.slug, prepared: `${a.slug} new`, _status: 'draft' } as never, draft: true, req })).id : 0
      known.set(`journal/${a.slug}`, { id: id as number, mark: 'new', byHand: false, live: false, trashed: false })
    } catch (e) { if (!(e instanceof APIError)) throw e } // The reason is noted when it is written in full.
  }
  const section = ({ block, body, questions: named, entries, ids: articles, items, steps, ...rest }: Section): Row => {
    const out: Row = { blockType: block, ...rest }
    for (const k of PICTURES) if (typeof out[k] === 'string') out[k] = picture(out[k])?.id
    if (body !== undefined) out.body = words(body)
    if (named) out.faqs = ids('faqs', named)
    if (articles) out.articles = ids('journal', articles)
    if (items) out.items = (items as string[]).map((i) => ({ item: picture(i)?.id })).filter((i) => i.item)
    if (steps) out.steps = (steps as Row[]).map((x) => ({ ...x, media: picture(x.media)?.id }))
    if (entries || block === 'people') out.mode = 'all'
    return out
  }
  for (const a of texts.articles) await draft('journal', a.slug, `/journal/${a.slug}`, {
    title: a.title, slug: a.slug, summary: a.summary, directAnswer: a.directAnswer, layout: sectionsOf(a.body).map(section), takeaways: (a.takeaways ?? []).map((text) => ({ text })), sources: a.sources ?? [],
    category: a.category, tags: a.tags ?? [], publishedOn: a.publishedOn ? `${a.publishedOn}T12:00:00.000Z` : undefined, faqs: ids('faqs', (a.faqs ?? []).map((_, i) => `${a.slug}/${i + 1}`)), relatedArticles: ids('journal', a.related),
  }, ['It needs an author, and under “Updated on” the day on which its new words go online.'])

  // 4. Pages, boutiques and policies.
  const taken = async (collection: Drafted, slug: string) => {
    if (known.has(`${collection}/${slug}`) || !(await entryAt(payload, `/${slug}`, req))) return false
    report.left.push({ what: `/${slug}`, why: 'there is already an entry with this address' })
    return true
  }
  for (const { slug, title, summary, body } of texts.policies) if (!(await taken('policies', slug))) await draft('policies', slug, `/${slug}`, { title, slug, summary, body: words(body) }, ['It needs, under “Last reviewed”, the day on which its wording was last checked.'])
  for (const p of texts.pages) {
    const slug = p.path.slice(1), boutique = texts.boutiques[slug], collection = boutique ? 'boutiques' : 'pages'
    if (!slug) { report.left.push({ what: 'Home', why: 'the home page has no drafts, and its words would be on the site at once. They are put in by hand' }); continue }
    if (await taken(collection, slug)) continue
    // A page that asks its visitor nothing ends with its next step. A boutique has its own invitation, and the card with both boutiques has their numbers already.
    const asks = boutique || !p.next || p.blocks.some((b) => ['callToAction', 'enquiryForm'].includes(b.block)) || (p.blocks.at(-1)?.block === 'boutiqueCard' && ['call', 'whatsapp', 'directions'].includes(p.next.action))
    const layout = [...p.blocks, ...(asks ? [] : [{ block: 'callToAction', ...p.next!, link: p.next!.link || undefined }])].map(section)
    await draft(collection, slug, p.path, { ...(boutique ?? { title: p.title, kicker: p.kicker, whenEmpty: p.whenEmpty }), slug, introduction: p.introduction, seo: p.seo, layout }, lacking(p.blocks))
  }

  // 5. What the rules for publishing would say now, when everything the texts point to is there.
  for (const { collection, key, what, data, wants } of asked) {
    const doc = write ? ((await payload.findByID({ collection, id: known.get(`${collection}/${key}`)!.id, draft: true, depth: 0, req })) as unknown as Row) : (finished(data) as Row)
    const wrong = await checkPublishable(req, payload.collections[collection].config.fields as Field[], doc, { restored: !write }).then(() => [], (e) => { if (e instanceof APIError) return (e.data as { problems: string[] }).problems; throw e })
    if (wants.length || wrong.length) report.waits.push({ what, for: [...wants, ...wrong] })
  }
  return report
}

/** The names of the pictures in prepared sections. */
function namesIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(namesIn)
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([k, v]) => (PICTURES.includes(k) && typeof v === 'string' ? [v] : k === 'items' && Array.isArray(v) ? (v as string[]) : namesIn(v)))
}
