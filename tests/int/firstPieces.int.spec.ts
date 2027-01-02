import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addressesNow } from '@/lib/addresses'
import { readPieces } from '@/lib/firstPieces'
import { markAsLive, thisIsForTheLiveSite } from '@/lib/liveDatabase'
import { STORE_MARK } from '@/lib/liveStore'
import { type Loaded, loadPieces } from '@/lib/loadPieces'
import config from '@/payload.config'
import { orderFor } from '../shop'
import { storageStandIn } from '../storageStandIn'
import { filled, type Line } from '../workbook'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: () => {}, revalidateTag: () => {} }))

/** The first pieces of the house come from a spreadsheet as drafts. Everything here is invented: the pieces, their numbers, and the pictures, which are plain colours. */
let payload: Payload, token = '', user = 0
const folders: string[] = []
// Entries are read here down to the rows inside them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any
type Entry = Record<string, Loose> & { id: number }
const ask = async (method: string, at: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${at}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `JWT ${token}` } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }) })
  return { status: r.status, json: (await r.json().catch(() => ({}))) as Loose }
}
const status = async (...asked: Parameters<typeof ask>) => (await ask(...asked)).status
/** Pieces and photographs by their names. The order in which they were written has a test of its own. */
const newest = async (collection: string) => (await payload.find({ collection: collection as 'pages', draft: true, pagination: false, depth: 0, sort: { pieces: 'reference', media: 'filename' }[collection] ?? 'id', trash: true })).docs as unknown as Entry[]
/** The piece with this number, as it stands in the admin. */
const piece = async (reference: string) => (await newest('pieces')).find((d) => d.reference === reference)!
const photographs = async (...p: Entry[]) => { const all = await newest('media'); return p.flatMap((d) => d.images.map((i: Loose) => all.find((m) => m.id === i.image)?.filename)) }
/** Everything that a run could have written: entries, their versions, notes and files. */
const written = async () => [...(await Promise.all((['pieces', 'media', 'collections', 'payload-kv', 'audit-log'] as const).map(async (collection) => (await payload.count({ collection: collection as 'pieces', trash: true })).totalDocs))), (await payload.countVersions({ collection: 'pieces' })).totalDocs, (await readdir(path.join(process.env.FILES_DIR!, 'media')).catch(() => [])).length]

/** Eight squares, whose colours come from the word. */
const picture = (word: string, width = 60, height = 40) => sharp(createHash('sha256').update(word).digest().subarray(0, 24), { raw: { width: 4, height: 2, channels: 3 } }).resize(width, height, { fit: 'fill', kernel: 'nearest' })
/** One picture for each word, as a phone or a camera may make it. */
const photo = (word: string, { width, height, exif = {}, orientation = 1 }: { width?: number; height?: number; exif?: Record<string, Record<string, string>>; orientation?: number } = {}) => picture(word, width, height).jpeg().withExif(exif).withMetadata({ orientation }).toBuffer()
async function folderWith(sheets: Partial<Record<string, Line[]>>, files: Record<string, Buffer | Promise<Buffer>> = {}) {
  const folder = await mkdtemp(path.join(tmpdir(), 'first-pieces-'))
  folders.push(folder)
  await fill(folder, sheets, files)
  return folder
}
/** Writes the workbook anew, as somebody does who has corrected something, and adds photographs. */
async function fill(folder: string, sheets: Partial<Record<string, Line[]>>, files: Record<string, Buffer | Promise<Buffer>> = {}) {
  await writeFile(path.join(folder, 'pieces.xlsx'), filled(sheets))
  for (const [name, data] of Object.entries(files)) { await mkdir(path.dirname(path.join(folder, name)), { recursive: true }); await writeFile(path.join(folder, name), await data) }
}
const load = async (folder: string, more: Parameters<typeof loadPieces>[2] = {}) => loadPieces(payload, await readPieces(folder, await config), { write: true, ...more })
const why = (r: Loaded, what: string) => r.left.find((l) => l.what.startsWith(what))?.why
const lacks = (r: Loaded, what: string) => r.lacks.find((l) => l.what.startsWith(what))
/** What a run did with pieces, in one line. */
const did = (r: Loaded) => [r.mistakes, r.made, r.renewed, r.same, r.left.map((l) => l.what)]
const throwAway = async (list: string, id: number) => { if (list !== 'media') expect(await status('PATCH', `/${list}/${id}`, { deletedAt: new Date().toISOString() })).toBe(200); const r = await ask('DELETE', `/${list}/${id}?trash=true`); expect([r.status, r.json.errors]).toEqual([200, undefined]) }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const account = { email: 'owner@pieces.invalid', password: 'a long enough pass phrase' }
  user = (await payload.create({ collection: 'users', data: { ...account, role: 'owner' } })).id
  token = (await ask('POST', '/users/login', account)).json.token
  await payload.create({ collection: 'boutiques', draft: true, data: { name: 'The house, Kochi', slug: 'kochi', locality: 'Kochi', streetAddress: 'By Pass Road', phone: '+91 484 123 4567' } as never })
}, 120_000)
afterEach(() => { vi.restoreAllMocks() })
afterAll(async () => { for (const f of folders) await rm(f, { recursive: true, force: true }); await payload.db.destroy?.() })

describe('the first pieces, loaded from a spreadsheet', () => {
  const RING: Line = {
    'Reference number': 'KD-1001', Name: 'Lotus ring', 'Kind of piece': 'Ring', Collection: 'Temple', 'Short description': 'A ring.', Description: 'One line.\nAnother.', Metal: 'Yellow gold', 'Gold purity': '18 carat (750)', 'Gross weight': 4.32, 'Net weight': 4.2,
    Size: '12', 'Is it a ring?': 'Yes', 'Inner diameter': 16.5, Diamonds: 120000, Labour: 18000, 'Report from': 'IGI', 'Report number': '0012345678901234567', HUID: 'ab12cd', 'Which boutique has it?': 'Kochi',
  }
  const PIECES: Line[] = [
    RING,
    { 'Reference number': 'KD-1002', Name: 'Plain bangle', Metal: 'Yellow gold', 'Fixed price instead': 150000 },
    { 'Reference number': 'KD-1003', Name: 'Lily pendant', 'How it is sold': 'By enquiry only' },
    { 'Reference number': 'KD-1004', Name: 'Fern chain', Metal: 'Yellow gold', 'Gold purity': '22 carat (916)', 'Net weight': 8, Labour: 9000, 'Is it ready, or made to order?': 'Made to order', 'Days until delivery': 21 },
  ]
  const STONES: Line[] = [
    { 'Reference number': 'KD-1001', Stone: 'Diamond', 'Is it natural or laboratory-grown?': 'Natural', Shape: 'Round brilliant', 'How many': 1, 'Weight in carats': 0.5, Colour: 'F', Clarity: 'VS1' },
    { 'Reference number': 'KD-1001', Stone: 'Ruby', 'How many': 2 },
    { 'Reference number': 'KD-1003', Stone: 'Diamond' },
  ]
  const PHOTOS: Line[] = [
    { 'File name': 'KD-1001-1.jpg', 'What it shows': 'A ring of yellow gold with one round diamond', 'Which picture is it?': 'Hero', 'Photographer or source': 'Studio', 'Taken on': { day: '2026-11-05' } },
    { 'File name': 'portrait.jpg', 'Reference number': 'KD-1003', 'What it shows': 'A woman wears a pendant', 'Which picture is it?': 'On the body', 'Photographer or source': 'Studio', 'Taken on': { day: '2026-11-06' }, 'Does it show a person who can be recognised?': 'Yes' },
    { 'File name': 'KD-1004-1.jpg', 'What it shows': 'A chain of yellow gold', 'Photographer or source': 'Studio', 'Taken on': { day: '2026-11-06' } },
  ]
  const ALL = ['KD-1001, Lotus ring', 'KD-1002, Plain bangle', 'KD-1003, Lily pendant', 'KD-1004, Fern chain'], FILES = ['KD-1001-1.jpg', 'KD-1001-2.jpg', 'portrait.jpg', 'KD-1004-1.jpg']
  /** The last piece is written first, and each one has its photographs before it. */
  const SENT = ['KD-1004-1.jpg', 'portrait.jpg', 'KD-1001-1.jpg', 'KD-1001-2.jpg']
  let folder = '', before: Loaded
  beforeAll(async () => { folder = await folderWith({ Pieces: PIECES, Stones: STONES, Photographs: PHOTOS }, { 'KD-1001-1.jpg': photo('ring', { width: 3200, height: 2000, orientation: 6, exif: { IFD0: { Make: 'Phone' }, IFD3: { GPSLatitudeRef: 'N' } } }), 'KD-1001-2.jpg': photo('ring from the side', { exif: { IFD2: { DateTimeOriginal: '2026:11:07 10:20:30' } } }), 'portrait.jpg': photo('portrait'), 'KD-1004-1.jpg': photo('chain') }) })

  it('are only looked at until somebody says that they are to be written', async () => {
    const was = await written()
    before = await load(folder, { write: false })
    expect([before.mistakes, before.made, before.photographs.made, before.left]).toEqual([[], ALL, SENT, []])
    expect(before.remarks.join()).toContain('No gold purity is written for KD-1002')
    expect(await written()).toEqual(was)
  })

  it('become drafts with everything that belongs to them, and nothing of them is on the site', async () => {
    const tell = vi.fn(), report = await load(folder, { tell })
    expect([report.mistakes, report.made, report.photographs.made, report.left]).toEqual([[], ALL, SENT, []])
    // Whoever waits sees that something is happening.
    expect(tell.mock.calls).toEqual(SENT.map((file, i) => [file, i + 1, SENT.length]))
    const all = await newest('pieces')
    expect(all.map((d) => [d.reference, d._status, d.savedBy, d.slug])).toEqual([['KD-1001', 'draft', null, 'lotus-ring'], ['KD-1002', 'draft', null, 'plain-bangle'], ['KD-1003', 'draft', null, 'lily-pendant'], ['KD-1004', 'draft', null, 'fern-chain']])
    expect([...(await addressesNow(payload))].filter((a) => /ring|bangle|pendant|chain/.test(a))).toEqual([])

    const [ring, bangle, pendant, chain] = all, kochi = (await newest('boutiques'))[0].id
    expect(ring).toMatchObject({
      name: 'Lotus ring', category: 'Ring', shortDescription: 'A ring.', metal: 'Yellow gold', goldPurity: '18kt', grossWeight: 4.32, netWeight: 4.2, goldWeight: 4.2, sizes: '12', isRing: true, ringInside: 16.5, diamondValue: 120000, labour: 18000, labourBy: 'amount', hallmarkCharge: null,
      certificateLab: 'IGI', certificateNumber: '0012345678901234567', huid: 'AB12CD', liesAt: kochi, sellingMode: 'buy', availability: 'available',
      stones: [{ type: 'Diamond', origin: 'natural', shape: 'Round brilliant', count: 1, carat: 0.5, colour: 'F', clarity: 'VS1' }, { type: 'Ruby', count: 2, origin: null }],
    })
    expect(ring.description.root.children.map((p: Loose) => p.children[0].text)).toEqual(['One line.', 'Another.'])
    expect([bangle.price, bangle.priceAgain, bangle.goldPurity, pendant.sellingMode, chain.availability, chain.promiseDays]).toEqual([150000, null, '18kt', 'enquire', 'made-to-order', 21])
    expect([ring, pendant, chain].map((p) => p.images.map((i: Loose) => i.role))).toEqual([['hero', 'detail'], ['on-body'], ['detail']])
    expect(await photographs(ring, bangle, pendant, chain)).toEqual(['KD-1001-1.webp', 'KD-1001-2.webp', 'portrait.webp', 'KD-1004-1.webp'])
  }, 60_000)

  it('stand in the admin and in the Boutique in the order of the workbook', async () => {
    const { docs } = await payload.find({ collection: 'pieces', draft: true, pagination: false, depth: 0, sort: ['sortOrder', '-createdAt'] })
    expect(docs.map((d) => `${d.reference}, ${d.name}`)).toEqual(ALL)
  })

  it('bring photographs that went through the same rules as those from the admin, with the words of the house and no others', async () => {
    const [first, second, , portrait] = await newest('media'), file = await sharp(await readFile(path.join(process.env.FILES_DIR!, 'media', first.filename))).metadata()
    // Turned as it was held, no larger than a screen shows, and without what the camera wrote into it.
    expect([first.width, first.height, first.mimeType, file.width, file.height, file.exif, file.orientation]).toEqual([1800, 2880, 'image/webp', 1800, 2880, undefined, undefined])
    expect(first.sizes.thumb.filename).toMatch(/^KD-1001-1-\d+x\d+\.webp$/)
    expect(first).toMatchObject({ alt: 'A ring of yellow gold with one round diamond', provenance: 'original', source: 'Studio', takenOn: '2026-11-05T06:30:00.000Z', withheld: false, readyToPublish: true })
    expect(second).toMatchObject({ alt: null, provenance: null, source: null, takenOn: '2026-11-07T06:30:00.000Z', readyToPublish: false })
    // The site shows her only when the house has her agreement and takes the tick away.
    expect(portrait).toMatchObject({ withheld: true, peopleShown: 'Somebody who can be recognised', readyToPublish: false })
  })

  it('say what is still missing, in the words and the rows of the workbook, before they are written and after', async () => {
    const after = await load(folder)
    expect(after.lacks).toEqual([
      { what: ALL[0], publish: ['“KD-1001-2.jpg” cannot be shown yet: It needs “What it shows” and “Photographer or source” on the sheet “Photographs”.'], buy: [] },
      { what: ALL[1], publish: ['Please type the fixed price a second time. It is new, or differs by more than a fifth from the last one.'], buy: ['The HUID is missing.', 'It is not said which boutique has it.'] },
      { what: ALL[2], publish: ['Say of each diamond whether it is natural or laboratory-grown: Stones, row 4.', '“portrait.jpg” cannot be shown yet: Somebody can be recognised there.'], buy: [] },
    ])
    expect(before.lacks).toEqual(after.lacks)
    // Somebody who presses “Publish” is told the same, in the words of the admin.
    const there = (says: string) => ({
      [after.lacks[0].publish[0]]: '“KD-1001-2.webp” cannot be shown yet: Alt text is missing. Provenance is not set.',
      [after.lacks[2].publish[0]]: 'Say of each diamond whether it is natural or laboratory-grown: Stones, row 1.', [after.lacks[2].publish[1]]: '“portrait.webp” cannot be shown yet: It was taken off the site on purpose. Take it out here, or untick “Take it off the site” in the media library once it may be shown.',
    })[says] ?? says
    for (const { what, publish } of after.lacks) {
      const { status: no, json } = await ask('PATCH', `/pieces/${(await piece(what.split(',')[0])).id}`, { _status: 'published' })
      expect([no, json.errors[0].message], what).toEqual([400, `This cannot be published yet. ${publish.map(there).join(' ')}`])
    }
  }, 60_000)

  it('ask for a collection and a boutique that are not there yet, and take them up as soon as they are', async () => {
    const first = (await load(folder, { write: false })).todo
    expect(first).toEqual(['There is no collection “Temple” in the admin yet. It is needed for KD-1001. Make it under The Boutique, Collections (a draft is enough), and load the pieces again.'])
    const { id } = await payload.create({ collection: 'collections', draft: true, data: { name: 'Temple' } as never })
    const second = await load(folder)
    expect([second.todo, second.renewed, second.same, (await piece('KD-1001')).collection]).toEqual([[], [ALL[0]], ALL.slice(1), id])
  }, 60_000)

  it('are not written a second time, and a change in one of them renews that one alone', async () => {
    const was = await written(), again = await load(folder)
    expect([did(again), again.photographs, await written()]).toEqual([[[], [], [], ALL, []], { made: [], renewed: [], same: FILES }, was])
    // A cell that was emptied empties its box, and a stone that was taken out goes.
    await fill(folder, { Pieces: [{ ...RING, 'Kind of piece': null, Size: null, 'Is it a ring?': null, 'Inner diameter': null, 'Which boutique has it?': null, Labour: { percent: 14.5 } }, ...PIECES.slice(1)], Stones: STONES.slice(1), Photographs: PHOTOS })
    expect(did(await load(folder))).toEqual([[], [], [ALL[0]], ALL.slice(1), []])
    expect(await piece('KD-1001')).toMatchObject({ category: null, sizes: null, isRing: null, ringInside: null, liesAt: null, labour: 14.5, labourBy: 'percent', stones: [{ type: 'Ruby' }], _status: 'draft', savedBy: null })
    expect(await photographs(await piece('KD-1001'))).toEqual(['KD-1001-1.webp', 'KD-1001-2.webp'])
    expect((await newest('pieces')).filter((d) => d.reference === 'KD-1001')).toHaveLength(1)
  }, 60_000)

  it('are left alone when somebody in the house has changed, published, planned or thrown one away', async () => {
    const [ring, bangle, pendant, chain] = await newest('pieces')
    expect(await status('PATCH', `/pieces/${ring.id}?draft=true&autosave=true`, { metal: 'Words of the house', _status: 'draft' })).toBe(200)
    await payload.jobs.queue({ task: 'schedulePublish', input: { type: 'publish', user: { relationTo: 'users', value: user }, doc: { relationTo: 'pieces', value: bangle.id } }, waitUntil: new Date(Date.now() + 3_600_000) } as never)
    expect(await status('PATCH', `/pieces/${pendant.id}`, { deletedAt: new Date().toISOString() })).toBe(200)
    // On the site for a day, and taken down since.
    for (const _status of ['published', 'draft'] as const) await payload.update({ collection: 'pieces', id: chain.id, data: { _status } })
    const was = await written(), report = await load(folder)
    expect([did(report).slice(0, 4), report.lacks, await written()]).toEqual([[[], [], [], []], [], was])
    expect(report.left).toEqual([
      { what: ALL[0], why: 'somebody in the house has written or changed it' }, { what: ALL[1], why: 'a day is planned for it' }, { what: ALL[2], why: 'it is in the trash' }, { what: ALL[3], why: 'it is on the site, or has been' },
    ])
    // Whoever has gone on with the workbook hears that nothing of it was taken over.
    await fill(folder, { Pieces: [{ ...RING, Labour: 20000 }, ...PIECES.slice(1)], Stones: STONES, Photographs: PHOTOS })
    expect(why(await load(folder), 'KD-1001')).toBe('somebody in the house has written or changed it. What the workbook says of it has changed since: put that in by hand')
    expect((await piece('KD-1001')).metal).toBe('Words of the house')
  }, 60_000)
})

describe('each piece and each photograph', () => {
  const one = (reference: string, more: Line = {}): Line => ({ 'Reference number': reference, Name: `Invented ${reference}`, ...more })
  /** The pieces whose number begins with this. */
  const those = async (start: string) => (await newest('pieces')).filter((d) => d.reference?.startsWith(start))

  it('is entered once, although two people load the same folder at the same moment', async () => {
    const own = await folderWith({ Pieces: ['A1', 'A2', 'A3'].map((r) => one(r)) }, { 'A1-1.jpg': photo('picture 1'), 'A1-2.jpg': photo('picture 2'), 'A2-1.jpg': photo('picture 3') }), was = (await newest('media')).length
    const both = await Promise.all([load(own), load(own)])
    expect([both.flatMap((r) => r.made).sort(), both.flatMap((r) => r.photographs.made).sort(), both.flatMap((r) => [...r.renewed, ...r.left])]).toEqual([['A1, Invented A1', 'A2, Invented A2', 'A3, Invented A3'], ['A1-1.jpg', 'A1-2.jpg', 'A2-1.jpg'], []])
    expect([(await those('A')).length, (await newest('media')).length - was]).toEqual([3, 3])
    // One of them has looked at everything already, and is about to begin, when the other one does it all.
    const late = await folderWith({ Pieces: ['B1', 'B2'].map((r) => one(r)) }, { 'B1-1.jpg': photo('picture 4') }), real = payload.find.bind(payload) as (o: unknown) => Promise<unknown>
    let begun = false
    vi.spyOn(payload, 'find').mockImplementation((async (o: Loose) => { const found = await real(o); if (!begun && o.collection === 'boutiques') { begun = true; expect((await load(late)).made).toHaveLength(2) } return found }) as never)
    const report = await load(late)
    expect([begun, report.made, report.renewed, report.left, report.same.length, report.photographs]).toEqual([true, [], [], [], 2, { made: [], renewed: [], same: ['B1-1.jpg'] }])
  }, 60_000)

  it('is there in the end, wherever a run was stopped before', async () => {
    const own = (n: number) => folderWith({ Pieces: [one(`C${n}-1`), one(`C${n}-2`)], Photographs: [{ 'File name': 'both.jpg', 'Reference number': `C${n}-1` }, { 'File name': 'both.jpg', 'Reference number': `C${n}-2` }] }, { [`C${n}-1-1.jpg`]: photo(`stop ${n}, picture 1`), [`C${n}-2-1.jpg`]: photo(`stop ${n}, picture 2`), 'both.jpg': photo(`stop ${n}, picture 3`) })
    /** What one attempt has left behind: its pieces with their pictures, and how many entries the library has more. */
    const ends = async (n: number, was: number) => { const all = await those(`C${n}`); return [all.map((d) => [d.reference, d._status, d.images.length]), new Set(all.flatMap((d) => d.images.map((i: Loose) => i.image))).size, (await newest('media')).length - was] }
    // Five writes: two photographs and their piece, then one more and the second piece. The line goes dead right after one of them.
    for (let n = 0; n <= 5; n++) {
      const folder = await own(n), was = (await newest('media')).length, real = payload.create.bind(payload) as (o: unknown) => Promise<unknown>
      let writes = 0
      if (n) {
        const spy = vi.spyOn(payload, 'create').mockImplementation((async (o: Loose) => { const d = await real(o); if (o.collection !== 'audit-log' && ++writes === n) throw new Error('Connection terminated'); return d }) as never)
        await expect(load(folder), `${n}`).rejects.toThrow(/^It stopped at “/)
        spy.mockRestore()
      }
      const report = await load(folder)
      expect([report.left, await ends(n, was)], `${n}`).toEqual([[], [[[`C${n}-1`, 'draft', 2], [`C${n}-2`, 'draft', 2]], 3, 3]])
    }
  }, 120_000)

  it('is not gone over when somebody saves it, enters it, or has it open at that very moment', async () => {
    const own = await folderWith({ Pieces: ['D1', 'D2'].map((r) => one(r)) }), real = { create: payload.create.bind(payload), update: payload.update.bind(payload) } as Record<string, (o: unknown) => Promise<unknown>>
    await load(own)
    const [first, second] = await those('D')
    await payload.create({ collection: 'payload-locked-documents', data: { document: { relationTo: 'pieces', value: second.id }, user: { relationTo: 'users', value: user } } as never })
    await fill(own, { Pieces: ['D1', 'D2', 'D3'].map((r) => one(r, { Metal: 'Platinum' })) })
    let saved = false
    vi.spyOn(payload, 'update').mockImplementation((async (o: Loose) => { if (o.id === first.id && !saved) { saved = true; expect(await status('PATCH', `/pieces/${first.id}?draft=true&autosave=true`, { metal: 'Words of the house', _status: 'draft' })).toBe(200) } return real.update(o) }) as never)
    vi.spyOn(payload, 'create').mockImplementationOnce((async (o: unknown) => { expect(await status('POST', '/pieces?draft=true', { name: 'Entered by hand', reference: 'd3', _status: 'draft' })).toBe(201); return real.create(o) }) as never)
    const report = await load(own)
    expect([report.made, report.renewed, report.left.map((l) => l.what), ['D1', 'D2', 'D3'].map((r) => why(report, r))]).toEqual([[], [], ['D1, Invented D1', 'D2, Invented D2', 'D3, Invented D3'], ['somebody in the house has written or changed it. What the workbook says of it has changed since: put that in by hand', 'somebody has it open in the admin. Load the pieces again later', 'somebody in the house has written or changed it']])
    expect((await newest('pieces')).filter((d) => /^d\d/i.test(d.reference ?? '')).map((d) => [d.reference, d.name, d.metal])).toEqual([['D1', 'Invented D1', 'Words of the house'], ['D2', 'Invented D2', null], ['d3', 'Entered by hand', null]])
  }, 60_000)

  it('does not come back when it was deleted for good, until somebody names it', async () => {
    const sheets = { Pieces: [one('E1'), one('E2')] }, picture = await photo('picture 5'), own = await folderWith(sheets, { 'E1-1.jpg': photo('picture 6'), 'E2-1.jpg': picture, 'E2-2.jpg': photo('picture 7') })
    await load(own)
    const [first, second] = await those('E')
    for (const [list, id] of [['pieces', first.id], ['media', first.images[0].image]] as const) await throwAway(list, id)
    // The workbook gives up a photograph, somebody deletes it in the library, and then it is in the folder once more.
    await rm(path.join(own, 'E2-1.jpg'))
    expect((await load(own)).renewed).toEqual(['E2, Invented E2'])
    await throwAway('media', second.images[0].image)
    await fill(own, sheets, { 'E2-1.jpg': picture })
    const report = await load(own, { again: ['E9'] })
    expect([report.made, report.renewed, report.same, report.photographs.made]).toEqual([[], [], ['E2, Invented E2'], []])
    expect(report.left).toEqual([
      { what: 'E1, Invented E1', why: 'it has been deleted for good. It is made again when “E1” is written behind “write”' },
      { what: 'E2-1.jpg', why: 'it has been deleted for good. It is made again when “E2-1.jpg” is written behind “write”' },
      { what: 'E9', why: 'nothing in this folder with this name has been deleted' },
    ])
    expect(await photographs(await piece('E2'))).toEqual(['E2-2.webp'])
    // Whoever wants a piece back wants its photographs with it.
    const wanted = { again: ['e1', 'E2-1.jpg'] }, dry = await load(own, { write: false, ...wanted }), again = await load(own, wanted)
    for (const r of [dry, again]) expect([r.made, r.renewed, r.photographs.made, r.left]).toEqual([['E1, Invented E1'], ['E2, Invented E2'], ['E2-1.jpg', 'E1-1.jpg'], []])
    expect([await photographs(await piece('E1'), await piece('E2')), (await load(own)).same]).toEqual([['E1-1.webp', 'E2-1.webp', 'E2-2.webp'], ['E1, Invented E1', 'E2, Invented E2']])
  }, 60_000)

  it('is known by its number, also when somebody has typed it in another way or by hand', async () => {
    for (const [reference, name] of [['f1', 'By hand'], ['F 2', 'By hand']]) expect(await status('POST', '/pieces?draft=true', { reference, name, _status: 'draft' })).toBe(201)
    const own = await folderWith({ Pieces: [one('F1'), one('F-2'), one('F3')] }), report = await load(own)
    expect([report.made, why(report, 'F1'), why(report, 'F-2')]).toEqual([['F3, Invented F3'], 'somebody in the house has written or changed it', '“F 2” is in the admin already. If it is the same piece, write its number in the workbook as it stands there'])
    // Its number was changed in the admin: it is still the same piece, and no second one is made.
    expect(await status('PATCH', `/pieces/${(await piece('F3')).id}?draft=true`, { reference: 'F3-A', _status: 'draft' })).toBe(200)
    expect([did(await load(own))[1], why(await load(own), 'F3')]).toEqual([[], 'somebody in the house has written or changed it'])
    // The workbook spells the number of a piece anew that nobody has touched: that one is renewed.
    await fill(own, { Pieces: [one('F4')] })
    const { id } = (await load(own), await piece('F4'))
    await fill(own, { Pieces: [one('F-4')] })
    expect([did(await load(own)), (await piece('F-4')).id, (await load(own)).over]).toEqual([[[], [], ['F-4, Invented F-4'], [], []], id, expect.not.arrayContaining([expect.stringContaining('F4')])])
    // Two pieces of one workbook whose numbers differ in a hyphen alone are two pieces.
    await fill(own, { Pieces: [one('F-5'), one('F5')] })
    for (const [made, same] of [[2, 0], [0, 2]]) { const r = await load(own); expect([r.made.length, r.same.length, r.left]).toEqual([made, same, []]) }
    // Between two figures a hyphen makes another number of it, which stands in nobody's way.
    expect(await status('POST', '/pieces?draft=true', { reference: 'F-10-1', name: 'By hand', _status: 'draft' })).toBe(201)
    await fill(own, { Pieces: [one('F-101')] })
    expect(did(await load(own))).toEqual([[], ['F-101, Invented F-101'], [], [], []])
  }, 60_000)

  it('is named when an earlier run made it and the workbook no longer has it', async () => {
    const own = await folderWith({ Pieces: [one('G1'), one('G2'), one('G3'), one('G4')] })
    await load(own)
    expect(await status('PATCH', `/pieces/${(await piece('G3')).id}?draft=true`, { metal: 'Words of the house', _status: 'draft' })).toBe(200)
    await fill(own, { Pieces: [one('G1'), one('G-20')] })
    // The one that somebody in the house has taken over is theirs now.
    expect((await load(own)).over.filter((o) => o.startsWith('G'))).toEqual(['G2, Invented G2', 'G4, Invented G4'])
  }, 60_000)

  it('is not loaded at all while a hallmark or a report stands on another one, or words are used that the house does not use', async () => {
    const report = (n: string): Line => ({ 'Report from': 'IGI', 'Report number': n })
    expect(await status('POST', '/pieces?draft=true', { name: 'Older ring', reference: 'H0', huid: 'HU11AA', certificateLab: 'IGI', certificateNumber: 'LG 123', _status: 'draft' })).toBe(201)
    const own = await folderWith({ Pieces: [one('H1', { HUID: 'hu11aa' }), one('H2', report('LG 122, lg-123')), one('H3', { 'Net weight': '4,2' })], Photographs: [{ 'File name': 'H1-1.jpg', 'Reference number': 'H1', 'What it shows': 'A ring beside the concierge' }] }, { 'H1-1.jpg': photo('picture 8') }), was = await written()
    for (const write of [false, true]) expect((await load(own, { write })).mistakes).toEqual([
      'Pieces, row 2, HUID: “HU11AA” already stands on “Older ring” (H0) in the admin. Each piece has one of its own. Correct it, or put the other piece into the trash if that is wrong.',
      'Pieces, row 3, Report number: “lg-123” already stands on “Older ring” (H0) in the admin. Each piece has one of its own. Correct it, or put the other piece into the trash if that is wrong.',
      'Pieces, row 4, Net weight: “4,2” is not clear. Write 4.2.',
      'Photographs, row 2, What it shows: The house does not use “concierge”. It stands in: Alt text. Write instead: consultation, or bespoke consultation.',
    ])
    expect(await written()).toEqual(was)
    // What lies in the trash is wrong already, and two pieces of the file may exchange their numbers.
    await payload.update({ collection: 'pieces', id: (await piece('H0')).id, data: { deletedAt: new Date().toISOString() } as never })
    await fill(own, { Pieces: [one('H1', { HUID: 'hu11aa' }), one('H2', { HUID: 'hu22bb' })] })
    expect(did(await load(own))).toEqual([[], ['H1, Invented H1', 'H2, Invented H2'], [], [], []])
    await fill(own, { Pieces: [one('H1', { HUID: 'hu22bb' }), one('H2', { HUID: 'hu11aa' })] })
    expect(did(await load(own))).toEqual([[], [], ['H1, Invented H1', 'H2, Invented H2'], [], []])
  }, 60_000)

  it('comes with a photograph that the library has once, however it is called and however many pieces it shows', async () => {
    const own = await folderWith({ Pieces: [one('J1'), one('J2')], Photographs: [{ 'File name': 'two rings.jpg', 'Reference number': 'J1' }, { 'File name': 'two rings.jpg', 'Reference number': 'J2' }] }, { 'two rings.jpg': photo('picture 9') }), was = (await newest('media')).length
    expect((await load(own)).photographs.made).toEqual(['two rings.jpg'])
    const [a, b] = await those('J')
    expect([a.images[0].image === b.images[0].image, (await newest('media')).length - was]).toEqual([true, 1])
    // Another name for the same picture, and another picture under the old name.
    await fill(own, { Pieces: [one('J1'), one('J2')] }, { 'J1-1.jpg': photo('picture 9'), 'J2-1.jpg': photo('picture 10') })
    await rm(path.join(own, 'two rings.jpg'))
    expect((await load(own)).photographs).toEqual({ made: ['J2-1.jpg'], renewed: [], same: ['J1-1.jpg'] })
    expect([await photographs(...(await those('J'))), (await newest('media')).length - was]).toEqual([['two rings.webp', 'J2-1.webp'], 2])
  }, 60_000)

  it('comes with a photograph whose words can follow, and are never written over once somebody in the house has touched them', async () => {
    const words = (alt: string): Line[] => ['K1-1.jpg', 'K1-2.jpg', 'K1-3.jpg'].map((name) => ({ 'File name': name, 'Reference number': 'K1', 'What it shows': alt, 'Photographer or source': 'Studio', 'Taken on': { day: '2026-11-05' } }))
    const own = await folderWith({ Pieces: [one('K1')] }, { 'K1-1.jpg': photo('picture 11'), 'K1-2.jpg': photo('picture 12'), 'K1-3.jpg': photo('picture 13') }), alts = async () => (await newest('media')).filter((m) => m.filename.startsWith('K1')).map((m) => m.alt)
    await load(own)
    const [, second, third] = (await newest('media')).filter((m) => m.filename.startsWith('K1'))
    expect(await status('PATCH', `/media/${second.id}`, { alt: 'Words of the house' })).toBe(200)
    await fill(own, { Pieces: [one('K1')], Photographs: words('A ring') })
    // The workbook says who took it, and the library does not have it: here the words of the admin help.
    expect(lacks(await load(own, { write: false }), 'K1')?.publish).toEqual(['“K1-2.jpg” cannot be shown yet: Provenance is not set.'])
    const report = await load(own)
    expect([report.photographs, await alts(), report.same]).toEqual([{ made: [], renewed: ['K1-1.jpg', 'K1-3.jpg'], same: [] }, ['A ring', 'Words of the house', 'A ring'], ['K1, Invented K1']])
    expect(why(report, 'K1-2.jpg')).toBe('somebody in the house has changed its words. What the workbook says of it has changed since: put that in by hand')
    // The words of a photograph that a page shows are on the site, and would change there at once.
    expect(await status('POST', '/pieces', { name: 'Shown', _status: 'published', images: [{ image: third.id }] })).toBe(201)
    await fill(own, { Pieces: [one('K1')], Photographs: words('Another ring') })
    const last = await load(own)
    expect([last.photographs.renewed, why(last, 'K1-3.jpg'), await alts()]).toEqual([['K1-1.jpg'], 'the site shows it. What the workbook says of it has changed since: put that in by hand', ['Another ring', 'Words of the house', 'A ring']])
    // Once she has agreed, the house takes the tick away, and it stays away.
    expect((await load(own)).photographs).toEqual({ made: [], renewed: [], same: ['K1-1.jpg'] })
  }, 60_000)

  it('leaves the last word on a photograph to whoever saves it in the admin at the same moment', async () => {
    const rows = (alt: string): Line[] => [{ 'File name': 'Q1-1.jpg', 'Reference number': 'Q1', 'What it shows': alt }]
    const own = await folderWith({ Pieces: [one('Q1')], Photographs: rows('A ring') }, { 'Q1-1.jpg': photo('picture 20') }), stands = async () => (await newest('media')).find((m) => m.filename === 'Q1-1.webp')!
    await load(own)
    const { id } = await stands(), real = payload.update.bind(payload) as (o: unknown) => Promise<unknown>
    let saving: Promise<number> | undefined
    // The program has read the photograph and is about to write. The colleague waits until that is done.
    vi.spyOn(payload, 'update').mockImplementationOnce((async (o: unknown) => { saving = status('PATCH', `/media/${id}`, { alt: 'Words of the house' }); await new Promise((r) => setTimeout(r, 1500)); return real(o) }) as never)
    await fill(own, { Pieces: [one('Q1')], Photographs: rows('Another ring') })
    expect([(await load(own)).photographs.renewed, await saving, (await stands()).alt]).toEqual([['Q1-1.jpg'], 200, 'Words of the house'])
  }, 60_000)

  it('belongs to no collection and to no boutique while two of them fit the words of the workbook', async () => {
    for (const slug of ['monsoon', 'monsoon-2']) await payload.create({ collection: 'collections', draft: true, data: { name: 'Monsoon', slug } as never })
    // Each of them is that of the town by another of its boxes: its address, its place, or its name.
    for (const [slug, locality, name] of [['calicut', 'Kozhikode', 'Invented one'], ['beach-road', 'Calicut', 'Invented two'], ['third', 'Kozhikode', 'Invented house, Calicut']]) await payload.create({ collection: 'boutiques', draft: true, data: { name, slug, locality } as never })
    const own = await folderWith({ Pieces: ['O1', 'O2'].map((r) => one(r, { Collection: 'monsoon', 'Which boutique has it?': 'Calicut' })) }), report = await load(own)
    // One list of the admin after the other, whatever the order of the pieces.
    const says = (n: number, list: string, words: string, at: string) => `There are ${n} ${list} “${words}” in the admin, so none is chosen for O1 and O2. If one of them is there by mistake, put it into the trash under ${at}, and load the pieces again. If both are right, choose one at each piece in the admin.`
    expect([report.made.length, report.todo]).toEqual([2, [says(2, 'collections', 'monsoon', 'The Boutique, Collections'), says(3, 'boutiques', 'Calicut', 'The house, Boutiques')]])
    // That the boutique has to be there first is said once, and not again of each piece.
    expect(report.lacks.map((l) => l.buy)).toEqual([[expect.stringContaining('gold weight')], [expect.stringContaining('gold weight')]].map(([w]) => ['The HUID is missing.', w]))
    expect((await those('O')).map((d) => [d.collection, d.liesAt])).toEqual([[null, null], [null, null]])
    // The others go, and the one that is left is meant.
    for (const [list, slug] of [['collections', 'monsoon'], ['boutiques', 'beach-road'], ['boutiques', 'third']]) expect(await status('PATCH', `/${list}/${(await newest(list)).find((d) => d.slug === slug)!.id}`, { deletedAt: new Date().toISOString() })).toBe(200)
    const next = await load(own), id = async (list: string, slug: string) => (await newest(list)).find((d) => d.slug === slug)!.id
    expect([next.todo, next.renewed.length, (await those('O')).map((d) => [d.collection, d.liesAt])]).toEqual([[], 2, Array(2).fill([await id('collections', 'monsoon-2'), await id('boutiques', 'calicut')])])
  }, 60_000)

  it('asks once for a collection, however its name is written in each row', async () => {
    const own = await folderWith({ Pieces: ['Palace Garden', 'palace garden ', 'PALACE GARDEN'].map((words, i) => one(`R${i + 1}`, { Collection: words })) }), says = (pieces: string) => [`There is no collection “Palace Garden” in the admin yet. It is needed for ${pieces}. Make it under The Boutique, Collections (a draft is enough), and load the pieces again.`]
    for (const write of [false, true]) expect((await load(own, { write })).todo).toEqual(says('R1, R2 and R3'))
    // Once it is there, all of them find it. So thirty numbers would tell nobody anything.
    const many = await folderWith({ Pieces: Array.from({ length: 30 }, (_, i) => one(`R${i + 1}`, { Collection: 'Palace Garden' })) })
    expect((await load(many, { write: false })).todo).toEqual(says('R1, R2, R3, R4, R5, R6, R7, R8, R9, R10 and 20 more'))
  }, 60_000)

  it('that is sold is never offered: somebody is told what to press before it is published, until that is done', async () => {
    const own = await folderWith({ Pieces: [one('S1', { 'Is it ready, or made to order?': 'Sold' }), one('S2', { 'Is it ready, or made to order?': 'sold' }), one('S3')] }), says = (which: string) => `${which} sold. Before ${which.endsWith('are') ? 'one of them' : 'it'} is published, open it in the admin and press “Sold in the boutique” on the tab “Sold or held”. Without that the site offers it for sale.`
    for (const write of [false, true]) {
      const report = await load(own, { write })
      // What a piece needs before it can be bought is asked of the one that can be.
      expect([report.made.length, report.todo, report.lacks.map((l) => l.what)]).toEqual([3, [says('S1 and S2 are')], ['S3, Invented S3']])
    }
    const [first, second] = await those('S')
    expect([first.availability, second.availability]).toEqual(['available', 'available'])
    // What lies in the trash is offered to nobody.
    const trash = async (deletedAt: string | null) => { await payload.update({ collection: 'pieces', id: first.id, data: { deletedAt } as never, trash: true }); return (await load(own)).todo }
    expect([await trash(new Date().toISOString()), await trash(null)]).toEqual([[says('S2 is')], [says('S1 and S2 are')]])
    // Held for a client is not sold. A piece that somebody has published in the meantime is named all the more.
    const holds = async (id: number, state: 'held' | 'sold') => payload.create({ collection: 'orders', data: orderFor(id, { state }) as never })
    const held = await holds(first.id, 'held')
    await holds(second.id, 'sold')
    expect((await load(own)).todo).toEqual([says('S1 is')])
    await payload.update({ collection: 'pieces', id: first.id, data: { _status: 'published' } })
    expect([(await load(own)).todo, why(await load(own), 'S1')]).toEqual([['S1 is sold. Open it in the admin now and press “Sold in the boutique” on the tab “Sold or held”. Until then the site offers it for sale.'], 'it is on the site, or has been'])
    await payload.update({ collection: 'orders', id: held.id, data: { state: 'sold' } as never })
    expect((await load(own)).todo).toEqual([])
  }, 60_000)

  it('names photographs that lack the same in one sentence, in the words of the workbook', async () => {
    const row = (n: number, more: Line = {}) => ({ 'File name': `N1-${n}.jpg`, 'Reference number': 'N1', ...more }), own = await folderWith({ Pieces: [one('N1', { 'How it is sold': 'By enquiry only' })], Photographs: [row(2, { 'What it shows': 'A ring' }), row(4, { 'What it shows': 'A ring', 'Photographer or source': 'Studio' })] }, Object.fromEntries([1, 2, 3, 4].map((n) => [`N1-${n}.jpg`, photo(`picture ${n + 13}, N`)])))
    const says = [{ what: 'N1, Invented N1', publish: ['“N1-1.jpg” and “N1-3.jpg” cannot be shown yet: They need “What it shows” and “Photographer or source” on the sheet “Photographs”.', '“N1-2.jpg” cannot be shown yet: It needs “Photographer or source” on the sheet “Photographs”.', '“N1-4.jpg” cannot be shown yet: It needs “Taken on” on the sheet “Photographs”.'], buy: [] }]
    for (const write of [false, true, true]) expect((await load(own, { write })).lacks).toEqual(says)
  }, 60_000)

  it('comes with a file whose name does not fit what it is', async () => {
    const own = await folderWith({ Pieces: [one('L1')] }, { 'L1-1.jpg': picture('picture of another kind').png().toBuffer(), 'front view/l1 (2).JPEG': photo('picture 17') })
    expect([did(await load(own))[1], await photographs(await piece('L1'))]).toEqual([['L1, Invented L1'], ['L1-1.webp', 'l1 (2).webp']])
  }, 60_000)

  it('sends one photograph after another, so that two hundred of them need no more memory than one', async () => {
    const names = Array.from({ length: 24 }, (_, i) => `T${1 + (i % 4)}-${1 + Math.floor(i / 4)}.jpg`), own = await folderWith({ Pieces: ['T1', 'T2', 'T3', 'T4'].map((r) => one(r)) }, Object.fromEntries(names.map((n) => [n, photo(n)])))
    const real = payload.create.bind(payload) as (o: unknown) => Promise<unknown>, at: [string, number][] = []
    let now = 0
    vi.spyOn(payload, 'create').mockImplementation((async (o: Loose) => { at.push([o.collection, ++now]); try { return await real(o) } finally { now-- } }) as never)
    expect((await load(own)).photographs.made).toHaveLength(24)
    expect([at.filter(([list]) => list === 'media').length, at.filter(([list, n]) => ['media', 'pieces'].includes(list) && n > 1)]).toEqual([24, []])
  }, 60_000)

  it('stops with a sentence when a photograph is exchanged while the rest is loaded', async () => {
    const own = await folderWith({ Pieces: [one('M1')] }, { 'M1-1.jpg': photo('picture 18') }), read = await readPieces(own, await config)
    await writeFile(path.join(own, 'M1-1.jpg'), await photo('picture 19'))
    await expect(loadPieces(payload, read, { write: true })).rejects.toThrow('M1-1.jpg has changed since the folder was read. Run the same command again.')
    expect(await those('M')).toEqual([])
  }, 60_000)
})

describe('pnpm load:pieces', () => {
  const NONE = { BLOB_READ_WRITE_TOKEN: '', DATABASE_URL: process.env.DATABASE_URL! }
  /** The command as somebody types it at home. The tables of a database elsewhere are never compared there, so they are not here. */
  const run = (words: string[], env: Record<string, string> = {}) => new Promise<{ ok: boolean; said: string }>((done) => {
    execFile('pnpm', ['-s', 'load:pieces', ...words], { env: { ...process.env, ...NONE, VERCEL_ENV: '', NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://house.test', ...env }, encoding: 'utf8' }, (error, out, err) => done({ ok: !error, said: out + err }))
  })
  const own = (r: string, word: string) => folderWith({ Pieces: [{ 'Reference number': r, Name: 'Invented', Collection: 'Lotus' }] }, { [`${r}-1.jpg`]: photo(word) })

  it('asks for a folder, and names every mistake in it although there is no database', async () => {
    expect(await run([])).toEqual({ ok: false, said: 'Say where the workbook lies: pnpm load:pieces <folder>. With “write” after it the pieces are written.\n' })
    const wrong = await folderWith({ Pieces: [{ 'Reference number': 'P1', Name: 'Invented', 'Net weight': '4,2' }, { 'Reference number': 'P1', Name: null }], Notes: [{ Anything: 'Ask in Calicut' }] })
    const { ok, said } = await run([wrong], { DATABASE_URL: '' })
    expect([ok, said]).toEqual([false, `\nWorth knowing\n  The sheet “Notes” is not read.\nNothing was loaded. Put this right first, then run the same command again:\n  Pieces, row 2, Net weight: “4,2” is not clear. Write 4.2.\n  Pieces, row 3, Name: this cell is empty. Write the name that visitors will read, or empty the whole row if there is no piece in it.\n  Pieces, row 3, Reference number: “P1” stands in row 2 as well. Each piece has a number of its own.\n`])
    expect((await run([wrong, 'wirte'])).said).toMatch(/^Say where the workbook lies/)
  }, 60_000)

  it('says what it would do, does it, and has nothing to do afterwards', async () => {
    const folder = await own('P2', 'P2'), dry = await run([folder]), done = await run([folder, 'write']), again = await run([folder, 'write'])
    await fill(folder, { Pieces: [{ 'Reference number': 'P2', Name: 'Invented', Collection: 'Lotus' }], Photographs: [{ 'File name': 'P2-1.jpg', 'Reference number': 'P2', 'What it shows': 'Eight squares' }] })
    const words = await run([folder, 'write'])
    expect([dry.ok, dry.said]).toEqual([true, expect.stringMatching(/^Database: \S+ on 127\.0\.0\.1\.[\s\S]*Would be made\n {2}P2, Invented\n[\s\S]*To do\n {2}There is no collection “Lotus”[\s\S]*Still missing\n {2}P2, Invented\n {6}To publish it: “P2-1\.jpg” cannot be shown yet: [\s\S]*1 piece to make, 0 to renew, 0 unchanged, 0 left as they are\. 1 photograph to upload\.\nNothing was written\. To write it: pnpm load:pieces "[^"]+" write\n$/)])
    expect([done.ok, done.said]).toEqual([true, expect.stringMatching(/Made\n {2}P2, Invented\n[\s\S]*1 piece made, 0 renewed, 0 unchanged, 0 left as they are\. 1 photograph uploaded\.\nWhat was written is not on the site\. The drafts wait under The Boutique, Pieces\. .+\n$/)])
    // Pieces that are on the site by now are left alone too, so nothing is said here of where they are.
    expect(again.said).toMatch(/0 pieces made, 0 renewed, 1 unchanged, 0 left as they are\. 0 photographs uploaded\.\nThere is nothing to write\.\n$/)
    expect(words.said).toMatch(/0 pieces made, 0 renewed, 1 unchanged, 0 left as they are\. 0 photographs uploaded\. New words for 1 photograph\.\nWhat was written is not on the site\. /)
    expect([(await piece('P2'))._status, await photographs(await piece('P2'))]).toEqual(['draft', ['P2-1.webp']])
  }, 180_000)

  describe('with a file store', () => {
    let store: Awaited<ReturnType<typeof storageStandIn>>
    beforeEach(async () => { store = await storageStandIn() })
    afterEach(async () => { vi.unstubAllEnvs(); await store.close() })
    const mark = () => store.files.set(STORE_MARK, { data: Buffer.from(''), type: 'text/plain', at: new Date().toISOString() })
    const haveKey = () => { for (const [name, value] of Object.entries(store.env)) vi.stubEnv(name, value) }
    /** What lies in the store, with a word in place of the folder that nobody can guess. */
    const lies = () => [...store.files.keys()].map((k) => k.replace(/^[0-9a-f]{8}-[0-9a-f-]{27}\//, 'key/').replace(/-\d+x\d+\./, '-small.')).sort()
    const forgotten = async () => (await newest('leftovers')).map((l) => l.path)

    it('asks whose it is before anything is written, and stops when it is that of the live site', async () => {
      mark()
      const folder = await own('P3', 'P3'), was = await written(), says = expect.stringContaining('This is the file store of the live site, and this is not the live site.')
      expect(await run([folder, 'write'], store.env)).toEqual({ ok: false, said: says })
      haveKey()
      expect((await load(folder, { write: false })).mistakes).toEqual([says])
      expect([await written(), store.files.size]).toEqual([was, 1])
      // A store of its own takes them, each in a folder that nobody can guess.
      store.files.delete(STORE_MARK)
      expect((await run([folder, 'write'], store.env)).said).toContain('1 photograph uploaded.')
      expect([lies(), await forgotten(), existsSync(path.join(process.env.FILES_DIR!, 'media', 'P3-1.webp'))]).toEqual([['key/P3-1-small.webp', 'key/P3-1.webp'], [], false])
    }, 120_000)

    it('sends photographs for the live database only into the store of the live site', async () => {
      const folder = await own('P4', 'P4'), was = await written(), says = async (words: string) => { for (const write of [false, true]) expect((await load(folder, { write })).mistakes).toEqual([expect.stringContaining(words)]) }
      thisIsForTheLiveSite()
      await markAsLive(payload.db.pool)
      try {
        await says('This is the live database, and this machine has no key to the file store of the live site.')
        haveKey()
        await says('This is the live database, and the file store is not that of the live site.')
        vi.stubEnv('VERCEL_BLOB_API_URL', 'http://127.0.0.1:9')
        await says('The file store does not say whether it belongs to the live site: ')
        expect([await written(), store.files.size]).toEqual([was, 0])
        mark()
        expect((await run([folder, 'write'], store.env)).said).toContain('1 photograph uploaded.')
        // Without a photograph to send, nobody asks for the key.
        vi.unstubAllEnvs()
        expect(did(await load(folder))).toEqual([[], [], [], ['P4, Invented'], []])
      } finally { await payload.db.pool.query('COMMENT ON TABLE payload_migrations IS NULL') }
    }, 120_000)

    it('leaves nothing in the store that no photograph needs, when the store refuses one of its files', async () => {
      const folder = await own('P5', 'P5')
      // It takes the photograph itself, and is away when the small version comes.
      store.busy.put = /-\d+x\d+\.webp$/
      const { ok, said } = await run([folder, 'write'], store.env)
      expect([ok, said, lies()]).toEqual([false, expect.stringMatching(/It stopped at “P5-1\.jpg”: Nothing was saved, because the file store did not take the file\. Please try again in a few minutes\.\nWhat was written before this stays\. Run the same command again when it is settled: it goes on from there\.\n$/), []])
      store.busy.put = undefined
      expect((await run([folder, 'write'], store.env)).said).toContain('1 piece made')
    }, 120_000)

    it('sends each photograph once, although two people load the same folder at the same moment', async () => {
      const folder = await folderWith({ Pieces: [{ 'Reference number': 'P7', Name: 'Invented' }] }, Object.fromEntries([1, 2, 3].map((n) => [`P7-${n}.jpg`, photo(`P7 ${n}`)]))), was = (await newest('media')).length, before = await forgotten()
      const both = await Promise.all([run([folder, 'write'], store.env), run([folder, 'write'], store.env)])
      expect(both.map((r) => r.ok), both.map((r) => r.said).join('\n')).toEqual([true, true])
      expect([(await newest('media')).length - was, store.files.size, await photographs(await piece('P7'))]).toEqual([3, 6, ['P7-1.webp', 'P7-2.webp', 'P7-3.webp']])
      // A folder that was noted and then not needed is empty. The night takes it off the list.
      expect((await forgotten()).filter((f) => !before.includes(f) && [...store.files.keys()].some((k) => k.startsWith(f)))).toEqual([])
    }, 120_000)

    it('writes down first what it is about to send, so that nothing is forgotten in the store when it is ended at that very moment', async () => {
      const folder = await own('P6', 'P6'), before = await forgotten(), set = store.files.set.bind(store.files)
      const command = spawn('pnpm', ['-s', 'load:pieces', folder, 'write'], { env: { ...process.env, ...NONE, VERCEL_ENV: '', NODE_ENV: 'production', ...store.env }, detached: true, stdio: 'ignore' })
      store.files.set = (name, file) => { set(name, file); if (command.exitCode === null && !command.killed) process.kill(-command.pid!, 'SIGKILL'); return store.files }
      await new Promise((ended) => command.on('exit', ended))
      store.files.set = set
      const lost = [...store.files.keys()], noted = (await forgotten()).filter((f) => !before.includes(f))
      expect([lost.length > 0, lost.filter((f) => !noted.some((folder) => f.startsWith(folder))), await piece('P6')]).toEqual([true, [], undefined])
      // The next run makes it whole, and the site takes the others out in the night.
      expect((await run([folder, 'write'], store.env)).said).toContain('1 piece made')
      expect((await forgotten()).filter((f) => !before.includes(f)).sort()).toEqual(noted.sort())
    }, 120_000)
  })
})
