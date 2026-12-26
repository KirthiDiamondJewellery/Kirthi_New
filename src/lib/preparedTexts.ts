import { createHash } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import { APIError, beforeChangeTraverseFields, type CollectionSlug, commitTransaction, createLocalReq, type Field, initTransaction, killTransaction, type Payload, type PayloadRequest, type ValidationFieldError, type Where } from 'payload'
import { checkPublishable } from '@/hooks/publishRules'
import { PREFIX } from './addresses'
import { oneAtATime } from './oneAtATime'
import { placeOf } from './placeOf'
import { asQuestion, AT_ONCE, type AtOnce, formsOf, type PageText, type Row, type Texts } from './preparedFiles'

/** Lists with drafts. What is entered in the two others, the dates and the techniques, is there at once. */
const DRAFTS = ['faqs', 'journal', 'pages', 'policies', 'boutiques'] as const
type Drafted = (typeof DRAFTS)[number]
type List = Drafted | AtOnce
type Entry = Row & { id: number }
const drafted = (list: List): list is Drafted => (DRAFTS as readonly string[]).includes(list)
/** What the report calls an entry: its address, or its words. */
const nameOf = (list: List, d: Row) => (list === 'faqs' ? `Question: ${d.question}` : list === 'timeline' ? `Date: ${d.year}, ${d.title}` : list === 'techniques' ? `Technique: ${d.name}` : PREFIX[list] + d.slug)

export const markOf = (value: unknown) => createHash('sha256').update(JSON.stringify([1, value])).digest('hex').slice(0, 12)
/** The mark of an article that is only there so that the others can point at it. */
const STUB = 'new'
/** What stands in a date or a technique. Their lists do not note who saved them, so the words have to tell whether somebody has. */
const inside = (list: AtOnce, d: Row) => (list === 'timeline' ? [d.year, d.title, d.text || null, d.media] : [d.name, d.explanation, ((d.photographs ?? []) as Row[]).map((p) => [p.item, p.caption || null, p.credit || null]), d.film])
/** The words of a question, a date or a technique, without what changes nothing in them. */
const plainly = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
/** The name of a file as it is compared: without its ending, and however somebody has written its capitals, spaces and accents. */
const fileOf = (name: string) => name.normalize('NFC').toLowerCase().replace(/\.(jpe?g|png|webp|avif|gif|heic|tiff?|mp4|mov|webm)$/, '').replace(/[\s_]+/g, '-')
const isFilm = (name: string) => /\.(mp4|mov|webm)$/i.test(name)
/** What a rule of the house finds wrong, one sentence for each. */
export const problemsOf = (ask: Promise<unknown>): Promise<string[]> => ask.then(() => [], (e) => { if (e instanceof APIError) return (e.data as { problems: string[] }).problems; throw e })

/** An entry as the texts find it. `why` says why it is left alone, and `out` that no page can show it. */
type Known = { id: number; mark: string; what?: string; why?: string; out?: boolean }
const ONLINE = 'it is on the site, or has been', CHANGED = 'somebody in the house has written or changed it', NEWER = 'What is prepared for it has changed since: put that in by hand'
export const TRASHED = 'it is in the trash', GONE = 'it has been deleted for good', backWhen = (named: string) => `${GONE}. It is made again when “${named}” is written behind “write”`

/** Why entries that were loaded are left alone from then on: somebody in the house has had them in hand. In a list without drafts only the trash tells. */
export async function inHand(req: PayloadRequest, list: CollectionSlug, docs: { id: number; deletedAt?: unknown }[]) {
  const { payload } = req, online = new Set<unknown>(), byHand = new Set<unknown>(), planned = new Set<string>()
  if (docs.length && payload.collections[list].config.versions?.drafts) {
    const { docs: versions } = await payload.findVersions({ collection: list as Drafted, where: { and: [{ parent: { in: docs.map((d) => d.id) } }, { or: [{ 'version._status': { equals: 'published' } }, { 'version.savedBy': { exists: true } }] }] }, select: { parent: true, version: { _status: true } }, pagination: false, depth: 0, trash: true, req })
    for (const v of versions) (v.version._status === 'published' ? online : byHand).add(v.parent)
    const { docs: plans } = await payload.find({ collection: 'payload-jobs', where: { and: [{ taskSlug: { equals: 'schedulePublish' } }, { completedAt: { exists: false } }] }, pagination: false, depth: 0, req })
    for (const j of plans) { const { doc } = (j.input ?? {}) as { doc?: { relationTo: string; value: unknown } }; if (doc?.relationTo === list) planned.add(String(doc.value)) }
  }
  return (d: { id: number; deletedAt?: unknown }) => (d.deletedAt ? TRASHED : online.has(d.id) ? ONLINE : planned.has(String(d.id)) ? 'a day is planned for it' : byHand.has(d.id) ? CHANGED : undefined)
}
/**
 * One short piece of work in the database, while nobody else who loads the same can write. What a rule of the house says
 * against it is the reason to leave that entry alone, and then nothing of the work stays.
 */
export async function alone<T>(req: PayloadRequest, things: 'texts' | 'pieces', what: string, work: () => Promise<T>): Promise<T | { why: string }> {
  try {
    await initTransaction(req)
    await oneAtATime(req, `prepared ${things}`)
    const done = await work()
    await commitTransaction(req)
    return done
  } catch (e) {
    await killTransaction(req)
    // A file store that is away says nothing against this one entry, and would not take the next one either.
    if (!(e instanceof APIError) || e.status === 503) throw new Error(`It stopped at “${what}”`, { cause: e })
    return { why: e.status === 423 ? `somebody has it open in the admin. Load the ${things} again later` : ((e.data as { errors?: ValidationFieldError[] } | null)?.errors?.map((x) => `${x.label ?? x.path}: ${x.message}`).join(' ') ?? e.message) }
  }
}
export type Report = { made: string[]; renewed: string[]; same: string[]; left: { what: string; why: string }[]; waits: { what: string; for: string[] }[]; over: string[] }

/**
 * Puts texts that were prepared outside the admin into it as drafts, or only says what it would do as long as `write` is
 * not set. There the house reads them, changes them and publishes them.
 *
 * Nothing goes on the site by this, and nobody's work is written over: what somebody in the house has written, changed,
 * planned, published or thrown away is left as it is, however often the texts are loaded. It can also be run again after it
 * was stopped in the middle, and what has not changed is not written a second time. What was deleted for good is made again
 * only when it is named in `again`.
 */
export async function loadTexts(payload: Payload, texts: Texts, { write = false, again = [] as string[] } = {}): Promise<Report> {
  const report: Report = { made: [], renewed: [], same: [], left: [], waits: [], over: [] }
  const req = await createLocalReq({}, payload)
  const find = async (collection: CollectionSlug, where: Where, more: { draft?: boolean; limit?: number; select?: Record<string, true> } = {}) => (await payload.find({ collection: collection as 'pages', where, pagination: false, depth: 0, sort: 'id', trash: true, req, ...more })).docs as unknown as Entry[]

  /** Entries of an earlier run as they stand now, with the reason to leave one alone: somebody in the house has had it in hand. */
  const standing = async (list: List, where: Where) => {
    const docs = await find(list, where, { draft: drafted(list) }), whyLeft = await inHand(req, list, docs)
    return new Map(docs.map((d): [string, Known] => {
      const prepared = String(d.prepared), cut = prepared.lastIndexOf(' '), mark = prepared.slice(cut + 1)
      const why = whyLeft(d) ?? (!drafted(list) && markOf(inside(list, d)) !== mark ? CHANGED : undefined)
      return [`${list}/${prepared.slice(0, cut)}`, { id: d.id, mark, what: nameOf(list, d), why, out: Boolean(d.deletedAt) }]
    }))
  }
  // Whatever was once made is noted beside the lists. What is not there any more has been thrown away, and the trash has been emptied since.
  const noted = new Set((await find('payload-kv', { key: { like: 'prepared/' } })).map((d) => String(d.key).slice('prepared/'.length)))
  const known = new Map([...noted].map((name): [string, Known] => [name, { id: 0, mark: '', why: GONE, out: true }]))
  for (const list of [...DRAFTS, ...AT_ONCE]) for (const [name, k] of await standing(list, { prepared: { exists: true } })) known.set(name, k)

  /** Questions, dates and techniques that somebody has entered by hand. The pages show those, and not a second one in the same words. */
  const typed = new Map<string, Known>()
  for (const list of ['faqs', ...AT_ONCE] as const) for (const d of await find(list, { prepared: { exists: false } }, { draft: drafted(list) })) typed.set(plainly(nameOf(list, d)), { id: d.id, mark: '', why: d.deletedAt ? 'one that somebody has entered by hand is in the trash' : 'somebody in the house has entered it by hand', out: Boolean(d.deletedAt) })
  /** Another entry with this address: on the site, waiting as a draft, or in the trash. */
  const holder = async (list: List, slug: unknown): Promise<Known | undefined> => {
    for (const c of list === 'journal' ? (['journal'] as const) : (['pages', 'policies', 'boutiques'] as const)) for (const draft of [true, false]) {
      const [d] = await find(c, { slug: { equals: slug } }, { draft, limit: 1 })
      if (d) return { id: d.id, mark: '', why: d.deletedAt ? 'an entry in the trash has this address' : 'there is already an entry with this address', out: Boolean(d.deletedAt) }
    }
  }
  /** Whether a page of the site shows this list, or this one entry of it. */
  const onSite = async (list: AtOnce, id?: number) => {
    const pages = [(await payload.findGlobal({ slug: 'home', depth: 0, req })) as unknown as Row]
    for (const c of Object.keys(PREFIX) as CollectionSlug[]) pages.push(...(await find(c, { _status: { equals: 'published' } }, { select: { layout: true, deletedAt: true } })))
    return pages.some((d) => !d.deletedAt && ((d.layout ?? []) as Row[]).some((b) => b.blockType === list && !b.hidden && (b.mode !== 'manual' || ((b[list === 'timeline' ? 'entries' : 'techniques'] ?? []) as unknown[]).includes(id))))
  }

  const pictures = (await payload.find({ collection: 'media', pagination: false, depth: 0, sort: 'id', select: { filename: true }, req })).docs.map((m) => ({ id: m.id, film: isFilm(m.filename ?? ''), file: fileOf(m.filename ?? '') }))
  const first = await formsOf(payload.config, { picture: () => undefined, entry: () => null })
  for (const p of texts.pages) { first.page(p, texts.boutiques[p.path.slice(1)]); first.entries(p) }
  for (const a of texts.articles) first.article(a, '')
  const wanted = new Set(first.away.map(fileOf))
  /**
   * The picture whose file has this name. A film and a photograph can have the same one. The library puts a number behind a
   * name that it has already, which is not to be taken for another picture of the texts.
   */
  const picture = (name: string, film: boolean) => {
    const file = fileOf(name), all = [...pictures.filter((m) => m.file === file), ...pictures.filter((m) => !wanted.has(m.file) && m.file.replace(/-\d+$/, '') === file)]
    return all.find((m) => m.film === (film || isFilm(name))) ?? all[0]
  }
  const held = new Set(texts.questions.filter((q) => q.heldBack).map((q) => `faqs/${q.id}`))
  const idOf = (name: string) => { const k = known.get(name); return !k || k.out || held.has(name) ? null : k.id }
  const form = await formsOf(payload.config, { picture, entry: (list, key) => idOf(`${list}/${key}`) })
  /** The pictures the last form had to do without. */
  const lacking = () => { const away = [...new Set(form.away.splice(0))]; return [...(away.length ? [`Not in the library yet: ${away.join(', ')}.`] : []), ...new Set(form.unfit.splice(0))] }

  const seen = new Set<string>()
  /**
   * Writes one entry, unless there is a reason to leave it alone. It is looked at once more right before, while nobody else
   * who loads texts can write: somebody may have opened it, or have changed it, since this began.
   */
  const save = async (list: List, key: string, mark: string, data: Row): Promise<'made' | 'renewed' | 'same' | { why: string }> => {
    const name = `${list}/${key}`, what = nameOf(list, data)
    const judge = async (e?: Known) => {
      if (e?.why === GONE) { if (!again.includes(what)) return { why: backWhen(what) } }
      else if (e?.why) return { why: e.mark && e.mark !== mark && !e.out ? `${e.why}. ${NEWER}` : e.why }
      else if (e && (e.mark === mark || mark === STUB)) return 'same' as const
      return !drafted(list) && (await onSite(list, e?.id)) ? { why: 'a page of the site shows this list, and it would be seen there at once' } : null
    }
    const now = async () => (await standing(list, { prepared: { contains: key.replaceAll('\\', '\\\\') } })).get(name)
    /** What somebody has entered in its place, unless somebody else who loads these texts has just made it. */
    const inItsPlace = async () => { const other = data.slug ? await holder(list, data.slug) : typed.get(plainly(what)); return other && ((await now()) ?? other) }
    seen.add(name)
    let had = known.get(name) ?? (await inItsPlace()), done: Awaited<ReturnType<typeof judge>> = await judge(had)
    if (!done && write) done = await alone(req, 'texts', what, async () => {
      const db = payload.db.sessions![String(await req.transactionID)].db as { execute: (q: unknown) => Promise<unknown> }
      // Somebody who saves this date or technique from here on waits until it is written, and has the last word.
      if (had?.id && !drafted(list)) await db.execute(sql`SELECT 1 FROM ${sql.identifier(list)} WHERE id = ${had.id} FOR UPDATE`)
      had = (await now()) ?? (had && !had.out ? { id: 0, mark: '', why: GONE, out: true } : await inItsPlace())
      const left = await judge(had)
      if (!left) {
        const all = { ...(form.finished(data) as Row), prepared: `${key} ${mark}` } as never, draft = drafted(list)
        const saved = (had?.id ? await payload.update({ collection: list as 'pages', id: had.id, data: all, draft, overrideLock: false, req }) : await payload.create({ collection: list as 'pages', data: all, draft, req })) as unknown as Entry
        if (data.slug && saved.slug !== data.slug) throw new APIError('there is already an entry with this address')
        // When somebody has saved this draft in the meantime, their words stay, and what was just written is taken back.
        const { why } = (await standing(list, { id: { equals: saved.id } })).get(name) ?? {}
        if (why) throw new APIError(`${why}. ${NEWER}`)
        if (!noted.has(name)) await payload.db.upsert({ collection: 'payload-kv', data: { key: `prepared/${name}`, data: {} }, where: { key: { equals: `prepared/${name}` } }, select: {}, req })
        known.set(name, { id: saved.id, mark })
      }
      return left
    })
    if (done ? had : !write) known.set(name, done ? had! : { id: had?.id || -1, mark })
    return done ?? (had?.id && had.mark !== STUB ? 'renewed' : 'made')
  }
  const put = async (list: List, key: string, mark: string, data: Row) => {
    const done = await save(list, key, mark, data)
    if (typeof done === 'string') report[done].push(nameOf(list, data))
    else report.left.push({ what: nameOf(list, data), why: done.why })
    return typeof done === 'string'
  }
  /** What is written as a draft, to be asked once everything is there what would keep it from being published. */
  const asked: { list: Drafted; key: string; data: Row; wants: string[] }[] = []
  const draft = async (list: Drafted, key: string, boxes: Row) => {
    const data = { ...boxes, _status: 'draft' }, wants = lacking()
    // Two days that only the house knows, and that the admin does not ask for.
    if (list === 'journal' && !boxes.updatedOn) wants.unshift('Write under “Updated on” the day on which its new words go online.')
    if (list === 'policies' && !boxes.lastReviewed) wants.unshift('Write under “Last reviewed” the day on which its wording was last checked.')
    if (await put(list, key, markOf(data), data)) asked.push({ list, key, data, wants })
  }

  // 1. Questions. Pages and articles name them.
  for (const [i, q] of texts.questions.entries()) {
    if (q.heldBack) report.left.push({ what: nameOf('faqs', q), why: `it is held back. ${q.heldBack}` })
    else await draft('faqs', q.id, { ...form.question(asQuestion(q), ''), sortOrder: i + 1 })
  }
  const ofArticle = (a: { slug: string }, q: { question: string }) => `journal/${a.slug}/${q.question}`
  for (const a of texts.articles) for (const q of a.faqs ?? []) await draft('faqs', ofArticle(a, q), form.question({ ...q, category: `Journal: ${a.title}` }, ''))

  // 2. Dates and techniques. A page of the site that shows their list would show a new one at once, so then they are entered by hand.
  for (const p of texts.pages) for (const { list, key, data } of form.entries(p)) {
    if (seen.has(`${list}/${key}`)) continue
    seen.add(`${list}/${key}`)
    const problems = await problemsOf(checkPublishable(req, payload.collections[list].config.fields as Field[], data))
    if (problems.length) report.waits.push({ what: `${p.path}: ${nameOf(list, data)}`, for: ['It is not written until this is settled, in the prepared text or at its picture.', ...problems] })
    else await put(list, key, markOf(inside(list, data)), data)
  }
  // Which pictures they lack is said with their page.
  lacking()

  // 3. Articles. They point at one another, so each has to be there before the first one is written in full.
  for (const { slug, title } of texts.articles) if (!idOf(`journal/${slug}`)) await save('journal', slug, STUB, { title, slug, _status: 'draft' })
  for (const a of texts.articles) await draft('journal', a.slug, { ...form.article(a, ''), faqs: (a.faqs ?? []).flatMap((q) => idOf(`faqs/${ofArticle(a, q)}`) ?? []) })

  // 4. Policies, pages and boutiques.
  for (const p of texts.policies) await draft('policies', p.slug, form.policy(p, ''))
  for (const p of texts.pages) {
    const slug = p.path.slice(1), boutique = texts.boutiques[slug]
    if (!slug) { report.left.push({ what: 'Home', why: 'the home page has no drafts, and its words would be on the site at once. They are put in by hand' }); continue }
    // A page that asks its visitor nothing ends with its next step. A boutique has its own invitation, and the cards of the boutiques have their numbers and the way there.
    const asks = boutique || !p.next || p.blocks.some((b) => ['callToAction', 'enquiryForm'].includes(b.block)) || (p.blocks.at(-1)?.block === 'boutiqueCard' && ['call', 'whatsapp', 'directions'].includes(p.next.action))
    form.entries(p)
    await draft(boutique ? 'boutiques' : 'pages', slug, form.page(asks ? p : ({ ...p, blocks: [...p.blocks, { block: 'callToAction', ...p.next }] } as PageText), boutique))
  }

  // 5. What would keep each from being published now, when everything the texts point to is there: the rules of the house, and what its boxes ask for.
  const own = new Set([...texts.pages.map((p) => p.path), ...texts.policies.map((p) => PREFIX.policies + p.slug), ...texts.articles.map((a) => PREFIX.journal + a.slug)])
  for (const { list, key, data, wants } of asked) {
    const { config } = payload.collections[list], fields = config.fields as Field[]
    const doc = write ? ((await find(list, { id: { equals: idOf(`${list}/${key}`) } }, { draft: true }))[0] as Row | undefined) : (form.finished(data) as Row)
    if (!doc) continue
    const errors: ValidationFieldError[] = [], copy = structuredClone(doc)
    await beforeChangeTraverseFields({ collection: config, context: {}, data: copy, doc, docWithLocales: doc, errors, fieldLabelPath: '', fields, global: null, mergeLocaleActions: [], operation: 'update', overrideAccess: true, parentIndexPath: '', parentPath: '', parentSchemaPath: list, req, siblingData: copy, siblingDoc: doc, siblingDocWithLocales: doc })
    // As long as nothing is written, the pages these texts make are not there yet.
    const rules = (await problemsOf(checkPublishable(req, fields, doc, { fair: list === 'policies' }))).filter((p) => write || !own.has(/^There is no page at (\S+), where/.exec(p)?.[1] ?? ''))
    // The rules have named a wrong address already. The editor says it once more, in words of its own.
    const problems = [...wants, ...rules, ...errors.filter((e) => !/^(auto)?link node/.test(e.message)).map((e) => `${placeOf(fields, doc, e.path)}: ${e.message}`)]
    if (problems.length) report.waits.push({ what: nameOf(list, data), for: problems })
  }

  // 6. What an earlier run made for the same lists, and what somebody wanted back that was never away.
  const has = (name: string) => (/^(faqs\/)?journal\//.test(name) ? texts.articles : name.startsWith('faqs/') ? texts.questions : name.startsWith('policies/') ? texts.policies : texts.pages).length > 0
  for (const [name, k] of known) if (!seen.has(name) && !k.out && k.why !== ONLINE && has(name)) report.over.push(k.why ? `${k.what} (${k.why})` : k.what!)
  for (const what of again) if (![...report.made, ...report.left.map((l) => l.what)].includes(what)) report.left.push({ what, why: 'nothing in this folder with this name has been deleted' })
  return report
}
