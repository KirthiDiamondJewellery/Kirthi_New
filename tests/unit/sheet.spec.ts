import { readFileSync } from 'node:fs'
import { constants, deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { sheetsIn } from '@/lib/sheet'
import { book, parts, type Value, zip } from '../workbook'

/**
 * The spreadsheet with the first pieces comes from whatever program somebody in a boutique has. The files in
 * tests/fixtures/sheets are real ones, from openpyxl and from LibreOffice. There is no Excel, no Google Sheets and no
 * phone here: what those write is built by hand below, from their documentation and from the standard (ECMA-376).
 */
const real = (name: string) => readFileSync(`tests/fixtures/sheets/${name}`)
/** Every sheet with its rows, each with its number in front. */
const read = (file: Buffer, name = 'pieces.xlsx') => { const { sheets, refused } = sheetsIn(name, file); return refused ?? Object.fromEntries(sheets!.map((s) => [s.name, s.rows.map((r) => [r.row, ...r.cells])])) }
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
/** One sheet called “Pieces”, whose rows are written as they stand in the file. */
const page = (rows: string, more: Record<string, string> = {}, behind = '') => read(zip(parts(['Pieces'], { 'xl/worksheets/sheet1.xml': `<worksheet xmlns="${MAIN}"><sheetData>${rows}</sheetData>${behind}</worksheet>`, ...more })))
const styles = (code: string, id = 164) => ({ 'xl/styles.xml': `<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="${code}"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="${id}" applyNumberFormat="1"/></cellXfs></styleSheet>` })

describe('a workbook that a program has really written', () => {
  const words = ['Reference number*', 'Name*', 'Net weight (g)', 'Taken on', 'Is it a ring?', 'Twice the weight', 'Description']
  it('is read as LibreOffice saves it', () => {
    expect(read(real('libreoffice.xlsx'))).toEqual({
      Pieces: [[1, ...words], [2, '0012', 'Invented ring & more <1>', 4.2, { day: '2026-12-24' }, true, 8.4, 'First line\nSecond line, with café and ₹'], [4, '0013', 'Invented pendant', 1250000, { day: '2026-02-01' }, false, { fault: '#DIV/0!' }]],
      'An extra sheet': [[3, undefined, 'Not at the top']],
    })
  })
  it('is read as openpyxl saves it, which leaves the result of a formula to others', () => {
    expect(read(real('openpyxl.xlsx'))).toEqual({
      Pieces: [[1, ...words], [2, '0012', 'Invented ring & more <1>', 4.2, { day: '2026-12-24' }, true, { fault: '' }, 'First line\nSecond line, with café and ₹'], [4, '0013', 'Invented pendant', 1250000, { day: '2026-02-01' }, false, { fault: '' }]],
      'An extra sheet': [[3, undefined, 'Not at the top']],
    })
  })
})

describe('what Excel writes', () => {
  it('is read as well when a program has written each tag into a line of its own', () => {
    const cell = '<c r="A1" t="s">\n  <v>0</v>\n</c>\n<c r="B1" t="inlineStr">\n  <is>\n    <t>Size</t>\n  </is>\n</c>\n<c r="C1">\n  <v>4.2</v>\n</c>'
    expect(page(`\n<row r="1">\n${cell}\n</row>\n`, { 'xl/sharedStrings.xml': `<sst xmlns="${MAIN}">\n  <si>\n    <t>Name*</t>\n  </si>\n</sst>` })).toEqual({ Pieces: [[1, 'Name*', 'Size', 4.2]] })
  })
  it('keeps its words in a list of their own, in parts when some of them are bold, and with a reading aid that belongs to no word', () => {
    const list = `<sst xmlns="${MAIN}" count="4" uniqueCount="4"><si><t>Name*</t></si><si><r><t xml:space="preserve">Invented </t></r><r><rPr><b/><sz val="11"/><rFont val="Calibri"/></rPr><t>ring</t></r><rPh sb="0" eb="8"><t>READING AID</t></rPh><phoneticPr fontId="1"/></si><si/><si><t>One_x000D_\nTwo&#10;Three_x005F_x000D_ &amp; &lt;4&gt; &#8377;&#x20B9; it&apos;s</t></si></sst>`
    expect(page('<row r="1" spans="1:3" x14ac:dyDescent="0.3"><c r="A1" t="s"><v>0</v></c></row><row r="2" spans="1:3" ht="28.8"><c r="A2" s="1" t="s"><v>1</v></c><c r="B2" s="1" t="s"><v>2</v></c><c r="C2" t="s"><v>3</v></c></row>', { 'xl/sharedStrings.xml': list }))
      .toEqual({ Pieces: [[1, 'Name*'], [2, 'Invented ring', undefined, "One\nTwo\nThree_x000D_ & <4> ₹₹ it's"]] })
  })
  it('leaves out empty cells and rows, writes a weight with seventeen figures, and the result behind a formula', () => {
    expect(page('<row r="3"><c r="C3"><v>4.2000000000000002</v></c><c r="D3" s="1"/><c r="AB3" t="str"><f>A1&amp;"x"</f><v>x</v></c></row><row r="900"><c r="A900" t="b"><v>1</v></c><c r="B900" t="e"><f>1/0</f><v>#N/A</v></c><c r="C900" t="str"><f>IF(A1="","","x")</f><v></v></c><c r="D900"><f>A1*2</f></c><c r="E900"><v>1.2E5</v></c></row><row r="901" ht="15"/>'))
      .toEqual({ Pieces: [[3, undefined, undefined, 4.2, ...Array(23).fill(undefined), undefined, 'x'], [900, true, { fault: '#N/A' }, undefined, { fault: '' }, 120000]] })
  })
  it('breaks off in the middle of a sign when a cell is full. Half a sign fits into no text, and no database takes it', () => {
    expect(page('<row r="1"><c r="A1" t="inlineStr"><is><t>Invented ring _xD83D_</t></is></c><c r="B1" t="str"><v>_xD83D__xDE00_ and &#xD83D;&#128512;&#xDE00;</v></c></row>')).toEqual({ Pieces: [[1, 'Invented ring ', '😀 and 😀']] })
  })
  it('knows five signs by a name, and no word of a program is taken for one', () => {
    expect(page('<row r="1"><c r="A1" t="inlineStr"><is><t>&amp;lt; &constructor; &toString; &nbsp;</t></is></c></row>')).toEqual({ Pieces: [[1, '&lt; &constructor; &toString; &nbsp;']] })
  })
  it('writes one number into cells that belong together, where people see it in each of them', () => {
    expect(page('<row r="1"><c r="A1" t="inlineStr"><is><t>KD-1</t></is></c><c r="B1"><v>1</v></c></row><row r="2"><c r="A2"/><c r="B2"><v>2</v></c></row><row r="3"><c r="B3"><v>3</v></c></row><row r="5"><c r="A5" t="inlineStr"><is><t>Across</t></is></c></row>', {}, '<mergeCells count="3"><mergeCell ref="A1:A3"/><mergeCell ref="A5:C5"/><mergeCell ref="D1:D2000"/></mergeCells>'))
      .toEqual({ Pieces: [[1, 'KD-1', 1], [2, 'KD-1', 2], [3, 'KD-1', 3], [5, 'Across']] })
  })
  it('may lie in another place in the file, and calls its sheets as people do', () => {
    const rel = (id: string, kind: string, to: string) => `<Relationship Target="${to}" Type="http://purl.oclc.org/ooxml/officeDocument/relationships/${kind}" Id="${id}"/>`
    expect(read(zip({
      '_rels/.rels': `<Relationships>${rel('a', 'officeDocument', '/book/main.xml')}</Relationships>`, 'book/main.xml': "<workbook><sheets><sheet name='Ringe &amp; more' sheetId='1' state='hidden' r:id='x1'/><sheet name=\"A chart\" sheetId=\"2\" r:id=\"x2\"/></sheets></workbook>",
      'book/_rels/main.xml.rels': `<Relationships>${rel('x1', 'worksheet', '../Pages/One.xml')}${rel('x2', 'chartsheet', 'chart.xml')}</Relationships>`, 'pages/one.xml': '<worksheet><sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData></worksheet>',
    }))).toEqual({ 'Ringe & more': [[1, 7]] })
  })
})

describe('what Google Sheets writes', () => {
  it('has a point behind every number, and a tick in rows in which nobody has written', () => {
    expect(page('<row r="1"><c r="A1" s="1" t="s"><v>0</v></c><c r="B1" s="1" t="s"><v>1</v></c></row><row r="2"><c r="A2" s="1"><v>46380.0</v></c><c r="B2" t="b"><v>1</v></c><c r="C2"><v>120000.0</v></c></row><row r="3"><c r="B3" t="b"><v>0</v></c></row><row r="4"><c r="A4" t="str"><f>"KD-"&amp;1</f><v>KD-1</v></c><c r="B4" t="b"><v>0</v></c></row>',
      { ...styles('dd/mm/yyyy'), 'xl/sharedStrings.xml': '<sst><si><t>Taken on</t></si><si><t>Is it a ring?</t></si></sst>' })).toEqual({ Pieces: [[1, 'Taken on', 'Is it a ring?'], [2, { day: '2026-12-24' }, true, 120000], [4, 'KD-1', false]] })
  })
})

describe('what the apps on a phone and other programs write', () => {
  it('has its words in the cells, no places at all, or names with something before them', () => {
    expect(page('<x:row><x:c t="inlineStr"><x:is><x:r><x:t>Invented </x:t></x:r><x:r><x:rPr><x:b/></x:rPr><x:t>ring</x:t></x:r></x:is></x:c><x:c><x:v>4.2</x:v></x:c><x:c t="inlineStr"><x:is><x:t><![CDATA[a < b]]></x:t></x:is></x:c></x:row><!-- <row><c><v>9</v></c></row> --><x:row r="5"><x:c r="B5"><x:v>1</x:v></x:c><x:c><x:v>2</x:v></x:c></x:row><x:row><x:c><x:v>3</x:v></x:c></x:row>'))
      .toEqual({ Pieces: [[1, 'Invented ring', 4.2, 'a < b'], [5, undefined, 1, 2], [6, 3]] })
  })
  it('says where a cell stands in ways of its own', () => {
    expect(page('<row><c r="A7"><v>1</v></c><c r="$B$7"><v>2</v></c><c r="c7"><v>3</v></c></row><row><c r="here"><v>4</v></c><c><v>5</v></c></row>')).toEqual({ Pieces: [[7, 1, 2, 3], [8, 4, 5]] })
  })
  it('is written in one of the two ways that the format allows, and in a third one it is not guessed at', () => {
    const words = '<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Café ₹ മോതിരം</t></is></c></row></sheetData></worksheet>', little = Buffer.from(`\ufeff${words}`, 'utf16le')
    for (const xml of [Buffer.from(`\ufeff${words}`), little, Buffer.from(little).swap16()]) expect(read(zip({ ...parts(['Pieces']), 'xl/worksheets/sheet1.xml': xml }))).toEqual({ Pieces: [[1, 'Café ₹ മോതിരം']] })
    expect(read(zip({ ...parts(['Pieces']), 'xl/worksheets/sheet1.xml': Buffer.from(words.replace(/ ₹.*?</, '<'), 'latin1') }))).toBe('“pieces.xlsx” is damaged, or was not copied whole. Copy it once more. If that does not help, open it in Excel and save it again.')
  })
  it('calls a list of words by a name of its own, which is neither followed nor written out', () => {
    const bomb = `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;"><!ENTITY file SYSTEM "file:///etc/hostname">]><worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&b;&file;</t></is></c><c r="B1" t="inlineStr"><is><t>&#99;</t></is></c></row></sheetData></worksheet>`
    expect(page('', { 'xl/worksheets/sheet1.xml': bomb })).toEqual({ Pieces: [[1, '&b;&file;', 'c']] })
    expect(page('<row r="1"><c r="A1" t="inlineStr"><is><t>&#x110000;</t></is></c></row>')).toContain('is damaged')
  })
  it('has a picture in a cell itself, which WPS writes as a formula and Excel as a fault', () => {
    expect(page('<row r="1" spans="1:3"><c r="A1" s="1" t="str"><f>_xlfn.DISPIMG(&quot;ID_3F2A&quot;,1)</f><v>=DISPIMG("ID_3F2A",1)</v></c><c r="B1" t="e" vm="1"><v>#VALUE!</v></c><c r="C1"><v>4.2</v></c></row>', { 'xl/cellimages.xml': '<etc:cellImages/>' })).toEqual({ Pieces: [[1, '=DISPIMG("ID_3F2A",1)', { fault: '#VALUE!' }, 4.2]] })
  })
  it('has pictures in it, which are counted, because nobody sees that they are not read', () => {
    const one = (more: Record<string, string>) => sheetsIn('pieces.xlsx', zip({ ...parts(['Pieces']), 'xl/worksheets/sheet1.xml': '<worksheet/>', ...more })).pictures
    expect([one({}), one({ 'xl/media/image1.jpeg': 'x', 'xl/media/image2.PNG': 'x', 'xl/drawings/drawing1.xml': '<x/>' })]).toEqual([0, 2])
  })
  it('is packed in other ways', () => {
    const files = { ...parts(['Pieces']), 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData></worksheet>' }
    const all = (more: object) => Object.fromEntries(Object.entries(files).map(([k, data]) => [k, { data: data as string, ...more }]))
    for (const file of [zip(all({ stored: true })), zip(all({ late: true })), zip(files, { long: true }), zip(files, { comment: 'made by PK\u0005\u0006 an app' })]) expect(read(file)).toEqual({ Pieces: [[1, 7]] })
    expect(read(zip(Object.fromEntries(Object.entries(files).map(([k, v]) => [k.replaceAll('/', '\\'), v as string]))))).toEqual({ Pieces: [[1, 7]] })
  })
})

describe('a day', () => {
  const day = (code: string, v: string, id?: number, more = {}) => { const all = page(`<row r="1"><c r="A1" s="1"><v>${v}</v></c></row>`, { ...styles(code, id), ...more }); return typeof all === 'string' ? all : all.Pieces[0][1] }
  it.each<[string, string, number | undefined, unknown]>([
    ['General', '46380', 14, { day: '2026-12-24' }], ['General', '46380', 22, { day: '2026-12-24' }], ['[$-4009]dd\\/mm\\/yyyy;@', '46380', undefined, { day: '2026-12-24' }], ['mmm', '46380', undefined, { day: '2026-12-24' }], ['dd mmm yyyy', '46380.9999', undefined, { day: '2026-12-24' }],
    ['General', '46380', undefined, 46380], ['&quot;Dy&quot; 0.00', '46380', undefined, 46380], ['[Yellow]0.0_d', '46380', undefined, 46380], ['0.00\\d', '4.2', undefined, 4.2], ['&quot;Rs&quot;#,##0', '46380', undefined, 46380], ['Rs #,##0.00', '46380', undefined, 46380],
    // “4:2”, a slip for 4.2, becomes two minutes past four, and that is 0.168 as a number.
    ['General', '0.168055555555556', 20, { time: '04:02' }], ['General', '0.5', 47, { time: '12:00' }], ['[h]:mm', '0.0861111111111111', undefined, { time: '02:04' }], ['[$-4009]h:mm\\ AM/PM;@', '0.75', undefined, { time: '18:00' }], ['mm:ss.0', '0.25', undefined, { time: '06:00' }],
    ['dd/mm/yyyy', '1', undefined, { day: '1900-01-01' }], ['dd/mm/yyyy', '61', undefined, { day: '1900-03-01' }], ['dd/mm/yyyy', '0', undefined, 0], ['dd/mm/yyyy', '-3', undefined, -3], ['dd/mm/yyyy', '2958466', undefined, 2958466],
  ])('is told from a number by how it is shown: %s, %s', (code, v, id, is) => expect(day(code, v, id)).toEqual(is))
  it('is counted from another year in a file from an old Mac', () => {
    const old = { 'xl/workbook.xml': parts(['Pieces'])['xl/workbook.xml'].replace('<workbookPr ', '<workbookPr date1904="1" ') }
    expect(day('dd/mm/yyyy', '44918', undefined, old)).toEqual({ day: '2026-12-24' })
  })
  it.each<[string, string, number | undefined, unknown]>([
    ['General', '0.14', 9, { percent: 14 }], ['General', '0.145', 10, { percent: 14.5 }], ['0.0%', '0.07', undefined, { percent: 7 }], ['0.00\\ %;[Red]-0.00%', '0.0825', undefined, { percent: 8.25 }], ['0%', '0.29', undefined, { percent: 29 }], ['0%', '0', undefined, { percent: 0 }],
    // A sign that is only written behind the number changes nothing of it: the cell shows 14%, and 14 stands in it.
    ['0&quot;%&quot;', '14', undefined, { percent: 14 }], ['0.0\\%', '14.5', undefined, { percent: 14.5 }], ['&quot;100% sure&quot; 0', '4', undefined, 4],
  ])('is no per cent, and that is told from a number in the same way: %s, %s', (code, v, id, is) => expect(day(code, v, id)).toEqual(is))
  it('can be written out in the strict form of the format', () => expect(page('<row r="1"><c r="A1" t="d"><v>2026-12-24T10:30:00</v></c><c r="B1" t="d"><v>16:42:00</v></c><c r="C1" t="d"><v>PT4H2M</v></c></row>')).toEqual({ Pieces: [[1, { day: '2026-12-24' }, { time: '16:42' }, 'PT4H2M']] }))
})

describe('a file that is not such a workbook', () => {
  const NOT = 'is not a spreadsheet. Put the workbook (.xlsx) into the folder.', AGAIN = 'is damaged, or was not copied whole. Copy it once more. If that does not help, open it in Excel and save it again.'
  const whole = book({ Pieces: [['Name*']] })
  /** Its page is not packed, so that a figure can be exchanged in it. */
  const altered = zip({ ...parts(['Pieces']), 'xl/worksheets/sheet1.xml': { data: '<worksheet><sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData></worksheet>', stored: true } })
  altered.write('8', altered.indexOf('<v>7') + 3)
  it.each<[string, string, Buffer, string]>([
    ['an old Excel file, really from LibreOffice', 'old.xls', real('libreoffice.xls'), 'is an old Excel file. Open it and save it as an Excel workbook (.xlsx).'],
    ['a locked one, really from LibreOffice', 'locked.xlsx', real('locked.xlsx'), 'is locked with a password. Open it and save it again without one.'],
    ['a file of LibreOffice, a real one', 'pieces.ods', real('libreoffice.ods'), 'is an OpenDocument file. Open it and save it as an Excel workbook (.xlsx).'],
    ['a zip with a lock of its own', 'locked.xlsx', zip({ '_rels/.rels': { data: 'x', locked: true }, 'xl/workbook.xml': { data: 'x', locked: true } }), 'is locked with a password. Open it and save it again without one.'],
    ['a file of Numbers', 'pieces.numbers', zip({ 'Index/Document.iwa': 'x', 'Metadata/Properties.plist': 'x' }), 'is a Numbers file. In Numbers choose File, Export To, Excel, and use the .xlsx that comes out.'],
    ['an older file of Numbers', 'pieces.numbers', zip({ 'Index.zip': 'x', 'preview.jpg': 'x' }), 'is a Numbers file. In Numbers choose File, Export To, Excel, and use the .xlsx that comes out.'],
    ['a binary workbook', 'pieces.xlsb', zip({ 'xl/workbook.bin': 'x' }), 'is a binary Excel file. Open it and save it as an Excel workbook (.xlsx).'],
    ['a plain list', 'pieces.csv', Buffer.from('Reference number*,Name*\nKD-1,Ring\n'), 'is a plain list. It has no room for three sheets, and loses the noughts at the beginning of a number. Save the workbook itself (.xlsx).'],
    ['a plain list that was given another name', 'pieces.xlsx', Buffer.from('\ufeffReference number*;Name*\r\nKD-1;Ring\r\n'), 'is a plain list. It has no room for three sheets, and loses the noughts at the beginning of a number. Save the workbook itself (.xlsx).'],
    ['a letter', 'letter.xlsx', zip({ '[Content_Types].xml': 'x', 'word/document.xml': 'x' }), NOT],
    ['a page of the internet', 'pieces.xlsx', Buffer.from('<!DOCTYPE html>\n<html><body>Sign in, please</body></html>'), NOT],
    ['a photograph', 'ring.xlsx', readFileSync('tests/fixtures/price.png'), NOT],
    ['nothing at all', 'pieces.xlsx', Buffer.alloc(0), 'is empty. It was probably not copied whole. Copy it once more.'],
    ['half a file', 'pieces.xlsx', whole.subarray(0, whole.length / 2), AGAIN],
    ['a file with a hole in it', 'pieces.xlsx', Buffer.concat([whole.subarray(0, 300), Buffer.alloc(200), whole.subarray(500)]), AGAIN],
    ['a workbook in which a figure has changed on its way', 'pieces.xlsx', altered, AGAIN],
    ['a workbook without its pages', 'pieces.xlsx', zip(parts(['Pieces'])), AGAIN],
    ['a workbook without its list of words', 'pieces.xlsx', zip(parts(['Pieces'], { 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row></sheetData></worksheet>' })), AGAIN],
    ['a page that breaks off', 'pieces.xlsx', zip(parts(['Pieces'], { 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1"><v>7</v></c></row><row r="2"><c r="A2' })), AGAIN],
  ])('is refused in one sentence: %s', (_, name, file, says) => expect(read(file, name)).toBe(`“${name}” ${says}`))
})

describe('a file that is too large', () => {
  const MB = 1024 * 1024
  it('is not opened above 20 MB', () => {
    expect(read(Buffer.concat([book({ Pieces: [['Name*']] }), Buffer.alloc(20 * MB)]))).toBe('“pieces.xlsx” has 21 MB. The largest that is read has 20 MB. Photographs lie beside it in the folder, not inside it.')
  })
  const says = '“pieces.xlsx” unpacks to more than 100 MB, so it is not a list of pieces. Copy its rows into a new copy of the workbook.', much = Buffer.alloc(60 * MB, ' ')
  it('is not unpacked beyond 100 MB, whatever it says of itself', () => {
    const with2 = (more: object) => zip({ ...parts(['Pieces', 'Stones']), 'xl/worksheets/sheet1.xml': { data: much, ...more }, 'xl/worksheets/sheet2.xml': { data: much, ...more } })
    expect(read(with2({}))).toBe(says)
    expect(read(with2({ says: 1000 }))).toBe(says)
    expect(read(zip({ ...parts(['Pieces']), 'xl/worksheets/sheet1.xml': '<worksheet/>', 'xl/media/image1.png': { data: 'x', says: 101 * MB } }))).toBe(says)
  })
  it('is given up as soon as it is too much, and not only once all of it is unpacked', () => {
    // 400 MB of blanks, packed in parts, so that they never lie in memory here.
    const part = deflateRawSync(Buffer.alloc(20 * MB, ' '), { finishFlush: constants.Z_SYNC_FLUSH }), body = Buffer.concat([...Array(20).fill(part), deflateRawSync('')])
    const file = zip({ ...parts(['Pieces']), 'xl/worksheets/sheet1.xml': { data: 'x', body } }), most = () => process.resourceUsage().maxRSS / 1024, before = most()
    expect(read(file)).toBe(says)
    expect(most() - before).toBeLessThan(300)
  })
  it('has no more than 2,000 rows on a sheet, not counting those in which nothing stands', () => {
    const rows = (n: number): (Value[] | null)[] => Array.from({ length: n * 2 }, (_, i) => (i % 2 ? [false, '', false] : [`KD-${i}`]))
    expect((read(book({ Pieces: rows(2000) })) as Record<string, unknown[]>).Pieces).toHaveLength(2000)
    expect(read(book({ Pieces: [['Name*']], Stones: rows(2001) }))).toBe('“pieces.xlsx” has more than 2,000 rows on the sheet “Stones”. Divide it into two files, and load one after the other.')
  })
  it('is given up at the first row too many, and what stands behind it is not read', () => {
    expect(page(`${Array.from({ length: 2001 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>1</v></c></row>`).join('')}<row r="2002"><c`)).toBe('“pieces.xlsx” has more than 2,000 rows on the sheet “Pieces”. Divide it into two files, and load one after the other.')
  })
})
