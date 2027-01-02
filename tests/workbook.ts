import { crc32, deflateRawSync } from 'node:zlib'
import { plainHeading, SHEETS } from '@/lib/firstPieces'

/** One file in a zip. What is not usual about it is said: it is kept as it is, it lies about its size, it is locked, its size follows behind it, or it was packed elsewhere. */
type Packed = { data: string | Buffer; stored?: boolean; says?: number; locked?: boolean; late?: boolean; body?: Buffer }
const u16 = (...n: number[]) => { const b = Buffer.alloc(n.length * 2); n.forEach((v, i) => b.writeUInt16LE(v, i * 2)); return b }
const u32 = (...n: number[]) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32LE(v >>> 0, i * 4)); return b }
const u64 = (...n: number[]) => { const b = Buffer.alloc(n.length * 8); n.forEach((v, i) => b.writeBigUInt64LE(BigInt(v), i * 8)); return b }
const MANY = 0xffffffff

/** A zip as other programs write it, byte by byte. `long` writes sizes and places in the way that is meant for very large ones: some programs do so for every file. */
export function zip(files: Record<string, string | Buffer | Packed>, { long = false, comment = '' } = {}) {
  const parts: Buffer[] = [], list: Buffer[] = []
  let at = 0
  for (const [path, f] of Object.entries(files)) {
    const { data, stored = false, says, locked = false, late = false, body: packed } = typeof f === 'string' || Buffer.isBuffer(f) ? { data: f } as Packed : f
    const raw = Buffer.from(data as string), body = packed ?? (stored ? raw : deflateRawSync(raw)), name = Buffer.from(path), size = says ?? raw.length, crc = crc32(raw)
    const kind = [(locked ? 1 : 0) | (late ? 8 : 0) | 0x800, stored ? 0 : 8, 0, 0x5b9a]
    const head = Buffer.concat([u32(0x04034b50), u16(20, ...kind), late ? u32(0, 0, 0) : u32(crc, body.length, size), u16(name.length, 0), name])
    const tail = late ? Buffer.concat([u32(0x08074b50, crc, body.length, size)]) : Buffer.alloc(0)
    const extra = long ? Buffer.concat([u16(1, 24), u64(size, body.length, at)]) : Buffer.alloc(0)
    list.push(Buffer.concat([u32(0x02014b50), u16(45, 20, ...kind), u32(crc, long ? MANY : body.length, long ? MANY : size), u16(name.length, extra.length, 0, 0, 0), u32(0, long ? MANY : at), name, extra]))
    parts.push(head, body, tail)
    at += head.length + body.length + tail.length
  }
  const all = Buffer.concat(list), n = list.length
  const far = long ? Buffer.concat([u32(0x06064b50), u64(44), u16(45, 45), u32(0, 0), u64(n, n, all.length, at), u32(0x07064b50, 0), u64(at + all.length), u32(1)]) : Buffer.alloc(0)
  const end = Buffer.concat([u32(0x06054b50), u16(0, 0, long ? 0xffff : n, long ? 0xffff : n), u32(long ? MANY : all.length, long ? MANY : at), u16(comment.length), Buffer.from(comment)])
  return Buffer.concat([...parts, all, far, end])
}

export type Value = string | number | boolean | null | undefined | { day: string } | { time: string } | { percent: number }
const X = 'http://schemas.openxmlformats.org', MAIN = `${X}/spreadsheetml/2006/main`, HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
export const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const column = (i: number): string => (i < 26 ? '' : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26))
/** The number of a day as Excel counts them, and a time as a part of one. */
const serial = (day: string) => Math.round((Date.parse(day) - Date.UTC(1899, 11, 30)) / 86400000), part = (time: string) => (Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) / 1440

/** The parts of a workbook that are the same whatever stands in it. A test puts its own in the place of one of them. */
export function parts(sheets: string[], more: Record<string, string | Buffer> = {}) {
  const rel = (id: string, kind: string, to: string) => `<Relationship Id="${id}" Type="${X}/officeDocument/2006/relationships/${kind}" Target="${to}"/>`
  const kind = (path: string, name: string) => `<Override PartName="/xl/${path}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${name}+xml"/>`
  const rels = (inside: string) => `${HEAD}<Relationships xmlns="${X}/package/2006/relationships">${inside}</Relationships>`
  return {
    '[Content_Types].xml': `${HEAD}<Types xmlns="${X}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${kind('workbook', 'sheet.main')}${kind('styles', 'styles')}${kind('sharedStrings', 'sharedStrings')}${sheets.map((_, i) => kind(`worksheets/sheet${i + 1}`, 'worksheet')).join('')}</Types>`,
    '_rels/.rels': rels(rel('rId3', 'extended-properties', 'docProps/app.xml') + rel('rId1', 'officeDocument', 'xl/workbook.xml')),
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${X}/officeDocument/2006/relationships"><workbookPr defaultThemeVersion="166925"/><sheets>${sheets.map((s, i) => `<sheet name="${escaped(s)}" sheetId="${i + 7}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029"/></workbook>`,
    'xl/_rels/workbook.xml.rels': rels(sheets.map((_, i) => rel(`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('') + rel('rId98', 'styles', 'styles.xml') + rel('rId99', 'sharedStrings', 'sharedStrings.xml')),
    // The first style is for everything, the second for days, the third for words, the fourth for rupees, the fifth for a time, the sixth for a per cent.
    'xl/styles.xml': `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;Rs&quot;\\ #,##0"/></numFmts><cellStyleXfs count="1"><xf numFmtId="14" fontId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="20" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ...more,
  }
}

/** A workbook with these rows, in the way Excel writes one. A row that is `null` is left out, as Excel leaves out an empty one. */
export function book(sheets: Record<string, (Value[] | null)[]>) {
  const words: string[] = [], word = (s: string) => (words.includes(s) ? words.indexOf(s) : words.push(s) - 1)
  const cell = (v: Value, at: string) => (v == null || v === '' ? '' : typeof v === 'string' ? `<c r="${at}" s="2" t="s"><v>${word(v)}</v></c>` : typeof v === 'number' ? `<c r="${at}"><v>${v}</v></c>` : typeof v === 'boolean' ? `<c r="${at}" t="b"><v>${Number(v)}</v></c>` : 'day' in v ? `<c r="${at}" s="1"><v>${serial(v.day)}</v></c>` : 'percent' in v ? `<c r="${at}" s="5"><v>${v.percent / 100}</v></c>` : `<c r="${at}" s="4"><v>${part(v.time)}</v></c>`)
  const pages = Object.values(sheets).map((rows) => `${HEAD}<worksheet xmlns="${MAIN}"><sheetData>${rows.map((row, r) => (row ? `<row r="${r + 1}" spans="1:${row.length}">${row.map((v, c) => cell(v, column(c) + (r + 1))).join('')}</row>` : '')).join('')}</sheetData></worksheet>`)
  return zip({
    ...parts(Object.keys(sheets)), ...Object.fromEntries(pages.map((xml, i) => [`xl/worksheets/sheet${i + 1}.xml`, xml])),
    'xl/sharedStrings.xml': `${HEAD}<sst xmlns="${MAIN}" count="${words.length}" uniqueCount="${words.length}">${words.map((s) => `<si><t xml:space="preserve">${escaped(s)}</t></si>`).join('')}</sst>`,
  })
}

export type Line = Record<string, Value>
/** A workbook in which these rows are filled in. A heading may be written here without its unit, “Net weight” for “Net weight (g)”. The first row of each sheet has its headings, so what is filled in begins in row 2. */
export const filled = (sheets: Partial<Record<string, Line[]>>) => book(Object.fromEntries(Object.entries(sheets).map(([name, lines]) => {
  const used = [...new Set(lines!.flatMap((l) => Object.keys(l)))], full = (h: string) => SHEETS[name as keyof typeof SHEETS]?.find((x) => plainHeading(x.heading) === h)?.heading ?? h
  return [name, [used.map(full), ...lines!.map((l) => used.map((h) => l[h]))]]
})))
