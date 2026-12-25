import { put } from '@vercel/blob/client'
import { readFileSync } from 'fs'
import { getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import sharp from 'sharp'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { permissionIn, storageStandIn } from '../storageStandIn'

/** What the site puts off until its answer is given. Outside Next.js nothing can be put off, unless a test collects it here. */
const later: { work: (() => Promise<void>)[] | null } = { work: null }
vi.mock('next/server', async (original) => ({ ...(await original<object>()), after: (w: () => Promise<void>) => { if (!later.work) throw new Error('outside a request'); later.work.push(w) } }))

/** An upload with storage switched on, step by step as the browser in the admin does it. */
let payload: Payload, config: Promise<SanitizedConfig>, store: Awaited<ReturnType<typeof storageStandIn>>
let owner: Record<string, string>, editor: Record<string, string>, contributor: Record<string, string>
const PASSWORD = 'a long enough pass phrase', MB = 1024 * 1024
const call = async (path: string, init: RequestInit = {}) => handleEndpoints({ config, request: new Request(`http://localhost${path}`, init) })
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => call(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const photograph = (w = 900, h = 1100, tone = 120) => sharp({ create: { width: w, height: h, channels: 3, background: { r: tone, g: 90, b: 60 } } }).jpeg().toBuffer()
const ready = { alt: 'A ring', provenance: 'original', source: 'House', takenOn: '2026-01-01' }

const route = { media: '/api/vercel-blob-client-upload-route', documents: '/api/vercel-blob-client-upload-route-1' }
async function permission(collection: keyof typeof route, name: string, type: string, who: Record<string, string>) {
  const asked = await post(`${route[collection]}?issue-client-upload=1`, { collectionSlug: collection, filename: name, mimeType: type }, who)
  if (!asked.ok) return { status: asked.status }
  const { clientUploadContext, filename, pathname } = (await asked.json()) as { clientUploadContext: { signedReceipt: string }; filename: string; pathname: string }
  const given = await post(route[collection], { type: 'blob.generate-client-token', payload: { pathname, clientPayload: JSON.stringify({ collectionSlug: collection, mimeType: type, signedReceipt: clientUploadContext.signedReceipt }), multipart: false } }, who)
  return { status: given.status, token: given.ok ? ((await given.json()) as { clientToken: string }).clientToken : '', pathname, filename, clientUploadContext }
}
async function upload(collection: keyof typeof route, name: string, type: string, data: Buffer, fields: object, who: Record<string, string>, onto?: number) {
  const p = await permission(collection, name, type, who)
  await put(p.pathname!, new Blob([new Uint8Array(data)], { type }), { access: 'public', token: p.token!, contentType: type })
  const form = new FormData()
  form.append('file', JSON.stringify({ clientUploadContext: { signedReceipt: p.clientUploadContext!.signedReceipt }, collectionSlug: collection, filename: p.filename, mimeType: type, size: data.length }))
  form.append('_payload', JSON.stringify(fields))
  const r = await call(`/api/${collection}${onto ? `/${onto}` : ''}`, { method: onto ? 'PATCH' : 'POST', headers: who, body: form })
  return { status: r.status, body: (await r.json()) as { doc?: { id: number; filename: string; url: string; sizes?: Record<string, { filename?: string }> }; errors?: { message: string }[] } }
}
const kept = () => [...store.files.keys()].map((k) => k.replace(/^([0-9a-f]{8}-[0-9a-f-]{27}\/)+/, '<key>/')).sort()
afterEach(() => { store.files.clear(); for (const k of ['put', 'delete', 'get'] as const) delete store.busy[k] })

beforeAll(async () => {
  store = await storageStandIn()
  // One connection to the database is all a small one may have to give: nothing here may need a second while it holds the first.
  Object.assign(process.env, store.env, { DATABASE_POOL_MAX: '1' })
  config = (await import('@/payload.config')).default as Promise<SanitizedConfig>
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'] as const) await payload.create({ collection: 'users', data: { email: `${role}@test.invalid`, password: PASSWORD, role } })
  const signIn = async (email: string) => ({ authorization: `JWT ${((await (await post('/api/users/login', { email, password: PASSWORD })).json()) as { token: string }).token}` })
  owner = await signIn('owner@test.invalid'); editor = await signIn('editor@test.invalid'); contributor = await signIn('contributor@test.invalid')
}, 120_000)
afterAll(async () => { await payload?.db.destroy?.(); await store?.close(); for (const k of [...Object.keys(store?.env ?? {}), 'DATABASE_POOL_MAX']) delete process.env[k] })

describe('a photograph sent straight to storage', () => {
  it('is made ready, shown from the site’s own address, and leaves nothing behind when it is exchanged or deleted', async () => {
    const r = await upload('media', 'ring one.jpg', 'image/jpeg', await photograph(), ready, editor)
    expect(r.body.errors).toBeUndefined()
    const doc = r.body.doc!
    expect(doc.filename).toBe('ring one.webp')
    expect(kept()).toEqual([doc.filename, doc.sizes!.thumb.filename, doc.sizes!.blur.filename].map((n) => `<key>/${n}`).sort())
    const seen = await call('/api/media/file/ring%20one.webp')
    expect([seen.status, seen.headers.get('content-type')]).toEqual([200, 'image/webp'])
    expect((await sharp(Buffer.from(await seen.arrayBuffer())).metadata()).width).toBe(900)

    expect((await upload('media', 'ring two.jpg', 'image/jpeg', await photograph(600, 700, 200), {}, editor, doc.id)).body.errors).toBeUndefined()
    expect(kept().filter((k) => !k.startsWith('<key>/ring two'))).toEqual([])
    expect((await call(`/api/media/${doc.id}`, { method: 'DELETE', headers: editor })).status).toBe(200)
    expect(kept()).toEqual([])
  })
  it('keeps its name when it already comes as the site needs it', async () => {
    const r = await upload('media', 'ring four.webp', 'image/webp', await sharp(await photograph()).webp().toBuffer(), ready, editor)
    expect(r.body.errors).toBeUndefined()
    expect(kept()).toContain('<key>/ring four.webp')
    expect((await call('/api/media/file/ring%20four.webp')).status).toBe(200)
    const lines = await payload.find({ collection: 'audit-log', where: { and: [{ area: { equals: 'media' } }, { document: { equals: String(r.body.doc!.id) } }] } })
    expect(lines.docs.map((l) => l.action)).toEqual(['created'])
    await call(`/api/media/${r.body.doc!.id}`, { method: 'DELETE', headers: editor })
    expect(kept()).toEqual([])
  })
  it('from a phone stands upright, and says nothing of the place where it was taken', async () => {
    const phone = await sharp(await photograph(800, 600)).withMetadata({ orientation: 6, exif: { IFD0: { Model: 'A phone' }, IFD3: { GPSLatitude: '10/1 0/1 0/1', GPSLatitudeRef: 'N' } } }).jpeg().toBuffer()
    expect((await sharp(phone).metadata()).exif!.toString('latin1')).toContain('A phone')
    const r = await upload('media', 'IMG 2031.jpg', 'image/jpeg', phone, ready, editor)
    const shown = await sharp(Buffer.from(await (await call('/api/media/file/IMG%202031.webp')).arrayBuffer())).metadata()
    expect([shown.width, shown.height, shown.exif]).toEqual([600, 800, undefined])
    // The small ones show the whole picture too, not a strip cut from its middle.
    const sizes = Object.values(r.body.doc!.sizes ?? {}) as { filename: string; width: number; height: number }[]
    expect(sizes).toHaveLength(2)
    for (const s of sizes) {
      const small = await sharp(Buffer.from(await (await call(`/api/media/file/${encodeURIComponent(s.filename)}`)).arrayBuffer())).metadata()
      expect([small.width, small.height], s.filename).toEqual([s.width, s.height])
      expect(s.width / s.height, s.filename).toBeCloseTo(600 / 800, 1)
    }
    await call(`/api/media/${r.body.doc!.id}`, { method: 'DELETE', headers: editor })
  })
  it('that is sent again under the same name takes the place of the old one, for everybody at once', async () => {
    const webp = async (tone: number) => sharp(await photograph(900, 1100, tone)).webp().toBuffer()
    const first = (await upload('media', 'ring five.webp', 'image/webp', await webp(20), ready, editor)).body.doc!
    const again = (await upload('media', 'ring five.webp', 'image/webp', await webp(220), {}, editor, first.id)).body
    expect(again.errors).toBeUndefined()
    // A new name: whatever a browser or the host has kept under the old one is not asked for any more.
    expect(again.doc!.filename).not.toBe(first.filename)
    const [r] = await sharp(Buffer.from(await (await call(`/api/media/file/${encodeURIComponent(again.doc!.filename)}`)).arrayBuffer())).raw().toBuffer()
    expect(r).toBeGreaterThan(200)
    expect(kept().every((k) => k.startsWith('<key>/ring five-1'))).toBe(true)
    await call(`/api/media/${first.id}`, { method: 'DELETE', headers: editor })
    expect(kept()).toEqual([])
  })
  it('does not stay in storage when it could not be saved', async () => {
    const r = await upload('media', 'ring three.jpg', 'image/jpeg', await photograph(), { ...ready, alt: 'Ask our concierge' }, editor)
    expect(r.body.errors![0].message).toMatch(/concierge/)
    expect(kept()).toEqual([])
  })
})

describe('the address of a file in storage', () => {
  it('may be kept by everybody only while everybody may see the file, and never when the answer is a refusal', async () => {
    const all = 'public, max-age=14400', nobody = 'private, no-store'
    const asked = async (name: string, headers = {}) => { const r = await call(`/api/media/file/${encodeURIComponent(name)}`, { headers }); await r.arrayBuffer(); return `${r.status} ${r.headers.get('cache-control')}` }
    const doc = (await upload('media', 'kept.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!, hidden = (await upload('media', 'hidden.jpg', 'image/jpeg', await photograph(), {}, editor)).body.doc!
    for (const who of [{}, editor]) expect([await asked(doc.filename, who), await asked(doc.filename, { ...who, range: 'bytes=0-9' })]).toEqual([`200 ${all}`, `206 ${all}`])
    const etag = (await call(`/api/media/file/${doc.filename}`)).headers.get('etag')!
    expect(await asked(doc.filename, { 'if-none-match': etag })).toBe(`304 ${all}`)
    expect([await asked(hidden.filename), await asked(hidden.filename, editor)]).toEqual([`403 ${nobody}`, `200 ${nobody}`])
    store.busy.get = /kept/
    expect(await asked(doc.filename)).toMatch(/^(204|5\d\d) private, no-store$/)
    store.files.clear()
    delete store.busy.get
    expect(await asked(doc.filename)).toBe(`404 ${nobody}`)
    for (const d of [doc, hidden]) await call(`/api/media/${d.id}`, { method: 'DELETE', headers: editor })
  })
  it('is made of plain letters, whatever the file was called, so that storage can hand it out', async () => {
    const name = async (n: string, c: keyof typeof route = 'media', type = 'image/jpeg') => {
      const { doc, errors } = (await upload(c, n, type, type === 'image/jpeg' ? await photograph() : await sharp(await photograph()).png().toBuffer(), c === 'media' ? ready : { kind: 'Other' }, editor)).body
      expect(errors, n).toBeUndefined()
      const seen = await call(`/api/${c}/file/${encodeURIComponent(doc!.filename)}`, { headers: c === 'media' ? {} : editor })
      expect(seen.status, `${n}, kept as ${doc!.filename}`).toBe(200)
      await call(`/api/${c}/${doc!.id}`, { method: 'DELETE', headers: editor })
      return doc!.filename
    }
    expect(await name('വിവാഹം.jpg')).toBe('photograph.webp')
    expect(await name('വിവാഹം 2026 (3).jpg')).toBe('2026 (3).webp')
    expect(await name('Élan – “Anita’s” ring #2, 50%.jpg')).toBe('Elan Anitas ring 2 50.webp')
    expect(await name('സമ്മതപത്രം.png', 'documents', 'image/png')).toBe('paper.png')
    expect(kept()).toEqual([])
  })
})

describe('a film sent straight to storage', () => {
  it('is kept as it came, and can be played in pieces', async () => {
    const film = readFileSync(new URL('../film.mp4', import.meta.url))
    const r = await upload('media', 'bench.mp4', 'video/mp4', film, { ...ready, alt: 'The bench' }, editor)
    expect(r.body.errors).toBeUndefined()
    expect(kept()).toEqual(['<key>/bench.mp4'])
    expect((await call('/api/media/file/bench.mp4')).status).toBeGreaterThanOrEqual(401)
    const part = await call('/api/media/file/bench.mp4', { headers: { ...editor, range: 'bytes=0-99' } })
    expect([part.status, part.headers.get('content-range')]).toEqual([206, `bytes 0-99/${film.length}`])
    await call(`/api/media/${r.body.doc!.id}`, { method: 'DELETE', headers: editor })
    expect(kept()).toEqual([])
  })
})

describe('a second file with the same name', () => {
  const film = readFileSync(new URL('../film.mp4', import.meta.url))
  const open = async (c: string, name: string) => (await call(`/api/${c}/file/${encodeURIComponent(name)}`, { headers: editor })).status
  const remove = async (c: string, ...docs: ({ id: number } | undefined)[]) => { for (const d of docs) if (d) await call(`/api/${c}/${d.id}`, { method: 'DELETE', headers: editor }) }

  it('takes the place of a film, and plays', async () => {
    const first = (await upload('media', 'loop.mp4', 'video/mp4', film, { ...ready, alt: 'A film' }, editor)).body.doc!
    const again = (await upload('media', 'loop.mp4', 'video/mp4', film, {}, editor, first.id)).body
    expect(again.errors).toBeUndefined()
    expect(await open('media', again.doc!.filename)).toBe(200)
    expect(kept()).toEqual([`<key>/${again.doc!.filename}`])
    await remove('media', first)
    expect(kept()).toEqual([])
  })
  it('can be a paper of its own, as well hidden as the first', async () => {
    const scan = async (tone: number, fields: object, who = editor) => (await upload('documents', 'scan.png', 'image/png', await sharp(await photograph(300, 400, tone)).png().toBuffer(), fields, who)).body
    const one = await scan(10, { title: 'One', kind: 'Consent' }), two = await scan(240, { title: 'Two', kind: 'Consent' }), certificate = await scan(120, { title: 'Three', kind: 'Certificate' }, contributor)
    expect([one.errors, two.errors, certificate.errors]).toEqual([undefined, undefined, undefined])
    expect(kept().filter((k) => !k.startsWith('<key>/'))).toEqual([])
    expect([await open('documents', one.doc!.filename), await open('documents', two.doc!.filename), await open('documents', certificate.doc!.filename)]).toEqual([200, 200, 200])
    await remove('documents', one.doc, two.doc, certificate.doc)
    expect(kept()).toEqual([])
  })
})

describe('a paper sent straight to storage', () => {
  it('lies where nobody can guess it, and is opened by staff only', async () => {
    const r = await upload('documents', 'consent.png', 'image/png', await sharp(await photograph()).png().toBuffer(), { title: 'Consent', kind: 'Consent' }, editor)
    expect(r.body.errors).toBeUndefined()
    expect(kept()).toEqual(['<key>/consent.png'])
    expect((await call(r.body.doc!.url.replace(/^https?:\/\/[^/]+/, ''))).status).toBeGreaterThanOrEqual(401)
    const own = await call('/api/documents/file/consent.png', { headers: editor })
    expect([own.status, own.headers.get('cache-control')]).toEqual([200, 'private, no-store'])
    await call(`/api/documents/${r.body.doc!.id}`, { method: 'DELETE', headers: editor })
    expect(kept()).toEqual([])
  })
  it('that a contributor may not add does not stay in storage', async () => {
    const r = await upload('documents', 'consent2.png', 'image/png', await sharp(await photograph()).png().toBuffer(), { title: 'Consent', kind: 'Consent' }, contributor)
    expect(r.body.errors![0].message).toMatch(/Contributors can add certificates/)
    expect(kept()).toEqual([])
  })
})

describe('while storage is busy', () => {
  const remove = (c: string, id: number) => call(`/api/${c}/${id}`, { method: 'DELETE', headers: owner })
  const night = async (days = 0) => (await import('@/lib/housekeeping')).keepHouse(payload, new Date(Date.now() + days * 864e5))
  const left = async () => (await payload.db.find<{ path: string; library: string; tries: number }>({ collection: 'leftovers', pagination: false, sort: 'path' })).docs.map((d) => `${d.library} ${d.path.replace(/^([0-9a-f]{8}-[0-9a-f-]{27}\/)+/, '')} ${d.tries}`).sort()
  const paper = async () => (await upload('documents', 'consent.png', 'image/png', await sharp(await photograph()).png().toBuffer(), { title: 'Consent', kind: 'Consent' }, editor)).body.doc!
  const seen = async (name: string) => (await call(`/api/media/file/${encodeURIComponent(name)}`)).status
  beforeEach(async () => { await payload.db.deleteMany({ collection: 'leftovers', where: {} }) })

  it('a deleted paper or photograph is remembered, shown to the owner, and tried again every night until it is gone', async () => {
    const doc = (await upload('media', 'ring six.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!, consent = await paper(), files = kept()
    store.busy.delete = /./
    expect([(await remove('media', doc.id)).status, (await remove('documents', consent.id)).status]).toEqual([200, 200])
    expect(kept()).toEqual(files)
    const names = [doc.filename, doc.sizes!.thumb.filename, doc.sizes!.blur.filename].map((n) => `media ${n}`).concat('documents consent.png').sort()
    expect(await left()).toEqual(names.map((n) => `${n} 1`))
    // It is the owner's to see, and nobody writes in it.
    const list = (await (await call('/api/leftovers', { headers: owner })).json()) as { totalDocs: number }
    expect([list.totalDocs, (await call('/api/leftovers', { headers: editor })).status, (await call('/api/leftovers')).status, (await post('/api/leftovers', { path: 'x' }, owner)).status]).toEqual([4, 403, 403, 403])
    const first = async (role: string) => renderToStaticMarkup(await Dashboard({ payload, user: { role } }))
    expect(await first('owner')).toMatch(/Files that could not be deleted <b>4<\/b>.*1 paper.*3 files of photographs and film/)
    expect(await first('editor')).not.toContain('could not be deleted')
    expect((await night()).filesLeft).toBe(4)
    expect(await left()).toEqual(names.map((n) => `${n} 2`))
    delete store.busy.delete
    expect((await night()).filesLeft).toBe(0)
    expect([kept(), await left()]).toEqual([[], []])
    expect(await first('owner')).not.toContain('could not be deleted')
  })
  it('several deleted at once from the list are remembered as well', async () => {
    const two = []
    for (const n of ['ring sixteen.jpg', 'ring seventeen.jpg']) two.push((await upload('media', n, 'image/jpeg', await photograph(), ready, editor)).body.doc!.id)
    // As the list in the admin asks for it, and as somebody could who wants only one box of each in the answer.
    for (const [id, only] of [[two[0], ''], [two[1], '&select[alt]=true']] as const) {
      const gone = await call(`/api/media?limit=0&where[and][0][id][in][0]=${id}${only}`, { method: 'DELETE', headers: owner })
      expect([gone.status, ((await gone.json()) as { docs: unknown[] }).docs.length]).toEqual([200, 1])
    }
    expect([kept(), await left()]).toEqual([[], []])
  })
  it('an exchanged photograph is exchanged, and what is left of the old one is remembered', async () => {
    const doc = (await upload('media', 'ring seven.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!
    store.busy.delete = /seven-24x/
    const now = await upload('media', 'ring eight.jpg', 'image/jpeg', await photograph(600, 700, 200), {}, editor, doc.id)
    expect([now.status, now.body.doc?.filename, await seen('ring eight.webp')]).toEqual([200, 'ring eight.webp', 200])
    expect([kept().filter((k) => k.includes('seven')), await left()]).toEqual([['<key>/ring seven-24x29.webp'], ['media ring seven-24x29.webp 1']])
    delete store.busy.delete
    await night()
    expect(kept().filter((k) => !k.startsWith('<key>/ring eight'))).toEqual([])
    await remove('media', doc.id)
    expect(kept()).toEqual([])
  })
  it('an upload that is refused half way leaves the old photograph in its place and nothing of the new one, and says why', async () => {
    const doc = (await upload('media', 'ring nine.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!, before = kept()
    store.busy.put = /-24x/
    const again = await upload('media', 'ring ten.jpg', 'image/jpeg', await photograph(600, 700, 200), {}, editor, doc.id), fresh = await upload('media', 'ring eleven.jpg', 'image/jpeg', await photograph(), ready, editor)
    for (const r of [again, fresh]) expect([r.status, r.body.errors?.[0].message]).toEqual([503, 'Nothing was saved, because the file store did not take the file. Please try again in a few minutes.'])
    expect([await seen('ring nine.webp'), kept()]).toEqual([200, before])
    // The three files of a photograph travel at the same time. One that arrives after the refusal is found a day later.
    const late = (await payload.db.find<{ path: string }>({ collection: 'leftovers', where: { path: { like: 'ring ten.webp' } } })).docs[0].path
    store.files.set(late, store.files.values().next().value!)
    await night(2)
    expect([kept(), await left()]).toEqual([before, []])
    await remove('media', doc.id)
  })
  it('a file that a browser sent, and for which no form ever came, is gone after a day', async () => {
    store.busy.get = /./
    const type = 'application/pdf', issued = await (await post(`${route.documents}?issue-client-upload=1`, { collectionSlug: 'documents', filename: 'Consent of a client.pdf', mimeType: type }, editor)).json()
    store.files.set(issued.pathname, { data: Buffer.from('%PDF-1.4'), type, at: new Date().toISOString() })
    expect([(await night()).filesLeft, kept()]).toEqual([0, ['<key>/Consent of a client.pdf']])
    await night(2)
    expect([kept(), await left()]).toEqual([[], []])
  })
  it('a file that has found its entry is on no list', async () => {
    const all = [['media', 'ring eighteen.jpg', 'image/jpeg', await photograph()], ['media', 'ring nineteen.webp', 'image/webp', await sharp(await photograph()).webp().toBuffer()], ['media', 'walk.mp4', 'video/mp4', readFileSync('tests/film.mp4')], ['documents', 'consent3.png', 'image/png', await sharp(await photograph()).png().toBuffer()]] as const
    for (const [c, name, type, data] of all) {
      const { doc } = (await upload(c, name, type, data, c === 'media' ? ready : { kind: 'Consent' }, editor)).body
      expect(await left(), name).toEqual([])
      await remove(c, doc!.id)
    }
    expect([kept(), await left()]).toEqual([[], []])
  })
  it('nothing is taken out of storage before the change itself is stored', async () => {
    const doc = (await upload('media', 'ring twelve.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!, before = kept()
    later.work = []
    try {
      expect((await upload('media', 'ring thirteen.jpg', 'image/jpeg', await photograph(600, 700, 200), {}, editor, doc.id)).status).toBe(200)
      expect(kept()).toEqual(expect.arrayContaining(before))
      expect((await left()).length).toBeGreaterThanOrEqual(3)
      for (const work of later.work) await work()
    } finally { later.work = null }
    expect([kept().filter((k) => !k.startsWith('<key>/ring thirteen')), await left()]).toEqual([[], []])
    await remove('media', doc.id)
  })
  it('a file that an entry uses is never taken away, whatever is written in that list', async () => {
    const doc = (await upload('media', 'ring fourteen.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!
    for (const path of store.files.keys()) await payload.db.create({ collection: 'leftovers', data: { path, library: 'media', tries: 1 } })
    await night()
    expect([await seen(doc.filename), await left()]).toEqual([200, []])
    await remove('media', doc.id)
    expect(kept()).toEqual([])
  })
})

describe('a photograph on a page, with one connection to the database', () => {
  it('cannot lose its details or be deleted, and the reason is said at once', async () => {
    const doc = (await upload('media', 'ring fifteen.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!
    const piece = await post('/api/pieces', { name: 'Ring fifteen', images: [{ image: doc.id }], _status: 'published' }, editor)
    expect(piece.status).toBe(201)
    const says = async (init: RequestInit) => { const from = Date.now(), r = await call(`/api/media/${doc.id}`, init); return [r.status, ((await r.json()) as { errors?: { message: string }[] }).errors?.[0].message, Date.now() - from < 8000] }
    expect(await says({ method: 'PATCH', headers: { 'content-type': 'application/json', ...editor }, body: JSON.stringify({ alt: '' }) })).toEqual([400, expect.stringMatching(/shown on the site \(Ring fifteen\)/), true])
    expect(await says({ method: 'DELETE', headers: editor })).toEqual([400, expect.stringMatching(/in use and cannot be deleted.*Ring fifteen/), true])
    await call(`/api/pieces/${((await piece.json()) as { doc: { id: number } }).doc.id}`, { method: 'DELETE', headers: editor })
    expect((await call(`/api/media/${doc.id}`, { method: 'DELETE', headers: editor })).status).toBe(200)
  })
})

describe('the permission a browser gets', () => {
  it('names the largest size, so a film that is too long is refused before it travels', async () => {
    const most = async (c: keyof typeof route, name: string, type: string) => permissionIn((await permission(c, name, type, editor)).token!)
    expect((await most('media', 'a.jpg', 'image/jpeg')).maximumSizeInBytes).toBe(60 * MB)
    expect((await most('media', 'a.mp4', 'video/mp4')).maximumSizeInBytes).toBe(200 * MB)
    const paper = await most('documents', 'a.pdf', 'application/pdf')
    expect(paper).toMatchObject({ maximumSizeInBytes: 15 * MB, allowedContentTypes: ['application/pdf'], addRandomSuffix: false })
    expect(paper.validUntil).toBeLessThanOrEqual(Date.now() + 61 * 60_000)
  })
  it('is given to staff only, and only for the kinds of file the site uses', async () => {
    expect((await permission('media', 'a.jpg', 'image/jpeg', {})).status).toBeGreaterThanOrEqual(401)
    expect((await permission('media', 'a.html', 'text/html', editor)).status).toBeGreaterThanOrEqual(400)
  })
})
