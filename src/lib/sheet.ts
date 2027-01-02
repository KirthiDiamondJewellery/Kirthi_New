import path from 'node:path'
import { crc32, inflateRawSync } from 'node:zlib'
import { MB } from './fileKinds'

/**
 * Reads a workbook (.xlsx), which is a zip with pages of XML in it: what people see in its cells, and nothing of how it
 * looks. A small reader of our own does for the one spreadsheet of this site; a package for all of them is a thousand
 * times as large, and has to be kept up to date.
 */
/** A day has no time and no place on earth. A `time` stands alone, as a spreadsheet makes one of “4:2”. A `percent` is the number that the cell shows before the sign: 14 where 0.14 is kept. A `fault` is what a formula gives instead of a value, or nothing when the program that saved the file did not work it out. */
export type Cell = string | number | boolean | { day: string } | { time: string } | { percent: number } | { fault: string } | undefined
/** Only rows in which something stands, each with the number it has on the screen. */
export type Sheet = { name: string; rows: { row: number; cells: Cell[] }[] }

const FILE = 20 * MB, UNPACKED = 100 * MB, ROWS = 2000, COLUMNS = 16384
class Refused extends Error {}
const no = (says: string): never => { throw new Refused(says) }
const AS_EXCEL = 'Open it and save it as an Excel workbook (.xlsx).'
const LOCKED = 'is locked with a password. Open it and save it again without one.'
const DAMAGED = 'is damaged, or was not copied whole. Copy it once more. If that does not help, open it in Excel and save it again.'
const TOO_MUCH = 'unpacks to more than 100 MB, so it is not a list of pieces. Copy its rows into a new copy of the workbook.'
export const NUMBERS = 'is a Numbers file. In Numbers choose File, Export To, Excel, and use the .xlsx that comes out.'
const NOT = 'is not a spreadsheet. Put the workbook (.xlsx) into the folder.'

/** The sheets of a workbook in their order, with how many pictures lie in the file, or one sentence that says why it cannot be read and what to do. */
export function sheetsIn(name: string, file: Buffer): { sheets: Sheet[]; pictures: number; refused?: undefined } | { refused: string; sheets?: undefined; pictures?: undefined } {
  try { return read(file) } catch (e) {
    const code = String((e as { code?: string }).code)
    const says = e instanceof Refused ? e.message : code === 'ERR_BUFFER_TOO_LARGE' ? TOO_MUCH : code.startsWith('Z_') || code === 'ERR_ENCODING_INVALID_ENCODED_DATA' || e instanceof RangeError ? DAMAGED : null
    if (!says) throw e
    return { refused: `“${name}” ${says}` }
  }
}

function read(file: Buffer): { sheets: Sheet[]; pictures: number } {
  if (!file.length) no('is empty. It was probably not copied whole. Copy it once more.')
  if (file.length > FILE) no(`has ${Math.ceil(file.length / MB)} MB. The largest that is read has 20 MB. Photographs lie beside it in the folder, not inside it.`)
  if (file.readUIntBE(0, Math.min(4, file.length)) !== 0x504b0304) return notZip(file)
  const zip = unzip(file)
  if (zip.has('index/document.iwa') || zip.has('index.zip')) no(NUMBERS)
  if (zip.has('xl/workbook.bin')) no(`is a binary Excel file. ${AS_EXCEL}`)
  if (zip.open('mimetype')?.includes('opendocument.spreadsheet')) no(`is an OpenDocument file. ${AS_EXCEL}`)

  /** What a page of the workbook points to, with where that lies. */
  const from = (page: string) => {
    const folder = page.slice(0, page.lastIndexOf('/') + 1), found: { id?: string; kind?: string; page: string }[] = []
    walk(zip.open(`${folder}_rels/${page.slice(folder.length)}.rels`) ?? '', { open: (tag, is) => { if (tag === 'Relationship') found.push({ id: is.Id, kind: is.Type?.split('/').pop(), page: path.posix.join('/', is.Target?.startsWith('/') ? '' : folder, is.Target ?? '').slice(1) }) } })
    return found
  }
  const main = from('').find((r) => r.kind === 'officeDocument')?.page ?? 'xl/workbook.xml', all = from(main)
  const named: { name: string; id?: string }[] = []
  let book = false, old = false
  walk(zip.open(main) ?? '', { open: (tag, is) => {
    if (tag === 'workbook') book = true
    if (tag === 'workbookPr') old = isTrue(is.date1904)
    if (tag === 'sheet') named.push({ name: is.name ?? '', id: is.id })
  } })
  if (!book) no(NOT)
  const other = (kind: string) => zip.open(all.find((r) => r.kind === kind)?.page ?? '') ?? ''
  const words = wordsIn(other('sharedStrings')), shown = shownIn(other('styles')), first = old ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)
  const seen = (style: number, n: number) => {
    const as = shown.get(style)
    if (as === 'percent' || as === 'sign') return { percent: Number((n * (as === 'sign' ? 1 : 100)).toPrecision(12)) }
    if (!as || n < (as === 'day' ? 1 : 0) || n >= 2958466) return n
    if (as === 'time') return { time: new Date(Math.round(n * 1440) * 60000).toISOString().slice(11, 16) }
    // Excel counts a 29th of February in 1900, which there was not.
    return { day: new Date(first + (Math.floor(n) + (!old && n < 60 ? 1 : 0)) * 86400000).toISOString().slice(0, 10) }
  }
  const sheets = named.flatMap(({ name, id }) => {
    const to = all.find((r) => r.id === id)
    return to && to.kind !== 'worksheet' ? [] : [{ name, rows: rowsIn(zip.open(to?.page ?? '') ?? no(DAMAGED), words, seen, name) }]
  })
  return { sheets, pictures: zip.names.filter((n) => /\/media\/./.test(n)).length }
}

/** Excel locks a workbook by putting it into a file of the old kind. */
function notZip(file: Buffer): never {
  if (file.subarray(0, 8).toString('hex') === 'd0cf11e0a1b11ae1') return no(file.includes('EncryptedPackage', 0, 'utf16le') ? LOCKED : `is an old Excel file. ${AS_EXCEL}`)
  const begins = file.toString('utf8', 0, 2000).replace(/^\ufeff/, '')
  return no(!/[\0-\x08\x0e-\x1f\ufffd]/.test(begins) && /^[^<\n]*[,;\t]/.test(begins) ? 'is a plain list. It has no room for three sheets, and loses the noughts at the beginning of a number. Save the workbook itself (.xlsx).' : NOT)
}

/** The files in a zip. Its list stands at the end, so one that was not copied whole has none. No size in it is believed: together the files that are opened never take more than the limit. */
export function unzip(file: Buffer) {
  let end = file.length - 22
  while (end >= 0 && !(file.readUInt32LE(end) === 0x06054b50 && end + 22 + file.readUInt16LE(end + 20) === file.length)) end--
  if (end < 0) no(DAMAGED)
  let n = file.readUInt16LE(end + 10), at = file.readUInt32LE(end + 16), says = 0, room = UNPACKED
  const long = (from: number) => Number(file.readBigUInt64LE(from))
  // Written in the way that is meant for very large files, it has a second end, and a line that says where.
  if (end >= 20 && file.readUInt32LE(end - 20) === 0x07064b50) { const far = long(end - 12); n = long(far + 32); at = long(far + 48) }
  const files = new Map<string, { at: number; packed: number; crc: number; method: number; locked: boolean }>()
  for (; n > 0; n--) {
    if (file.readUInt32LE(at) !== 0x02014b50) no(DAMAGED)
    const name = at + 46 + file.readUInt16LE(at + 28), extra = name + file.readUInt16LE(at + 30)
    // Size, packed size and place. What is too large for its box, or said to be, stands behind the name in this order.
    const sizes = [24, 20, 42].map((box) => file.readUInt32LE(at + box))
    for (let e = name; e < extra; e += 4 + file.readUInt16LE(e + 2)) if (file.readUInt16LE(e) === 1) { let next = e + 4; sizes.forEach((v, i) => { if (v === 0xffffffff) { sizes[i] = long(next); next += 8 } }) }
    if ((says += sizes[0]) > UNPACKED) no(TOO_MUCH)
    files.set(file.toString('utf8', at + 46, name).replaceAll('\\', '/').toLowerCase(), { at: sizes[2], packed: sizes[1], crc: file.readUInt32LE(at + 16), method: file.readUInt16LE(at + 10), locked: file.readUInt16LE(at + 8) % 2 === 1 })
    at = extra + file.readUInt16LE(at + 32)
  }
  return {
    names: [...files.keys()],
    has: (name: string) => files.has(name),
    open: (name: string) => {
      const f = files.get(name.toLowerCase())
      if (!f) return undefined
      if (f.locked) no(LOCKED)
      const from = f.at + 30 + file.readUInt16LE(f.at + 26) + file.readUInt16LE(f.at + 28), packed = file.subarray(from, from + f.packed)
      const data = f.method === 8 ? inflateRawSync(packed, { maxOutputLength: Math.max(1, room) }) : f.method === 0 ? packed : no(DAMAGED)
      if ((room -= data.length) < 0) no(TOO_MUCH)
      // The format allows two ways of writing, and the second one says so in its first two bytes.
      return crc32(data) === f.crc ? new TextDecoder(data[0] === 0xff ? 'utf-16le' : data[0] === 0xfe ? 'utf-16be' : 'utf-8', { fatal: true }).decode(data) : no(DAMAGED)
    },
  }
}

const SIGNS = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"]])
const plain = (s: string) => (s.includes('&') ? s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, n?: string, hex?: string, name?: string) => (n || hex ? String.fromCodePoint(n ? Number(n) : parseInt(hex!, 16)) : (SIGNS.get(name!) ?? all))) : s)
/** The words of a cell. Excel writes some signs as _x000D_. What cannot stand in a text, and in no database, goes, and so does half a sign at the end of a full cell. */
const said = (s: string) => s.replace(/_x([0-9a-f]{4})_/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\r\n?/g, '\n').replace(/[\0-\x08\x0b\x0c\x0e-\x1f]|\p{Cs}/gu, '')
const isTrue = (v?: string) => v === '1' || v === 'true'

const TAG = /<(\/?)(?:[^\s/<>:]*:)?([^\s/<>]+)((?:"[^"<]*"|'[^'<]*'|[^"'<>])*)>/y
type Walk = { open?: (tag: string, is: Record<string, string | undefined>) => void; close?: (tag: string) => void; text?: (words: string) => void }
/** Goes through a page of XML. What stands before a colon in a name is only a short form of the format, and every program has its own. */
function walk(xml: string, on: Walk) {
  for (let at = 0; ; ) {
    const next = xml.indexOf('<', at)
    if (next !== at) on.text?.(plain(xml.slice(at, next < 0 ? undefined : next)))
    if (next < 0) return
    const over = xml.startsWith('<!--', next) ? '-->' : xml.startsWith('<![CDATA[', next) ? ']]>' : /^<[?!]/.test(xml.slice(next, next + 2)) ? '>' : null
    if (over) {
      const end = xml.indexOf(over, next)
      if (end < 0) no(DAMAGED)
      if (over === ']]>') on.text?.(xml.slice(next + 9, end))
      at = end + over.length
      continue
    }
    TAG.lastIndex = next
    const [, ends, tag, inside] = TAG.exec(xml) ?? no(DAMAGED)
    if (!ends) on.open?.(tag, Object.fromEntries([...inside.matchAll(/([^\s=:"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((m) => [m[1], plain(m[2] ?? m[3])])))
    if (ends || inside.endsWith('/')) on.close?.(tag)
    at = TAG.lastIndex
  }
}

/** The list of words that the cells point into. A word can come in parts, some of them bold. The reading aid of a Japanese keyboard is no part of it. */
function wordsIn(xml: string) {
  const words: string[] = []
  let part = false, aside = false
  walk(xml, {
    open: (tag) => { if (tag === 'si') words.push(''); else if (tag === 't') part = true; else if (tag === 'rPh') aside = true },
    text: (s) => { if (part && !aside) words[words.length - 1] += s },
    close: (tag) => { if (tag === 't') part = false; else if (tag === 'rPh') aside = false },
  })
  return words.map(said)
}

/** The styles that show a number as a day, as a time alone, or as a per cent: most work that out, and some only write the `sign` behind it. The first 163 ways of showing one have no words of their own in the file. */
function shownIn(xml: string) {
  const codes = new Map<string | undefined, string>(), shown = new Map<number, 'day' | 'time' | 'percent' | 'sign'>()
  let used = false, n = 0
  const as = (id = '') => {
    const code = codes.get(id)?.replace(/"[^"]*"|\[(?![hms]+\])[^\]]*\]|[\\_*]./gi, '')
    if (code === undefined ? /^(1[4-7]|22|2[7-9]|3[0-6]|5[0-8])$/.test(id) : /[dy]|mmm/i.test(code)) return 'day'
    if (code === undefined ? /^(9|10)$/.test(id) : code.includes('%')) return 'percent'
    if (/^[#0.,]+\s*("\s*%\s*"|\\%)/.test(codes.get(id) ?? '')) return 'sign'
    // “Rs” has an s as well, and figures behind it. In a time only the parts of a second are written like those.
    return (code === undefined ? /^(1[89]|2[01]|4[5-7])$/.test(id) : /[hs]/i.test(code) && !/[#?]|(^|[^.0])0/.test(code)) && 'time'
  }
  walk(xml, {
    open: (tag, is) => {
      if (tag === 'numFmt') codes.set(is.numFmtId, is.formatCode ?? '')
      else if (tag === 'cellXfs') used = true
      else if (tag === 'xf' && used) { const kind = as(is.numFmtId); if (kind) shown.set(n, kind); n++ }
    },
    close: (tag) => { if (tag === 'cellXfs') used = false },
  })
  return shown
}

/** "AB12" is the 28th column, counted from 0, and the row 12. Nothing else is a place. */
const placeOf = (ref = '') => { const [, letters = '', row] = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref) ?? []; return { col: [...letters.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, row: Number(row) } }

function rowsIn(xml: string, words: string[], seen: (style: number, n: number) => Cell, name: string) {
  const rows = new Map<number, Cell[]>(), filled = new Set<number>(), merged: string[] = []
  let row = 0, col = -1, kind = '', style = 0, value = '', worked = false, part = false, aside = false
  const cell = (): Cell => {
    if (kind === 'inlineStr' || kind === 'str') return said(value) || undefined
    if (!value.trim()) return worked ? { fault: '' } : undefined
    if (kind === 's') return (words[Number(value)] ?? no(DAMAGED)) || undefined
    if (kind === 'b') return isTrue(value)
    if (kind === 'e') return { fault: value }
    if (kind === 'd') return /^\d{4}-/.test(value) ? { day: value.slice(0, 10) } : /^\d\d:/.test(value) ? { time: value.slice(0, 5) } : value
    return Number.isNaN(Number(value)) ? value : seen(style, Number(value))
  }
  walk(xml, {
    // A row or a cell that does not say where it stands comes right after the one before.
    open: (tag, is) => {
      if (tag === 'row') { row = Number(is.r) || row + 1; col = -1 }
      else if (tag === 'c') { const at = placeOf(is.r); col = at.col < 0 ? col + 1 : at.col; row = at.row || row; kind = is.t ?? ''; style = Number(is.s ?? 0); value = ''; worked = false }
      else if (tag === 'v' || tag === 't') part = true
      else if (tag === 'f') worked = true
      else if (tag === 'rPh') aside = true
      else if (tag === 'mergeCell' && is.ref) merged.push(is.ref)
    },
    text: (s) => { if (part && !aside) value += s },
    close: (tag) => {
      if (tag === 'v' || tag === 't') part = false
      else if (tag === 'rPh') aside = false
      else if (tag === 'c') {
        const is = cell()
        if (is === undefined || col >= COLUMNS) return
        if (!rows.has(row)) rows.set(row, [])
        rows.get(row)![col] = is
        // Google Sheets writes a tick that is not set into every row of its column, also where nobody has written anything.
        if (is !== false && filled.add(row).size > ROWS) no(`has more than 2,000 rows on the sheet “${name}”. Divide it into two files, and load one after the other.`)
      }
    },
  })
  // Of cells that belong together only the first has the value. Downwards people see it beside each row; across they see one cell.
  for (const ref of merged) {
    const [from, to] = ref.split(':').map(placeOf), is = rows.get(from.row)?.[from.col]
    if (is !== undefined && to) for (const n of filled) if (n > from.row && n <= to.row) rows.get(n)![from.col] ??= is
  }
  return [...filled].map((n) => ({ row: n, cells: rows.get(n)! }))
}
