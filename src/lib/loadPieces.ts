import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { APIError, type CollectionSlug, createLocalReq, type Field, isolateObjectProperty, type Payload, type Where } from 'payload'
import { huidsOf, pieceProblems, sameReport } from '@/hooks/pieces'
import { checkPublishable, wordProblems } from '@/hooks/publishRules'
import type { Piece as Entry } from '@/payload-types'
import { bare, numbered } from './cells'
import { inOrder, type Photograph, type Piece, type Read, some as someOf } from './firstPieces'
import { ratesToday } from './goldRate'
import { remember } from './leftovers'
import { whose } from './liveDatabase'
import { storeFor } from './liveStore'
import { type MediaLike, provenanceProblems } from './mediaRules'
import { mediaUsages, type Usage } from './mediaUsage'
import { oneAtATime } from './oneAtATime'
import { holderOf } from './orders/rules'
import { alone, backWhen, GONE, inHand, markOf, problemsOf, TRASHED } from './preparedTexts'
import { gapsOf } from './pricing'
import { modeNow } from './selling'
import { forgetUpload } from './storage'
import { andList, oneLine } from './text'

type Row = Record<string, unknown>
type Doc = Row & { id: number; deletedAt?: string | null }
/** What is noted of a piece or a photograph that was loaded: its entry, the mark of what was written there, and that of what the workbook said. */
type Note = { id: number; mark: string; says?: string }
/** A piece as the admin has it. `why` says why it is left alone. */
type Known = { id?: number; note?: Note; why?: string }
export type Loaded = {
  mistakes: string[]; remarks: string[]; todo: string[]
  made: string[]; renewed: string[]; same: string[]; left: { what: string; why: string }[]
  photographs: { made: string[]; renewed: string[]; same: string[] }
  /** What each piece still lacks before it can be published, and before it can be bought online. */
  lacks: { what: string; publish: string[]; buy: string[] }[]
  over: string[]
}

const SINCE = 'What the workbook says of it has changed since: put that in by hand', TAKEN = 'Each piece has one of its own. Correct it, or put the other piece into the trash if that is wrong.'
const tidy = (s: unknown) => oneLine(s as string).toLowerCase()
const ofPiece = (p: Piece) => `first-pieces/piece/${tidy(p.reference)}`, ofPhoto = (p: Photograph) => `first-pieces/photograph/${p.mark}`
const titleOf = (d: Row) => [d.reference, d.name].filter(Boolean).join(', ')
/** The mark of what is said of a photograph, in the workbook or in the library. */
const wordsOf = (m: Row) => markOf(['alt', 'provenance', 'source', 'takenOn', 'withheld', 'peopleShown'].map((box) => m[box] || null))
/** What the library misses, with the box that the workbook has for it and the heading over that. A name under “Photographer or source” says that it is a photograph. */
const EMPTY: Record<string, [box: string, heading: string]> = { 'Alt text is missing.': ['alt', 'What it shows'], 'Provenance is not set.': ['source', 'Photographer or source'], 'The date the photograph or film was made is missing.': ['takenOn', 'Taken on'] }
/** What keeps photographs from the site, in the words of the workbook as far as it is missing there. Those that lack the same are named in one sentence, each as it is called in the folder. */
function notShown(photographs: [Photograph, MediaLike][]) {
  const all = new Map<string, { names: string[]; needs: string[]; more: string[] }>()
  for (const [{ name, boxes }, m] of photographs) {
    const why = provenanceProblems(m), own = (says: string) => (EMPTY[says] && !boxes[EMPTY[says][0]] ? EMPTY[says][1] : undefined), needs = why.flatMap((w) => own(w) ?? []), more = why.filter((w) => !own(w)).map((w) => (m.withheld && boxes.withheld && /on purpose/.test(w) ? 'Somebody can be recognised there.' : w))
    if (why.length) all.set(why.join(), { needs, more, names: [...(all.get(why.join())?.names ?? []), `“${name}”`] })
  }
  return [...all.values()].map(({ names, needs, more }) => `${andList(names)} cannot be shown yet: ${[...(needs.length ? [`${names.length > 1 ? 'They need' : 'It needs'} ${andList(needs.map((h) => `“${h}”`))} on the sheet “Photographs”.`] : []), ...more].join(' ')}`)
}

/** Where a word of the workbook is an entry of the admin, and what is said when there is none. */
const NAMED = {
  collection: { list: 'collections', at: 'The Boutique, Collections', is: (d: Doc, words: string) => bare(String(d.name)) === bare(words) },
  // The house may write its name in front of the town, or behind it.
  liesAt: { list: 'boutiques', at: 'The house, Boutiques', is: (d: Doc, town: string) => [d.slug, d.locality].some((s) => bare(String(s)) === bare(town)) || bare(String(d.name)).endsWith(bare(town)) },
} as const

/**
 * Makes drafts of the pieces that somebody in a boutique has written into the workbook, with their photographs, or only
 * says what it would do as long as `write` is not set. Nothing goes on the site by this.
 *
 * As with the prepared texts, nobody's work is written over: what somebody in the house has written, changed, planned,
 * published or thrown away is left as it is, however often the pieces are loaded. It can be stopped at any moment and run
 * again: what is there is not written a second time. What was deleted for good is made again only when it is named in `again`.
 */
export async function loadPieces(payload: Payload, read: Read, { write = false, again = [], tell = () => {} }: { write?: boolean; again?: string[]; tell?: (file: string, n: number, all: number) => void } = {}): Promise<Loaded> {
  const report: Loaded = { mistakes: [...read.mistakes], remarks: read.remarks, todo: [], made: [], renewed: [], same: [], left: [], photographs: { made: [], renewed: [], same: [] }, lacks: [], over: [] }
  const fresh = () => createLocalReq({}, payload), req = await fresh()
  const find = async (collection: CollectionSlug, where: Where, more: { draft?: boolean; trash?: boolean; select?: Record<string, true> } = {}, by = req) => (await payload.find({ collection: collection as 'pages', where, pagination: false, depth: 0, sort: 'id', trash: true, req: by, ...more })).docs as unknown as Doc[]
  const notesOf = async (key: Where[string], by = req) => new Map((await find('payload-kv', { key }, {}, by)).map((d) => [String(d.key), d.data as Note]))
  const note = (key: string, data: Note, by: typeof req) => payload.db.upsert({ collection: 'payload-kv', data: { key, data }, where: { key: { equals: key } }, select: {}, req: by })
  const called = new Set<string>()
  /** Whether somebody wants this back that was deleted for good. */
  const wanted = (...names: string[]) => { const a = again.find((a) => names.some((n) => tidy(n) === tidy(a))); if (a) called.add(a); return Boolean(a) }

  /** The pieces of the admin as they stand now. Asked for all of the workbook before anything is written, and for each once more right before and right after that. */
  const look = async (by = req, only?: Piece) => {
    const some = only ? [only] : read.pieces, notes = await notesOf(only ? { equals: ofPiece(only) } : { like: 'first-pieces/piece/' }, by)
    const all = await find('pieces', {}, { draft: true, select: { reference: true, name: true, huid: true, certificateLab: true, certificateNumber: true, deletedAt: true } }, by), ids = [...notes.values()].map((n) => n.id)
    const why = await inHand(by, 'pieces', all.filter((d) => ids.includes(d.id) || some.some((p) => d.reference && numbered(p.reference) === numbered(String(d.reference)))))
    const known = (p: Piece): Known => {
      const note = notes.get(ofPiece(p)), its = all.filter((d) => d.id === note?.id || (d.reference && tidy(d.reference) === tidy(p.reference))), there = its.filter((d) => !d.deletedAt)
      // Only a hyphen or a blank is different. A number that the workbook has as well belongs to another piece.
      const alike = there.length ? [] : all.filter((d) => !d.deletedAt && d.reference && numbered(String(d.reference)) === numbered(p.reference) && !read.pieces.some((o) => tidy(o.reference) === tidy(d.reference)))
      const held = there.find(why), other = alike.find(why), found = there.find((d) => d.id === note?.id) ?? there[0] ?? alike[0]
      return { note, id: found?.id, why: held ? why(held) : other ? `“${other.reference}” is in the admin already. If it is the same piece, write its number in the workbook as it stands there` : found ? undefined : its.length ? TRASHED : note && GONE }
    }
    return { all, notes, why, known }
  }
  /** Nothing when the piece is to be written, and otherwise why it is not. */
  const judge = (p: Piece, { id, note, why }: Known, mark: string, says: string) =>
    why === GONE ? (wanted(p.reference) ? null : { why: backWhen(p.reference) })
      : why ? { why: note && note.says !== says && why !== TRASHED ? `${why}. ${SINCE}` : why }
        : note && note.id === id && note.mark === mark ? ('same' as const) : null

  /** The photographs that were sent before, known again by what is in their files. */
  const library = async (by = req, only?: Photograph) => {
    const some = only ? [only] : photos, notes = await notesOf(only ? { equals: ofPhoto(only) } : { like: 'first-pieces/photograph/' }, by), ids = some.flatMap((p) => notes.get(ofPhoto(p))?.id ?? [])
    const entries = ids.length ? await find('media', { id: { in: ids } }, {}, by) : []
    return (p: Photograph) => { const note = notes.get(ofPhoto(p)); return note && { note, entry: entries.find((m) => m.id === note.id) } }
  }
  /** What the house says of a photograph is written only over what was loaded before, and never when the site shows it. */
  const judgeWords = (p: Photograph, note: Note, entry: Doc) => {
    const says = wordsOf(p.boxes), stands = wordsOf(entry)
    return [note.mark, stands].includes(says) ? ('same' as const) : stands !== note.mark ? { why: `somebody in the house has changed its words. ${SINCE}` } : shown.get(String(note.id))?.some((u) => u.published) ? { why: `the site shows it. ${SINCE}` } : null
  }

  // 1. What is there already, and who has had it in hand.
  const photos = [...new Set(read.pieces.flatMap((p) => p.photographs.map((x) => x.photo)))], first = await look(), sent = await library()
  const open = read.pieces.filter((p) => { const { why } = first.known(p); return !why || (why === GONE && wanted(p.reference)) })
  // The newest stands first in the admin and in the Boutique. So the last row is written first, and both show the pieces in the order of the workbook.
  const toSend = new Set([...open].reverse().flatMap((p) => p.photographs.flatMap(({ photo }) => { const had = sent(photo); return had?.entry || (had && !wanted(photo.name, p.reference)) ? [] : [photo] })))
  const unlike = photos.filter((p) => { const had = sent(p); return had?.entry && ![had.note.mark, wordsOf(had.entry)].includes(wordsOf(p.boxes)) })
  const shown = unlike.length ? await mediaUsages(payload, unlike.map((p) => sent(p)!.note.id), req) : new Map<string, Usage[]>()

  // 2. What only the admin can tell to be wrong. With a single mistake nothing is written.
  const own = open.map((p) => first.known(p).id), others = first.all.filter((d) => !d.deletedAt && !own.includes(d.id)) as unknown as Entry[]
  for (const p of open) {
    const is = p.boxes as Partial<Entry>, on = (heading: string, words: string, o?: Entry) => { if (o) report.mistakes.push(`Pieces, row ${p.row}, ${heading}: “${words}” already stands on ${o.name ? `“${o.name}”` : 'another piece'}${o.reference ? ` (${o.reference})` : ''} in the admin. ${TAKEN}`) }
    for (const huid of huidsOf(is)) on('HUID', huid, others.find((o) => huidsOf(o).includes(huid)))
    const one = others.find((o) => sameReport(o, is))
    if (one) on('Report number', sameReport(one, is)!, one)
  }
  const media = payload.collections.media.config.fields as Field[], spoken = [...unlike.filter((p) => !judgeWords(p, sent(p)!.note, sent(p)!.entry!)), ...toSend].filter((p) => p.boxes.alt && !p.boxes.withheld)
  if (spoken.length && (await wordProblems(req, media, { alt: spoken.map((p) => p.boxes.alt).join('\n') })).length)
    for (const p of spoken) report.mistakes.push(...(await wordProblems(req, media, { alt: p.boxes.alt })).map((says) => `Photographs, row ${p.row}, What it shows: ${says}`))
  const refused = toSend.size ? await storeFor((await whose(payload.db.pool)).owner) : undefined
  if (refused) report.mistakes.push(refused)
  if (inOrder(report.mistakes).length) return report

  // 3. The words of the photographs that are there. `as`: how one will stand in the library once this is written.
  const placed = new Map<Photograph, { id: number | null; as?: MediaLike }>()
  const reword = async (p: Photograph, id: number) => {
    const by = await fresh()
    return alone(by, 'pieces', p.name, async () => {
      // Somebody who saves it from here on waits until this is written, and has the last word.
      await oneAtATime(by, `media ${id}`)
      const now = (await library(by, p))(p)
      if (!now?.entry) return { why: backWhen(p.name) }
      const left = judgeWords(p, now.note, now.entry)
      if (left) return left
      await payload.update({ collection: 'media', id, data: p.boxes, overrideLock: false, req: by })
      await note(ofPhoto(p), { id, mark: wordsOf(p.boxes) }, by)
      return 'renewed' as const
    })
  }
  for (const p of photos) {
    const { note: { id } = { id: 0 }, note, entry } = sent(p) ?? {}
    if (!entry) continue
    const done = judgeWords(p, note!, entry) ?? (write ? await reword(p, id) : ('renewed' as const))
    if (typeof done === 'string') report.photographs[done].push(p.name)
    else report.left.push({ what: p.name, why: done.why })
    placed.set(p, { id, ...(done === 'renewed' && !write && { as: { ...entry, ...p.boxes } }) })
  }

  /** Puts one photograph into the library, through the same rules as from the admin. Only this one is held in memory. */
  const send = async (p: Photograph) => {
    tell(p.name, [...toSend].indexOf(p) + 1, toSend.size)
    const data = await readFile(p.path).catch(() => null), name = `${path.basename(p.name, path.extname(p.name))}.${p.type.slice('image/'.length).replace('jpeg', 'jpg')}`
    if (!data || createHash('sha256').update(data).digest('hex') !== p.mark) throw new Error(`${p.name} has changed since the folder was read. Run the same command again.`)
    const by = await fresh(), aside = await fresh(), forget = () => forgetUpload({ collection: payload.collections.media.config, req: by } as never)
    // Noted over another connection, so that it stays when this is ended in the middle: the site then takes these files out of the store in the night.
    by.context.beforeSending = (files: string[]) => remember(aside, 'media', files)
    const done = await alone(by, 'pieces', p.name, async () => {
      const had = (await library(by, p))(p)
      if (had?.entry) return { id: had.entry.id, is: 'same' as const }
      // In the store each upload has a folder of its own, at an address that nobody can guess.
      const { id } = await payload.create({ collection: 'media', data: { ...p.boxes, ...(process.env.BLOB_READ_WRITE_TOKEN && { prefix: randomUUID() }) }, file: { data, mimetype: p.type, name, size: data.length }, req: by })
      await note(ofPhoto(p), { id, mark: wordsOf(p.boxes) }, by)
      return { id, is: 'made' as const }
    }).catch(async (e) => { await forget(); throw e })
    if ('why' in done) await forget()
    return done
  }
  /** The entry of a photograph in the library, or nothing when there is none and none is to be made. */
  const place = async (p: Photograph) => {
    if (!placed.has(p)) {
      const done = !toSend.has(p) ? { why: backWhen(p.name) } : write ? await send(p) : { id: -1 - photos.indexOf(p), is: 'made' as const }
      if ('why' in done) report.left.push({ what: p.name, why: done.why })
      else report.photographs[done.is].push(p.name)
      placed.set(p, 'why' in done ? { id: null } : { id: done.id, ...(!write && { as: { ...p.boxes, filename: p.name } }) })
    }
    return placed.get(p)!.id
  }

  // 4. Piece after piece, each with its photographs before it.
  const lists = { collection: await find('collections', {}, { draft: true, trash: false, select: { name: true } }), liesAt: await find('boutiques', {}, { draft: true, trash: false, select: { name: true, slug: true, locality: true } }) }
  const todo = new Map<string, { pieces: string[]; says: (pieces: string[]) => string }>()
  /** What somebody has to do in the admin, said once for all the pieces that wait for it. The last piece comes first here, so the words are those of the first. */
  const toDo = (what: string, p: Piece, says: (pieces: string[]) => string) => todo.set(what, { says, pieces: [p.reference, ...(todo.get(what)?.pieces ?? [])] })
  /** The entries that the words of the workbook name, as far as they are there. */
  const related = (p: Piece) => Object.fromEntries((['collection', 'liesAt'] as const).map((box) => {
    const words = p.named[box], { list, at, is } = NAMED[box], found = words ? lists[box].filter((d) => is(d, words)) : []
    if (words && found.length !== 1) toDo(`${list} ${bare(words)}`, p, (pieces) => found.length
      ? `There are ${found.length} ${list} “${words}” in the admin, so none is chosen for ${andList(pieces)}. If one of them is there by mistake, put it into the trash under ${at}, and load the pieces again. If both are right, choose one at each piece in the admin.`
      : `There is no ${list.slice(0, -1)} “${words}” in the admin yet. It is needed for ${someOf(pieces)}. Make it under ${at} (a draft is enough), and load the pieces again.`)
    return [box, found.length === 1 ? found[0].id : null]
  }))
  const save = async (p: Piece, data: Row, mark: string, says: string) => {
    const by = await fresh()
    return alone(by, 'pieces', titleOf(p), async () => {
      const now = (await look(by, p)).known(p), left = judge(p, now, mark, says)
      if (left) return left === 'same' ? { id: now.id!, is: left } : left
      const { id } = now.id ? await payload.update({ collection: 'pieces', id: now.id, data, draft: true, overrideLock: false, req: by }) : await payload.create({ collection: 'pieces', data: data as never, draft: true, req: by })
      // When somebody has saved it in the meantime, or entered one with this number, their work stays, and what was just written is taken back.
      const then = (await look(by, p)).known(p), why = then.why && judge(p, then, mark, says)
      if (why && why !== 'same') throw new APIError(why.why)
      await note(ofPiece(p), { id, mark, says }, by)
      return { id, is: now.id ? ('renewed' as const) : ('made' as const) }
    })
  }
  const asked: { p: Piece; doc: Row }[] = []
  for (const p of [...read.pieces].reverse()) {
    const known = first.known(p), what = titleOf(p), says = markOf([p.boxes, p.named, p.photographs.map(({ photo, role }) => [photo.mark, role])])
    // The admin has no such choice. A sale is an entry of its own there, which leaves the piece as it is.
    if (p.sold && ![TRASHED, GONE].includes(known.why ?? '') && !(known.id && (await holderOf(payload, known.id, modeNow(), req))?.state === 'sold')) {
      const shown = known.id && (await find('pieces', { and: [{ id: { equals: known.id } }, { _status: { equals: 'published' } }] })).length, press = 'press “Sold in the boutique” on the tab “Sold or held”'
      toDo(shown ? 'sold and shown' : 'sold', p, (pieces) => `${andList(pieces)} ${pieces.length > 1 ? 'are' : 'is'} sold. ${shown ? `Open ${pieces.length > 1 ? 'each' : 'it'} in the admin now and ${press}. Until then` : `Before ${pieces.length > 1 ? 'one of them' : 'it'} is published, open it in the admin and ${press}. Without that`} the site offers it for sale.`)
    }
    if (!open.includes(p)) { const left = judge(p, known, '', says); if (left && left !== 'same') report.left.unshift({ what, why: left.why }); continue }
    const images: Row[] = []
    for (const { photo, role } of p.photographs) { const image = await place(photo); if (image) images.push({ image, role }) }
    const data = { ...p.boxes, ...related(p), images, _status: 'draft' }, mark = markOf(data)
    const done = judge(p, known, mark, says) === 'same' ? { id: known.id!, is: 'same' as const } : write ? await save(p, data, mark, says) : { id: known.id, is: known.id ? ('renewed' as const) : ('made' as const) }
    if ('why' in done) report.left.unshift({ what, why: done.why })
    else { report[done.is].unshift(what); asked.unshift({ p, doc: { ...data, id: done.id } }) }
  }
  report.todo = [...todo.values()].map(({ says, pieces }) => says(pieces)).sort()

  // 5. What each piece still lacks, in the words of the rules that are asked when the owner publishes it, and when somebody buys it.
  const owner = isolateObjectProperty(req, 'user'), rates = ratesToday(await payload.findGlobal({ slug: 'gold-rate', depth: 0, req }))
  owner.user = { collection: 'users', role: 'owner' } as never
  const written = write && asked.length ? await find('pieces', { id: { in: asked.map(({ doc }) => doc.id) } }, { draft: true }) : [], now = write ? await library() : sent
  for (const { p, doc: data } of asked) {
    const doc = (written.find((d) => d.id === data.id) ?? data) as unknown as Entry
    const publish = [
      ...(await problemsOf(checkPublishable(owner, payload.collections.pieces.config.fields as Field[], { ...doc, images: [] }, { fair: true, more: (r, d) => pieceProblems(r, d, p.stoneRows) }))),
      ...notShown(p.photographs.flatMap(({ photo }): [Photograph, MediaLike][] => { const m = placed.get(photo)?.as ?? now(photo)?.entry; return m ? [[photo, m]] : [] })),
    ]
    // Nobody can buy what is sold. And that a boutique has to be entered first is said above.
    const buy = p.sold || doc.sellingMode === 'enquire' ? [] : gapsOf({ ...doc, liesAt: doc.liesAt ?? p.named.liesAt }, rates)
    if (publish.length || buy.length) report.lacks.push({ what: titleOf(p), publish, buy })
  }

  // 6. What an earlier run made and the workbook does not have, and what somebody wanted back that was never away.
  const mine = read.pieces.map((p) => first.known(p).id), keys = read.pieces.map(ofPiece)
  report.over = [...first.notes].reverse().flatMap(([key, { id }]) => (keys.includes(key) || mine.includes(id) ? [] : first.all.filter((d) => d.id === id && !first.why(d)).map(titleOf)))
  for (const what of again) if (!called.has(what)) report.left.push({ what, why: 'nothing in this folder with this name has been deleted' })
  return report
}
