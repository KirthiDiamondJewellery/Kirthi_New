import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { put } from '@vercel/blob/client'
import { getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { type Filed, placesOf, type Shelf } from '@/lib/leftovers'
import { paper } from '../paper'
import { storageStandIn } from '../storageStandIn'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
/** What the site puts off until its answer is given. */
const later: (() => Promise<void>)[] = []
vi.mock('next/server', async (original) => ({ ...(await original<object>()), after: (work: () => Promise<void>) => { later.push(work) } }))

/**
 * Everything that can happen to a file, one after the other and two at once, with a fault of the stores, the database or the
 * site itself at any moment. Whatever comes, each entry shows the file that was saved with it, a signed paper lies behind the
 * lock, nothing stays on the disk of the machine, and after the nights the two stores hold what the entries use and nothing
 * else. ORDER is a number: the same one plays the same order again, another one another. A long run:
 * ORDER=1000 STEPS=2000 pnpm test tests/int/anyOrder.int.spec.ts
 */
const ORDER = Number(process.env.ORDER ?? 7), STEPS = Number(process.env.STEPS ?? 60)
type Site = { config: SanitizedConfig; payload: Payload; key: string; keys: Record<string, string> }
type Entry = Filed & { id: number; title?: string | null; alt?: string | null; kind?: string | null; mimeType: string }
let store: Awaited<ReturnType<typeof storageStandIn>>, locked: Site, open: Site, now: Site, staff: Record<string, string>
const film = readFileSync(new URL('../film.mp4', import.meta.url)), SHELVES = ['media', 'documents'] as const
/** Where a request lays a file down while it works on it. */
const disk = mkdtempSync(`${tmpdir()}/any-order-`), itsOwn = process.env.TMPDIR

const call = (path: string, init: RequestInit = {}) => handleEndpoints({ config: now.config, payloadInstanceCacheKey: now.key, request: new Request(`http://localhost${path}`, { ...init, headers: { ...staff, ...init.headers } }) })
const send = (path: string, body: unknown, method = 'POST') => call(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
/** Without the key for papers the site is another one, as after a deployment. */
const withKeysOf = (site: Site) => { now = site; Object.assign(process.env, site.keys) }
const entries = async (shelf: Shelf) => (await now.payload.db.find({ collection: shelf, pagination: false })).docs as unknown as Entry[]
const night = async (days: number) => (await import('@/lib/housekeeping')).keepHouse(now.payload, new Date(Date.now() + days * 864e5))

/** Numbers that look like chance and come in the same row each time. */
let state = (ORDER * 2654435761) >>> 0
const chance = () => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), state | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const sometimes = (share: number) => chance() < share, oneOf = <T>(all: readonly T[]) => all[Math.floor(chance() * all.length)]

beforeAll(async () => {
  process.env.TMPDIR = disk
  store = await storageStandIn()
  const start = async (key: string, keys: Record<string, string>): Promise<Site> => {
    Object.assign(process.env, keys)
    vi.resetModules()
    const config = await ((await import('@/payload.config')).default as Promise<SanitizedConfig>)
    return { config, key, keys, payload: await getPayload({ config, key }) }
  }
  open = await start('open', { ...store.env, PAPERS_READ_WRITE_TOKEN: '' })
  locked = await start('locked', store.env)
  withKeysOf(locked)
  const who = { email: 'editor@test.invalid', password: 'a long enough pass phrase' }
  await now.payload.create({ collection: 'users', data: { ...who, role: 'editor' } })
  staff = { authorization: `JWT ${((await (await send('/api/users/login', who)).json()) as { token: string }).token}` }
}, 180_000)
afterAll(async () => { for (const s of [locked, open]) await s?.payload.db.destroy?.(); await store?.close(); for (const k of Object.keys(store?.env ?? {})) delete process.env[k]; if (itsOwn) process.env.TMPDIR = itsOwn; else delete process.env.TMPDIR; rmSync(disk, { recursive: true }) })

/** Each file says by a number which one it is: in its words, or as a photograph by how light it is. */
const light = (n: number) => ((n * 37) % 200) + 20, numberOf = (e: Entry) => Number((e.title ?? e.alt)!.match(/number (\d+)/)![1])
async function made(shelf: Shelf, n: number, { kind, film: moving, name }: { kind?: string | null; film: boolean; name: string }) {
  const words = `number ${n} `
  if (shelf === 'documents') return { name: `${name}.pdf`, type: 'application/pdf', data: paper(words), kind, fields: { title: words, ...(kind ? { kind } : {}) } }
  const fields = { alt: words, provenance: 'original', source: 'House', takenOn: '2026-01-01' }
  if (moving) { const last = Buffer.from(`xxxxmdat${words}`); last.writeUInt32BE(last.length); return { name: `${name}.mp4`, type: 'video/mp4', data: Buffer.concat([film, last]), kind, fields } }
  return { name: `${name}.jpg`, type: 'image/jpeg', data: await sharp({ create: { width: 240, height: 300, channels: 3, background: { r: light(n), g: light(n), b: light(n) } } }).jpeg({ quality: 95 }).toBuffer(), kind, fields }
}
/** For some hours a permission could bring a file to its place once more, whatever has become of its form. */
const again: (() => Promise<unknown>)[] = []
/** A file on its way, inside its form or ahead of it. Gives back its form, which can arrive more than once. */
async function onItsWay(shelf: Shelf, file: Awaited<ReturnType<typeof made>>, ahead: boolean) {
  const { name, type, data, kind, fields } = file, route = `/api/vercel-blob-client-upload-route${shelf === 'media' ? '' : '-1'}`, whole = new Blob([new Uint8Array(data)], { type })
  let part: string | Blob = whole
  if (ahead) {
    const asked = await send(`${route}?issue-client-upload=1`, { collectionSlug: shelf, filename: name, mimeType: type, kind })
    if (!asked.ok) return null
    const { clientUploadContext: { signedReceipt }, filename, pathname } = (await asked.json()) as { clientUploadContext: { signedReceipt: string }; filename: string; pathname: string }
    const { clientToken: token } = (await (await send(route, { type: 'blob.generate-client-token', payload: { pathname, clientPayload: JSON.stringify({ collectionSlug: shelf, mimeType: type, signedReceipt }), multipart: false } })).json()) as { clientToken: string }
    const bring = () => put(pathname, whole, { access: pathname.startsWith('locked/') ? 'private' : 'public', token, contentType: type }).catch(() => {})
    await bring()
    again.push(bring)
    part = JSON.stringify({ clientUploadContext: { signedReceipt }, collectionSlug: shelf, filename, mimeType: type, size: data.length })
  }
  return (onto?: number, cut = '') => {
    const form = new FormData()
    if (typeof part === 'string') form.append('file', part); else form.append('file', part, name)
    form.append('_payload', JSON.stringify(fields))
    return call(`/api/${shelf}${onto ? `/${onto}` : ''}${cut}`, { method: onto ? 'PATCH' : 'POST', body: form })
  }
}

let n = 0
const EDGES = '?uploadEdits[crop][x]=10&uploadEdits[crop][y]=10&uploadEdits[crop][width]=60&uploadEdits[crop][height]=60', KINDS = ['Consent', 'Certificate', 'Other', null]
async function something(shelf: Shelf, entry?: Entry) {
  // Everything is drawn before anything is waited for. Otherwise two at once would draw in the order in which they are answered.
  const what = oneOf(entry ? ['another file', 'another file', 'deleted', 'changed', 'edges cut', 'copied', 'locked away'] : ['new', 'new', 'sent and left', 'arrives twice'])
  const kind = shelf === 'documents' ? oneOf(KINDS) : undefined, drawn = { kind, film: sometimes(0.3), name: oneOf(['image', 'ring']) }, ahead = /sent|twice/.test(what) || sometimes(0.5), cut = shelf === 'media' && sometimes(0.2) ? EDGES : ''
  const mine = /file|new|sent|twice/.test(what) ? ++n : 0, form = mine ? await onItsWay(shelf, await made(shelf, mine, drawn), ahead) : null
  const answer = async () => {
    if (what === 'arrives twice') return form && (await Promise.all([form(), form()]))[0]
    if (what === 'new') return form && (await form())
    if (!entry) return
    if (what === 'another file') return form && (await form(entry.id, cut))
    if (what === 'deleted') return call(`/api/${shelf}/${entry.id}?select[title]=true`, { method: 'DELETE' })
    if (what === 'changed') return send(`/api/${shelf}/${entry.id}`, shelf === 'media' ? { caption: 'Of nobody' } : { kind }, 'PATCH')
    if (what === 'locked away') return shelf === 'documents' ? send(`/api/documents/${entry.id}/lock-away`, {}) : null
    return shelf === 'media' ? send(`/api/media/${entry.id}${what === 'copied' ? '/duplicate' : EDGES}`, {}, what === 'copied' ? 'POST' : 'PATCH') : null
  }
  return `${what}: ${shelf}${entry ? ` ${entry.id}` : ''}${mine ? `, number ${mine}` : ''}, ${(await answer())?.status ?? 'no form'}`
}
/** A fault or two for the next step, each only now and then. */
function faults() {
  const { db } = now.payload, out: string[] = [], fault = (share: number, name: string, plant: () => void) => { if (sometimes(share)) { plant(); out.push(name) } }
  for (const k of ['put', 'get', 'half', 'delete'] as const) fault(0.07, k === 'half' ? 'the store breaks off' : `the store does not ${k}`, () => { store.busy[k] = /./ })
  for (const step of ['create', 'updateOne'] as const) fault(0.06, `the database does not ${step}`, () => {
    const write = db[step].bind(db) as (args: unknown) => Promise<never>
    vi.spyOn(db, step).mockImplementation(async (args: { collection: string }) => { if (SHELVES.includes(args.collection as Shelf)) throw new Error('The database is gone.'); return write(args) })
  })
  // Payload says nothing when the database does not take the last step.
  fault(0.1, 'a last step falls through', () => { vi.spyOn(db, 'commitTransaction').mockImplementationOnce((id) => db.rollbackTransaction!(id)) })
  return out
}
async function wrong() {
  const out = readdirSync(disk, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.name} lies on the disk`)
  for (const shelf of SHELVES) for (const e of await entries(shelf)) {
    const places = placesOf(e), at = (p: string) => (shelf === 'documents' && p.startsWith('locked/') ? store.locked : store.files).get(p), file = at(places[0]), name = `${shelf} ${e.id} (${e.title ?? e.alt})`
    for (const p of places) if (!at(p)) out.push(`${name} has no file at ${p}`)
    if (file && (e.mimeType.startsWith('image/') ? Math.abs((await sharp(file.data).stats()).channels[0].mean - light(numberOf(e))) > 2 : !file.data.includes(`number ${numberOf(e)} `))) out.push(`${name} shows the file of another`)
    if (e.kind === 'Consent' && !places[0].startsWith('locked/')) out.push(`${name} is signed and lies open`)
  }
  return out
}

it('leaves every entry its own file, and nothing else in either store', async () => {
  const story: string[] = []
  for (let step = 0; step < STEPS; step++) {
    if (sometimes(0.06)) withKeysOf(now === locked ? open : locked)
    const all = (await Promise.all(SHELVES.map(async (shelf) => (await entries(shelf)).map((entry) => ({ shelf, entry }))))).flat(), { shelf, entry } = all.length > 6 || (all.length && sometimes(0.6)) ? oneOf(all) : { shelf: oneOf(SHELVES), entry: undefined }
    const planted = faults(), did = await Promise.all(sometimes(0.25) ? [something(shelf, entry), something(shelf, entry)] : [something(shelf, entry)])
    vi.restoreAllMocks()
    for (const k of ['put', 'get', 'half'] as const) delete store.busy[k]
    // Now and then the site is cut off just after its answer.
    const work = later.splice(0)
    if (sometimes(0.08)) planted.push('the site is cut off'); else for (const w of work) await w()
    delete store.busy.delete
    if (again.length && sometimes(0.2)) { await oneOf(again)(); did.push('a permission is used once more') }
    if (sometimes(0.05)) { await night(2); again.length = 0; did.push('a night') }
    story.push(`${step} ${now.key}: ${[...did, ...planted].join('; ')}`)
    expect(await wrong(), `ORDER=${ORDER}\n${story.slice(-8).join('\n')}`).toEqual([])
  }
  withKeysOf(locked)
  for (const days of [2, 3]) await night(days)
  const used = [...(await entries('media')).flatMap(placesOf), ...(await entries('documents')).flatMap(placesOf)].sort()
  expect([await wrong(), [...store.files.keys(), ...store.locked.keys()].sort(), (await now.payload.count({ collection: 'leftovers' })).totalDocs], `ORDER=${ORDER}\n${story.join('\n')}`).toEqual([[], used, 0])
  expect(used.length).toBeGreaterThan(0)
}, STEPS * 8000)
