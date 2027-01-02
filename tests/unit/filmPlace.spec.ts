import { openAsBlob, readFileSync } from 'fs'
import { open, rm, stat } from 'fs/promises'
import os from 'os'
import path from 'path'
import sharp from 'sharp'
import { afterEach, describe, expect, it } from 'vitest'
import { lookInto, withoutPlace } from '@/lib/filmPlace'
import { uploadRules } from '@/lib/storage'

/**
 * Films of two seconds, made with ffmpeg and told to say where they were taken: in the middle of the sea, on 2 January 2026,
 * with a phone of nobody. An iPhone, an Android phone, a film programme and a drone each write it in a way of their own.
 */
const film = (name: string) => readFileSync(new URL(`../films/${name}`, import.meta.url))
const FILMS = ['table-first.mp4', 'table-last.mp4', 'table-first.mov', 'table-last.mov', 'drone.mp4', 'in-pieces.mp4', 'plays.mp4']
const SAYS = /\+10\.0000|GPS|\xa9xyz|loci|ISO6709|Nobody|2026-01-02|Lavf/i

const look = (data: Buffer) => lookInto(async (at, length) => data.subarray(at, at + length), data.length)
const tells = async (data: Buffer) => (await look(data))!.tells()
const asFile = (data: Buffer, name = 'x.mp4', type = 'video/mp4') => new File([new Uint8Array(data)], name, { type })
const clean = async (data: Buffer) => Buffer.from(await (await withoutPlace(asFile(data)))!.arrayBuffer())

type Box = { path: string; type: string; at: number; head: number; to: number }
/** Every box of a film with its way through the others, read in another manner than the site does it. */
function boxes(d: Buffer, at = 0, to = d.length, way = ''): Box[] {
  const out: Box[] = []
  while (to - at >= 8) {
    const type = d.toString('latin1', at + 4, at + 8), long = d.readUInt32BE(at) === 1, head = long ? 16 : 8, end = long ? at + Number(d.readBigUInt64BE(at + 8)) : at + d.readUInt32BE(at) || to
    if (end > to || end < at + head) throw new Error(`${way}/${type} at ${at} does not end where it should`)
    out.push({ path: `${way}/${type}`, type, at, head, to: end })
    if (['moov', 'trak', 'mdia', 'minf', 'stbl', 'tref', 'moof', 'traf', 'mvex'].includes(type)) out.push(...boxes(d, at + head, end, `${way}/${type}`))
    at = end
  }
  return out
}
const box = (type: string, ...parts: (Buffer | string)[]) => { const body = Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : p))), head = Buffer.alloc(8); head.writeUInt32BE(body.length + 8); head.write(type, 4, 'latin1'); return Buffer.concat([head, body]) }
/** Puts a box in at the end of another one. The table stands last in the films used here, so nothing that it points to moves. */
function putInto(d: Buffer, way: string, more: Buffer) {
  const [into] = boxes(d).filter((b) => b.path === way), out = Buffer.concat([d.subarray(0, into.to), more, d.subarray(into.to)])
  for (const b of boxes(d)) if (way === b.path && b.at === into.at || way.startsWith(`${b.path}/`) && b.at < into.at && b.to >= into.to) out.writeUInt32BE(b.to - b.at + more.length, b.at)
  return out
}
/** Who hands on each track, who has packed it, and the name of what has packed its pictures. */
const namesOf = (all: Box[], d: Buffer) => all.flatMap((b) => (b.type === 'hdlr' ? [[b.at + 20, b.to]] : b.type === 'stsd' ? [[b.at + 36, b.at + 40], ...(/^(avc1|hvc1|vp09|av01)$/.test(d.toString('latin1', b.at + 20, b.at + 24)) ? [[b.at + 66, b.at + 98]] : [])] : []))
/** Where two films of the same length differ, as places from … to. */
function changes(a: Buffer, b: Buffer) { const out: [number, number][] = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { const last = out.at(-1); if (last && last[1] === i) last[1]++; else out.push([i, i + 1]) } return out }

describe('a film from a phone', () => {
  it.each(FILMS)('tells where it was taken before it is cleaned, and nothing afterwards: %s', async (name) => {
    const before = film(name), after = await clean(before)
    expect([await tells(before), SAYS.test(before.toString('latin1'))]).toEqual([true, true])
    expect([await tells(after), after.toString('latin1').match(SAYS)?.[0]]).toEqual([false, undefined])
    // Cleaned once more it stays as it is.
    expect((await look(after))!.patches).toEqual([])
  })
  it.each(FILMS)('stays the same film: every box has its place and its length, and picture and sound are untouched: %s', async (name) => {
    const before = film(name), after = await clean(before), was = boxes(before), is = boxes(after), at = new Map(is.map((b) => [b.at, b]))
    expect(after.length).toBe(before.length)
    expect(is.filter((b) => !/free/.test(b.path)).length).toBeGreaterThan(20)
    for (const b of is) expect(was.find((w) => w.at === b.at), b.path).toMatchObject({ head: b.head, to: b.to })
    // What was changed lies in boxes that a player passes over, in the times and the names of the table, or in what the camera noted beside picture and sound.
    const names = namesOf(is, after), times = is.filter((b) => ['mvhd', 'tkhd', 'mdhd'].includes(b.type)).map((b) => [b.at + b.head + 4, b.at + b.head + 12]), free = is.filter((b) => b.type === 'free').map((b) => [b.at, b.to])
    const noted = was.filter((b) => b.type === 'trak' && at.get(b.at)?.type === 'free').flatMap((t) => { const [stco] = was.filter((b) => b.type === 'stco' && b.at > t.at && b.to <= t.to), n = before.readUInt32BE(stco.at + 12); return Array.from({ length: n }, (_, i) => before.readUInt32BE(stco.at + 16 + 4 * i)) }).map((from) => [from, from + 200])
    for (const [from, to] of changes(before, after)) expect([...times, ...names, ...free, ...noted].some(([a, b]) => from >= a && to <= b), `${from} to ${to}`).toBe(true)
    for (const [from, to] of [...times, ...names]) expect(after.subarray(from, to).equals(Buffer.alloc(to - from))).toBe(true)
  })
  it('loses what the camera noted beside picture and sound, and the way that led there', async () => {
    const drone = await clean(film('drone.mp4')), timed = await clean(film('table-last.mov'))
    for (const after of [drone, timed]) expect(boxes(after).filter((b) => b.path === '/moov/trak')).toHaveLength(2)
    expect(boxes(film('table-last.mov')).map((b) => b.path)).toContain('/moov/trak/tref/tmcd')
    expect(boxes(timed).map((b) => b.path).filter((p) => p.includes('tmcd') || p.includes('tref'))).toEqual([])
  })
  it('no longer says which camera made it: that stands in names and letters which no player needs', async () => {
    const before = Buffer.from(film('table-last.mov')), all = boxes(before), own = namesOf(all, before)
    for (const [from, to] of own) before.fill(0, from, to).write('Nobody AVC encoder'.slice(0, to - from), from, 'latin1')
    const after = await clean(before)
    expect([before.toString('latin1').match(/Nobo/g)!.length >= own.length, after.toString('latin1').match(/Nobo/)?.[0]]).toEqual([true, undefined])
  })
  it('loses the picture that somebody has given it as its cover, for a camera writes its place into that too', async () => {
    // As a film programme keeps it: a track of its own that holds one picture. Here the notes of the drone become such a picture.
    const place = Buffer.from('ffd8ffe100404578696600004d4d002a000000080001882500040000000100000026', 'hex'), other = Buffer.from('ffd8ffe100404578696600004949002a00080000000100258804000100000026000000', 'hex')
    for (const [kind, exif] of [['jpeg', place], ['png ', other], ['mp4v', place]] as const) {
      const before = Buffer.from(await clean(film('drone.mp4'))), told = film('drone.mp4'), third = boxes(told).filter((b) => b.path === '/moov/trak')[2]
      told.copy(before, third.at, third.at, third.to)
      const inside = boxes(before).filter((b) => b.at >= third.at && b.to <= third.to), of = (type: string) => inside.find((b) => b.type === type)!
      before.write('vide', of('hdlr').at + 16, 'latin1')
      before.write(kind, of('stsd').at + 20, 'latin1')
      const note = before.readUInt32BE(of('stco').at + 16)
      exif.copy(before, note)
      expect([await tells(before), before.includes(exif)], kind).toEqual([true, true])
      const after = await clean(before)
      expect([await tells(after), after.includes(exif), after.length, boxes(after).filter((b) => b.path === '/moov/trak').length], kind).toEqual([false, false, before.length, 2])
      // A film that is made of such pictures only is not emptied.
      for (const b of boxes(before).filter((x) => x.type === 'stsd' && x.at < third.at)) if (before.toString('latin1', b.at + 20, b.at + 24) === 'avc1') before.write(kind, b.at + 20, 'latin1')
      expect(boxes(await clean(before)).filter((b) => b.path === '/moov/trak').length, `${kind} alone`).toBe(3)
    }
  })
  it('keeps its name and its kind, and is sent as it came when it tells nothing', async () => {
    const told = await withoutPlace(asFile(film('table-last.mov'), 'IMG 2031.MOV', 'video/quicktime')), quiet = asFile(await clean(film('table-last.mov')))
    expect([told!.name, told!.type, told!.size]).toEqual(['IMG 2031.MOV', 'video/quicktime', film('table-last.mov').length])
    expect(await withoutPlace(quiet)).toBe(quiet)
  })
})

describe('a film that is put together in another way', () => {
  const last = film('table-last.mp4')
  it.each([
    ['notes of a lens beside one track', putInto(last, '/moov/trak', box('meta', 'com.apple.quicktime.location.ISO6709 +10.0000+070.0000/'))],
    ['notes within a track', putInto(last, '/moov/trak/mdia', box('udta', box('\xa9xyz', '\0\x12\x15\xc7+10.0000+070.0000/')))],
    ['a box of a film programme in the table', putInto(last, '/moov', box('uuid', 'exif:GPSLatitude="10,0N"'))],
    ['a box behind everything', Buffer.concat([last, box('uuid', Buffer.alloc(16, 7), 'exif:GPSLatitude="10,0N"')])],
    ['what a camera has hung on at the end', Buffer.concat([last, Buffer.from('\x7f\xff\xff\xffrest GPS +10.0000+070.0000/', 'latin1')])],
    ['a few bytes too many at the end of a track', putInto(last, '/moov/trak', Buffer.from('GPS\0'))],
    ['something in a box that says it is empty', Buffer.concat([last, box('free', 'GPS +10.0000+070.0000/')])],
    ['the hour of a live picture', Buffer.concat([last, box('prft', 'GPS')])],
    ['words in a box that only keeps a place free', Buffer.concat([last, box('wide', 'GPS +10.0000+070.0000/')])],
    ['a second table', Buffer.concat([last, box('moov', box('udta', box('\xa9xyz', '\0\x12\x15\xc7+10.0000+070.0000/')))])],
    ...['/moov/mvhd', '/moov/trak/tkhd', '/moov/trak/mdia', '/moov/trak/mdia/hdlr', '/moov/trak/mdia/minf', '/moov/trak/mdia/minf/stbl', '/moov/trak/mdia/minf/stbl/stsd'].map((way) => [`a second ${way.split('/').at(-1)}`, putInto(last, way.slice(0, way.lastIndexOf('/')), box(way.split('/').at(-1)!, Buffer.alloc(120, 'GPS +10.0000+070.0000/')))] as [string, Buffer]),
    ...['/moov/trak/mdia/minf', '/moov/trak/mdia/minf/stbl'].flatMap((way) => [['notes', box('udta', box('\xa9xyz', '\0\x12\x15\xc7+10.0000+070.0000/'))], ['a box of a film programme', box('uuid', 'exif:GPSLatitude="10,0N"')]].map(([what, more]) => [`${what} in ${way.split('/').at(-1)}`, putInto(last, way, more as Buffer)] as [string, Buffer])),
  ])('is found and cleaned: %s', async (_, before) => {
    const after = await clean(before)
    expect([await tells(before), await tells(after), after.length, after.toString('latin1').match(SAYS)?.[0], (await look(after))!.patches]).toEqual([true, false, before.length, undefined, []])
    // The admin refuses a film whose boxes do not end where the film ends.
    expect(boxes(after).filter((b) => !b.path.slice(1).includes('/')).at(-1)!.to).toBe(before.length)
  })
  it('in pieces, with notes in one of them', async () => {
    const pieces = await clean(film('in-pieces.mp4')), all = boxes(pieces), moof = all.filter((b) => b.path === '/moof').at(-1)!, traf = all.filter((b) => b.path === '/moof/traf').at(-1)!, more = box('udta', box('\xa9xyz', '\0\x12\x15\xc7+10.0000+070.0000/'))
    expect([await tells(pieces), all.filter((b) => b.path === '/moof').length > 1, traf.to === moof.to]).toEqual([false, true, true])
    for (const into of [[moof], [traf, moof]]) {
      const before = Buffer.concat([pieces.subarray(0, moof.to), more, pieces.subarray(moof.to)])
      for (const b of into) before.writeUInt32BE(b.to - b.at + more.length, b.at)
      const after = await clean(before)
      expect([await tells(before), await tells(after), after.length, after.toString('latin1').match(SAYS)?.[0], changes(before, after).every(([a, b]) => a >= moof.to && b <= moof.to + more.length)]).toEqual([true, false, before.length, undefined, true])
    }
  })
  it('with long numbers for its lengths and times', async () => {
    const long = (type: string, body: Buffer) => { const head = Buffer.alloc(16); head.writeUInt32BE(1); head.write(type, 4, 'latin1'); head.writeBigUInt64BE(BigInt(body.length + 16), 8); return Buffer.concat([head, body]) }
    const [head] = boxes(last).filter((b) => b.path === '/moov/mvhd'), old = last.subarray(head.at + 8, head.to)
    // The first form of this box has times of four bytes, the second one of eight.
    const wide = Buffer.concat([Buffer.from([1, 0, 0, 0]), Buffer.alloc(4), old.subarray(4, 8), Buffer.alloc(4), old.subarray(8, 12), old.subarray(12, 16), Buffer.alloc(4), old.subarray(16)])
    const moov = boxes(last).find((b) => b.path === '/moov')!, rest = last.subarray(head.to, moov.to)
    const before = Buffer.concat([last.subarray(0, moov.at), long('moov', Buffer.concat([box('mvhd', wide), rest])), long('uuid', Buffer.from('exif:GPSLatitude'))]), after = await clean(before)
    expect([await tells(before), await tells(after), after.length, after.toString('latin1').match(SAYS)?.[0]]).toEqual([true, false, before.length, undefined])
    const mvhd = boxes(after).find((b) => b.path === '/moov/mvhd')!
    expect([after.subarray(mvhd.at + 12, mvhd.at + 28).equals(Buffer.alloc(16)), before.subarray(mvhd.at + 12, mvhd.at + 28).equals(Buffer.alloc(16))]).toEqual([true, false])
    expect(after.subarray(mvhd.at + 28, mvhd.to).equals(before.subarray(mvhd.at + 28, mvhd.to))).toBe(true)
  })
  it('in which two tracks share the same notes keeps its length', async () => {
    const drone = film('drone.mp4'), third = boxes(drone).filter((b) => b.path === '/moov/trak')[2], before = putInto(drone, '/moov', drone.subarray(third.at, third.to)), after = await clean(before)
    expect([before.length, after.length, await tells(before), await tells(after), boxes(after).filter((b) => b.path === '/moov/trak').length]).toEqual([drone.length + third.to - third.at, before.length, true, false, 2])
  })
  it('whose table leads the notes of a camera into the table itself keeps its table', async () => {
    const before = Buffer.from(film('drone.mp4')), all = boxes(before), mvhd = all.find((b) => b.path === '/moov/mvhd')!
    before.writeUInt32BE(mvhd.at, all.filter((b) => b.type === 'stco').at(-1)!.at + 16)
    const after = await clean(before)
    expect([boxes(after).filter((b) => b.path === '/moov/trak').length, after.subarray(mvhd.at, mvhd.at + 12).equals(before.subarray(mvhd.at, mvhd.at + 12))]).toEqual([2, true])
  })
  it('whose pictures lie in many pieces keeps a track of the camera, and the site then refuses it', async () => {
    // Where the notes of such a track lie is written all over the film. So it is not cleaned by halves.
    const before = Buffer.from(film('in-pieces.mp4')), sound = boxes(before).filter((b) => b.type === 'hdlr')[1]
    before.write('camm', sound.at + 16, 'latin1')
    before.write('camm', boxes(before).filter((b) => b.type === 'stsd')[1].at + 20, 'latin1')
    const after = await clean(before)
    expect([await tells(after), boxes(after).filter((b) => b.path === '/moov/trak').length]).toEqual([true, 2])
  })
  it('with notes that hold no words is known by their kind', async () => {
    const before = Buffer.from((await clean(film('drone.mp4'))))
    const told = film('drone.mp4'), third = boxes(told).filter((b) => b.path === '/moov/trak')[2]
    told.copy(before, third.at, third.at, third.to)
    expect(await tells(before), 'captions that say nothing of a place').toBe(false)
    for (const kind of ['camm', 'gpmd', 'rtmd']) { before.write(kind, boxes(before).filter((b) => b.type === 'stsd')[2].at + 20, 'latin1'); expect(await tells(before), kind).toBe(true) }
  })
})

describe('what cannot be cleaned', () => {
  const last = film('table-last.mp4')
  it('is a film without its table, one that is packed, and one that breaks off: it is not sent at all', async () => {
    const moov = boxes(last).find((b) => b.path === '/moov')!, packed = Buffer.concat([last.subarray(0, moov.at), box('moov', box('cmov', 'x'))])
    for (const broken of [last.subarray(0, moov.at), last.subarray(0, last.length - 700), packed, box('ftyp', 'isom'), film('table-first.mp4').subarray(0, -300), Buffer.concat([last, Buffer.from('GPS')])]) {
      expect((await look(broken))!.readable).toBe(false)
      expect(await withoutPlace(asFile(broken))).toBeNull()
    }
  })
  it('is a film in which neither picture nor sound is found, for nothing would be left of it', async () => {
    const other = readFileSync('tests/film.mp4'), short = film('table-last.mov'), hdlr = (d: Buffer) => boxes(d).find((b) => b.type === 'hdlr')!.at
    other.write('what', hdlr(other) + 16, 'latin1')
    // What says the kind of the track is cut off before it. What stands behind it belongs to another box.
    short.writeUInt32BE(8, hdlr(short))
    for (const broken of [other, short]) expect([(await look(broken))!.readable, await withoutPlace(asFile(broken))]).toEqual([false, null])
  })
  it('is a WebM: the site only looks, and finds what it says', async () => {
    const before = film('place.webm'), quiet = readFileSync('scripts/verify/film.webm'), file = asFile(before)
    expect([await tells(before), await tells(quiet)]).toEqual([true, false])
    expect(await withoutPlace(file)).toBe(file)
    // A browser that records a film does not know how long it will be, and says so. What stands behind it is found all the same.
    const live = Buffer.from(before), segment = live.indexOf(Buffer.from('18538067', 'hex')), cluster = live.indexOf(Buffer.from('1f43b675', 'hex'))
    // A picture that hangs on it tells its place in another language than words.
    const said = Buffer.from('4d4d002a0000000800018825000400000001', 'hex'), hung = (exif: Buffer) => Buffer.concat([quiet, Buffer.from('1941a469', 'hex'), Buffer.from([0x80 | exif.length]), exif])
    expect([await tells(hung(said)), await tells(hung(Buffer.from('4949002a00080000000100258804000100000026', 'hex'))), await tells(hung(Buffer.alloc(18)))]).toEqual([true, true, false])
    for (const at of [segment, cluster]) { const length = Math.clz32(live[at + 4]) - 23; live.fill(0xff, at + 4, at + 4 + length); live[at + 4] = 0xff >> (length - 1) }
    expect(await tells(live)).toBe(true)
  })
  it('is no film at all: a picture, a paper, nothing. It is sent as it is, unless it calls itself a film', async () => {
    const still = sharp({ create: { width: 40, height: 40, channels: 3, background: '#8a6a2c' } })
    for (const [type, other] of [['image/avif', await still.clone().avif().toBuffer()], ['image/jpeg', await still.clone().jpeg().toBuffer()], ['image/webp', await still.clone().webp().toBuffer()], ['image/tiff', await still.clone().tiff().toBuffer()], ['application/pdf', Buffer.from('%PDF-1.4\n')], ['', Buffer.from(' ')], ['image/png', Buffer.alloc(0)], ['image/png', Buffer.alloc(64)]] as const) {
      const file = asFile(other, 'x', type)
      expect([await look(other), await withoutPlace(file) === file, await withoutPlace(asFile(other))], type).toEqual([null, true, null])
    }
    // Nor does a film that begins with something nobody knows travel with its place.
    expect(await withoutPlace(asFile(Buffer.concat([box('uuid', Buffer.alloc(16, 7), 'exif:GPSLatitude="10,0N"'), last])))).toBeNull()
  })
})

describe('a film of 200 MB', () => {
  const SIZE = 200 * 1024 * 1024, room = () => process.memoryUsage().arrayBuffers, places: string[] = []
  /** The pictures stand at the front and the table at the end. The hole between them takes no room on the disk, and nothing in the table points there. */
  const large = async (small: Buffer) => {
    const all = boxes(small), mdat = all.find((b) => b.path === '/mdat')!, moov = all.find((b) => b.path === '/moov')!, more = SIZE - small.length, at = path.join(os.tmpdir(), `kirthi-large-${process.pid}-${places.length}.mov`), head = Buffer.from(small.subarray(0, mdat.to)), file = await open(at, 'w')
    places.push(at)
    head.writeUInt32BE(mdat.to - mdat.at + more, mdat.at)
    await file.write(head, 0, head.length, 0); await file.write(small, moov.at, small.length - moov.at, moov.at + more); await file.close()
    expect((await stat(at)).size).toBe(SIZE)
    return at
  }
  afterEach(async () => { for (const at of places.splice(0)) await rm(at, { force: true }) })

  it('is never read whole by the browser: only its table is, and the film that is sent is put together from pieces of the old one', async () => {
    const picked = new File([await openAsBlob(await large(film('table-last.mov')))], 'large.mov', { type: 'video/quicktime' }), slice = picked.slice.bind(picked), before = room()
    let read = 0, most = 0
    picked.slice = (from = 0, to = picked.size, type) => { const part = slice(from, to, type), all = part.arrayBuffer.bind(part); part.arrayBuffer = async () => { read += part.size; return all() }; return part }
    const sent = (await withoutPlace(picked))!
    expect(sent.size).toBe(SIZE)
    expect(read).toBeLessThan(1024 * 1024)
    // Sent on, it comes in pieces as well.
    let n = 0, said = false
    const reader = sent.stream().getReader()
    for (let r = await reader.read(); !r.done; r = await reader.read()) { n += r.value.length; most = Math.max(most, room() - before); said ||= SAYS.test(Buffer.from(r.value.buffer, r.value.byteOffset, r.value.length).toString('latin1')) }
    expect([n, said]).toEqual([SIZE, false])
    expect(most).toBeLessThan(100 * 1024 * 1024)
    const again = await lookInto(async (from, length) => new Uint8Array(await sent.slice(from, from + length).arrayBuffer()), sent.size)
    expect([again!.patches, await again!.tells()]).toEqual([[], false])
  }, 60_000)
  it('nor when the camera has noted something for every picture: where the notes lie stands in the table', async () => {
    // Three minutes with thirty pictures a second, and a note behind each. Only its table is made here, in front; the rest is asked for and never comes.
    const PICTURES = 6000, STEP = 32_000, NOTE = 60, u32 = (...n: number[]) => { const b = Buffer.alloc(4 * n.length); n.forEach((x, i) => b.writeUInt32BE(x, 4 * i)); return b }
    const track = (id: number, handler: string, kind: string, size: number, from: number) => box('trak', box('tkhd', u32(0, 0, 0, id), Buffer.alloc(68)), box('mdia', box('hdlr', u32(0, 0), handler, Buffer.alloc(13)), box('minf', box('stbl', box('stsd', u32(0, 1), box(kind, Buffer.alloc(8))), box('stsz', u32(0, size, PICTURES)), box('stsc', u32(0, 1, 1, 1, 1)), box('stco', u32(0, PICTURES), u32(...Array.from({ length: PICTURES }, (_, i) => from + i * STEP)))))))
    const table = (from: number) => Buffer.concat([box('ftyp', 'mp42'), box('moov', box('mvhd', Buffer.alloc(100)), track(1, 'vide', 'avc1', STEP - NOTE, from), track(2, 'meta', 'mebx', NOTE, from + STEP - NOTE))]), from = table(0).length + 8, head = Buffer.concat([table(from), u32(8 + PICTURES * STEP), Buffer.from('mdat')]), size = head.length + PICTURES * STEP
    let read = 0
    const seen = (await lookInto(async (at, length) => { read += length; return at + length <= head.length ? head.subarray(at, at + length) : Buffer.concat([head.subarray(at), Buffer.alloc(length, 7)]).subarray(0, length) }, size))!
    expect([seen.readable, seen.patches.length, seen.patches.at(-1)]).toEqual([true, 1 + PICTURES, { at: size - NOTE, to: size, says: new Uint8Array() }])
    expect(read).toBeLessThan(1024 * 1024)
  })
  it('nor by the site, when its form arrives: it looks into the table on its disk, and refuses the film or takes it as it is', async () => {
    const arrives = async (small: Buffer) => { const req = { context: {}, payload: { db: { find: async () => ({ docs: [] }) } }, user: { role: 'editor' }, file: { data: Buffer.alloc(0), mimetype: 'video/quicktime', name: 'large.mov', size: SIZE, tempFilePath: await large(small) } }; return uploadRules('media')({ args: {}, collection: { slug: 'media' }, operation: 'create', req } as never) }
    const before = room(), told = film('table-last.mov')
    await expect(arrives(told)).rejects.toThrow(/^This film still says where it was taken/)
    await expect(arrives(await clean(told))).resolves.toEqual({ data: {} })
    expect(room() - before).toBeLessThan(5 * 1024 * 1024)
  }, 60_000)
})

describe('whether a film has sound', () => {
  const sound = async (data: Buffer) => (await look(data))!.sound
  it.each(['table-first.mp4', 'table-last.mov', 'in-pieces.mp4'])('is read from its table: %s has', async (name) => {
    expect(await sound(film(name))).toBe(true)
    // The same film whose only track for sound says that it holds notes.
    const quiet = Buffer.from(film(name)), hands = boxes(quiet).filter((b) => b.type === 'hdlr' && quiet.toString('latin1', b.at + 16, b.at + 20) === 'soun')
    for (const b of hands) quiet.write('meta', b.at + 16, 'latin1')
    expect([hands.length, await sound(quiet)]).toEqual([1, false])
  })
  it('is read from the list of tracks in a WebM, and one without such a list counts as having sound', async () => {
    const silent = readFileSync(new URL('../../scripts/verify/film.webm', import.meta.url))
    expect(await sound(silent)).toBe(false)
    const at = silent.lastIndexOf(Buffer.from([0x16, 0x54, 0xae, 0x6b])), kind = silent.indexOf(Buffer.from([0x83, 0x81, 0x01]), at), loud = Buffer.from(silent), blind = Buffer.from(silent)
    loud[kind + 2] = 2; blind[at + 3] = 0x6c
    expect([at > 0, kind > at, await sound(loud), await sound(blind)]).toEqual([true, true, true, true])
  })
  it('is not known of a film that cannot be read', async () => expect(await sound(film('table-last.mp4').subarray(0, 2700))).toBe(true))
})
