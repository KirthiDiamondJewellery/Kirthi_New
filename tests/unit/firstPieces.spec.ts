import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { FlattenedField, Validate } from 'payload'
import sharp from 'sharp'
import { afterAll, describe, expect, it } from 'vitest'
import { BOUTIQUES, EXAMPLE, HINT, plainHeading, readPieces, SHEETS, SOLD } from '@/lib/firstPieces'
import { FIRST_KINDS } from '@/lib/kinds'
import { sheetsIn, unzip } from '@/lib/sheet'
import config from '@/payload.config'
import { book, escaped, filled, type Line, parts, type Value, zip } from '../workbook'

/** The house fills in a spreadsheet for its first pieces. Everything in this file is invented: the pieces, their numbers, and the pictures, which are plain colours. */
const c = await config, folders: string[] = [], NOW = new Date('2026-12-26T12:00:00+05:30')
const WORKBOOK = 'docs/handbook/first-pieces.xlsx'
type Kind = keyof typeof SHEETS
/** What is read in a folder with these files. */
async function readIn(files: Record<string, string | Buffer>) {
  const folder = await mkdtemp(path.join(tmpdir(), 'first-pieces-'))
  folders.push(folder)
  for (const [name, data] of Object.entries(files)) { await mkdir(path.dirname(path.join(folder, name)), { recursive: true }); await writeFile(path.join(folder, name), data) }
  return readPieces(folder, c, NOW)
}
afterAll(async () => { for (const f of folders) await rm(f, { recursive: true, force: true }) })
const RING: Line = { 'Reference number': 'KD-1001', Name: 'Invented ring' }
const wrongIn = async (sheets: Partial<Record<string, Line[]>>, files = {}) => (await readIn({ 'pieces.xlsx': filled(sheets), ...files })).mistakes
/** What becomes of one cell of a piece: the value for its box, or the mistake. */
async function cell(heading: string, value: Value, more: Line = {}) {
  const { pieces, mistakes } = await readIn({ 'pieces.xlsx': filled({ Pieces: [{ ...RING, ...more, [heading]: value }] }) })
  const { box } = SHEETS.Pieces.find((x) => plainHeading(x.heading) === heading)!
  return mistakes.length ? mistakes.map((m) => m.replace(`Pieces, row 2, ${heading}: `, '')).join('\n') : pieces[0].boxes[box]
}
const picture = (colour: string, exif?: Record<string, Record<string, string>>) => { const s = sharp({ create: { width: 60, height: 40, channels: 3, background: colour } }).jpeg(); return (exif ? s.withExif(exif) : s).toBuffer() }

const boxes = (list: string) => (c.collections.find((x) => x.slug === list)!.flattenedFields)
const within = (list: string, name: string) => (boxes(list).find((f) => f.name === name) as { flattenedFields: FlattenedField[] }).flattenedFields
const labels = (f: FlattenedField | undefined) => (f as unknown as { options: (string | { label: string })[] }).options.map((o) => (typeof o === 'string' ? o : o.label))

describe('the workbook in the handbook', async () => {
  const file = await readFile(WORKBOOK), { sheets = [] } = sheetsIn('first-pieces.xlsx', file), page = (name: string) => sheets.find((s) => s.name === name)!, xml = unzip(file)
  const lists = page('Lists'), column = (heading: string) => { const at = lists.rows[0].cells.indexOf(heading); return lists.rows.slice(1).map((r) => r.cells[at]).filter((v) => v !== undefined) }
  const IN: Record<Kind, FlattenedField[]> = { Pieces: boxes('pieces'), Stones: within('pieces', 'stones'), Photographs: [...boxes('media'), ...within('pieces', 'images')] }

  it('has its sheets in the order in which they are filled in, with the headings that the loader reads, and a hint beneath each', () => {
    expect(sheets.map((s) => s.name)).toEqual(['How to fill this in', 'Pieces', 'Stones', 'Photographs', 'Lists'])
    for (const [name, columns] of Object.entries(SHEETS)) {
      const [head, hints, ...rest] = page(name).rows
      expect([head.row, ...head.cells]).toEqual([1, ...columns.map((x) => x.heading)])
      expect([hints.row, hints.cells.length, hints.cells.filter((h) => !String(h).startsWith(HINT))]).toEqual([2, columns.length, []])
      expect(rest, 'no piece stands in it').toEqual([])
    }
  })

  it('has a column only for a box that is there, of the kind that is written into it', () => {
    const TYPE: Record<string, string[]> = { line: ['text'], category: ['text'], ready: ['select'], laboratory: ['select'], exact: ['text'], lines: ['textarea'], paragraphs: ['richText'], grams: ['number'], carats: ['number'], millimetres: ['number'], rupees: ['number'], labour: ['number'], way: ['select'], many: ['number'], days: ['number'], choice: ['select', 'radio'], yes: ['checkbox'], entry: ['relationship'], boutique: ['relationship'], day: ['date'], file: ['text'], piece: ['text'] }
    for (const [name, columns] of Object.entries(SHEETS) as [Kind, (typeof SHEETS)[Kind]][]) for (const { heading, box, is } of columns)
      expect(TYPE[is], `${name}, ${heading}`).toContain((name !== 'Pieces' && box === 'reference' ? boxes('pieces') : IN[name]).find((f) => f.name === box)?.type)
  })

  it('has a column for every box of a piece, but for those that nobody can fill in from a sheet', () => {
    const LEFT_OUT = ['slug', 'publishedSlug', 'images', 'stones', 'film', 'spin', 'certificateFile', 'priceAgain', 'priceNote', 'leadTime', 'relatedPieces', 'bridalStories', 'layout', 'seo', 'featured', 'featuredFrom', 'featuredUntil', 'sortOrder', 'savedBy', 'savedFrom', '_status', 'deletedAt', 'createdAt', 'updatedAt', 'id']
    const own = boxes('pieces').map((f) => f.name)
    expect(own.filter((n) => !SHEETS.Pieces.some((x) => x.box === n) && !LEFT_OUT.includes(n))).toEqual([])
    expect(within('pieces', 'stones').map((f) => f.name).filter((n) => n !== 'id' && !SHEETS.Stones.some((x) => x.box === n))).toEqual([])
  })

  it('offers the words of the admin in its lists, all of them and in the same order', () => {
    // That a piece is sold is no word of the admin, and the last one here.
    const choices = (Object.entries(SHEETS) as [Kind, (typeof SHEETS)[Kind]][]).flatMap(([name, columns]) => columns.filter((x) => ['choice', 'ready', 'laboratory', 'way'].includes(x.is)).map((x) => [x.heading, [...labels(IN[name].find((f) => f.name === x.box)), ...(x.is === 'ready' ? [SOLD.label] : [])]]))
    expect(choices.map(([heading]) => heading)).toHaveLength(8)
    for (const [heading, words] of choices) expect(column(heading as string), heading as string).toEqual(words)
    expect(column('Kind of piece')).toEqual(FIRST_KINDS)
    expect(column('Which boutique has it?')).toEqual(BOUTIQUES)
    expect(column('Yes or No')).toEqual(['Yes', 'No'])
  })
  it('has no heading that begins with a word of its list, because a spreadsheet would complete that word to the heading', () => {
    const lists = (Object.entries(SHEETS) as [Kind, (typeof SHEETS)[Kind]][]).flatMap(([, columns]) => columns).map(({ heading }) => [heading, column(heading)] as const)
    expect(lists.filter(([, words]) => words.length).length).toBeGreaterThan(8)
    expect(lists.filter(([heading, words]) => words.some((w) => heading.toLowerCase().startsWith(String(w).toLowerCase())))).toEqual([])
  })

  /** Where a sheet lets people choose, and what it takes in a cell, by its heading. The file is kept by hand, and LibreOffice writes one rule for neighbours, for the first thousand rows. */
  const checks = (name: string) => {
    const page = xml.open(`xl/worksheets/sheet${sheets.findIndex((s) => s.name === name) + 1}.xml`)!, head = SHEETS[name as Kind].map((x) => x.heading)
    const at = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1, row = (ref: string) => Number(ref.replace(/\D/g, ''))
    return { page, found: Object.fromEntries([...page.matchAll(/<dataValidation ([^>]*?)>(.*?)<\/dataValidation>/gs)].flatMap(([, is, inside]) => /sqref="([^"]+)"/.exec(is)![1].split(' ').flatMap((range) => {
      const [from, to] = range.split(':')
      expect([row(from), row(to) > 1000], range).toEqual([3, true])
      return head.slice(at(from), at(to) + 1).map((heading) => [heading, { type: /type="(\w+)"/.exec(is)?.[1], operator: /operator="(\w+)"/.exec(is)?.[1], style: /errorStyle="(\w+)"/.exec(is)?.[1], says: /showErrorMessage="(?:1|true)"/.test(is) ? / error="([^"]*)"/.exec(is)?.[1] : undefined, figures: [...inside.matchAll(/<formula\d>(.*?)<\/formula\d>/g)].map((m) => m[1]) }])
    }))) }
  }
  it('keeps its headings in sight, and lets people choose from the list of each column', () => {
    for (const [name, columns] of Object.entries(SHEETS)) {
      const { page, found } = checks(name)
      expect(page).toMatch(/<pane [^>]*topLeftCell="B2"[^>]*state="frozen"/)
      expect(page).toMatch(/<autoFilter ref="A1:[A-Z]+\d{4}"/)
      for (const { heading, is, box } of columns) if (['choice', 'yes', 'way'].includes(is) || ['category', 'liesAt'].includes(box)) {
        const list = lists.rows[0].cells.indexOf(is === 'yes' ? 'Yes or No' : heading), letter = String.fromCharCode(65 + list)
        expect([found[heading]?.type, found[heading]?.figures[0]], heading).toEqual(['list', `Lists!$${letter}$2:$${letter}$${column(lists.rows[0].cells[list] as string).length + 1}`])
      }
    }
  })
  it('keeps a word of your own where the hint asks for one: without a box, LibreOffice takes it away again and says nothing', () => {
    const { found } = checks('Pieces'), own = SHEETS.Pieces.filter((_, i) => /word of your own|name of another/.test(String(page('Pieces').rows[1].cells[i]))).map((x) => x.heading)
    expect(own).toEqual(['Kind of piece', 'Report from'])
    for (const [heading, { type, style, says }] of Object.entries(found)) if (type === 'list') expect([heading, style, says]).toEqual([heading, own.includes(heading) ? 'information' : undefined, expect.stringContaining(own.includes(heading) ? 'Press OK, and it stays as you have written it.' : 'Please choose one of the words in the list')])
  })
  it('takes the figures that the admin takes', () => {
    const { found } = checks('Pieces')
    for (const { heading, box, is } of SHEETS.Pieces) if (['grams', 'millimetres', 'rupees', 'days'].includes(is)) {
      const { min, max } = IN.Pieces.find((f) => f.name === box) as { min?: number; max?: number }, { figures, operator } = found[heading], [least, most] = figures.map(Number)
      if (max !== undefined) expect([least, most], heading).toEqual([min, max])
      else if (is === 'grams') expect([operator, least], heading).toEqual(['greaterThan', 0])
      else if (is === 'days') {
        const says = (v: number) => (IN.Pieces.find((f) => f.name === box) as { validate: Validate }).validate(v, {} as never)
        expect([says(least), says(most), typeof says(least - 1), typeof says(most + 1)], heading).toEqual([true, true, 'string', 'string'])
      } else if (box === 'price') expect(least, heading).toBe(min)
      else {
        // Nothing, or as much as the admin asks for.
        const [, from] = /^AND\(ISNUMBER\((\w+3)\),OR\(\1=0,\1&gt;=(\d+)\)\)$/.exec(figures[0])?.slice(1) ?? [], says = (v: number) => (IN.Pieces.find((f) => f.name === box) as { validate: Validate }).validate(v, {} as never)
        expect([says(0), says(Number(from)), typeof says(Number(from) - 0.01), found[heading].says], heading).toEqual([true, true, 'string', expect.stringContaining('The commas come by themselves.')])
      }
    }
  })

  it('takes for the labour what the loader understands, and asks about a small number as long as nobody has said what it means', () => {
    const { found } = checks('Pieces'), [how, labour] = SHEETS.Pieces.filter((x) => /labour/i.test(x.heading)).map((x) => String.fromCharCode(65 + SHEETS.Pieces.indexOf(x)))
    // Of “14%” a spreadsheet makes 0.14, and “850 per gram” stays words. The way is chosen in the column before it.
    expect([how.charCodeAt(0) + 1, found.Labour.figures]).toEqual([labour.charCodeAt(0), [`OR(ISTEXT(${labour}3),AND(${labour}3&gt;=0,OR(${labour}3&lt;=3,${labour}3&gt;=100,${how}3&lt;&gt;"")))`]])
    expect(found.Labour.says).toContain('How is the labour reckoned?')
  })

  it('names an example that does not exist, in words on its first sheet, and nowhere else', () => {
    const says = (name: string) => JSON.stringify(page(name).rows)
    expect(says('How to fill this in')).toContain(`reference number ${EXAMPLE}`)
    for (const name of Object.keys(SHEETS)) expect(says(name)).not.toContain(EXAMPLE)
  })

  it('is told that nothing stands in it as long as it is empty', async () => {
    expect(await readIn({ 'first-pieces.xlsx': file })).toEqual({ pieces: [], mistakes: ['There is no piece on the sheet “Pieces” yet.'], remarks: [] })
  })

  it('is read when somebody has written into it, below the hints', async () => {
    const files = Object.fromEntries(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/sharedStrings.xml', ...sheets.map((_, i) => `xl/worksheets/sheet${i + 1}.xml`)].flatMap((name) => { const data = xml.open(name); return data === undefined ? [] : [[name, data]] }))
    const words = (row: number, ...cells: string[]) => `<row r="${row}">${cells.map((w, i) => `<c r="${String.fromCharCode(65 + i)}${row}" t="inlineStr"><is><t>${escaped(w)}</t></is></c>`).join('')}</row>`
    const put = (sheet: number, row: string) => { const name = `xl/worksheets/sheet${sheet}.xml`; files[name] = files[name].replace(/(<row r="3".*)?<\/sheetData>/s, `${row}</sheetData>`) }
    put(2, words(3, 'KD-1001', 'Invented ring', 'Ring')); put(3, words(3, 'KD-1001', 'Diamond', 'Natural')); put(4, words(3, 'one.jpg', 'KD-1001', 'A ring'))
    const { pieces, mistakes } = await readIn({ 'pieces.xlsx': zip(files), 'one.jpg': await picture('gold') })
    expect(mistakes).toEqual([])
    expect(pieces).toMatchObject([{ reference: 'KD-1001', name: 'Invented ring', row: 3, boxes: { category: 'Ring', stones: [{ type: 'Diamond', origin: 'natural' }] }, photographs: [{ photo: { boxes: { alt: 'A ring' } } }] }])
  })
})

describe('a figure', () => {
  it.each<[string, Value, unknown]>([
    ['Net weight', 4.2, 4.2], ['Net weight', '4.2', 4.2], ['Net weight', ' 4.2 g ', 4.2], ['Net weight', '4.2 gms.', 4.2], ['Net weight', '4.20 Grams', 4.2], ['Net weight', '.85', 0.85], ['Net weight', 4.2000000000000455, 4.2], ['Net weight', '-', null], ['Net weight', 'n/a', null], ['Net weight', '  ', null],
    ['Net weight', '4,2', '“4,2” is not clear. Write 4.2.'],
    ['Net weight', '1,234', '“1,234” is not clear. Write 1.234 or 1234.'],
    ['Net weight', '4.2 ct', '“4.2 ct” is not clear. Write the weight in grams, for example 4.2.'],
    ['Net weight', 'approx. 4', '“approx. 4” is not clear. Write the weight in grams, for example 4.2.'],
    ['Net weight', '4.2 to 4.5', '“4.2 to 4.5” is not clear. Write the weight in grams, for example 4.2.'],
    ['Net weight', 0, '“0” cannot be right. Leave the cell empty if it is not known.'],
    ['Net weight', -4.2, '“-4.2” cannot be right. Leave the cell empty if it is not known.'],
    ['Net weight', true, 'there is a tick in this cell. Write the weight in grams, for example 4.2.'],
    ['Net weight', { day: '2026-02-04' }, 'the spreadsheet has made a date of this, 4 February 2026. Write the weight in grams, for example 4.2.'],
    // “4:2”, by a slip of the finger. As a figure it would be 0.168 grams.
    ['Net weight', { time: '04:02' }, 'the spreadsheet has made a time of this, 04:02. Write the weight in grams, for example 4.2.'],
    ['Diamonds', 120000, 120000], ['Diamonds', '1,20,000', 120000], ['Diamonds', '₹1,20,000', 120000], ['Diamonds', 'Rs. 1,20,000/-', 120000], ['Diamonds', '₹ 12,34,567.50', 1234567.5], ['Diamonds', '1,200,000', 1200000], ['Diamonds', 'INR 1 20 000 only', 120000], ['Diamonds', '1,20,000 Rupees', 120000], ['Diamonds', '45,000/=', 45000], ['Diamonds', '0', 0],
    ['Diamonds', '1.2 lakh', '“1.2 lakh” is not clear. Write 120000 if that is meant.'],
    ['Diamonds', '₹1.2 Lakhs', '“₹1.2 Lakhs” is not clear. Write 120000 if that is meant.'],
    ['Diamonds', '2.5L', '“2.5L” is not clear. Write 250000 if that is meant.'],
    ['Diamonds', '1.5 crore', '“1.5 crore” is not clear. Write 15000000 if that is meant.'],
    ['Diamonds', '45k', '“45k” is not clear. Write 45000 if that is meant.'],
    ['Diamonds', '1,20,00', '“1,20,00” is not clear. Write the whole amount in rupees, for example 120000.'],
    ['Diamonds', '4,2', '“4,2” is not clear. Write the whole amount in rupees, for example 120000.'],
    // Elsewhere a point stands where India has a comma. Paise have two figures, but for those that a formula has worked out.
    ['Diamonds', '120.000', '“120.000” is not clear. Write 120000 or 120.'], ['Diamonds', '1.250.000', '“1.250.000” is not clear. Write the whole amount in rupees, for example 120000.'], ['Labour', 2684.073, 2684.073],
    ['Diamonds', '-500', '“-500” cannot be right. Leave the cell empty if it is not known.'],
    ['Diamonds', 0.25, '“0.25” is less than one rupee. Write the whole amount in rupees, for example 120000.'], ['Hallmarking', 45, 45],
    // Many shops reckon their labour in per cent. A cell for figures makes 0.14 of “14%”, and shows nothing of it.
    ['Labour', 0.14, '“0.14” looks like 14 per cent. Choose under “How is the labour reckoned?” what the number means, or write the amount for the whole piece in rupees, for example 11200.'],
    ['Labour', 12.5, '“12.5” looks like 12.5 per cent. Choose under “How is the labour reckoned?” what the number means, or write the amount for the whole piece in rupees, for example 11200.'],
    ['Diamonds', { percent: 14 }, '“14%” is a percentage, and not an amount. Write the whole amount in rupees, for example 120000.'], ['Net weight', { percent: 4.2 }, '“4.2%” is not clear. Write the weight in grams, for example 4.2.'],
    ['Labour', 'Rs. 11,200/-', 11200], ['Labour', 0, 0], ['Labour', 100, 100],
    // Somebody writes something, because an empty cell looks forgotten.
    ['Net weight', '?', '“?” is not a number. Write the weight in grams, for example 4.2, or leave the cell empty until it is known.'],
    ['Gross weight', 'not known', '“not known” is not a number. Write the weight in grams, for example 4.2, or leave the cell empty until it is known.'],
    ['Diamonds', 'as per rate', '“as per rate” is not a number. Write the whole amount in rupees, for example 120000, or leave the cell empty until it is known.'],
    ['Net weight', '2 pavan', '“2 pavan” is not clear. Write 16 if that is meant.'],
    ['Fixed price instead', '1,85,000', 185000],
    ['Fixed price instead', 185000.5, '“185000.5” cannot be entered. Write a whole number, at least 1.'],
    ['Days until delivery', '21 days', 21],
    ['Days until delivery', '3 weeks', 21],
    ['Days until delivery', '15-20 days', '“15-20 days” names two figures. Write the longer one: 20.'],
    ['Days until delivery', '2 to 3 weeks', '“2 to 3 weeks” names two figures. Write the longer one: 21.'],
    ['Days until delivery', '20-15 days.', '“20-15 days.” names two figures. Write the longer one: 20.'],
    ['Days until delivery', '1 month', '“1 month” is not clear. Write 30 if that is meant.'],
    // Somebody who writes that there is nothing has said it, and need not write it again as a figure.
    ['Diamonds', 'Nil', 0], ['Coloured stones', 'none.', 0], ['Hallmarking', 'ZERO', 0], ['Hallmarking', 'free', 0], ['Net weight', 'nil', '“nil” is not a number. Write the weight in grams, for example 4.2, or leave the cell empty until it is known.'],
    ['Days until delivery', '1-2 months', '“1-2 months” names two figures. Write the longer one: 60.'],
    ['Days until delivery', '10 to 15 working days', '“10 to 15 working days” is not clear. Write the number of days, for example 21.'],
    ['Days until delivery', 200, '“200” cannot be entered. Write a whole number from 1 to 120.'],
    ['Days until delivery', 21.5, '“21.5” cannot be entered. Write a whole number from 1 to 120.'],
  ])('beneath “%s”, written %j, is %j', async (heading, value, is) => { expect(await cell(heading, value)).toBe(is) })

  it('for the inner diameter lies where the admin wants it', async () => {
    const ring = { 'Is it a ring?': 'Yes' }
    expect([await cell('Inner diameter', '16.5 mm', ring), await cell('Inner diameter', 11, ring), await cell('Inner diameter', '1.65 cm', ring)])
      .toEqual([16.5, '“11” cannot be entered. Write a number from 12 to 25.', '“1.65 cm” is not clear. Write the diameter in millimetres, for example 16.5.'])
  })
  it('of the stones is a whole number, and their weight in carats', async () => {
    const stones = async (more: Line) => { const { pieces, mistakes } = await readIn({ 'p.xlsx': filled({ Pieces: [RING], Stones: [{ 'Reference number': 'KD-1001', Stone: 'Diamond', ...more }] }) }); return mistakes.length ? mistakes.map((m) => m.replace(/^Stones, row 2, /, '')) : pieces[0].boxes.stones }
    expect(await stones({ 'How many': '12 nos', 'Weight in carats': '0.45 cts' })).toEqual([{ type: 'Diamond', origin: null, shape: null, count: 12, carat: 0.45, colour: null, clarity: null, cut: null, setting: null, treatment: null }])
    expect(await stones({ 'Weight in carats': '45 cents' })).toMatchObject([{ carat: 0.45 }])
    expect(await stones({ 'How many': 2.5, 'Weight in carats': '45 points' })).toEqual(['How many: “2.5” cannot be entered. Write a whole number, at least 1.', 'Weight in carats: “45 points” is not clear. Write the weight in carats, for example 0.45.'])
    expect(await stones({ 'How many': 0, 'Weight in carats': '0,45' })).toEqual(['How many: “0” cannot be entered. Write a whole number, at least 1.', 'Weight in carats: “0,45” is not clear. Write 0.45.'])
  })
  it('that a formula gives is taken, and one without a result is named', async () => {
    const head = ['Reference number*', 'Name*', 'Net weight (g)', 'Labour (Rs)'], one = (inside: string) => zip({ ...parts(['Pieces'], { 'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row r="1">${head.map((h) => `<c t="inlineStr"><is><t>${h}</t></is></c>`).join('')}</row><row r="2"><c t="inlineStr"><is><t>KD-1</t></is></c><c t="inlineStr"><is><t>Invented</t></is></c>${inside}</row></sheetData></worksheet>` }) })
    expect((await readIn({ 'p.xlsx': one('<c><f>2.1*2</f><v>4.2</v></c>') })).pieces[0].boxes.netWeight).toBe(4.2)
    expect((await readIn({ 'p.xlsx': one('<c><f>2.1*2</f></c><c t="e"><f>1/0</f><v>#DIV/0!</v></c>') })).mistakes).toEqual([
      'Pieces, row 2, Net weight: there is a formula in this cell whose result was not saved. Open the file in Excel, save it again, or write the value itself.',
      'Pieces, row 2, Labour: there is an error in this cell, #DIV/0!. Write the value itself.',
    ])
  })
})

describe('words', () => {
  it.each<[string, Value, unknown]>([
    ['Name', '  Invented\u00a0 ring\n of  gold ', 'Invented ring of gold'], ['Name', 2026, '2026'], ['Metal', '—', null],
    ['Care', 'Wipe it dry.  \n\n\n\nKeep it apart. ', 'Wipe it dry.\n\nKeep it apart.'],
    ['Size', { day: '2026-12-14' }, 'the spreadsheet has made a date of this, 14 December 2026. Format the cell as text, and write it again.'],
    ['Care', true, 'there is a tick in this cell. Write it in words.'],
    // Copied from a list, an error comes as words. Visitors would read them.
    ...['#REF!', '#NAME?', '#N/A', '#ERROR!', 'Err:509', '#####'].map((s): [string, Value, unknown] => ['Metal', s, `there is an error in this cell, ${s}. Write the value itself.`]), ['Size', '#14', '#14'],
    // Signs that nobody sees come along from a telephone or from a list. Those between the letters of Malayalam belong there.
    ['HUID', '\u202aAB12CD\u202c', 'AB12CD'], ['Name', 'Invented\u00ad ring\u200e\u2069', 'Invented ring'], ['Name', 'അവന്\u200d', 'അവന്\u200d'],
    // On paper these stand for what is above them.
    ...['"', '”', "''", ',,', '- do -', 'Do.', 'ditto', 'Same as above'].map((s): [string, Value, unknown] => ['Metal', s, `“${s}” stands for the cell above. Write it out in each row.`]), ['Net weight', '"', '“"” stands for the cell above. Write it out in each row.'], ['Care', 'Same day service', 'Same day service'],
    ['Report number', '0012 3456', '0012 3456'], ['Report number', 6471234567, '6471234567'],
    ['Report number', 1234567890123456, 'the spreadsheet has shortened this number. Format the cell as text, and type the whole number again.'],
    ['Report number', '6.47123E+15', 'the spreadsheet has shortened this number. Format the cell as text, and type the whole number again.'],
    ['Report number', 64.5, 'the spreadsheet has shortened this number. Format the cell as text, and type the whole number again.'],
    ['HUID', 'ab12cd, ef34gh', 'AB12CD, EF34GH'], ['HUID', 123456, '123456'],
    ...['ab12cd / EF34GH', 'AB12CD & ef34gh', 'AB12CD/EF34GH', 'ab12cd and ef34gh', 'AB12CD + EF34GH'].map((s): [string, Value, unknown] => ['HUID', s, 'AB12CD, EF34GH']),
    ['HUID', 'AB12C', '“AB12C” cannot be entered. A HUID has six letters or digits, for example AB12CD. Between two of them stands a comma.'],
    ['Reference number', 1001, '1001'], ['Reference number', 'K'.repeat(60), 'K'.repeat(60)], ['Reference number', 'K'.repeat(61), 'this has 61 signs, and is no number. Write the number of the piece, and nothing else.'],
    // The choices of the admin, by their words, however they are written.
    ['How it is sold', 'by enquiry ONLY', 'enquire'], ['How it is sold', null, 'buy'], ['Is it ready, or made to order?', 'Made-to-order', 'made-to-order'], ['Is it ready, or made to order?', 'Ready', 'available'], ['Is it ready, or made to order?', null, 'available'],
    ['Is it ready, or made to order?', 'on order', '“on order” is not in the list. Choose Available, Made to order or Sold.'],
    ['Report from', 'gia', 'GIA'], ['Report from', 'other', 'Other'], ['Report from', null, null],
    ['No hallmark, because', 'under 2 grams', 'under-2-grams'],
    ['Which boutique has it?', 'Kannur', '“Kannur” is not in the list. Choose Kochi or Calicut.'],
    // One drawer has one name, whether the word was typed in capitals, in small letters or for a pair.
    ['Kind of piece', 'RING', 'Ring'], ['Kind of piece', 'nose Pin', 'Nose pin'], ['Kind of piece', 'Bangles', 'Bangle'], ['Kind of piece', 'earring', 'Earrings'], ['Kind of piece', 'Brooches', 'Brooch'], ['Kind of piece', 'Toe ring', 'Toe ring'],
    ['Is it a ring?', 'yes', true], ['Is it a ring?', 'N', false], ['Is it a ring?', true, true], ['Is it a ring?', null, null], ['Is it a ring?', 'maybe', '“maybe” is not clear. Write Yes or No.'],
    // An empty cell looks forgotten, so somebody answers it. Visitors would read that answer: “On request: No”, “GIA report ?”.
    ['What can be changed on request?', 'No', null], ['Size', '?', null], ['Care', 'NIL', null], ['Report number', 'None', null], ['HUID', 'not known', null], ['Report from', 'No', null], ['Description', 'none.', null],
    ['What can be changed on request?', 'No other size', 'No other size'], ['Metal', 'Nil alloy', 'Nil alloy'], ['Gold purity', 'None', 'none'],
    ['What can be changed on request?', 'Yes', '“Yes” does not say what. Write it out, or leave the cell empty.'], ['Report number', 'yes', '“yes” does not say what. Write it out, or leave the cell empty.'],
  ])('beneath “%s”, written %j, are %j', async (heading, value, is) => { expect(await cell(heading, value)).toEqual(is) })

  it('of a longer text become one paragraph for each line, and stay as they are written', async () => {
    const text = await cell('Description', 'It has *one* stone.\n\n \n1. The band is 2 < 3 mm.\r\nIt is invented.') as { root: { type: string; children: { type: string; children: unknown[] }[] } }
    expect(text.root.children.map((p) => [p.type, p.children])).toEqual(['It has *one* stone.', '1. The band is 2 < 3 mm.', 'It is invented.'].map((words) => ['paragraph', [{ type: 'text', version: 1, text: words, format: 0, style: '', mode: 'normal', detail: 0 }]]))
    expect(await cell('Description', ' \n ')).toBeNull()
  })
  it('for a boutique or a collection are kept for the database to find', async () => {
    const { pieces: [one], mistakes } = await readIn({ 'p.xlsx': filled({ Pieces: [{ ...RING, Collection: ' Invented  Monsoon ', 'Which boutique has it?': 'kochi' }] }) })
    expect([one.named, mistakes]).toEqual([{ collection: 'Invented Monsoon', liesAt: 'Kochi' }, []])
    expect((await readIn({ 'p.xlsx': filled({ Pieces: [{ ...RING, Collection: 'none' }] }) })).pieces[0].named).toEqual({})
    expect(Object.keys(one.boxes)).not.toContain('collection')
  })
  it('for a town are its old name and its new one', async () => {
    const towns = ['Calicut', 'KOZHIKODE', 'Cochin', 'Ernakulam'], { pieces } = await readIn({ 'p.xlsx': filled({ Pieces: towns.map((town, i) => ({ 'Reference number': `KD-${i}`, Name: 'a', 'Which boutique has it?': town })) }) })
    expect(pieces.map((p) => p.named.liesAt)).toEqual(['Calicut', 'Calicut', 'Kochi', 'Kochi'])
  })
  it('that nobody has written leave the box empty, but where the admin has a first choice of its own', async () => {
    const { pieces: [{ boxes: all }] } = await readIn({ 'p.xlsx': filled({ Pieces: [RING] }) }), given = Object.fromEntries(Object.entries(all).filter(([, v]) => v !== null))
    expect(given).toEqual({ reference: 'KD-1001', name: 'Invented ring', sellingMode: 'buy', availability: 'available', labourBy: 'amount', stones: [] })
    expect(Object.keys(all).sort()).toEqual([...SHEETS.Pieces.filter((x) => !['entry', 'boutique'].includes(x.is)).map((x) => x.box), 'stones'].sort())
  })
})

describe('the gold', () => {
  const read = async (...lines: Line[]) => { const { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': filled({ Pieces: lines.map((l, i) => ({ 'Reference number': `KD-${i + 1}`, Name: 'Invented', Labour: 9000, ...l })) }) }); return { gold: pieces.map((p) => [p.boxes.goldPurity, p.boxes.goldWeight]), mistakes, remarks } }
  it.each([['18 carat (750)', '18kt'], ['22K', '22kt'], ['22 kt', '22kt'], ['916', '22kt'], [18, '18kt'], ['14ct gold', '14kt'], ['no gold in this piece', 'none']])('has a purity, written %j', async (written, is) => { expect(await cell('Gold purity', written)).toBe(is) })
  it('has only a purity that the admin knows', async () => {
    expect(await cell('Gold purity', '21 carat')).toBe('“21 carat” is not in the list. Choose 9 carat (375), 14 carat (585), 18 carat (750), 20 carat (833), 22 carat (916), 23 carat (958), 24 carat (995) or No gold in this piece.')
    expect(await cell('Gold purity', '18/22 carat')).toContain('is not in the list')
  })
  it('without a purity has the first choice of the admin, and that is said', async () => {
    expect(await read({ Metal: 'Yellow gold' }, { Metal: 'White Gold, 18K' }, { Metal: 'Platinum' }, {}, { Metal: 'Gold plated silver' })).toEqual({
      gold: [['18kt', null], ['18kt', null], [null, null], [null, null], [null, null]], mistakes: [],
      remarks: ['No gold purity is written for KD-1 and KD-2, though the metal is gold. The first choice of the admin is entered: 18 carat (750). Look whether that is right.'],
    })
  })
  it('without a purity, of a metal that names another, stays without one, and that is said', async () => {
    expect(await read({ Metal: '22kt gold' }, { Metal: '18 and 22 carat gold' })).toEqual({ gold: [[null, null], [null, null]], mistakes: [], remarks: ['No gold purity is written for KD-1 and KD-2, and the metal names another than the first choice of the admin, 18 carat (750). The box stays empty. Write the purity there.'] })
  })
  it('has no purity that its metal contradicts', async () => {
    expect((await read({ Metal: '22kt gold', 'Gold purity': '18 carat (750)' }, { Metal: 'Yellow gold', 'Gold purity': 'No gold in this piece' }, { Metal: '18kt gold with 22kt beads', 'Gold purity': '22 carat (916)' }, { Metal: 'Platinum', 'Gold purity': 'No gold in this piece' })).mistakes).toEqual([
      'Pieces, row 2, Gold purity: 18 carat (750) is chosen, and the metal is “22kt gold”. Correct one of the two.',
      'Pieces, row 3, Gold purity: No gold in this piece is chosen, and the metal is “Yellow gold”. Correct one of the two.',
    ])
  })
  it('is charged by its net weight when nothing else is written, and that is said', async () => {
    const gold = { Metal: 'Yellow gold', 'Gold purity': '22 carat (916)' }
    expect(await read({ ...gold, 'Net weight': 4.2 }, { ...gold, 'Net weight': 5, 'Gold to charge': 5.5 }, { ...gold }, { 'Net weight': 3, 'Gold purity': 'No gold in this piece' }, { 'Net weight': 3, Metal: 'Platinum' }, { 'Net weight': 2 })).toEqual({
      gold: [['22kt', 4.2], ['22kt', 5.5], ['22kt', null], ['none', null], [null, null], [null, 2]], mistakes: [],
      remarks: ['The gold to charge is not written for KD-1 and KD-6. The net weight is entered there.'],
    })
  })
  it('is named with every other one while somebody has to look, and with ten of them when there is nothing to do', async () => {
    const all = Array.from({ length: 13 }, (_, i) => `KD-${i + 1}`)
    expect((await read(...all.map(() => ({ Metal: 'Yellow gold', 'Net weight': 4 })))).remarks).toEqual([
      `No gold purity is written for ${all.slice(0, 12).join(', ')} and KD-13, though the metal is gold. The first choice of the admin is entered: 18 carat (750). Look whether that is right.`,
      `The gold to charge is not written for ${all.slice(0, 10).join(', ')} and 3 more. The net weight is entered there.`,
    ])
  })
  it('does not weigh more than the whole piece', async () => { expect((await read({ 'Gross weight': 4.2, 'Net weight': 4.32 }, { 'Gross weight': 4, 'Net weight': 4 })).mistakes).toEqual(['Pieces, row 2, Net weight: 4.32 is more than the gross weight, 4.2. The net weight is the piece without its stones. Correct one of the two.']) })
  it('of a ring has an inner diameter, and of nothing else', async () => {
    expect((await read({ 'Inner diameter': 16.5 }, { 'Inner diameter': 16.5, 'Is it a ring?': 'No' }, { 'Inner diameter': 16.5, 'Is it a ring?': 'Yes' }, { 'Inner diameter': 16.5, 'Kind of piece': 'Ring' })).mistakes).toEqual([2, 3].map((row) => `Pieces, row ${row}, Inner diameter: only a ring has one. Write Yes under “Is it a ring?”, or empty this cell.`))
  })
  it('is that of a ring when the kind of piece says so, and that is said', async () => {
    const { pieces, remarks } = await readIn({ 'p.xlsx': filled({ Pieces: [{ 'Kind of piece': 'Ring' }, { 'Kind of piece': 'rings', 'Is it a ring?': 'Yes' }, { 'Kind of piece': 'Cocktail ring' }, { 'Kind of piece': 'Earrings' }, { 'Kind of piece': 'Nose ring' }, { 'Kind of piece': 'Ring', 'Is it a ring?': 'No' }, {}].map((l, i) => ({ 'Reference number': `KD-${i + 1}`, Name: 'a', ...l })) }) })
    expect(pieces.map((p) => p.boxes.isRing)).toEqual([true, true, true, null, null, false, null])
    expect(remarks).toEqual(['“Is it a ring?” is empty for KD-1 and KD-3, and the kind of piece says ring. Yes is entered there.'])
  })
})

describe('the price that the site works out', () => {
  const says = async (pieces: Line[], stones: [number, Line][] = []) => {
    const gold = { Metal: 'Yellow gold', 'Gold purity': '22 carat (916)', 'Gold to charge': 8, Labour: 11200 }
    return (await readIn({ 'p.xlsx': filled({ Pieces: pieces.map((l, i) => ({ 'Reference number': `KD-${i + 1}`, Name: 'Invented', ...gold, ...l })), ...(stones.length && { Stones: stones.map(([n, l]) => ({ 'Reference number': `KD-${n}`, ...l })) }) }) })).remarks
  }
  const without = (heading: string, whose: string) => `Nothing is written under ${heading} for ${whose}. The site works out a price without it, and that is too low. Write the amount there, or 0 if there is none.`
  it('is said to be too low when nothing is written for the labour or for the stones', async () => {
    expect(await says([{ Labour: null }, {}, { Labour: 0 }, { Labour: null, 'Fixed price instead': 90000 }, { Labour: null, 'Gold to charge': null }, { Labour: null }])).toEqual([without('Labour', 'KD-1 and KD-6')])
    const diamond = { Stone: 'Polki' }, ruby = { Stone: 'Ruby' }
    // For the first one no stone has a value at all. Then the site works out no price, and the report says so under “Still missing”.
    expect(await says([{}, { Diamonds: 50000 }, { 'Coloured stones': 900 }, { Diamonds: 0, 'Coloured stones': 0 }], [[1, diamond], [1, ruby], [2, diamond], [3, diamond], [3, ruby], [4, diamond], [4, ruby]])).toEqual([without('Diamonds', 'KD-3')])
  })
  it('does not count when a fixed one is written, and that is said', async () => {
    const fixed = { 'Fixed price instead': 90000 }, none = { ...fixed, Labour: null }
    expect(await says([fixed, { ...none, Diamonds: 500 }, { ...none, 'Coloured stones': 500 }, none, { ...fixed, 'Gold to charge': null }, { ...fixed, 'Is it ready, or made to order?': 'Sold' }, {}])).toEqual(['A fixed price is written for KD-1, KD-2 and KD-3, and also the amounts that make up a price. The site shows the fixed one, which does not follow the gold rate. Empty that cell if it should.'])
  })
  it('is not there for gold without a rate of its own, and that is said', async () => {
    const nine = { 'Gold purity': '9 carat (375)' }
    expect(await says([nine, { ...nine, 'Fixed price instead': 30000 }, { ...nine, 'How it is sold': 'By enquiry only' }, { ...nine, 'Is it ready, or made to order?': 'Sold' }, {}])).toEqual(['There is no rate of the day for the gold of KD-1, so the site works out no price, and nobody can buy it online. Write one under “Fixed price instead”.'])
  })
  it('is looked at once more when the gold to charge is far from the net weight', async () => {
    expect(await says([[4, 42], [42, 4.2], [4, 4.6], [4, 8], [4, 2]].map(([net, charged]) => ({ 'Net weight': net, 'Gold to charge': charged })))).toEqual(['The gold to charge of KD-1 and KD-2 is more than twice the net weight, or less than half of it. Look whether the point is in the right place.'])
  })
  it('is looked at once more when the labour is so small that it may be meant for one gram', async () => {
    expect(await says([{ 'Gold to charge': 64, Labour: 650 }, { 'Gold to charge': 64, Labour: 41600 }, { 'Gold to charge': 1.2, Labour: 300 }, { Labour: 0 }])).toEqual(['The labour of KD-1 is less than 100 rupees for each gram of gold. Look whether it is written for the whole piece, and not for one gram.'])
  })
})

describe('the labour', () => {
  const GOLD: Line = { Metal: 'Yellow gold', 'Gold purity': '22 carat (916)', 'Net weight': 8 }, HOW = 'How is the labour reckoned?', AMOUNT = 'One amount, in rupees', GRAM = 'Rupees for each gram of gold', PERCENT = 'Per cent of the gold'
  const read = async (labour: Value, how?: Value, more: Line = {}) => { const { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': filled({ Pieces: [{ ...RING, ...GOLD, ...(how !== undefined && { [HOW]: how }), Labour: labour, ...more }] }) }); return { is: mistakes.length ? mistakes.join('\n') : [pieces[0].boxes.labour, pieces[0].boxes.labourBy], remarks: remarks.filter((r) => /abour/.test(r)) } }
  it.each<[Value, Value, unknown]>([
    // What a cell shows as 14% is 14 per cent, whatever the other column lacks, and so are words that say it.
    [{ percent: 14 }, undefined, [14, 'percent']], [{ percent: 14.5 }, PERCENT, [14.5, 'percent']], [{ percent: 7 }, null, [7, 'percent']], ['14%', undefined, [14, 'percent']], ['14 %', undefined, [14, 'percent']], ['14.5 per cent', undefined, [14.5, 'percent']], ['14 percent of gold', undefined, [14, 'percent']], ['14 Per cent of the gold.', undefined, [14, 'percent']],
    ['850/g', undefined, [850, 'gram']], ['Rs 850 per gram', undefined, [850, 'gram']], ['₹1,250 / gm', undefined, [1250, 'gram']], ['850/- per gram', undefined, [850, 'gram']], ['850 rupees a gram', undefined, [850, 'gram']], ['Rs. 850 for each gram of gold', undefined, [850, 'gram']],
    [14, PERCENT, [14, 'percent']], ['14', 'per cent', [14, 'percent']], [14, '%', [14, 'percent']], [850, GRAM, [850, 'gram']], [90, 'per gram', [90, 'gram']], ['Rs 850', 'rupees for each gram', [850, 'gram']], [11200, AMOUNT, [11200, 'amount']], [11200, 'in rupees', [11200, 'amount']], [11200, undefined, [11200, 'amount']],
    [0, PERCENT, [0, 'percent']], ['Nil', undefined, [0, 'amount']], ['nil', PERCENT, [0, 'percent']], ['None', GRAM, [0, 'gram']], [null, undefined, [null, 'amount']], [null, AMOUNT, [null, 'amount']],
    // The two columns say different things, and neither is chosen.
    [{ percent: 14 }, AMOUNT, `“14%” is a per cent of the gold, and “${AMOUNT}” is chosen under “${HOW}”. Correct one of the two.`], ['850/g', PERCENT, `“850/g” is for each gram, and “${PERCENT}” is chosen under “${HOW}”. Correct one of the two.`], ['Rs 1400', PERCENT, `“Rs 1400” is an amount in rupees, and “${PERCENT}” is chosen under “${HOW}”. Correct one of the two.`],
    [0.14, PERCENT, '“0.14” is not clear. Write 14 if that is meant.'], [14, AMOUNT, '“14” looks like 14 per cent. Choose under “How is the labour reckoned?” what the number means, or write the amount for the whole piece in rupees, for example 11200.'],
    ['12-14%', undefined, '“12-14%” is not clear. Write the per cent of the gold as a figure alone, for example 14.'], ['14,5 %', undefined, '“14,5 %” is not clear. Write 14.5%.'], ['1.2 lakh per gram', undefined, '“1.2 lakh” is not clear. Write 120000 if that is meant.'], [{ percent: 1400 }, undefined, '“1400%” cannot be entered. Write the per cent of the gold as a number from 0 to 300, for example 14.'], [-5, PERCENT, '“-5” cannot be right. Leave the cell empty if it is not known.'],
    ['14%', undefined, [14, 'percent']],
  ])('%j, and %j beside it', async (labour, how, want) => { expect((await read(labour, how)).is).toEqual(typeof want === 'string' ? `Pieces, row 2, Labour: ${want}` : want) })
  it('that is reckoned from the gold needs gold, and no fixed price', async () => {
    expect([(await read({ percent: 14 }, undefined, { 'Gold purity': 'No gold in this piece', Metal: 'Platinum' })).is, (await read(850, GRAM, { 'Fixed price instead': 90000 })).is]).toEqual([
      'Pieces, row 2, Labour: there is no gold in this piece, so its labour cannot be reckoned from the gold. Write the amount for the whole piece in rupees.', 'Pieces, row 2, Labour: a fixed price is written for this piece, so nothing is reckoned from the gold. Empty this cell, or the fixed price.'])
  })
  it('is said to be missing when only the way is chosen, and looked at once more when it is far from what is usual', async () => {
    const LOOK = 'Look whether that is meant.'
    expect([await read(null, PERCENT), await read({ percent: 140 }), await read('0.5%'), await read(14, GRAM), await read(11200, GRAM), await read({ percent: 14 }), await read(850, GRAM)].map((r) => r.remarks)).toEqual([
      ['It is chosen for KD-1001 how the labour is reckoned, and its number is missing. Without it the site works out no price. Write it, or 0 if there is none.'],
      [`The labour of KD-1001 is more than 60 per cent of the gold. ${LOOK}`], [`The labour of KD-1001 is less than 1 per cent of the gold. ${LOOK}`], [`The labour of KD-1001 is less than 100 rupees for each gram of gold. ${LOOK}`], [`The labour of KD-1001 is more than 5000 rupees for each gram of gold. Look whether it is the amount for the whole piece.`], [], [],
    ])
  })
  it('is one amount in a copy of the workbook that was handed out before', async () => {
    const { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': book({ Pieces: [['Reference number*', 'Name*', 'Labour (Rs)'], ['KD-1', 'Invented', 11200]] }) })
    expect([pieces[0].boxes.labour, pieces[0].boxes.labourBy, mistakes, remarks]).toEqual([11200, 'amount', [], []])
    expect((await readIn({ 'p.xlsx': book({ Pieces: [['Reference number*', 'Name*', 'Category'], ['KD-1', 'Invented', 'rings']] }) })).pieces[0].boxes.category).toBe('Ring')
  })
  it('a way that is not clear is named once, and nothing else of the number beside it', async () => {
    expect((await read(14, 'by weight')).is).toBe(`Pieces, row 2, ${HOW}: “by weight” is not in the list. Choose ${AMOUNT}, ${GRAM} or ${PERCENT}.`)
  })
})

describe('a day', () => {
  const taken = async (value: Value) => { const { pieces, mistakes } = await readIn({ 'p.xlsx': filled({ Pieces: [RING], Photographs: [{ 'File name': 'a.jpg', 'Reference number': 'KD-1001', 'Taken on': value }] }), 'a.jpg': await picture('gold') }); return mistakes.length ? mistakes.join('\n').replace('Photographs, row 2, Taken on: ', '') : String(pieces[0].photographs[0].photo.boxes.takenOn).replace('T06:30:00.000Z', '') }
  it.each<[Value, string]>([
    [{ day: '2026-12-24' }, '2026-12-24'], ['24/12/2026', '2026-12-24'], ['24-12-26', '2026-12-24'], ['24.12.2026', '2026-12-24'], ['4/2/2026', '2026-02-04'], ['24 Dec 2026', '2026-12-24'], ['24th December, 2026', '2026-12-24'], ['24-Dec-26', '2026-12-24'], ['Dec 24, 2026', '2026-12-24'], ['2026-12-24', '2026-12-24'], ['26/12/2026', '2026-12-26'], ['1 Sept 2024', '2024-09-01'],
    ['12/24/2026', '“12/24/2026” has no such month. The day comes first: 24/12/2026.'],
    ['24/13/2026', '“24/13/2026” has no such month. Write the day, the month and the year, for example 24/12/2026.'],
    ['31/02/2026', '“31/02/2026” is not in the calendar. Write the day, the month and the year, for example 24/12/2026.'],
    // Neither 1998 nor 2098 is chosen, and 2028 is still to come.
    ...['1/3/98', '24-12-28', '24 Dec 28'].map((s): [string, string] => [s, `“${s}” is not clear. Write the year in full, for example 24/12/2026.`]),
    ['December 2026', '“December 2026” is not clear. Write the day, the month and the year, for example 24/12/2026.'],
    [46380, '“46380” is not clear. Write the day, the month and the year, for example 24/12/2026.'],
    ['24 Foo 2026', '“24 Foo 2026” is not clear. Write the day, the month and the year, for example 24/12/2026.'],
    ['27/12/2026', '“27/12/2026” is still to come. Write the day on which it was taken.'],
    [{ day: '2027-01-05' }, '“5 January 2027” is still to come. Write the day on which it was taken.'],
    // Of “2026” alone, a cell for days makes the day with that number.
    [{ day: '1905-07-18' }, '“18 July 1905” cannot be right. Write the day, the month and the year, for example 24/12/2026.'], ['31/12/1989', '“31/12/1989” cannot be right. Write the day, the month and the year, for example 24/12/2026.'], ['1/1/1990', '1990-01-01'],
    [{ time: '10:30' }, 'the spreadsheet has made a time of this, 10:30. Write the day, the month and the year, for example 24/12/2026.'],
  ])('written %j is %s', async (value, is) => { expect(await taken(value)).toBe(is) })
})

describe('the sheets', () => {
  it('may have their columns in another order, headings in other letters, columns of the house, and a title above', async () => {
    const { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': book({
      'Sheet1': [['Our own notes']],
      ' pieces ': [['Invented pieces, December'], null, ['NAME', 'Old price', 'net weight  (G)', 'reference number'], [`${HINT}As visitors will read it.`, null, `${HINT}Without the stones.`], ['Invented ring', 12, 4.2, 'KD-1001'], [null, null, null, null], ['Invented chain', null, 9, 'KD-1002']],
      'stone': [['Stone', 'Reference Number*', 'Our notes'], ['Ruby', 'KD-1002']],
    }) })
    expect(mistakes).toEqual([])
    expect(pieces.map((p) => [p.row, p.reference, p.name, p.boxes.netWeight, (p.boxes.stones as Line[]).map((s) => s.type)])).toEqual([[5, 'KD-1001', 'Invented ring', 4.2, []], [7, 'KD-1002', 'Invented chain', 9, ['Ruby']]])
    expect(remarks).toEqual(['The sheet “Sheet1” is not read.', 'Pieces: “Old price” is not a heading of the workbook, so nothing beneath it is read.', 'The gold to charge is not written for KD-1001 and KD-1002. The net weight is entered there.'])
  })
  it('do not take a picture that somebody has put into them, and that is said', async () => {
    const more = (...names: string[]) => zip({ ...parts(['Pieces'], { 'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${[['Reference number*', 'Name*'], ['KD-1', 'a']].map((r) => `<row>${r.map((w) => `<c t="inlineStr"><is><t>${w}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>` }), ...Object.fromEntries(names.map((n) => [`xl/media/${n}`, 'x'])) })
    const says = async (...names: string[]) => (await readIn({ 'p.xlsx': more(...names) })).remarks
    expect([await says(), await says('image1.jpeg'), await says('image1.jpeg', 'image2.png')]).toEqual([[], ['There is 1 picture inside the workbook, which is not loaded. A photograph lies beside the workbook, as a file in the folder.'], ['There are 2 pictures inside the workbook, which are not loaded. A photograph lies beside the workbook, as a file in the folder.']])
  })
  it('say which heading is missing when one was written in another way', async () => {
    expect((await readIn({ 'p.xlsx': book({ Pieces: [[...SHEETS.Pieces.map((x) => x.heading.replace('Net weight', 'Net wieght')), null, { day: '2026-12-24' }, { time: '10:30' }], ['KD-1', 'Invented', ...Array(8).fill(null), 4.2, ...Array(21).fill(null), 'by the window', 'weighed again', 'later']] }) })).remarks).toEqual([
      'Pieces: “Net wieght (g)” is not a heading of the workbook, so nothing beneath it is read. The sheet has no “Net weight (g)”.',
      'Pieces: something stands in column AG, which has no heading. It is not read.',
      'Pieces: “24 December 2026” is not a heading of the workbook, so nothing beneath it is read. The sheet has no “Net weight (g)”.',
      'Pieces: “10:30” is not a heading of the workbook, so nothing beneath it is read. The sheet has no “Net weight (g)”.',
    ])
  })
  it.each<[string, Parameters<typeof book>[0], string[]]>([
    ['no sheet with pieces', { Table1: [['Something']], Notes: [['More']] }, ['There is no sheet “Pieces”. The sheet with the pieces has to have this name, and the headings of the workbook in its first row.']],
    ['no headings', { Pieces: [['KD-1001', 'Invented ring']] }, ['Pieces: the row with the headings is missing. Copy it from an empty copy of the workbook.']],
    ['no heading for the name', { Pieces: [['Reference number*', 'Net weight (g)'], ['KD-1001', 4.2]] }, ['Pieces: there is no heading “Name”. Copy the row with the headings from an empty copy of the workbook.']],
    ['the same heading twice', { Pieces: [['Reference number*', 'Name*', 'name'], ['KD-1001', 'a', 'b']] }, ['Pieces: the heading “Name” stands there twice. Take one of the two columns out.']],
    ['no stone in its row', { Pieces: [['Reference number*', 'Name*'], ['KD-1001', 'a']], Stones: [['Reference number*', 'Stone*', 'Colour'], ['KD-1001', null, 'F'], [null, 'Ruby']] }, ['Stones, row 2, Stone: this cell is empty. Write which stone it is, for example diamond, or empty the whole row if there is no stone in it.', 'Stones, row 3, Reference number: this cell is empty. Write it in every row, also when it is the same as above.']],
    ['a hint that was left standing', { Pieces: [['Reference number*', 'Name*', 'Care', 'HUID'], ['KD-1001', 'a', `${HINT}How to look after it.`, `${HINT}Six letters or digits.`]] }, ['Pieces, row 2: the hint of the workbook still stands under Care and HUID. Empty these cells.']],
  ])('that have %s are named', async (_, sheets, says) => { expect((await readIn({ 'p.xlsx': book(sheets) })).mistakes).toEqual(says) })

  it('are found by their headings when they were given other names', async () => {
    const { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': book({ 'Sheet 1': [['Reference number*', 'Name*'], ['KD-1', 'a']], 'Sheet 2': [['Reference number*', 'Stone*'], ['KD-1', 'Ruby']], 'Sheet 3': [['File name*', 'Reference number*'], ['a.jpg', 'KD-1']] }), 'a.jpg': await picture('gold') })
    expect([mistakes, remarks.filter((r) => r.includes('sheet “')), pieces.map((p) => [(p.boxes.stones as Line[]).length, p.photographs.length])]).toEqual([[], [], [[1, 1]]])
  })
})

describe('a piece', () => {
  it('has a number of its own and a name', async () => {
    expect(await wrongIn({ Pieces: [{ ...RING }, { Name: 'Without a number' }, { 'Reference number': 'KD-1003' }, { 'Reference number': ' kd-1001', Name: 'Another' }, { 'Reference number': EXAMPLE.toLowerCase(), Name: 'Lotus ring' }] })).toEqual([
      'Pieces, row 3, Reference number: this cell is empty. Each piece has a number of its own, which ties the other sheets to it.',
      'Pieces, row 4, Name: this cell is empty. Write the name that visitors will read, or empty the whole row if there is no piece in it.',
      'Pieces, row 5, Reference number: “kd-1001” stands in row 2 as well. Each piece has a number of its own.',
      `Pieces, row 6, Reference number: ${EXAMPLE} is the invented example on the first sheet. Write the number of your own piece.`,
    ])
  })
  it('that is not there is named once for all the rows that were pulled down too far', async () => {
    const pulled = { 'Which boutique has it?': 'Calicut', Care: 'Wipe it dry.' }, number = (n: number) => ({ 'Reference number': `KD-${n}` })
    expect(await wrongIn({ Pieces: [{ ...RING, ...pulled }, { ...pulled, ...number(2) }, { ...pulled, ...number(3) }, { ...number(4), Name: 'a', 'Net weight': '4,2' }, { ...pulled, ...number(5) }, ...Array(3).fill(pulled)] })).toEqual([
      'Pieces, rows 3, 4 and 6, Name: these cells are empty. Write the name that visitors will read, or empty the whole row if there is no piece in it.',
      'Pieces, row 5, Net weight: “4,2” is not clear. Write 4.2.',
      'Pieces, rows 7 to 9, Reference number and Name: these cells are empty. Each piece has a number of its own, which ties the other sheets to it. Write the name that visitors will read, or empty the whole row if there is no piece in it.',
    ])
  })
  it('has the name of its laboratory in front of the number when the admin does not list that one', async () => {
    const lab = (from: string, number: Value) => ({ 'Report from': from, 'Report number': number }), { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': filled({ Pieces: [lab('sgl', 204417), lab('SGL', 'SGL-204418'), lab('Gem Institute of Calicut', '7 / A'), lab('HRD', null), lab('Other', 'IIDGR 9'), lab('GIA', null)].map((l, i) => ({ 'Reference number': `KD-${i + 1}`, Name: 'a', ...l })) }) })
    expect([mistakes, pieces.map((p) => [p.boxes.certificateLab, p.boxes.certificateNumber])]).toEqual([[], [['Other', 'SGL 204417'], ['Other', 'SGL-204418'], ['Other', 'Gem Institute of Calicut 7 / A'], [null, null], ['Other', 'IIDGR 9'], ['GIA', null]]])
    expect(remarks).toEqual(['“HRD” is named as the laboratory of KD-4, and there is no report number. The admin has no box for the name alone, so nothing is entered.'])
  })
  it('that is sold can be said to be sold, and is not taken for a new state of the admin', async () => {
    const { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': filled({ Pieces: [{ ...RING, 'Is it ready, or made to order?': 'SOLD', Metal: 'Gold', 'Gold purity': '22K', 'Net weight': 4, 'Gold to charge': 4 }, { 'Reference number': 'KD-2', Name: 'b' }] }) })
    expect([mistakes, pieces.map((p) => [p.boxes.availability, p.sold])]).toEqual([[], [['available', true], ['available', undefined]]])
    // Its price is over, so no amount is missed.
    expect(remarks).toEqual([])
  })
  it('that weighs too much for what it is, is named: “4,32” becomes 432 in a spreadsheet, and says nothing', async () => {
    const lines = ([['Ring', 432], ['Earrings', 101.5], ['Ring', 14.2], ['Necklace', 320], ['Chain', 1625], [null, 432], ['Pearl string', 432]] as const).map(([category, grams], i) => ({ 'Reference number': `KD-${i + 1}`, Name: 'a', 'Kind of piece': category, 'Gross weight': grams }))
    expect((await readIn({ 'p.xlsx': filled({ Pieces: lines }) })).remarks.filter((r) => /weight/.test(r))).toEqual(['The weight of KD-1, KD-2 and KD-5 is very high for such a piece. Look whether the point is missing, as in 432 for 4.32 grams.'])
  })
  it('whose name was typed in capitals is named, because visitors read it so', async () => {
    const { remarks } = await readIn({ 'p.xlsx': filled({ Pieces: ['HALO RING', 'Halo ring', 'OM', 'LOTUS', '22 K'].map((name, i) => ({ 'Reference number': `KD-${i + 1}`, Name: name })) }) })
    expect(remarks).toEqual(['The name of KD-1 and KD-4 is written in capitals, and visitors will read it so. If that is not meant, write it in small letters.'])
  })
  it('has stones that are told apart from what was written by a slip', async () => {
    const stones = (...lines: Line[]) => readIn({ 'p.xlsx': filled({ Pieces: [RING], Stones: lines.map((l) => ({ 'Reference number': 'KD-1001', ...l })) }) })
    // Thirty cents, typed as “30”. A solitaire of two carats and a row of small ones are what they are.
    expect((await stones({ Stone: 'Diamond', 'How many': 1, 'Weight in carats': 30 })).remarks).toEqual(['The diamonds of KD-1001 weigh a carat or more each. If cents are meant, write 0.30 for 30: a hundred of them are one carat.'])
    expect((await stones({ Stone: 'Diamond', 'How many': 1, 'Weight in carats': 2.01 }, { Stone: 'Diamond', 'How many': 120, 'Weight in carats': 6 }, { Stone: 'Citrine', 'Weight in carats': 12 })).remarks).toEqual([])
    // The spreadsheet completes “Round” from the row above.
    const { pieces, remarks } = await stones({ Stone: 'Diamond', Shape: 'Round brilliant' }, { Stone: 'South Sea pearl', Shape: 'Round brilliant' }, { Stone: 'Black beads', Shape: 'Brilliant' })
    expect([(pieces[0].boxes.stones as Line[]).map((s) => s.shape), remarks]).toEqual([['Round brilliant', 'Round', null], ['A brilliant is cut, and pearls, beads, coral and Polki are not. So “brilliant” is left out for stones of KD-1001.']])
  })
  it('that a number nearly fits is named beside it', async () => {
    const stone = (reference: string) => ({ 'Reference number': reference, Stone: 'Ruby' }), pieces = [1005, 1006, 1017].map((n) => ({ 'Reference number': `KD-${n}`, Name: 'a' }))
    expect(await wrongIn({ Pieces: pieces, Stones: [stone('KD-1O17'), stone('KD-1007'), stone('Ring')] })).toEqual([
      'Stones, row 2, Reference number: “KD-1O17” is not on the sheet “Pieces”. Is KD-1017 meant? Write it as it stands there.',
      // It could be either of two.
      'Stones, row 3, Reference number: “KD-1007” is not on the sheet “Pieces”. Write it as it stands there.',
      'Stones, row 4, Reference number: “Ring” is not on the sheet “Pieces”. Write it as it stands there.',
    ])
  })
  it('does not share a hallmark or a report with another', async () => {
    expect(await wrongIn({ Pieces: [
      { ...RING, HUID: 'AB12CD, EF34GH', 'Report number': '6471 2345', 'Report from': 'GIA' },
      { 'Reference number': 'KD-1002', Name: 'b', HUID: 'ef34gh', 'Report number': '64712345' },
      { 'Reference number': 'KD-1003', Name: 'c', 'Report number': '6471-2345', 'Report from': 'IGI' },
      { 'Reference number': 'KD-1004', Name: 'd', 'Report number': '64712345', 'Report from': 'GIA' },
      // A ring with three stones has three reports in one cell.
      { 'Reference number': 'KD-1005', Name: 'e', 'Report number': '2216549871, 2216549872 and 2216549873', 'Report from': 'GIA' },
      { 'Reference number': 'KD-1006', Name: 'f', 'Report number': '2216549872', 'Report from': 'GIA' },
    ] })).toEqual([
      'Pieces, row 3, HUID: “EF34GH” stands in row 2 as well. Each piece has one of its own.',
      'Pieces, row 3, Report number: “64712345” stands in row 2 as well. Each piece has one of its own.',
      // Without its laboratory the second could be any of them.
      'Pieces, row 4, Report number: “6471-2345” stands in row 3 as well. Each piece has one of its own.',
      'Pieces, row 5, Report number: “64712345” stands in row 2 as well. Each piece has one of its own.',
      'Pieces, row 7, Report number: “2216549872” stands in row 6 as well. Each piece has one of its own.',
    ])
  })
  it('whose number is told from another only by a hyphen or a blank is a piece of its own, and that is said', async () => {
    const { pieces, mistakes, remarks } = await readIn({ 'p.xlsx': filled({ Pieces: ['KD-1001', 'KD1001', 'KD-100-1', 'KD–1002', 'KD-1002'].map((r) => ({ 'Reference number': r, Name: 'a' })) }) })
    const says = (a: string, b: string) => `Only a hyphen or a blank tells ${a} from ${b}. Each is loaded as a piece of its own. If they are one, take one of the two rows out.`
    expect([pieces.length, mistakes, remarks]).toEqual([5, [], [says('KD1001', 'KD-1001'), says('KD-1002', 'KD–1002')]])
  })
  it('has every mistake named at once, in the order of the sheets and of their rows', async () => {
    expect(await wrongIn({ Pieces: [{ ...RING, 'Net weight': '4,2', Labour: '1.8 lakh' }, { 'Reference number': 'KD-1002', Name: 'b', HUID: 'x' }, { 'Reference number': 'KD-1002', Name: 'c' }, { 'Reference number': 'KD-1004', Name: 'd', HUID: 'y' }], Stones: [{ 'Reference number': 'KD-1009', Stone: 'Ruby' }], Photographs: [{ 'File name': 'a.jpg', 'Reference number': 'KD-1001', 'Taken on': 'yesterday' }] })).toEqual([
      'Pieces, row 2, Net weight: “4,2” is not clear. Write 4.2.',
      'Pieces, row 2, Labour: “1.8 lakh” is not clear. Write 180000 if that is meant.',
      'Pieces, row 3, HUID: “x” cannot be entered. A HUID has six letters or digits, for example AB12CD. Between two of them stands a comma.',
      'Pieces, row 4, Reference number: “KD-1002” stands in row 3 as well. Each piece has a number of its own.',
      'Pieces, row 5, HUID: “y” cannot be entered. A HUID has six letters or digits, for example AB12CD. Between two of them stands a comma.',
      'Stones, row 2, Reference number: “KD-1009” is not on the sheet “Pieces”. Write it as it stands there.',
      'Photographs, row 2, File name: there is no “a.jpg” in the folder. Write the name as the file is called, or put the file there.',
      'Photographs, row 2, Taken on: “yesterday” is not clear. Write the day, the month and the year, for example 24/12/2026.',
    ])
  })
  it('is found by its number however that is written, as long as only one fits', async () => {
    const two = [{ 'Reference number': 'KD-10-01', Name: 'a' }, { 'Reference number': 'KD 10 01', Name: 'b' }, { 'Reference number': 'Set 7/B', Name: 'c' }], stone = (reference: string) => ({ 'Reference number': reference, Stone: 'Ruby' })
    const { pieces, mistakes } = await readIn({ 'p.xlsx': filled({ Pieces: two, Stones: [stone('kd-10-01'), stone('SET 7 B'), stone('set7b')] }) })
    expect([mistakes, pieces.map((p) => (p.boxes.stones as Line[]).length)]).toEqual([[], [1, 0, 2]])
    expect(await wrongIn({ Pieces: two, Stones: [stone('KD/10/01')] })).toEqual(['Stones, row 2, Reference number: “KD/10/01” fits KD-10-01 and KD 10 01. Write it as it stands on the sheet “Pieces”.'])
    // What stands between two figures counts: these could be the first stones of KD-100.
    expect(await wrongIn({ Pieces: [RING], Stones: [stone('KD-100-1')] })).toEqual(['Stones, row 2, Reference number: “KD-100-1” is not on the sheet “Pieces”. Is KD-1001 meant? Write it as it stands there.'])
  })
})

describe('a photograph', async () => {
  const [gold, red, blue, green] = await Promise.all(['gold', 'red', 'blue', 'green'].map((x) => picture(x)))
  // Large enough for its size and its colours to be read, although the rest of it is missing.
  const half = await sharp(gold).resize(600, 400).jpeg().toBuffer().then((b) => b.subarray(0, b.length / 2))
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic\0\0\0\0mif1heic'), Buffer.alloc(200, 7)])
  const TWO: Line[] = [RING, { 'Reference number': 'KD-1002', Name: 'Invented chain' }]
  /** Which files each piece has, in their order. */
  const shown = async (files: Record<string, Buffer | string>, rows: Line[] = [], pieces = TWO) => {
    const read = await readIn({ 'p.xlsx': filled({ Pieces: pieces, ...(rows.length && { Photographs: rows }) }), ...files })
    return { of: Object.fromEntries(read.pieces.map((p) => [p.reference, p.photographs.map((x) => x.photo.name)])), roles: read.pieces.flatMap((p) => p.photographs.map((x) => x.role)), mistakes: read.mistakes, remarks: read.remarks.filter((r) => !r.startsWith('No day is noted')), boxes: read.pieces.flatMap((p) => p.photographs.map((x) => x.photo.boxes)), read }
  }

  it('belongs to the piece after which it is called, in the order of its number, in whatever folder it lies', async () => {
    const { of, roles, mistakes, remarks } = await shown({ 'KD-1001-10.jpg': gold, 'rings/kd-1001-2.JPG': red, 'KD 1001 (1).jpg': blue, 'sets/deep/KD1002_1.png': await sharp(green).png().toBuffer(), 'KD-1002.webp': await sharp(red).webp().toBuffer() })
    expect([of, mistakes, remarks]).toEqual([{ 'KD-1001': ['KD 1001 (1).jpg', 'rings/kd-1001-2.JPG', 'KD-1001-10.jpg'], 'KD-1002': ['KD-1002.webp', 'sets/deep/KD1002_1.png'] }, [], []])
    expect(new Set(roles)).toEqual(new Set(['detail']))
  })
  it('belongs to the piece of its row, whatever it is called, after those that have a number', async () => {
    const rows = [{ 'File name': 'IMG_7', 'Reference number': 'KD-1001', 'Which picture is it?': 'On the body' }, { 'File name': 'img_3.jpg', 'Reference number': 'KD-1001' }, { 'File name': 'KD-1002-1.jpg', 'Reference number': 'KD-1001' }, { 'File name': 'KD-1001-1.jpg' }]
    const { of, roles, mistakes } = await shown({ 'KD-1001-2.jpg': gold, 'IMG_3.jpg': red, 'IMG_7.jpg': blue, 'KD-1002-1.jpg': green, 'KD-1001-1.jpg': await picture('white') }, rows)
    expect([of, mistakes]).toEqual([{ 'KD-1001': ['KD-1001-1.jpg', 'KD-1001-2.jpg', 'IMG_7.jpg', 'IMG_3.jpg', 'KD-1002-1.jpg'], 'KD-1002': [] }, []])
    expect(roles).toEqual(['detail', 'detail', 'on-body', 'detail', 'detail'])
  })
  it('may show several pieces, and goes with the same words to each', async () => {
    const row = (reference: string, more: Line = {}) => ({ 'File name': 'both.jpg', 'Reference number': reference, ...more })
    const { of, mistakes, read } = await shown({ 'both.jpg': gold }, [row('KD-1001', { 'What it shows': 'A ring and a chain' }), row('KD-1002')])
    expect([of, mistakes, read.pieces.map((p) => p.photographs[0].photo.boxes.alt)]).toEqual([{ 'KD-1001': ['both.jpg'], 'KD-1002': ['both.jpg'] }, [], ['A ring and a chain', 'A ring and a chain']])
    expect((await shown({ 'both.jpg': gold, 'copy.jpg': gold }, [row('KD-1001', { 'What it shows': 'A ring' }), { 'File name': 'copy.jpg', 'Reference number': 'KD-1002', 'What it shows': 'A chain' }])).mistakes).toEqual(['Photographs, row 3, What it shows: row 2 says something else of the same photograph. Write the same in both.'])
  })
  it('that lies there twice is shown once', async () => {
    const { of, mistakes, remarks } = await shown({ 'KD-1001-1.jpg': gold, 'copy/KD-1001-1.jpg': gold, 'KD-1001-2.jpg': gold, 'KD-1001-3.jpg': red })
    expect([of['KD-1001'], mistakes, remarks]).toEqual([['copy/KD-1001-1.jpg', 'KD-1001-3.jpg'], [], ['KD-1001 has the same photograph more than once: copy/KD-1001-1.jpg, KD-1001-1.jpg and KD-1001-2.jpg. It is shown once.']])
  })

  it('has the words of its row. Only a named photographer makes it an original, which is a statement of the house', async () => {
    const { boxes } = await shown({ 'KD-1001-1.jpg': gold, 'KD-1001-2.jpg': red, 'KD-1001-3.jpg': blue }, [
      { 'File name': 'KD-1001-1.jpg', 'Reference number': 'KD-1001', 'What it shows': ' An invented  ring ', 'Photographer or source': 'Invented Studio', 'Taken on': '24/12/2026' },
      { 'File name': 'KD-1001-2.jpg', 'Reference number': 'KD-1001', 'What it shows': 'The same from the side' },
    ])
    const none = { alt: null, provenance: null, source: null, takenOn: null, withheld: false, peopleShown: null }
    expect(boxes).toEqual([{ ...none, alt: 'An invented ring', provenance: 'original', source: 'Invented Studio', takenOn: '2026-12-24T06:30:00.000Z' }, { ...none, alt: 'The same from the side' }, none])
  })
  it('has the day that the camera has noted, when none is written, and never the one on which its file was saved', async () => {
    const noted = (day: string, more: Record<string, Record<string, string>> = {}) => picture('gold', { IFD0: { DateTime: '2026:12:25 09:00:00' }, IFD2: { DateTimeOriginal: `${day} 23:30:00` }, ...more })
    const { boxes, read } = await shown({ 'KD-1001-1.jpg': await noted('2026:11:30'), 'KD-1001-2.jpg': await noted('2026:11:29'), 'KD-1001-3.jpg': await noted('0000:00:00'), 'KD-1001-4.jpg': await noted('2027:01:02'), 'KD-1001-5.jpg': await picture('red', { IFD0: { DateTime: '2026:12:25 09:00:00' } }), 'KD-1001-6.webp': await sharp(await noted('2026:10:01')).keepMetadata().webp().toBuffer() }, [{ 'File name': 'KD-1001-2.jpg', 'Reference number': 'KD-1001', 'Taken on': '1/11/2026' }])
    expect(boxes.map((b) => b.takenOn && String(b.takenOn).slice(0, 10))).toEqual(['2026-11-30', '2026-11-01', null, null, null, '2026-10-01'])
    expect(read.remarks).toEqual(['No day is noted in KD-1001-3.jpg, KD-1001-4.jpg and KD-1001-5.jpg. WhatsApp, for example, takes it out. The site shows a photograph only with its day, so write it under “Taken on”.'])
  })
  it('of a person who can be recognised is loaded, but kept off the site until she has agreed', async () => {
    const yes = (file: string, reference: string) => ({ 'File name': file, 'Reference number': reference, 'Does it show a person who can be recognised?': 'Yes' })
    const { boxes, mistakes, remarks } = await shown({ 'KD-1001-1.jpg': gold, 'KD-1002-1.jpg': red }, [yes('KD-1001-1.jpg', 'KD-1001')])
    expect([boxes[0].withheld, boxes[0].peopleShown, mistakes]).toEqual([true, 'Somebody who can be recognised', []])
    const says = (files: string, pieces: string) => `Somebody can be recognised in ${files}. It is loaded with a tick at “Take it off the site”. Once that person has agreed in writing, add the paper to the photograph, under Details, and take the tick away. Until then ${pieces} can be published only without it: take it out there, under “Images and film”.`
    expect(remarks).toEqual([says('KD-1001-1.jpg', 'KD-1001')])
    expect((await shown({ 'KD-1001-1.jpg': gold, 'KD-1002-1.jpg': red }, [yes('KD-1002-1.jpg', 'KD-1002'), yes('KD-1001-1.jpg', 'KD-1001')])).remarks).toEqual([says('KD-1001-1.jpg and KD-1002-1.jpg', 'KD-1001 and KD-1002')])
  })

  it.each<[string, Record<string, Buffer | string>, Line[], string[]]>([
    ['from an iPhone, also under another name', { 'KD-1001-1.heic': heic, 'KD-1001-2.jpg': heic }, [], ['The site does not take HEIC files, as an iPhone makes them: KD-1001-1.heic and KD-1001-2.jpg. On a Mac, Preview saves them as JPEG (File, Export). Without a Mac, choose “Automatic” under “Transfer to Mac or PC” on the iPhone (Settings, Apps, Photos), and copy them to the computer with the cable once more: then they come as JPEG. Put those into the folder in their place.']],
    ['of a kind that the library does not take', { 'KD-1001-1.gif': await sharp(gold).gif().toBuffer(), 'KD-1001-2.CR2': 'raw' }, [], ['KD-1001-1.gif is no photograph that the site takes. Save it as JPEG, and put that into the folder in its place.', 'KD-1001-2.CR2 is no photograph that the site takes. Save it as JPEG, and put that into the folder in its place.']],
    ['that is a film', { 'turning.mp4': 'film' }, [{ 'File name': 'turning.mp4', 'Reference number': 'KD-1001' }], ['turning.mp4 is a film. Films are put in by hand, in the library of the admin. Take its row out.']],
    ['that was not copied whole', { 'KD-1001-1.jpg': gold.subarray(0, gold.length - 40), 'KD-1001-2.jpg': '', 'KD-1001-3.jpg': half }, [], [1, 2, 3].map((n) => `KD-1001-${n}.jpg is damaged, or was not copied whole. Copy it once more. If that does not help, open it on a computer and save it again as JPEG.`)],
    ['that is too large', { 'KD-1001-1.jpg': Buffer.concat([gold, Buffer.alloc(61 * 1024 * 1024)]) }, [], ['KD-1001-1.jpg has 62 MB. The largest photograph that the site takes has 60 MB. Save it as JPEG, a little smaller, and put that into the folder in its place.']],
    ['whose row names a file that is not there', {}, [{ 'File name': 'KD-1001-1.jpg', 'Reference number': 'KD-1001' }], ['Photographs, row 2, File name: there is no “KD-1001-1.jpg” in the folder. Write the name as the file is called, or put the file there.']],
    ['whose place on another computer fits two of them', { 'a/one.jpg': gold, 'b/one.jpg': red }, [{ 'File name': 'C:\\Photos\\one.jpg', 'Reference number': 'KD-1001' }], ['Photographs, row 2, File name: “C:\\Photos\\one.jpg” is in the folder more than once: a/one.jpg and b/one.jpg. Write its folder in front of it.']],
    ['whose name was not typed as it stands there', { 'IMG_20261205_113422.jpg': gold, 'IMG_20261209_182544.jpg': red }, [{ 'File name': 'IMG_20261205_113242', 'Reference number': 'KD-1001' }, { 'File name': 'IMG_20261209_182544.jpg', 'Reference number': 'KD-1001' }], ['Photographs, row 2, File name: there is no “IMG_20261205_113242” in the folder. Is IMG_20261205_113422.jpg meant? Write the name as the file is called, or put the file there.']],
    ['whose name is there twice', { 'a/x.jpg': gold, 'b/x.jpg': red }, [{ 'File name': 'x.jpg', 'Reference number': 'KD-1001' }], ['Photographs, row 2, File name: “x.jpg” is in the folder more than once: a/x.jpg and b/x.jpg. Write its folder in front of it.']],
    ['whose row is not complete', { 'x.jpg': gold }, [{ 'File name': 'x.jpg' }, { 'Reference number': 'KD-1001' }, { 'File name': 'x.jpg', 'Reference number': 'KD-7' }], ['Photographs, row 2, Reference number: this cell is empty. Write the number of the piece that it shows.', 'Photographs, row 3, File name: this cell is empty. Write how the file is called, or empty the whole row if there is no photograph in it.', 'Photographs, row 4, Reference number: “KD-7” is not on the sheet “Pieces”. Write it as it stands there.']],
    ['with the number of another', { 'KD-1001-1.jpg': gold, 'more/KD-1001-1.jpg': red }, [], ['KD-1001-1.jpg and more/KD-1001-1.jpg both have the number 1 of KD-1001. Give one of them another number. Their order is their order on the page.']],
  ])('%s is a mistake', async (_, files, rows, says) => { expect((await shown(files, rows)).mistakes).toEqual(says) })
  it('called after two pieces at once is a mistake', async () => {
    expect((await shown({ 'KD_10_01_1.jpg': gold }, [], [{ 'Reference number': 'KD-10-01', Name: 'a' }, { 'Reference number': 'KD 10 01', Name: 'b' }])).mistakes).toEqual(['KD_10_01_1.jpg fits KD-10-01 and KD 10 01. Write the number of its piece as it stands on the sheet “Pieces”, or give it a row on the sheet “Photographs”.'])
  })
  it('of a piece that is not in the workbook goes to no other whose number has the same figures', async () => {
    // The first one of KD-100, and the first one of 1.
    const { of, mistakes, remarks } = await shown({ 'KD-100-1.jpg': gold, '1-1.jpg': red, '1 1 worn.jpg': blue, 'KD-1001-1.jpg': green }, [], [RING, { 'Reference number': '11', Name: 'Invented chain' }])
    expect([of, mistakes, remarks]).toEqual([{ 'KD-1001': ['KD-1001-1.jpg'], 11: [] }, [], ['These photographs belong to no piece, and are not loaded: 1 1 worn.jpg, 1-1.jpg and KD-100-1.jpg. Give each a row on the sheet “Photographs”, or a name such as KD-1001-1.jpg.']])
    // Where a number has a sign between two figures, a name has one too, whichever it is.
    expect((await shown({ '22_1107 front.jpg': gold, '221107 back.jpg': red }, [], [{ 'Reference number': '22/1107', Name: 'a' }])).of).toEqual({ '22/1107': ['22_1107 front.jpg'] })
  })
  it('with its folder in front of it, in the way of either computer, is found', async () => {
    expect((await shown({ 'a/x.jpg': gold, 'b/x.jpg': red }, [{ 'File name': 'B\\X.jpg', 'Reference number': 'KD-1001' }])).of['KD-1001']).toEqual(['b/x.jpg'])
  })
  it('with its whole place on another computer, as Windows copies the names of many files at once, is found', async () => {
    const at = (name: string, reference?: string) => ({ 'File name': `"C:\\Users\\Shop\\First pieces\\${name}"`, 'Reference number': reference }), { of, mistakes } = await shown({ 'KD-1001-1.jpg': gold, 'IMG_1.jpg': red, 'worn/IMG_1.jpg': blue }, [at('KD-1001-1.jpg'), at('worn\\IMG_1.jpg', 'KD-1002')])
    expect([of['KD-1001'], of['KD-1002'], mistakes]).toEqual([['KD-1001-1.jpg'], ['worn/IMG_1.jpg'], []])
  })
  it('is found by its name, whatever kind of blank and which signs that nobody sees stand in it', async () => {
    // A Mac writes a narrow blank before PM. Of two blanks a cell keeps one.
    const { of, mistakes } = await shown({ 'Screenshot 2026-12-24 at 5.30.12\u202fPM.jpg': gold, 'front  view.jpg': red, '\u200eattached.jpg': blue }, ['Screenshot 2026-12-24 at 5.30.12 PM.jpg', 'front  view.jpg', '\u200eattached.jpg'].map((name) => ({ 'File name': name, 'Reference number': 'KD-1001' })))
    expect([of['KD-1001'].length, mistakes]).toEqual([3, []])
  })
  it('saved as JPEG beside the file of the camera, or of the iPhone, is taken in its place', async () => {
    expect(await shown({ 'KD-1001-1.HEIC': heic, 'KD-1001-1.jpg': gold, 'KD-1001-2.CR2': 'raw', 'KD-1001-2.psd': 'layers', 'KD-1001-2.JPG': red, 'KD-1002-1.dng': 'raw' })).toMatchObject({ of: { 'KD-1001': ['KD-1001-1.jpg', 'KD-1001-2.JPG'] }, mistakes: ['KD-1002-1.dng is no photograph that the site takes. Save it as JPEG, and put that into the folder in its place.'], remarks: [] })
  })
  it('that cannot be opened is named like any other mistake, and so is a workbook', async () => {
    const wrongWith = async (links: Record<string, string>) => {
      const folder = await mkdtemp(path.join(tmpdir(), 'first-pieces-'))
      folders.push(folder)
      if (!links['p.xlsx']) await writeFile(path.join(folder, 'p.xlsx'), filled({ Pieces: TWO }))
      for (const [name, to] of Object.entries(links)) await symlink(to, path.join(folder, name))
      return (await readPieces(folder, c, NOW)).mistakes
    }
    // The first one leads nowhere. The second one is there, and does not let itself be read.
    expect(await wrongWith({ 'KD-1001-1.jpg': 'nowhere', 'KD-1002-1.png': '/proc/self/mem' })).toEqual(['KD-1001-1.jpg cannot be opened. Copy it into the folder once more.', 'KD-1002-1.png cannot be opened. Copy it into the folder once more.'])
    expect(await wrongWith({ 'p.xlsx': 'nowhere' })).toEqual(['“p.xlsx” cannot be opened. Close it in every other program, and copy it into the folder once more.'])
  })
  it('whose name begins with the number of a piece belongs to it, after those that have a number, and a copy keeps the number of the first', async () => {
    const colours = await Promise.all(['white', 'black', 'grey', 'pink', 'brown', 'navy'].map((x) => picture(x)))
    const { of, mistakes, remarks } = await shown({ 'KD-1001 worn.jpg': gold, 'kd1001 from the front 2.jpg': red, 'KD-1001-3 - Copy.jpg': blue, 'KD-1001-2.jpg': green, 'Copy of KD-1002-2.jpg': colours[0], 'KD-1002-1 copy 2.jpg': colours[1], 'KD-1002-3 - Copy (2).jpg': colours[2], 'KD-10011.jpg': colours[3] })
    expect([of, mistakes, remarks]).toEqual([{ 'KD-1001': ['KD-1001-2.jpg', 'KD-1001-3 - Copy.jpg', 'KD-1001 worn.jpg', 'kd1001 from the front 2.jpg'], 'KD-1002': ['KD-1002-1 copy 2.jpg', 'Copy of KD-1002-2.jpg', 'KD-1002-3 - Copy (2).jpg'] }, [], ['The names of these photographs begin with the number of a piece, so they stand behind its numbered ones: KD-1001 worn.jpg and kd1001 from the front 2.jpg.', 'These photographs belong to no piece, and are not loaded: KD-10011.jpg. Give each a row on the sheet “Photographs”, or a name such as KD-1001-1.jpg.']])
    // A photograph of a bill has the name of a client on it. Such papers are never taken by themselves.
    expect((await shown({ 'KD-1001 bill.jpg': gold, 'KD-1001_GIA_report.jpg': red, 'KD-1001 identical one.jpg': blue })).of['KD-1001']).toEqual(['KD-1001 identical one.jpg'])
    // The longest number that fits is the one that is meant.
    expect((await shown({ 'KD-1-2 front.jpg': gold, 'KD-1 front.jpg': red }, [], [{ 'Reference number': 'KD-1', Name: 'a' }, { 'Reference number': 'KD-1-2', Name: 'b' }])).of).toEqual({ 'KD-1': ['KD-1 front.jpg'], 'KD-1-2': ['KD-1-2 front.jpg'] })
  })
  it('that belongs to no piece is named, and so is what is no photograph', async () => {
    const { of, mistakes, remarks } = await shown({ 'IMG_1.jpg': gold, 'KD-9999-1.heic': heic, 'KD-1001-1.pdf': 'paper', 'film/KD-1001-1.mp4': 'film' })
    expect([of['KD-1001'], mistakes, remarks]).toEqual([[], [], [
      'These photographs belong to no piece, and are not loaded: IMG_1.jpg and KD-9999-1.heic. Give each a row on the sheet “Photographs”, or a name such as KD-1001-1.jpg.',
      'These are no photographs, and are not loaded: film/KD-1001-1.mp4 and KD-1001-1.pdf. Films and papers are put in by hand, in the library of the admin.',
    ]])
  })
})

describe('the folder', () => {
  const one = filled({ Pieces: [RING] })
  it('of the runbook lies beside the repository, and is not taken along when somebody has put it inside', async () => {
    const [, name] = /^pnpm load:pieces \.\.\/(\S+)$/m.exec(await readFile('docs/runbook.md', 'utf8'))!
    expect((await readFile('.gitignore', 'utf8')).split('\n')).toContain(`/${name}/`)
  })
  it('is there, and is a folder', async () => {
    expect((await readPieces('/nowhere/at/all', c)).mistakes).toEqual(['There is no folder /nowhere/at/all.'])
    expect((await readPieces('package.json', c)).mistakes).toEqual(['package.json is a file. Name the folder in which it lies.'])
    const long = `/${'x'.repeat(300)}`
    expect((await readPieces(long, c)).mistakes).toEqual([`${long} cannot be opened (ENAMETOOLONG). Copy the folder to another place on this computer, and name that one.`])
  })
  it.each<[string, Record<string, Buffer | string>, string]>([
    ['without a workbook', { 'a.jpg': 'x' }, 'There is no workbook (.xlsx) in the folder. Put the filled copy of first-pieces.xlsx into it.'],
    ['with two of them', { 'pieces.xlsx': one, 'old/Pieces (1).XLSX': one }, 'There is more than one workbook in the folder: old/Pieces (1).XLSX and pieces.xlsx. Leave only the one that is to be loaded.'],
    ['with a list in its place', { 'pieces.csv': 'Reference number,Name\n1,a' }, '“pieces.csv” is a plain list. It has no room for three sheets, and loses the noughts at the beginning of a number. Save the workbook itself (.xlsx).'],
    ['with a folder that Numbers has made', { 'pieces.numbers/Index/Document.iwa': 'x', 'pieces.numbers/preview.jpg': 'x' }, '“pieces.numbers” is a Numbers file. In Numbers choose File, Export To, Excel, and use the .xlsx that comes out.'],
    ['with an old file and a damaged one', { 'a.xls': Buffer.from('d0cf11e0a1b11ae1', 'hex') }, '“a.xls” is an old Excel file. Open it and save it as an Excel workbook (.xlsx).'],
  ])('%s is not loaded', async (_, files, says) => { expect(await readIn(files)).toEqual({ pieces: [], mistakes: [says], remarks: [] }) })
  it('may hold what computers leave behind, and the workbook deeper inside', async () => {
    const { pieces, mistakes, remarks } = await readIn({ 'december/Our pieces.xlsx': one, 'december/~$Our pieces.xlsx': 'lock', '.DS_Store': 'x', '._KD-1001-1.jpg': 'x', '.old/pieces.xlsx': one, 'Thumbs.db': 'x', 'desktop.ini': 'x', '__MACOSX/._KD-1001-2.jpg': 'x' })
    expect([pieces.length, mistakes, remarks]).toEqual([1, [], []])
  })
})
