/**
 * A phone writes into every film where and when it was taken, and its own name. In an MP4 or MOV file all of it stands in
 * boxes of a table, at the start or the end of the file, or in notes that lie beside picture and sound. A film needs few of
 * these boxes to be played. All others are written over: each becomes an empty box of the same length that is called "free",
 * and players pass over such a box. So nothing in the film moves, and nothing has to be worked out anew.
 * The browser does this before it sends a film. The site looks once more when the form arrives (storage.ts). A film may have
 * 200 MB, so neither of them reads it whole: they read its table, in small pieces.
 */
export type Read = (at: number, length: number) => Promise<Uint8Array>
/** What stands in the film from one place up to another: this, and behind it nothing but zeros. */
export type Patch = { at: number; to: number; says: Uint8Array<ArrayBuffer> }
/** `patches` is what has to be written over the film. `tells` says whether it tells a place as it is now. `sound` is false only when it is certain that the film has none. */
export type Film = { readable: boolean; sound: boolean; patches: Patch[]; tells: () => Promise<boolean> }
type Box = { type: string; at: number; from: number; to: number; cut?: boolean }
type Part = [at: number, to: number]

const PIECE = 64 * 1024, MB = 1024 * 1024, NOTHING = new Uint8Array()
const latin = new TextDecoder('latin1'), words = (b: Uint8Array) => latin.decode(b), numbers = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)
const set = (names: string) => new Set(names.split(' '))

/** What a film needs to be played as it was made, by the box in which it stands. */
const NEEDED = {
  film: set('ftyp styp moov moof mdat sidx ssix mfra'),
  moov: set('mvhd trak mvex iods clip ctab'),
  mvex: set('mehd trex leva trep'),
  trak: set('tkhd edts tref trgr mdia tapt clip matt load imap'),
  mdia: set('mdhd hdlr minf elng'),
  minf: set('vmhd smhd hmhd sthd nmhd gmhd hdlr dinf stbl'),
  stbl: set('stsd stts ctts cslg stss stps stsh stsc stsz stz2 stco co64 sdtp stdp padb sbgp sgpd subs saiz saio'),
  moof: set('mfhd traf'),
  traf: set('tfhd tfdt trun sdtp sbgp sgpd subs saiz saio senc'),
}
/** Of every other box a player takes the first, and the next one could say anything. */
const MANY = set('styp moof mdat sidx ssix trak trex trep traf trun sbgp sgpd subs saiz saio')
/** Picture, sound, and what belongs to a picture. Every other track holds notes: the time of day, words, the way a drone flew. */
const SHOWN = set('vide soun auxv')
/** How a film of today packs its pictures. A track packed in another way beside such a one is its cover: a photograph, with a place of its own. */
const FILMED = set('avc1 avc3 hvc1 hev1 dvh1 dvhe av01 vp09')
const FIRST = set('ftyp moov mdat free skip wide'), PICTURE = /^(avi[fs]|he[iv]|mif1|msf1|miaf|crx )/
/** Tracks that hold a place without a word that says so. */
const TELLING = /camm|gpmd|rtmd|djmd/
/** The last two are how a photograph says it, whose numbers can stand in either order. */
const PLACE = /\0[^]{3}(?:\xa9xyz|loci)|(?:^|[^a-z0-9+/])gps[\w (:=]|location|iso ?6709|(?:lat|long)itude|[+-]\d{2,6}\.\d+[+-]\d{3,7}|[\x88\u02c6]%\0\x04\0\0\0\x01|%[\x88\u02c6]\x04\0\x01\0\0\0/i

/** Small questions are answered from one piece of the film, so that a film on another computer is not asked for sixteen bytes at a time. */
function inPieces(read: Read, size: number): Read {
  let from = 0, piece: Uint8Array = NOTHING
  return async (at, length) => {
    if (length > PIECE) return read(at, length)
    if (at < from || at + length > from + piece.length) piece = await read(from = at, Math.min(PIECE, size - at))
    return piece.subarray(at - from, at - from + length)
  }
}

async function boxes(read: Read, at: number, to: number) {
  const out: Box[] = []
  while (at < to) {
    if (out.length > 20_000) throw new RangeError('There is no end to the boxes.')
    const b = await read(at, Math.min(16, to - at))
    if (b.length < 8) { out.push({ type: '', at, from: at, to, cut: true }); break }
    const n = numbers(b), short = n.getUint32(0), long = short === 1 && b.length === 16, from = at + (long ? 16 : 8), end = long ? at + Number(n.getBigUint64(8)) : short ? at + short : to, cut = end < from || end > to
    out.push({ type: words(b.subarray(4, 8)), at, from, to: cut ? to : end, cut })
    at = cut ? to : end
  }
  return out
}

/** Where the notes of a track lie among picture and sound. Its own part of the table says so. */
async function notesOf(read: Read, table: Box[]): Promise<Part[]> {
  const get = async (names: string) => {
    const b = table.find((t) => set(names).has(t.type))
    if (!b || b.to - b.from > 4 * MB) throw new RangeError('The table of a track cannot be read.')
    return { type: b.type, n: numbers(await read(b.from, b.to - b.from)) }
  }
  const { type, n: sizes } = await get('stsz stz2'), { n: runs } = await get('stsc'), { type: wide, n: spots } = await get('stco co64'), out: Part[] = []
  const same = type === 'stsz' ? sizes.getUint32(4) : 0, bits = type === 'stsz' ? 32 : sizes.getUint8(7)
  const size = (i: number) => (bits === 32 ? sizes.getUint32(12 + 4 * i) : bits === 16 ? sizes.getUint16(12 + 2 * i) : bits === 8 ? sizes.getUint8(12 + i) : (sizes.getUint8(12 + (i >> 1)) >> (i % 2 ? 0 : 4)) & 15)
  for (let spot = 0, run = 0, note = 0; spot < spots.getUint32(4); spot++) {
    while (run + 1 < runs.getUint32(4) && runs.getUint32(20 + 12 * run) <= spot + 1) run++
    const at = wide === 'co64' ? Number(spots.getBigUint64(8 + 8 * spot)) : spots.getUint32(8 + 4 * spot), many = runs.getUint32(12 + 12 * run)
    let length = same * many
    if (!same) for (let i = 0; i < many; i++) length += size(note++)
    if (out.push([at, at + length]) > 100_000) throw new RangeError('There is no end to the notes.')
  }
  return out
}

/** Looks into an MP4 or MOV file. A table that is not as it should be throws a RangeError. */
async function intoTable(read: Read, size: number, tellsIn: (parts: Part[]) => Promise<boolean>): Promise<Film> {
  const patches: Patch[] = [], notes: Part[] = [], kinds: string[] = []
  const inside = async (b?: Box) => (b ? boxes(read, b.from, b.to) : []), named = (list: Box[], type: string) => list.find((b) => b.type === type)
  const empty = async (at: number, to: number) => {
    if (to - at > MB) return false
    for (; at < to; at += PIECE) if ((await read(at, Math.min(PIECE, to - at))).some(Boolean)) return false
    return true
  }
  const free = async ({ type, at, from, to, cut }: Box) => {
    const short = to - at < 8
    if ((short || (/free|skip|wide/.test(type) && !cut)) && (await empty(from, to))) return
    const says = short ? NOTHING : new Uint8Array([...[24, 16, 8, 0].map((n) => ((to - at) >>> n) & 255), ...'free'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c)))
    notes.push([at, to]); patches.push({ at, to, says })
  }
  const freeOthers = async (list: Box[], needed: Set<string>) => { for (const [i, b] of list.entries()) if (!needed.has(b.type) || (!MANY.has(b.type) && list.findIndex((o) => o.type === b.type) < i)) await free(b) }
  /** Within a box that the film needs only zeros can stand for nothing. */
  const blank = async (at: number, to: number, end: number) => { if (at < to && to <= end && !(await empty(at, to))) patches.push({ at, to, says: NOTHING }) }
  /** When it was made and when it was changed stand at the beginning of such a box. */
  const noTime = async (b?: Box) => { if (b) await blank(b.from + 4, b.from + 4 + ((await read(b.from, 1))[0] === 1 ? 16 : 8), b.to) }
  /** A camera writes its maker into each track, as four letters and as a name. */
  const noName = async (b?: Box) => { if (b) await blank(b.from + 12, b.to, b.to) }

  const all = await boxes(read, 0, size), last = all.at(-1), table = await inside(named(all, 'moov')), inFragments = all.some((b) => b.type === 'moof'), stored = all.filter((b) => b.type === 'mdat')
  // A film that breaks off, and one that ends with a few bytes too many: the admin takes neither.
  if (!last || (last.cut && (NEEDED.film.has(last.type) || last.to - last.at < 8))) throw new RangeError('This film does not end where it should.')
  if (!named(table, 'trak') || table.some((b) => /cmov|rmra/.test(b.type))) throw new RangeError('This film has no table that can be read.')
  await freeOthers(all, NEEDED.film)
  await freeOthers(table, NEEDED.moov)
  await freeOthers(await inside(named(table, 'mvex')), NEEDED.mvex)
  await noTime(named(table, 'mvhd'))
  for (const moof of all.filter((b) => b.type === 'moof')) {
    const list = await inside(moof)
    await freeOthers(list, NEEDED.moof)
    for (const traf of list.filter((b) => b.type === 'traf')) await freeOthers(await inside(traf), NEEDED.traf)
  }
  const kept: Box[][] = [], gone = new Set<number>(), tracks = []
  for (const trak of table.filter((b) => b.type === 'trak')) {
    const parts = await inside(trak), mdia = await inside(named(parts, 'mdia')), hdlr = named(mdia, 'hdlr'), minf = await inside(named(mdia, 'minf')), own = await inside(named(minf, 'stbl')), stsd = named(own, 'stsd')
    tracks.push({ trak, parts, mdia, hdlr, minf, own, stsd, tkhd: named(parts, 'tkhd'), hands: hdlr && hdlr.to - hdlr.from >= 12 ? words(await read(hdlr.from + 8, 4)) : '', kind: stsd ? words(await read(stsd.from + 12, 4)) : '' })
  }
  const filmed = tracks.some((t) => t.hands === 'vide' && FILMED.has(t.kind))
  for (const { trak, parts, mdia, hdlr, minf, own, stsd, tkhd, hands, kind } of tracks) {
    if (!SHOWN.has(hands) || (filmed && hands === 'vide' && !FILMED.has(kind))) {
      if (stsd) { kinds.push(kind); notes.push([stsd.at, stsd.to]) }
      // Where its notes lie is then written all over the film. Such a track stays, and the site refuses the film if it tells a place.
      if (!inFragments) {
        for (const [at, to] of await notesOf(read, own)) if (to > at && stored.some((b) => at >= b.from && to <= b.to)) { notes.push([at, to]); patches.push({ at, to, says: NOTHING }) }
        await free(trak)
        if (tkhd) gone.add(numbers(await read(tkhd.from, 24)).getUint32((await read(tkhd.from, 1))[0] === 1 ? 20 : 12))
        continue
      }
    }
    await freeOthers(parts, NEEDED.trak)
    await freeOthers(mdia, NEEDED.mdia)
    await freeOthers(minf, NEEDED.minf)
    await freeOthers(own, NEEDED.stbl)
    await noTime(tkhd)
    await noTime(named(mdia, 'mdhd'))
    await noName(hdlr)
    await noName(named(minf, 'hdlr'))
    // And once more where the track says how it is packed.
    for (const { at, to } of stsd ? await boxes(read, stsd.from + 8, stsd.to) : []) { await blank(at + 20, at + 24, to); if (FILMED.has(kind)) await blank(at + 50, at + 82, to) }
    kept.push(parts)
  }
  if (!kept.length) throw new RangeError('This film has neither picture nor sound.')
  // A way that leads to a track that is gone goes with it.
  for (const parts of kept) {
    const tref = named(parts, 'tref'), ways = await inside(tref), dead: Box[] = []
    for (const w of ways) { const to = numbers(await read(w.from, w.to - w.from)); if (Array.from({ length: to.byteLength >> 2 }, (_, i) => to.getUint32(4 * i)).some((id) => gone.has(id))) dead.push(w) }
    for (const w of tref && dead.length === ways.length && dead.length ? [tref] : dead) await free(w)
  }
  // In the order in which they lie in the film, and nothing twice: two tracks may share their notes.
  const inOrder: Patch[] = []
  for (const p of patches.sort((a, b) => a.at - b.at)) { const before = inOrder.at(-1); if (before && !p.says.length && p.at <= before.to) before.to = Math.max(before.to, p.to); else inOrder.push(p) }
  return { readable: true, sound: tracks.some((t) => !t.hands || t.hands === 'soun'), patches: inOrder, tells: async () => kinds.some((k) => TELLING.test(k)) || tellsIn(notes) }
}

/** A WebM is only looked at: no phone makes one, and a film programme can save it anew. What it tells stands in a few parts that are known by their numbers. */
async function intoWebm(read: Read, size: number, tellsIn: (parts: Part[]) => Promise<boolean>): Promise<Film> {
  const SEGMENT = 0x18538067, INFO = 0x1549a966, TAGS = 0x1254c367, CHAPTERS = 0x1043a770, ATTACHED = 0x1941a469, TRACKS = 0x1654ae6b, TRACK = 0xae, KIND = 0x83, notes: Part[] = [], kinds: number[] = []
  for (let at = 0, n = 0; at < size; n++) {
    // The first bits say how many bytes the number has, and then how many its length has.
    const b = await read(at, Math.min(12, size - at)), name = Math.clz32(b[0]) - 23, long = Math.clz32(b[name]) - 23, from = at + name + long
    if (n > 1_000_000 || name > 4 || long > 8 || b.length < name + long) throw new RangeError('This film cannot be read.')
    const id = b.subarray(0, name).reduce((sum, x) => sum * 256 + x, 0), bytes = [b[name] & (0xff >> long), ...b.subarray(name + 1, name + long)]
    // A browser that records a film does not know its length yet, and writes only ones. Then its parts are looked at one by one.
    const open = bytes.every((x, i) => x === (i ? 0xff : 0xff >> long)), to = from + bytes.reduce((sum, x) => sum * 256 + x, 0)
    if ([INFO, TAGS, CHAPTERS, ATTACHED].includes(id)) notes.push([from, open ? size : Math.min(to, size)])
    // Of each track it is said whether it is picture, 1, or sound, 2.
    if (id === KIND) kinds.push((await read(from, 1))[0])
    at = open || [SEGMENT, TRACKS, TRACK].includes(id) ? from : to
  }
  return { readable: true, sound: !kinds.length || kinds.some((k) => k !== 1), patches: [], tells: () => tellsIn(notes) }
}

/** Looks into a file by its content, whatever it is called. What is no film gives nothing. */
export async function lookInto(from: Read, size: number): Promise<Film | null> {
  const read = inPieces(from, size), first = await read(0, Math.min(12, size)), webm = first.length > 3 && numbers(first).getUint32(0) === 0x1a45dfa3, type = words(first.subarray(4, 8))
  if (!webm && (!FIRST.has(type) || (type === 'ftyp' && PICTURE.test(words(first.subarray(8, 12)))))) return null
  const tellsIn = async (parts: Part[]) => {
    for (const [at, to] of parts) for (let here = at; here < to; here += PIECE - 64) if (PLACE.test(words(await read(here, Math.min(PIECE, to - here))))) return true
    return false
  }
  try { return await (webm ? intoWebm : intoTable)(read, size, tellsIn) } catch (e) {
    if (e instanceof RangeError) return { readable: false, sound: true, patches: [], tells: async () => false }
    throw e
  }
}

/** In the browser: the same film without its place and time, put together from parts of the file, which stays where it lies. Nothing when it cannot be read, or only calls itself a film. */
export async function withoutPlace(file: File): Promise<File | null> {
  const film = await lookInto(async (at, length) => new Uint8Array(await file.slice(at, at + length).arrayBuffer()), file.size)
  if (!film?.patches.length) return (film ? film.readable : !file.type.startsWith('video/')) ? file : null
  const zeros = new Blob([new Uint8Array(PIECE)]), parts: BlobPart[] = []
  let at = 0
  for (const p of film.patches) {
    parts.push(file.slice(at, p.at), p.says)
    for (let left = p.to - p.at - p.says.length; left > 0; left -= PIECE) parts.push(zeros.slice(0, Math.min(left, PIECE)))
    at = p.to
  }
  return new File([...parts, file.slice(at)], file.name, { type: file.type, lastModified: file.lastModified })
}
