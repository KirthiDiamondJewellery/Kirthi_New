import { createHash } from 'node:crypto'
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { FlattenedField, SanitizedConfig } from 'payload'
import sharp from 'sharp'
import { whole } from '@/fields'
import { huidsOf, sameReport, tidyHuid, tidyNumber } from '@/hooks/pieces'
import type { Piece as Entry } from '@/payload-types'
import { askAdmin, bare, choice, dayOf, exactly, FIGURES, isoDay, line, lines, optionsOf, paragraphs, puritiesIn, purity, Wrong, wrong, yes } from './cells'
import { LIMITS, MB, MEDIA_TYPES } from './fileKinds'
import { indiaDate, noonOf } from './india'
import { NO_GOLD } from './pricing'
import { type Cell, NUMBERS, type Sheet, sheetsIn } from './sheet'
import { andList, oneLine } from './text'

/**
 * The first pieces of the house, as somebody in a boutique has written them into docs/handbook/first-pieces.xlsx. The
 * folder has the filled workbook and the photographs. Whatever is wrong in it is named at once, with where it stands and
 * what to do. Nothing goes into the site here (see loadPieces.ts), and nothing is made up: an empty cell is an empty box,
 * and where something is decided for the house it is said.
 */
type Row = Record<string, unknown>
type Kind = 'Pieces' | 'Stones' | 'Photographs'
/** What the workbook, the folder and the calendar know. */
type Known = { field?: FlattenedField; today: string; piece: (words: string) => Piece; file: (words: string) => string }
/** How each kind of column is read. An empty cell gives nothing, and what is not clear is thrown as a sentence. */
const READ = {
  line, lines, paragraphs, yes, entry: line, exact: exactly, ...FIGURES,
  choice: (cell: Cell, { field }: Known) => (field?.name === 'goldPurity' ? purity : choice)(cell, optionsOf(field)),
  boutique: (cell: Cell) => choice(cell, BOUTIQUES.map((b) => ({ label: b, value: b }))),
  day: (cell: Cell, { today }: Known) => { const day = dayOf(cell, today); return day && noonOf(day) },
  piece: (cell: Cell, { piece }: Known) => { const s = exactly(cell); return s && piece(s) },
  file: (cell: Cell, { file }: Known) => { const s = line(cell); return s && file(s) },
}
/** `needs`: what is asked for when a cell that cannot stay empty is empty. */
type Column = { heading: string; box: string; is: keyof typeof READ; needs?: string }
const columns = (...list: [string, string, Column['is'], string?][]): Column[] => list.map(([heading, box, is, needs]) => ({ heading, box, is, needs }))
/** The columns of the workbook, and the box of the admin that each is written into. A test compares this list with both. */
export const SHEETS: Record<Kind, Column[]> = {
  Pieces: columns(
    ['Reference number*', 'reference', 'exact', 'Each piece has a number of its own, which ties the other sheets to it.'], ['Name*', 'name', 'line', 'Write the name that visitors will read.'],
    ['Category', 'category', 'line'], ['Collection', 'collection', 'entry'], ['Short description', 'shortDescription', 'lines'], ['Description', 'description', 'paragraphs'], ['The story of its design', 'designStory', 'paragraphs'],
    ['Metal', 'metal', 'line'], ['Gold purity', 'goldPurity', 'choice'], ['Gross weight (g)', 'grossWeight', 'grams'], ['Net weight (g)', 'netWeight', 'grams'], ['Gold to charge (g), if not the net weight', 'goldWeight', 'grams'],
    ['Measurements', 'dimensions', 'line'], ['Size', 'sizes', 'line'], ['Is it a ring?', 'isRing', 'yes'], ['Inner diameter (mm)', 'ringInside', 'millimetres'],
    ['Diamonds (Rs)', 'diamondValue', 'rupees'], ['Coloured stones (Rs)', 'colouredStoneValue', 'rupees'], ['Labour (Rs)', 'labour', 'rupees'], ['Hallmarking (Rs)', 'hallmarkCharge', 'rupees'], ['Fixed price instead (Rs, with GST)', 'price', 'rupees'],
    ['How it is sold', 'sellingMode', 'choice'], ['Ready, or made to order?', 'availability', 'choice'], ['Days until delivery', 'promiseDays', 'days'], ['Can it be changed or made again?', 'customisable', 'lines'], ['Care', 'care', 'lines'],
    ['Report from', 'certificateLab', 'choice'], ['Report number', 'certificateNumber', 'exact'], ['HUID', 'huid', 'exact'], ['No hallmark, because', 'hallmarkExempt', 'choice'], ['Which boutique has it?', 'liesAt', 'boutique'],
  ),
  Stones: columns(
    ['Reference number*', 'reference', 'piece', 'Write it in every row, also when it is the same as above.'], ['Stone*', 'type', 'line', 'Write which stone it is, for example diamond.'], ['Natural or laboratory-grown', 'origin', 'choice'],
    ['Shape', 'shape', 'line'], ['How many', 'count', 'many'], ['Weight in carats', 'carat', 'carats'], ['Colour', 'colour', 'line'], ['Clarity', 'clarity', 'line'], ['Cut', 'cut', 'line'], ['Setting', 'setting', 'line'], ['Treatment', 'treatment', 'line'],
  ),
  Photographs: columns(
    ['File name*', 'filename', 'file', 'Write how the file is called.'], ['Reference number*', 'reference', 'piece', 'Write the number of the piece that it shows.'], ['What it shows', 'alt', 'line'], ['Which picture is it?', 'role', 'choice'],
    ['Photographer or source', 'source', 'line'], ['Taken on', 'takenOn', 'day'], ['Does it show a person who can be recognised?', 'withheld', 'yes'],
  ),
}
/** The sheets of the workbook that are not for filling in. */
const ASIDE = ['How to fill this in', 'Lists']
/** Every hint begins with it. By this the loader knows them, wherever they stand. */
export const HINT = '↑ '
/** The piece on the first sheet of the workbook, which does not exist. */
export const EXAMPLE = 'KD-0000'
export const BOUTIQUES = ['Kochi', 'Calicut']
/** A heading without its star and its unit, as a sentence names it. */
export const plainHeading = (heading: string) => heading.replace(/\*$| \(.*$/, '')

/** `row`: where the sheet says what it shows. */
export type Photograph = { name: string; path: string; mark: string; type: string; boxes: Row; row?: number }
export type Piece = { reference: string; name: string; row: number; boxes: Row; named: { collection?: string; liesAt?: string }; photographs: { photo: Photograph; role: string }[] }
export type Read = { pieces: Piece[]; mistakes: string[]; remarks: string[] }

const same = (a: string, b: string) => oneLine(a).toLowerCase() === oneLine(b).toLowerCase()
/** The names of many files, or of some of them. */
const some = (names: string[]) => andList(names.length > 12 ? [...names.slice(0, 10), `${names.length - 10} more`] : names)
/** Mistakes in the order in which somebody goes through the workbook, sheet after sheet and row after row, and after them the files. */
export function inOrder(mistakes: string[]) {
  const kinds = Object.keys(SHEETS), at = (says: string) => { const [, kind, row = 0] = /^(\w+)(?:, row (\d+))?[,:] /.exec(says) ?? []; return (kinds.includes(kind) ? kinds.indexOf(kind) : kinds.length) * 2 ** 21 + Number(row) }
  return mistakes.sort((a, b) => at(a) - at(b))
}
/** The letters over a column, counted from 0. */
const letters = (i: number): string => (i < 26 ? '' : letters(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26))

const PICTURE = /\.(jpe?g|jfif|png|webp|avif|tiff?|hei[cf]|gif|bmp|psd|dng|cr[23]|nef|arw|raf|orf|rw2)$/i, TAKEN = /\.(jpe?g|jfif|png|webp|avif|tiff?)$/i, IPHONE = /\.hei[cf]$/i
const withoutEnding = (name: string) => name.replace(/\.[^./]+$/, '')
/** Every file in the folder, with the folders it lies in. */
async function filesIn(folder: string) {
  const found: string[] = []
  const look = async (at: string) => {
    for (const e of await readdir(path.join(folder, at), { withFileTypes: true })) {
      // What a computer or a spreadsheet leaves behind for itself.
      if (/^(\.|~\$|(thumbs\.db|desktop\.ini)$)/i.test(e.name)) continue
      // Numbers may keep a spreadsheet as a folder.
      if (e.isDirectory() && !/\.numbers$/i.test(e.name)) await look(`${at}${e.name}/`)
      else found.push(at + e.name)
    }
  }
  await look('')
  // Whoever has saved the photographs of an iPhone as JPEG leaves the first ones beside them.
  const saved = new Set(found.filter((n) => TAKEN.test(n)).map((n) => withoutEnding(n).toLowerCase()))
  return found.filter((n) => !(IPHONE.test(n) && saved.has(withoutEnding(n).toLowerCase()))).sort(new Intl.Collator('en', { numeric: true }).compare)
}

/** The day on which a photograph was taken, as its camera has noted it. The day on which its file was saved says nothing. */
function notedDay(exif: Buffer | undefined, today: string): string | null {
  if (!exif) return null
  const tiff = exif.toString('latin1', 0, 4) === 'Exif' ? exif.subarray(6) : exif, little = tiff.toString('latin1', 0, 2) === 'II'
  const short = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at)), long = (at: number) => (little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at))
  const entry = (list: number, tag: number) => { for (let i = 0; i < short(list); i++) if (short(list + 2 + i * 12) === tag) return long(list + 10 + i * 12) }
  try {
    const own = entry(long(4), 0x8769), at = own && entry(own, 0x9003), [, y, m, d] = (at && /^(\d{4}):(\d\d):(\d\d) /.exec(tiff.toString('latin1', at, at + 20))) || []
    const day = isoDay(Number(y), Number(m), Number(d))
    // A camera whose clock was never set has a day long before there were such cameras.
    return day && day >= '1990' && day <= today ? day : null
  } catch (e) { if (e instanceof RangeError) return null; throw e }
}

type Looked = { no: string } | { iphone: true } | { mark: string; type: string; day: string | null }
/** What has to be known of a photograph before anything is written. It is opened as the library will open it, and not kept in memory. */
async function lookAt(file: string, today: string): Promise<Looked> {
  const { size } = await stat(file), jpeg = 'Save it as JPEG, and put that into the folder in its place.'
  if (/\.(mp4|mov|m4v|webm|avi)$/i.test(file)) return { no: 'is a film. Films are put in by hand, in the library of the admin. Take its row out.' }
  if (size > LIMITS.photograph * MB) return { no: `has ${Math.ceil(size / MB)} MB. The largest photograph that the site takes has ${LIMITS.photograph} MB. ${jpeg.replace(',', ', a little smaller,')}` }
  const data = await readFile(file), begins = data.toString('latin1', 4, 64)
  if (/^ftyp(hei[cxms]|hev[cxms]|mif1|msf1)/.test(begins) && !begins.includes('avif')) return { iphone: true }
  const kind = size ? await sharp(data).metadata().catch(() => null) : null, type = kind?.mediaType ?? ''
  if (kind ? !MEDIA_TYPES.includes(type) : !TAKEN.test(file)) return { no: `is no photograph that the site takes. ${jpeg}` }
  return kind && (await sharp(data).resize(32).raw().toBuffer().then(() => true, () => false))
    ? { mark: createHash('sha256').update(data).digest('hex'), type, day: notedDay(kind.exif, today) }
    : { no: 'is damaged, or was not copied whole. Copy it once more. If that does not help, open it on a computer and save it again as JPEG.' }
}

/** Everything in the folder, with every mistake in it, and what the house should know. */
export async function readPieces(folder: string, config: SanitizedConfig, now = new Date()): Promise<Read> {
  const pieces: Piece[] = [], mistakes: string[] = [], remarks: string[] = [], today = indiaDate(now), all = { pieces, mistakes, remarks }
  const names = await filesIn(folder).catch((e: NodeJS.ErrnoException) => { if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e; mistakes.push(e.code === 'ENOENT' ? `There is no folder ${path.resolve(folder)}.` : `${folder} is a file. Name the folder in which it lies.`) })
  if (!names) return all
  const books = names.filter((n) => /\.xls[xm]$/i.test(n)), book = books[0] ?? names.find((n) => /\.(xlsb?|ods|csv|tsv|numbers)$/i.test(n))
  if (!book) mistakes.push('There is no workbook (.xlsx) in the folder. Put the filled copy of first-pieces.xlsx into it.')
  if (books.length > 1) mistakes.push(`There is more than one workbook in the folder: ${some(books)}. Leave only the one that is to be loaded.`)
  if (!book || books.length > 1) return all
  const title = path.basename(book), { sheets, refused } = await readFile(path.join(folder, book)).then((data) => sheetsIn(title, data), (e: NodeJS.ErrnoException) => { if (e.code !== 'EISDIR') throw e; return { refused: `“${title}” ${NUMBERS}`, sheets: undefined } })
  if (!sheets) { mistakes.push(refused); return all }

  const of = (list: string) => config.collections.find((c) => c.slug === list)!.flattenedFields, within = (name: string) => (of('pieces').find((f) => f.name === name) as unknown as { flattenedFields: FlattenedField[] }).flattenedFields
  const FIELDS: Record<Kind, FlattenedField[]> = { Pieces: of('pieces'), Stones: within('stones'), Photographs: [...within('images'), ...of('media')] }
  const first = (kind: Kind, box: string) => (FIELDS[kind].find((f) => f.name === box) as { defaultValue?: unknown }).defaultValue ?? null

  // 1. Which sheet is which, and in which row and which columns its headings stand.
  const columnOf = (kind: Kind, cell: Cell) => (typeof cell === 'string' ? SHEETS[kind].find((c) => [c.heading, plainHeading(c.heading)].some((h) => bare(h) === bare(cell))) : undefined)
  /** The row that has the most of the headings: a title may stand above it. */
  const headOf = (sheet: Sheet, kind: Kind) => sheet.rows.slice(0, 20).map((r) => ({ ...r, at: r.cells.map((c) => columnOf(kind, c)) })).reduce<(Sheet['rows'][number] & { at: (Column | undefined)[] }) | null>((best, r) => (r.at.filter(Boolean).length > (best?.at.filter(Boolean).length ?? 0) ? r : best), null)
  const used = new Set<Sheet>(), isKind = (s: Sheet, kind: string) => bare(s.name) === bare(kind)
  /** The filled rows of a sheet, each with what stands beneath the headings that are known. */
  const filled = (kind: Kind): { row: number; cells: Map<Column, Cell> }[] => {
    const wanted = SHEETS[kind].filter((c) => c.needs)
    const sheet = sheets.find((s) => isKind(s, kind)) ?? sheets.find((s) => !used.has(s) && !Object.keys(SHEETS).some((k) => isKind(s, k)) && wanted.every((c) => headOf(s, kind)?.at.includes(c)))
    if (!sheet) { if (kind === 'Pieces') mistakes.push('There is no sheet “Pieces”. The sheet with the pieces has to have this name, and the headings of the workbook in its first row.'); return [] }
    used.add(sheet)
    const head = headOf(sheet, kind)
    if (!head) { if (sheet.rows.length) mistakes.push(`${kind}: the row with the headings is missing. Copy it from an empty copy of the workbook.`); return [] }
    const { at } = head, below = sheet.rows.filter((r) => r.row > head.row), missing = SHEETS[kind].filter((c) => !at.includes(c)), lacks = missing.filter((c) => c.needs), twice = new Set(at.filter((c, i) => c && at.indexOf(c) !== i))
    mistakes.push(...lacks.map((c) => `${kind}: there is no heading “${plainHeading(c.heading)}”. Copy the row with the headings from an empty copy of the workbook.`), ...[...twice].map((c) => `${kind}: the heading “${plainHeading(c!.heading)}” stands there twice. Take one of the two columns out.`))
    for (let i = 0; i < Math.max(...below.map((r) => r.cells.length)); i++) if (!at[i] && below.some((r) => r.cells[i] !== undefined && r.cells[i] !== false)) remarks.push(head.cells[i] === undefined
      ? `${kind}: something stands in column ${letters(i)}, which has no heading. It is not read.`
      // Most likely it is one of the few that are missing, written in another way.
      : `${kind}: “${oneLine(String(head.cells[i]))}” is not a heading of the workbook, so nothing beneath it is read.${missing.length && missing.length < 4 ? ` The sheet has no ${andList(missing.map((c) => `“${c.heading.replace(/\*$/, '')}”`))}.` : ''}`)
    if (lacks.length || twice.size) return []
    return below.flatMap(({ row, cells }) => {
      const found = SHEETS[kind].map((c): [Column, Cell] => [c, cells[at.indexOf(c)]]).filter(([, cell]) => cell !== undefined), hints = found.filter(([, cell]) => typeof cell === 'string' && cell.trim().startsWith(HINT.trim()))
      if (hints.length === found.length) return []
      if (hints.length) mistakes.push(`${kind}, row ${row}: the hint of the workbook still stands under ${andList(hints.map(([c]) => plainHeading(c.heading)))}. Empty these cells.`)
      return [{ row, cells: new Map(found.filter((f) => !hints.includes(f))) }]
    })
  }

  // 2. What each cell means.
  /** The pieces that a number fits: as it is written, or else by its letters and figures alone. */
  const fitting = (...words: string[]) => { const exact = pieces.filter((p) => words.some((w) => same(p.reference, w))); return exact.length ? exact : pieces.filter((p) => bare(p.reference) === bare(words[0])) }
  /** What the name of a photograph says: “KD-1001-2.jpg” and “KD 1001 (2).jpg” are the second one of KD-1001. */
  const byName = (file: string): { found: Piece[]; n: number } => {
    const name = withoutEnding(path.posix.basename(file)), [, stem = name, n] = /^(.*?)[\s\-_.([]*(\d+)[)\]]?$/.exec(name) ?? [], found = fitting(stem, name)
    return { found, n: found.length === 1 && same(found[0].reference, name) ? 0 : Number(n ?? 0) }
  }
  const known: Known = {
    today,
    piece: (words) => { const found = fitting(words); return found.length === 1 ? found[0] : wrong(found.length ? `“${words}” fits ${andList(found.map((p) => p.reference))}. Write it as it stands on the sheet “Pieces”.` : `“${words}” is not on the sheet “Pieces”. Write it as it stands there.`) },
    file: (words) => {
      const want = words.replaceAll('\\', '/').toLowerCase(), low = (n: string) => n.normalize('NFC').toLowerCase(), is = (n: string, w: string) => n === w || n.endsWith(`/${w}`)
      const found = [names.filter((n) => low(n) === want), names.filter((n) => is(low(n), want)), names.filter((n) => PICTURE.test(n) && [want, withoutEnding(want)].some((w) => is(withoutEnding(low(n)), w)))].find((f) => f.length) ?? []
      return found.length === 1 ? found[0] : wrong(found.length ? `“${words}” is in the folder more than once: ${andList(found)}. Write its folder in front of it.` : `there is no “${words}” in the folder. Write the name as the file is called, or put the file there.`)
    },
  }
  /** The rows of a sheet with the value for each box, and with a way to say what is wrong in one of them. */
  const rowsOf = (kind: Kind) => filled(kind).map(({ row, cells }) => {
    const is: Row = {}, no = (box: string, says: string) => { mistakes.push(`${kind}, row ${row}, ${plainHeading(SHEETS[kind].find((c) => c.box === box)!.heading)}: ${says}`) }
    for (const c of SHEETS[kind]) {
      const cell = cells.get(c), field = FIELDS[kind].find((f) => f.name === c.box)
      try {
        let value: unknown = READ[c.is](cell, { ...known, field })
        if (value !== null && c.box in TIDY) value = TIDY[c.box as keyof typeof TIDY]({ value })
        if (value !== null && (c.is in FIGURES || c.is === 'exact')) askAdmin(value, c.is === 'many' ? { validate: whole(1) } : field!, cell, config)
        if (value === null && c.is === 'piece' && is.filename) { const { found } = byName(is.filename as string); value = found.length === 1 ? found[0] : null }
        is[c.box] = value
        if (value === null && c.needs) wrong(`this cell is empty. ${c.needs}`)
      } catch (e) { if (!(e instanceof Wrong)) throw e; no(c.box, e.message) }
    }
    return { row, is, no }
  })

  const rows = rowsOf('Pieces'), notes = new Map<string, string[]>(), usual = first('Pieces', 'goldPurity'), called = (value: unknown) => optionsOf(FIELDS.Pieces.find((f) => f.name === 'goldPurity')).find((o) => o.value === value)!.label
  for (const [i, { row, is, no }] of rows.entries()) {
    const p = is as Partial<Entry>, { reference = null, metal, netWeight, grossWeight, goldPurity } = p
    /** An earlier row of which this is true, or nothing. */
    const above = (fits: (o: typeof p) => boolean) => rows.slice(0, i).find((r) => fits(r.is))?.row, there = (words: string, at: number, has: string) => `“${words}” stands in row ${at} as well. Each piece has ${has} of its own.`
    const twin = reference && above((o) => Boolean(o.reference) && same(o.reference!, reference)), mark = huidsOf(p).find((h) => above((o) => huidsOf(o).includes(h))), report = above((o) => sameReport(o, p))
    if (reference && bare(reference) === bare(EXAMPLE)) no('reference', `${EXAMPLE} is the invented example on the first sheet. Write the number of your own piece.`)
    if (twin) no('reference', there(reference, twin, 'a number'))
    if (mark) no('huid', there(mark, above((o) => huidsOf(o).includes(mark))!, 'one'))
    if (report) no('certificateNumber', there(p.certificateNumber!, report, 'one'))
    if (netWeight && grossWeight && netWeight > grossWeight) no('netWeight', `${netWeight} is more than the gross weight, ${grossWeight}. The net weight is the piece without its stones. Correct one of the two.`)
    if (p.ringInside && !p.isRing) no('ringInside', 'only a ring has one. Write Yes under “Is it a ring?”, or empty this cell.')
    const named = puritiesIn(metal ?? ''), gold = (/\bgold\b/i.test(metal ?? '') || named.length > 0) && !/plated|vermeil|filled|gilt/i.test(metal!)
    if (gold && goldPurity && (goldPurity === NO_GOLD || (named.length && !named.includes(goldPurity as never)))) no('goldPurity', `${called(goldPurity)} is chosen, and the metal is “${metal}”. Correct one of the two.`)
    if (!reference || twin) continue

    const boxes: Row = { stones: [] }, note = (says: string) => notes.set(says, [...(notes.get(says) ?? []), reference])
    for (const { box, is: kind } of SHEETS.Pieces) if (kind !== 'entry' && kind !== 'boutique') boxes[box] = is[box] ?? (box === 'goldPurity' ? null : first('Pieces', box))
    if (gold && !goldPurity) {
      const fits = named.every((n) => n === usual)
      if (fits) boxes.goldPurity = usual
      note(fits ? `No gold purity is written for {}, though the metal is gold. The first choice of the admin is entered: ${called(usual)}. Look whether that is right.` : `No gold purity is written for {}, and the metal names another than the first choice of the admin, ${called(usual)}. The box stays empty. Write the purity there.`)
    }
    if (!p.goldWeight && netWeight && goldPurity !== NO_GOLD && (gold || !metal)) { boxes.goldWeight = netWeight; note('The gold to charge is not written for {some}. The net weight is entered there.') }
    if (/(^|\s)rings?$/i.test(p.category ?? '') && !/\b(ear|nose|toe)\s*rings?$/i.test(p.category!) && is.isRing === null) note('The category says ring for {}, and “Is it a ring?” is empty. Write Yes there, or the site does not ask for the size.')
    pieces.push({ reference, name: p.name ?? '', row, boxes, named: { ...(is.collection ? { collection: String(is.collection) } : {}), ...(is.liesAt ? { liesAt: String(is.liesAt) } : {}) }, photographs: [] })
  }
  if (!rows.length && !mistakes.length) mistakes.push('There is no piece on the sheet “Pieces” yet.')
  for (const { is: { reference, ...stone } } of rowsOf('Stones')) if (reference) ((reference as Piece).boxes.stones as Row[]).push(stone)

  // 3. Which photograph shows which piece, and in which place. A row says it, or else its name.
  const shown: { file: string; piece: Piece; n: number; role: string }[] = [], said = new Map<string, ReturnType<typeof rowsOf>>(), role = first('Photographs', 'role') as string, stray: string[] = []
  for (const r of rowsOf('Photographs')) {
    const { filename: file, reference: piece } = r.is as { filename?: string; reference?: Piece }
    if (!file) continue
    said.set(file, [...(said.get(file) ?? []), r])
    const { found, n } = byName(file)
    if (piece) shown.push({ file, piece, n: found.length === 1 && found[0] === piece ? n : Infinity, role: (r.is.role as string) ?? role })
  }
  for (const file of names) if (PICTURE.test(file) && !said.has(file)) {
    const { found, n } = byName(file)
    if (found.length > 1) mistakes.push(`${file} fits ${andList(found.map((p) => p.reference))}. Write the number of its piece as it stands on the sheet “Pieces”, or give it a row on the sheet “Photographs”.`)
    else if (found.length) shown.push({ file, piece: found[0], n, role })
    else stray.push(file)
  }

  // 4. The photographs themselves, one after another. One that lies there twice, or shows several pieces, is one entry of the library, and has one text that says what is on it.
  const photos = new Map<string, Photograph>(), byMark = new Map<string, { photo: Photograph; rows: ReturnType<typeof rowsOf> }>(), iphone: string[] = []
  for (const file of names) if (shown.some((s) => s.file === file)) {
    const looked = await lookAt(path.join(folder, file), today)
    if ('iphone' in looked) iphone.push(file)
    else if ('no' in looked) mistakes.push(`${file} ${looked.no}`)
    else {
      const one = byMark.get(looked.mark) ?? { photo: { name: file, path: path.join(folder, file), mark: looked.mark, type: looked.type, boxes: {} }, rows: [] }
      byMark.set(looked.mark, one)
      for (const r of said.get(file) ?? []) {
        for (const box of ['alt', 'source', 'takenOn', 'withheld']) { const other = one.rows.find((o) => (o.is[box] ?? null) !== null && (r.is[box] ?? null) !== null && o.is[box] !== r.is[box]); if (other) r.no(box, `row ${other.row} says something else of the same photograph. Write the same in both.`) }
        one.rows.push(r)
      }
      const is = (box: string) => one.rows.find((r) => (r.is[box] ?? null) !== null)?.is[box] ?? null, withheld = is('withheld') === true, source = is('source')
      // That it is a real photograph of the piece is a statement of the house, which makes it by naming who took it.
      one.photo.boxes = { alt: is('alt'), provenance: source ? 'original' : null, source, takenOn: is('takenOn') ?? (looked.day && noonOf(looked.day)), withheld, peopleShown: withheld ? 'Somebody who can be recognised' : null }
      one.photo.row = one.rows.find((r) => r.is.alt)?.row
      photos.set(file, one.photo)
    }
  }
  if (iphone.length) mistakes.push(`The site does not take HEIC files, as an iPhone makes them: ${some(iphone)}. Open each on a computer, save it as JPEG, and put that into the folder in its place.`)
  for (const p of pieces) {
    const own = shown.filter((s) => s.piece === p && photos.has(s.file)).sort((a, b) => (a.n === b.n ? (a.n === Infinity ? 0 : names.indexOf(a.file) - names.indexOf(b.file)) : a.n - b.n))
    const once = own.filter((s, i) => own.findIndex((o) => photos.get(o.file) === photos.get(s.file)) === i)
    for (const s of once) { const alike = [...new Set(own.filter((o) => photos.get(o.file) === photos.get(s.file)).map((o) => o.file))]; if (alike.length > 1) remarks.push(`${p.reference} has the same photograph more than once: ${andList(alike)}. It is shown once.`) }
    for (const [i, s] of once.entries()) if (s.n !== Infinity && s.n === once[i - 1]?.n) mistakes.push(`${once[i - 1].file} and ${s.file} ${s.n ? `both have the number ${s.n} of ${p.reference}. Give one of them another number.` : `are both called after ${p.reference}. Put a number behind each.`} Their order is their order on the page.`)
    p.photographs = once.map((s) => ({ photo: photos.get(s.file)!, role: s.role }))
  }

  // 5. What the house should know, and what is not read.
  remarks.unshift(...sheets.filter((s) => !used.has(s) && s.rows.length && !ASIDE.some((a) => isKind(s, a))).map((s) => `The sheet “${s.name}” is not read.`))
  // Where somebody has to look at each piece, each is named.
  remarks.push(...[...notes].map(([says, references]) => says.replace('{}', andList(references)).replace('{some}', some(references))))
  const which = (box: string, is: (value: unknown) => boolean) => [...byMark.values()].filter(({ photo }) => is(photo.boxes[box])).map(({ photo }) => photo.name), undated = which('takenOn', (v) => !v), people = which('withheld', Boolean), rest = names.filter((n) => n !== book && !PICTURE.test(n) && !photos.has(n))
  if (undated.length) remarks.push(`No day is noted in ${some(undated)}, and none is written on the sheet. “Date made” stays empty.`)
  if (people.length) remarks.push(`Somebody can be recognised in ${andList(people)}. It is loaded with a tick at “Take it off the site”. Once that person has agreed in writing, add the paper to the photograph, under Details, and take the tick away.`)
  if (stray.length) remarks.push(`These photographs belong to no piece, and are not loaded: ${some(stray)}. Give each a row on the sheet “Photographs”, or a name such as ${pieces[0]?.reference ?? EXAMPLE}-1.jpg.`)
  if (rest.length) remarks.push(`These are no photographs, and are not loaded: ${some(rest)}. Films and papers are put in by hand, in the library of the admin.`)
  inOrder(mistakes)
  return all
}
const TIDY = { huid: tidyHuid, certificateNumber: tidyNumber }
