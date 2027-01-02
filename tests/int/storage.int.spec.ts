import { put } from '@vercel/blob/client'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import sharp from 'sharp'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { hasLocalMatch } from 'next/dist/shared/lib/match-local-pattern'
import { answered, type Send, sending } from '@/lib/fileKinds'
import { permissionIn, storageStandIn } from '../storageStandIn'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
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
/** Photographs lie in an open store, papers in a locked one (papers.int.spec.ts). */
const ACCESS = { media: 'public', documents: 'private' } as const
async function permission(collection: keyof typeof route, name: string, type: string, who: Record<string, string>) {
  const asked = await post(`${route[collection]}?issue-client-upload=1`, { collectionSlug: collection, filename: name, mimeType: type }, who)
  if (!asked.ok) return { status: asked.status }
  const { clientUploadContext, filename, pathname } = (await asked.json()) as { clientUploadContext: { signedReceipt: string }; filename: string; pathname: string }
  const given = await post(route[collection], { type: 'blob.generate-client-token', payload: { pathname, clientPayload: JSON.stringify({ collectionSlug: collection, mimeType: type, signedReceipt: clientUploadContext.signedReceipt }), multipart: false } }, who)
  return { status: given.status, token: given.ok ? ((await given.json()) as { clientToken: string }).clientToken : '', pathname, filename, clientUploadContext }
}
type Answer = { doc?: { id: number; filename: string; url: string; sizes?: Record<string, { filename?: string }> }; errors?: { message: string }[] }
/** Sends the form of a file, onto an entry that is there or as a new one. */
async function send(collection: string, file: string | Blob, fields: object, who: Record<string, string>, onto: number | string = '', name = '') {
  const form = new FormData()
  if (typeof file === 'string') form.append('file', file); else form.append('file', file, name)
  form.append('_payload', JSON.stringify(fields))
  const r = await call(`/api/${collection}${onto && `${typeof onto === 'number' ? '/' : '?'}${onto}`}`, { method: onto ? 'PATCH' : 'POST', headers: who, body: form })
  return { status: r.status, body: (await r.json()) as Answer }
}
/** Sends a file ahead, and gives back what its form says of it. */
async function ahead(collection: keyof typeof route, name: string, type: string, data: Buffer, who: Record<string, string>, given?: Awaited<ReturnType<typeof permission>>) {
  const p = given ?? (await permission(collection, name, type, who))
  await put(p.pathname!, new Blob([new Uint8Array(data)], { type }), { access: ACCESS[collection], token: p.token!, contentType: type })
  return JSON.stringify({ clientUploadContext: { signedReceipt: p.clientUploadContext!.signedReceipt }, collectionSlug: collection, filename: p.filename, mimeType: type, size: data.length })
}
const upload = async (collection: keyof typeof route, name: string, type: string, data: Buffer, fields: object, who: Record<string, string>, onto?: number, given?: Awaited<ReturnType<typeof permission>>) => send(collection, await ahead(collection, name, type, data, who, given), fields, who, onto)
const kept = () => [...store.files.keys(), ...store.locked.keys()].map((k) => k.replace(/^(locked\/)?([0-9a-f]{8}-[0-9a-f-]{27}\/)+/, '$1<key>/')).sort()
const remove = async (c: string, ...docs: ({ id: number } | undefined)[]) => { for (const d of docs) if (d) await call(`/api/${c}/${d.id}`, { method: 'DELETE', headers: editor }) }
afterEach(() => { store.files.clear(); store.locked.clear(); for (const k of ['put', 'delete', 'get', 'half'] as const) delete store.busy[k] })

beforeAll(async () => {
  store = await storageStandIn()
  // One connection to the database is all a small one may have to give: nothing here may need a second while it holds the first.
  // The site has an address of its own, as on the host. Nothing answers there, because it never needs to ask itself.
  Object.assign(process.env, store.env, { DATABASE_POOL_MAX: '1', NEXT_PUBLIC_SITE_URL: 'http://localhost' })
  config = (await import('@/payload.config')).default as Promise<SanitizedConfig>
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'] as const) await payload.create({ collection: 'users', data: { email: `${role}@test.invalid`, password: PASSWORD, role } })
  const signIn = async (email: string) => ({ authorization: `JWT ${((await (await post('/api/users/login', { email, password: PASSWORD })).json()) as { token: string }).token}` })
  owner = await signIn('owner@test.invalid'); editor = await signIn('editor@test.invalid'); contributor = await signIn('contributor@test.invalid')
}, 120_000)
afterAll(async () => { await payload?.db.destroy?.(); await store?.close(); for (const k of [...Object.keys(store?.env ?? {}), 'DATABASE_POOL_MAX', 'NEXT_PUBLIC_SITE_URL']) delete process.env[k] })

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
    // A page asks the image service for it, which takes no address with a question mark. And it is the same file at whatever address the site was opened.
    const { images } = (await import('../../next.config')).default
    expect(doc.url).toBe('/api/media/file/ring%20one.webp')
    expect(hasLocalMatch(images!.localPatterns, doc.url)).toBe(true)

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
  it('keeps the colour of the sparks inside a stone, though they are only two points wide', async () => {
    const side = 480, dots = Buffer.alloc(side * side * 3, Buffer.from([40, 30, 25])), at: number[] = []
    for (let y = 5; y < side - 2; y += 7) for (let x = 5; x < side - 2; x += 7) for (const i of [0, 1, side, side + 1]) { const p = (y * side + x + i) * 3; dots.set([255, 170, 40], p); at.push(p) }
    const r = await upload('media', 'stone.png', 'image/png', await sharp(dots, { raw: { width: side, height: side, channels: 3 } }).png().toBuffer(), ready, editor)
    expect(r.body.errors).toBeUndefined()
    const stored = await sharp(Buffer.from(await (await call('/api/media/file/stone.webp')).arrayBuffer())).removeAlpha().raw().toBuffer()
    const colour = (points: Buffer) => at.reduce((sum, i) => sum + points[i] - points[i + 2], 0) / at.length
    expect(colour(stored) / colour(dots)).toBeGreaterThan(0.65)
    await call(`/api/media/${r.body.doc!.id}`, { method: 'DELETE', headers: editor })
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
  it('nor when somebody else has changed that photograph since it was opened', async () => {
    const doc = (await upload('media', 'ring six.webp', 'image/webp', await sharp(await photograph()).webp().toBuffer(), ready, editor)).body.doc!, before = kept()
    await call(`/api/media/${doc.id}`, { method: 'PATCH', headers: { ...contributor, 'content-type': 'application/json' }, body: JSON.stringify({ alt: 'A gold ring' }) })
    const r = await upload('media', 'ring seven.jpg', 'image/jpeg', await photograph(), { updatedAt: '2026-01-01T00:00:00.000Z' }, editor, doc.id)
    expect(r.body.errors![0].message).toMatch(/changed this on .* Nothing was saved from this screen/)
    expect(kept()).toEqual(before)
    await call(`/api/media/${doc.id}`, { method: 'DELETE', headers: editor })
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
    // A store that knows the file and does not give it out. “All right, nothing here” would tell nobody that something is wrong.
    store.busy.get = /kept/
    expect([await asked(doc.filename), await asked(doc.filename, { range: 'bytes=0-9' })]).toEqual([`502 ${nobody}`, `502 ${nobody}`])
    store.files.clear()
    delete store.busy.get
    expect(await asked(doc.filename)).toBe(`404 ${nobody}`)
    for (const d of [doc, hidden]) await call(`/api/media/${d.id}`, { method: 'DELETE', headers: editor })
  })
  it('is never that of a smaller size of another', async () => {
    const other = (await upload('media', 'pendant-320x391.jpg', 'image/jpeg', await photograph(400, 400), ready, editor)).body.doc!, doc = (await upload('media', 'pendant.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!
    expect([other.filename, doc.sizes!.thumb.filename]).toEqual(['pendant 320x391.webp', 'pendant-320x391.webp'])
    for (const d of [doc, other]) await call(`/api/media/${d.id}`, { method: 'DELETE', headers: editor })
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
    expect(await name('വിവാഹം-mandap-640x480-.jpg')).toBe('mandap 640x480.webp')
    expect(await name('_MG_2041.jpg')).toBe('_MG_2041.webp')
    expect(await name('സമ്മതപത്രം.png', 'documents', 'image/png')).toBe('paper.png')
    expect(kept()).toEqual([])
  })
})

describe('the edges and the middle of a photograph, set in the window of the admin', () => {
  type Window = { x?: number; y?: number; width?: number; height?: number }
  /** As that window sends it: always a cut, in percent of what it showed, with its size in whole pixels, and the middle in percent of the whole picture. */
  const edits = ({ x = 0, y = 0, width = 100, height = 100 }: Window, [w, h]: [number, number], [fx, fy] = [50, 50]) => new URLSearchParams(Object.entries({
    'crop][x': x, 'crop][y': y, 'crop][width': width, 'crop][height': height, 'crop][unit': '%', 'focalPoint][x': fx, 'focalPoint][y': fy, widthInPixels: ((width / 100) * w).toFixed(0), heightInPixels: ((height / 100) * h).toFixed(0),
  }).map(([k, v]) => [`uploadEdits[${k}]`, String(v)])).toString()
  type Doc = { id: number; filename: string; width: number; height: number; focalX: number; focalY: number; mimeType: string; filesize: number; approved: boolean; readyToPublish: boolean; sizes: Record<string, { filename: string }> }
  /** Somebody at a browser: a cookie, and the address of the site they are on. */
  const browser = async (who: string) => ({ cookie: `payload-token=${((await (await post('/api/users/login', { email: `${who}@test.invalid`, password: PASSWORD })).json()) as { token: string }).token}`, origin: process.env.NEXT_PUBLIC_SITE_URL! })
  const save = async (path: string, method: string, fields: object, who: string) => {
    const form = new FormData()
    form.append('_payload', JSON.stringify(fields))
    const r = await call(path, { method, headers: await browser(who), body: form })
    return { status: r.status, ...((await r.json()) as { doc?: Doc; errors?: { message: string }[] }) }
  }
  const bytes = async (name: string) => Buffer.from(await (await call(`/api/media/file/${encodeURIComponent(name)}`, { headers: editor })).arrayBuffer())
  const add = async (name: string, data: Buffer, fields: object = ready) => (await upload('media', name, 'image/jpeg', data, fields, editor)).body.doc as unknown as Doc
  const remove = async (...ids: (number | undefined)[]) => { for (const id of ids) if (id) expect((await call(`/api/media/${id}`, { method: 'DELETE', headers: owner })).status).toBe(200) }
  const box = (left: number, top: number, width: number, height: number, background: string) => sharp({ create: { width, height, channels: 3, background } }).png().toBuffer().then((input) => ({ input, left, top }))
  /** Four fields of colour, so that one sees which part a cut has taken. */
  const quarters = async (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: 'red' } }).composite([await box(w / 2, 0, w / 2, h / 2, 'lime'), await box(0, h / 2, w / 2, h / 2, 'blue'), await box(w / 2, h / 2, w / 2, h / 2, 'white')])
  const colour = async (data: Buffer, left: number, top: number) => [...await sharp(await sharp(data).extract({ left, top, width: 4, height: 4 }).removeAlpha().toBuffer()).resize(1, 1).raw().toBuffer()].map((v) => Math.round(v / 255)).join('')

  it('the middle alone is only noted: the file stays as it is, and so does what was approved', async () => {
    const original = await add('bride.jpg', await photograph())
    const wide = await add('bride wide.jpg', await photograph(1400, 1000), { alt: 'A bride', provenance: 'ai-extended', sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'Wider' })
    expect((await save(`/api/media/${wide.id}`, 'PATCH', { approved: true }, 'owner')).doc?.readyToPublish).toBe(true)
    const piece = (await (await post('/api/pieces', { name: 'Ring of the bride', images: [{ image: wide.id }], _status: 'published' }, editor)).json()) as { doc: { id: number } }
    for (const [doc, size] of [[original, [900, 1100]], [wide, [1400, 1000]]] as [Doc, [number, number]][]) {
      const before = await bytes(doc.filename), files = kept()
      const r = await save(`/api/media/${doc.id}?${edits({}, size, [30, 20.4])}`, 'PATCH', { alt: 'Moved', focalX: 50, focalY: 50 }, 'editor')
      expect([r.errors, r.doc?.filename, r.doc?.focalX, r.doc?.focalY, r.doc?.readyToPublish]).toEqual([undefined, doc.filename, 30, 20, true])
      expect([(await bytes(doc.filename)).equals(before), kept()]).toEqual([true, files])
    }
    await call(`/api/pieces/${piece.doc.id}`, { method: 'DELETE', headers: editor })
    await remove(wide.id, original.id)
  })
  it('a cut and the papers can be saved in one step, also for a picture that nobody may see yet', async () => {
    const doc = await add('unfinished.jpg', await (await quarters(800, 600)).jpeg().toBuffer(), {})
    const r = await save(`/api/media/${doc.id}?${edits({ x: 50, width: 50, height: 50 }, [800, 600], [75, 25])}`, 'PATCH', ready, 'editor')
    expect([r.errors, r.doc?.width, r.doc?.height, r.doc?.readyToPublish]).toEqual([undefined, 400, 300, true])
    // The middle that was chosen is the middle of what is left.
    expect([r.doc!.focalX, r.doc!.focalY]).toEqual([50, 50])
    // A new name, so that no browser goes on showing what it kept under the old one, and nothing of the old one stays.
    expect(r.doc!.filename).not.toBe(doc.filename)
    expect(kept()).toEqual([r.doc!.filename, r.doc!.sizes.thumb.filename, r.doc!.sizes.blur.filename].map((n) => `<key>/${n}`).sort())
    const now = await bytes(r.doc!.filename)
    expect([(await sharp(now).metadata()).format, await colour(now, 4, 4), await colour(now, 390, 290)]).toEqual(['webp', '010', '010'])
    await remove(doc.id)
  })
  it('a new photograph is cut as it was seen, and becomes like every other: small enough, WebP, and without what the camera wrote', async () => {
    const camera = async (w: number, h: number, orientation = 1) => (await quarters(w, h)).withMetadata({ orientation, exif: { IFD0: { Model: 'A phone' }, IFD3: { GPSLatitude: '10/1 0/1 0/1', GPSLatitudeRef: 'N' } } }).jpeg().toBuffer()
    // On the screen it stands upright, 3000 wide and 4000 high: blue, red above, white, lime below.
    const phone = await camera(4000, 3000, 6)
    const send = async (name: string, how: string, data = phone) => {
      const p = await permission('media', name, 'image/jpeg', editor), form = new FormData()
      await put(p.pathname!, new Blob([new Uint8Array(data)], { type: 'image/jpeg' }), { access: 'public', token: p.token!, contentType: 'image/jpeg' })
      form.append('file', JSON.stringify({ clientUploadContext: { signedReceipt: p.clientUploadContext!.signedReceipt }, collectionSlug: 'media', filename: p.filename, mimeType: 'image/jpeg', size: data.length }))
      form.append('_payload', JSON.stringify(ready))
      const r = (await (await call(`/api/media?${how}`, { method: 'POST', headers: await browser('editor'), body: form })).json()) as { doc: Doc; errors?: unknown }
      expect(r.errors).toBeUndefined()
      const made = await bytes(r.doc.filename), { format, width, height, exif } = await sharp(made).metadata()
      expect([format, exif, r.doc.mimeType, r.doc.filesize], name).toEqual(['webp', undefined, 'image/webp', made.length])
      expect([width, height], name).toEqual([r.doc.width, r.doc.height])
      expect(kept(), name).toEqual([r.doc.filename, r.doc.sizes.thumb.filename, r.doc.sizes.blur.filename].map((n) => `<key>/${n}`).sort())
      await remove(r.doc.id)
      return { doc: r.doc, data: made }
    }
    const flat = await send('camera.jpg', edits({}, [1600, 1200]), await camera(1600, 1200))
    expect([flat.doc.width, flat.doc.height, await colour(flat.data, 10, 10), await colour(flat.data, 1590, 1190)]).toEqual([1600, 1200, '100', '111'])
    const whole = await send('phone.jpg', edits({}, [3000, 4000], [50, 20]))
    expect([whole.doc.width, whole.doc.height, whole.doc.focalY]).toEqual([2160, 2880, 20])
    expect([await colour(whole.data, 10, 10), await colour(whole.data, 2100, 10), await colour(whole.data, 10, 2800), await colour(whole.data, 2100, 2800)]).toEqual(['001', '100', '111', '010'])
    const below = await send('phone below.jpg', edits({ y: 50, height: 50 }, [3000, 4000], [25, 75]))
    expect([below.doc.width, below.doc.height, below.doc.focalX, below.doc.focalY]).toEqual([2880, 1920, 25, 50])
    expect([await colour(below.data, 10, 10), await colour(below.data, 2800, 1900)]).toEqual(['111', '010'])
  })
  it('a copy can be made of a picture that nobody may see yet, and nobody approves one by copying it', async () => {
    const doc = await add('kept back.jpg', await photograph(), {}), original = await add('groom.jpg', await photograph())
    const copy = await save(`/api/media/${doc.id}/duplicate`, 'POST', {}, 'editor')
    expect([copy.errors, copy.doc?.width]).toEqual([undefined, 900])
    // Like every other photograph it lies in a folder of its own: its name alone does not lead to it.
    expect(kept().filter((f) => !f.startsWith('<key>/'))).toEqual([])
    const made = await add('groom wide.jpg', await photograph(1400, 1000), { alt: 'A groom', provenance: 'ai-extended', sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'Wider' })
    await save(`/api/media/${made.id}`, 'PATCH', { approved: true }, 'owner')
    const second = await save(`/api/media/${made.id}/duplicate`, 'POST', {}, 'editor')
    expect([second.errors, second.doc?.approved, second.doc?.readyToPublish]).toEqual([undefined, false, false])
    await remove(copy.doc?.id, second.doc?.id, made.id, original.id, doc.id)
  })
  it('a stranger cannot make the site work, and a store that is busy changes nothing', async () => {
    const doc = await add('guarded.jpg', await photograph()), how = edits({ width: 50 }, [900, 1100]), files = kept()
    store.busy.get = /./
    expect((await call(`/api/media/${doc.id}?${how}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(403)
    const r = await save(`/api/media/${doc.id}?${how}`, 'PATCH', { alt: 'Another' }, 'editor')
    expect([r.status, r.errors?.[0].message, kept()]).toEqual([503, expect.stringMatching(/^Nothing was saved, because the file store did not give out the file\./), files])
    delete store.busy.get
    await remove(doc.id)
  })
  it('a question that comes without a photograph, or without a form, gets an answer that says what is the matter', async () => {
    const doc = await add('asked.jpg', await photograph()), film = (await upload('media', 'asked.mp4', 'video/mp4', readFileSync(new URL('../film.mp4', import.meta.url)), { ...ready, alt: 'A film' }, editor)).body.doc!
    const cut = edits({ width: 50 }, [900, 1100]), middle = edits({}, [900, 1100], [30, 20]), files = kept()
    expect(await save(`/api/media?${cut}`, 'POST', ready, 'editor')).toMatchObject({ status: 400, errors: [{ message: 'No files were uploaded.' }] })
    const bare = await call(`/api/media/${doc.id}?${middle}`, { method: 'PATCH', headers: editor })
    expect([bare.status, ((await bare.json()) as { doc: Doc }).doc]).toEqual([200, expect.objectContaining({ alt: 'A ring', focalX: 30, focalY: 20 })])
    expect(await save(`/api/media/${film.id}?${cut}`, 'PATCH', { alt: 'Another film' }, 'editor')).toMatchObject({ status: 200, doc: { alt: 'Another film', filename: 'asked.mp4' } })
    expect(await save(`/api/media?where[id][equals]=${doc.id}&${cut}`, 'PATCH', { alt: 'Many at once' }, 'editor')).toMatchObject({ status: 200, docs: [{ alt: 'Many at once', filename: doc.filename }] })
    expect(kept()).toEqual(files)
    await remove(doc.id, film.id)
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
    expect(Buffer.from(await part.arrayBuffer()).equals(film.subarray(0, 100))).toBe(true)
    await call(`/api/media/${r.body.doc!.id}`, { method: 'DELETE', headers: editor })
    expect(kept()).toEqual([])
  })
  const told = (name: string) => readFileSync(new URL(`../films/${name}`, import.meta.url)), looks = { ...ready, alt: 'The bench' }
  it('is refused when it still says where it was taken, whatever it calls itself, and nothing of it stays', async () => {
    const says = 'This film still says where it was taken, so nothing was saved. Save it anew in a film programme, as MP4 and without its location, then upload that one.'
    for (const [file, name, type] of [['table-last.mov', 'IMG 2031.MOV', 'video/quicktime'], ['table-first.mov', 'walk.mov', 'video/quicktime'], ['table-first.mp4', 'walk.mp4', 'video/mp4'], ['drone.mp4', 'above.mp4', 'video/mp4'], ['place.webm', 'walk.webm', 'video/webm'], ['table-last.mp4', 'walk.jpg', 'image/jpeg']]) {
      const r = await upload('media', name, type, told(file), looks, editor)
      expect([file, r.status, r.body.errors?.map((e) => e.message)]).toEqual([file, 400, [says]])
    }
    // The same when it takes the place of a film that is there. That one stays.
    const doc = (await upload('media', 'bench.mp4', 'video/mp4', readFileSync(new URL('../film.mp4', import.meta.url)), looks, editor)).body.doc!, before = kept()
    expect((await upload('media', 'again.mp4', 'video/mp4', told('table-last.mp4'), {}, editor, doc.id)).body.errors?.map((e) => e.message)).toEqual([says])
    expect(kept()).toEqual(before)
    await remove('media', doc)
    expect(kept()).toEqual([])
  })
  it('is refused when nobody can read its table', async () => {
    const r = await upload('media', 'half.mp4', 'video/mp4', told('table-last.mp4').subarray(0, 2700), looks, editor)
    expect([r.status, r.body.errors?.map((e) => e.message), kept()]).toEqual([400, ['This film cannot be read, so nothing was saved. Save it anew in a film programme, as MP4, then upload that one.'], []])
  })
  it('is copied over the disk of this machine, never lies whole in its memory, and nothing of it stays there', async () => {
    const film = readFileSync(new URL('../film.mp4', import.meta.url)), disk = mkdtempSync(`${tmpdir()}/films-`), before = process.env.TMPDIR
    const doc = (await upload('media', 'bench.mp4', 'video/mp4', film, looks, editor)).body.doc!, [place] = store.files.keys()
    const copy = async () => { const r = await post(`/api/media/${doc.id}/duplicate`, {}, editor), { doc: made, errors } = (await r.json()) as Answer; return { made, says: [r.status, errors?.[0].message, readdirSync(disk)] } }
    process.env.TMPDIR = disk
    const whole = vi.spyOn(Response.prototype, 'arrayBuffer')
    try {
      const { made, says } = await copy()
      expect([says, whole.mock.calls.length, kept()]).toEqual([[200, undefined, []], 0, ['<key>/bench-1.mp4', '<key>/bench.mp4']])
      expect([...store.files].find(([p]) => p !== place)![1].data.equals(film)).toBe(true)
      await remove('media', made)
      // The store breaks off in the middle of the film.
      store.busy.half = /bench/
      expect([(await copy()).says, kept()]).toEqual([[503, 'Nothing was saved, because the file store did not give out the file. Please try again in a few minutes. If it happens again, upload the file anew.', []], ['<key>/bench.mp4']])
      delete store.busy.half
      // One that has lain there since before its place was looked for.
      store.files.get(place)!.data = told('table-last.mp4')
      expect([(await copy()).says, kept()]).toEqual([[400, expect.stringMatching(/^This film still says where it was taken/), []], ['<key>/bench.mp4']])
    } finally {
      whole.mockRestore()
      if (before === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = before
      rmSync(disk, { recursive: true })
    }
    await remove('media', doc)
    expect(kept()).toEqual([])
  })
  it('gives what is said in it to whoever may see it, and takes no captions that a browser could not show', async () => {
    const still = (await upload('media', 'talk still.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!
    const doc = (await upload('media', 'talk.mp4', 'video/mp4', readFileSync(new URL('../film.mp4', import.meta.url)), { ...ready, alt: 'A talk', poster: still.id }, editor)).body.doc!
    const write = async (data: object) => { const r = await call(`/api/media/${doc.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...editor }, body: JSON.stringify(data) }); return `${r.status} ${await r.text()}` }
    const read = async (id: number | string = doc.id, headers = {}) => { const r = await call(`/api/media/captions/${id}?of=1`, { headers }); return [r.status, r.headers.get('cache-control'), await r.text()] }
    const none = [404, 'private, no-store', '']
    expect(await read()).toEqual(none)
    expect(await write({ captions: '1\n00:00:01,000 --> 0:4\nThe wax is cut.' })).toMatch(/^400 .*Line 2 of the captions should have two times/)
    expect(await write({ captions: '1\r\n00:00:00,100 --> 00:00:00,900\r\nThe wax is cut.\r\n' })).toMatch(/^200 /)
    const words = 'WEBVTT\n\n1\n00:00:00.100 --> 00:00:00.900\nThe wax is cut.\n'
    expect(await read()).toEqual([200, 'public, max-age=14400', words])
    expect((await call(`/api/media/captions/${doc.id}`)).headers.get('content-type')).toBe('text/vtt; charset=utf-8')
    // Off the site is off the site, for the words as for the film. Staff still read them, and nobody keeps them.
    expect(await write({ withheld: true })).toMatch(/^200 /)
    expect([await read(), await read(doc.id, editor)]).toEqual([none, [200, 'private, no-store', words]])
    for (const id of [still.id, 'x', '0', '99999999999', '1 or 1']) expect(await read(id, editor), String(id)).toEqual(none)
    await remove('media', doc, still)
  })
})

describe('a second file with the same name', () => {
  const film = readFileSync(new URL('../film.mp4', import.meta.url))
  const open = async (c: string, name: string) => (await call(`/api/${c}/file/${encodeURIComponent(name)}`, { headers: editor })).status

  it('takes the place of a film, and plays', async () => {
    const first = (await upload('media', 'loop.mp4', 'video/mp4', film, { ...ready, alt: 'A film' }, editor)).body.doc!
    const again = (await upload('media', 'loop.mp4', 'video/mp4', film, {}, editor, first.id)).body
    expect(again.errors).toBeUndefined()
    expect(await open('media', again.doc!.filename)).toBe(200)
    expect(kept()).toEqual([`<key>/${again.doc!.filename}`])
    await remove('media', first)
    expect(kept()).toEqual([])
  })
  it('that takes the place of a photograph does not keep its small pictures, which are gone, and is exchanged for one again', async () => {
    const small = (d: Answer['doc']) => ({ ...d!, picture: (d as { thumbnailURL?: string | null }).thumbnailURL ?? null, names: Object.values(d!.sizes ?? {}).map((s) => s.filename ?? null) })
    for (const way of ['ahead', 'inside its form'] as const) {
      const photo = (await upload('media', 'bench.jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!, onto = async (name: string, type: string, data: Buffer) => small((way === 'ahead' ? await upload('media', name, type, data, {}, editor, photo.id) : await send('media', new Blob([new Uint8Array(data)], { type }), {}, editor, photo.id, name)).body.doc)
      expect(small(photo).names, way).toEqual([expect.stringMatching(/^bench-320x\d+\.webp$/), expect.stringMatching(/^bench-24x\d+\.webp$/)])
      expect([await onto('bench.mp4', 'video/mp4', film), kept()], way).toEqual([expect.objectContaining({ id: photo.id, picture: null, names: [null, null], width: null, height: null }), ['<key>/bench.mp4']])
      expect([(await onto('bench.jpg', 'image/jpeg', await photograph())).names.filter(Boolean).length, kept().length], way).toEqual([2, 3])
      await remove('media', photo)
      expect(kept(), way).toEqual([])
    }
  })
  it('can be a photograph of its own, or take the place of another', async () => {
    const add = async (tone: number) => (await upload('media', 'IMG 0001.jpg', 'image/jpeg', await photograph(300, 400, tone), ready, editor)).body
    const one = await add(10), two = await add(240), three = await add(120)
    expect([one.errors, two.errors, three.errors]).toEqual([undefined, undefined, undefined])
    const again = (await upload('media', 'IMG 0001.png', 'image/png', await sharp(await photograph(300, 400, 60)).png().toBuffer(), {}, editor, three.doc!.id)).body
    expect(again.errors).toBeUndefined()
    expect([one, two, again].map((d) => d.doc!.filename)).toEqual(['IMG 0001.webp', 'IMG 0001-1.webp', 'IMG 0001-3.webp'])
    expect([await open('media', one.doc!.filename), await open('media', two.doc!.filename), await open('media', again.doc!.filename)]).toEqual([200, 200, 200])
    await remove('media', one.doc, two.doc, three.doc)
    expect(kept()).toEqual([])
  })
  it('can be a paper of its own, as well hidden as the first', async () => {
    const scan = async (tone: number, fields: object, who = editor) => (await upload('documents', 'scan.png', 'image/png', await sharp(await photograph(300, 400, tone)).png().toBuffer(), fields, who)).body
    const one = await scan(10, { title: 'One', kind: 'Consent' }), two = await scan(240, { title: 'Two', kind: 'Consent' }), certificate = await scan(120, { title: 'Three', kind: 'Certificate' }, contributor)
    expect([one.errors, two.errors, certificate.errors]).toEqual([undefined, undefined, undefined])
    expect(kept().filter((k) => !/^(locked\/)?<key>\//.test(k))).toEqual([])
    expect([await open('documents', one.doc!.filename), await open('documents', two.doc!.filename), await open('documents', certificate.doc!.filename)]).toEqual([200, 200, 200])
    await remove('documents', one.doc, two.doc, certificate.doc)
    expect(kept()).toEqual([])
  })
})

describe('a paper sent straight to storage', () => {
  it('lies where nobody can guess it, and is opened by staff only', async () => {
    const r = await upload('documents', 'consent.png', 'image/png', await sharp(await photograph()).png().toBuffer(), { title: 'Consent', kind: 'Consent' }, editor)
    expect(r.body.errors).toBeUndefined()
    expect(kept()).toEqual(['locked/<key>/consent.png'])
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
  /** What waits for its form, or to be deleted. The line of a permission whose form has come has no number, and only waits for the night. */
  const left = async () => (await payload.db.find<{ path: string; library: string; tries: number }>({ collection: 'leftovers', where: { tries: { exists: true } }, pagination: false, sort: 'path' })).docs.map((d) => `${d.library} ${d.path.replace(/^(locked\/)?([0-9a-f]{8}-[0-9a-f-]{27}\/)+/, '')} ${d.tries}`).sort()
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
    store.locked.set(issued.pathname, { data: Buffer.from('%PDF-1.4'), type, at: new Date().toISOString() })
    expect([(await night()).filesLeft, kept()]).toEqual([0, ['locked/<key>/Consent of a client.pdf']])
    await night(2)
    expect([kept(), await left()]).toEqual([[], []])
  })
  it('a file that has found its entry is waited for no more, and the night leaves it where it is', async () => {
    const all = [['media', 'ring eighteen.jpg', 'image/jpeg', await photograph()], ['media', 'ring nineteen.webp', 'image/webp', await sharp(await photograph()).webp().toBuffer()], ['media', 'walk.mp4', 'video/mp4', readFileSync('tests/film.mp4')], ['documents', 'consent3.png', 'image/png', await sharp(await photograph()).png().toBuffer()]] as const
    const there: [string, number][] = []
    for (const [c, name, type, data] of all) {
      there.push([c, (await upload(c, name, type, data, c === 'media' ? ready : { kind: 'Consent' }, editor)).body.doc!.id])
      expect(await left(), name).toEqual([])
    }
    const files = kept()
    await night(2)
    expect([kept(), (await payload.count({ collection: 'leftovers' })).totalDocs]).toEqual([files, 0])
    for (const [c, id] of there) await remove(c, id)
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

describe('whatever goes wrong with an upload', () => {
  const film = readFileSync(new URL('../film.mp4', import.meta.url)), of = (data: Buffer, type: string) => new Blob([new Uint8Array(data)], { type }), JPEG = 'image/jpeg', MP4 = 'video/mp4', PNG = 'image/png'
  const night = async () => (await import('@/lib/housekeeping')).keepHouse(payload, new Date(Date.now() + 2 * 864e5))
  const open = async (c: string, name: string) => (await call(`/api/${c}/file/${encodeURIComponent(name)}`, { headers: editor })).status
  const first = (r: { status: number; body: Answer }) => [r.status, r.body.errors?.[0].message]

  it('nothing is left in either store after the night when the entry was not stored after all, however the file came', async () => {
    const jpeg = await photograph(), png = await sharp(jpeg).png().toBuffer(), looks = { ...ready, alt: 'The bench' }, { db } = payload
    const ring = (await upload('media', 'ring there.jpg', JPEG, jpeg, ready, editor)).body.doc!, paper = (await upload('documents', 'paper there.png', PNG, png, { kind: 'Consent' }, editor)).body.doc!, before = kept()
    const count = async () => [(await payload.count({ collection: 'media' })).totalDocs, (await payload.count({ collection: 'documents' })).totalDocs], entries = await count()
    const ways: Record<string, () => Promise<unknown>> = {
      'a photograph from the browser': () => upload('media', 'cut.jpg', JPEG, jpeg, ready, editor), 'a film from the browser': () => upload('media', 'cut.mp4', MP4, film, looks, editor), 'a paper from the browser': () => upload('documents', 'cut.png', PNG, png, { kind: 'Consent' }, editor),
      'a photograph inside its form': () => send('media', of(jpeg, JPEG), ready, editor, '', 'cut.jpg'), 'a film inside its form': () => send('media', of(film, MP4), looks, editor, '', 'cut.mp4'), 'a paper inside its form': () => send('documents', of(png, PNG), { kind: 'Consent' }, editor, '', 'cut.png'),
      'another photograph for an entry': () => upload('media', 'new.jpg', JPEG, jpeg, {}, editor, ring.id), 'another paper for an entry': () => send('documents', of(png, PNG), {}, editor, paper.id, 'new.png'),
      'a copy': () => post(`/api/media/${ring.id}/duplicate`, {}, editor), 'a cut': () => call(`/api/media/${ring.id}?uploadEdits[crop][x]=0&uploadEdits[crop][y]=0&uploadEdits[crop][width]=50&uploadEdits[crop][height]=50`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...editor }, body: '{}' }),
    }
    // Either the site is cut off then, or only the database is, and the site still does what it puts off until its answer is given.
    for (const [way, go, cutOff] of Object.entries(ways).flatMap(([w, g]) => [[w, g, true], [`${w}, and the site goes on`, g, false]] as const)) {
      const last = vi.spyOn(db, 'commitTransaction').mockImplementationOnce((id) => db.rollbackTransaction!(id))
      later.work = []
      try { await go(); if (!cutOff) for (const w of later.work) await w() } finally { later.work = null; last.mockRestore() }
      expect([way, kept().length > before.length, await count()]).toEqual([way, true, entries])
      await night()
      expect([way, kept(), await open('media', ring.filename), await open('documents', paper.filename)]).toEqual([way, before, 200, 200])
    }
    await remove('media', ring); await remove('documents', paper)
    expect(kept()).toEqual([])
  }, 60_000)
  it('nothing stays of a permission that is used once more, after its form was saved, or after the entry has another file or is gone', async () => {
    const jpeg = await photograph(), png = await sharp(jpeg).png().toBuffer()
    for (const then of ['saved', 'exchanged', 'deleted'] as const) for (const [c, name, type, data, fields] of [['media', 'once.jpg', JPEG, jpeg, ready], ['media', 'once.mp4', MP4, film, { ...ready, alt: 'The bench' }], ['documents', 'once.png', PNG, png, { kind: 'Consent' }]] as const) {
      const p = await permission(c, name, type, editor), bring = () => put(p.pathname!, of(data, type), { access: ACCESS[c], token: p.token!, contentType: type }).then(() => true, () => false)
      await bring()
      let doc = (await send(c, JSON.stringify({ clientUploadContext: p.clientUploadContext, collectionSlug: c, filename: p.filename, mimeType: type, size: data.length }), fields, editor)).body.doc!
      if (then === 'exchanged') doc = (await upload(c, `now ${name}`, type, data, {}, editor, doc.id)).body.doc!
      if (then === 'deleted') await remove(c, doc)
      const used = kept()
      // The store takes nothing in the place of a file that is there. But the site itself has freed the place of the photograph from the camera.
      expect([then, name, await bring()]).toEqual([then, name, then !== 'saved' || type === JPEG])
      await night()
      expect([then, name, kept(), (await open(c, doc.filename)) === 200]).toEqual([then, name, used, then !== 'deleted'])
      if (then !== 'deleted') await remove(c, doc)
      expect(kept()).toEqual([])
    }
    expect((await payload.count({ collection: 'leftovers' })).totalDocs).toBe(0)
  }, 60_000)
  it('the night takes nothing of an entry, however the store spells the names on its own list', async () => {
    // The site is cut off just after its answer, so the photograph from the camera still lies there.
    later.work = []
    const doc = (await upload('media', 'ring of the night.jpg', JPEG, await photograph(), ready, editor)).body.doc!
    later.work = null
    store.busy.spells = encodeURI
    try { await night() } finally { delete store.busy.spells }
    expect([await open('media', doc.filename), kept()]).toEqual([200, [doc.filename, doc.sizes!.thumb.filename, doc.sizes!.blur.filename].map((n) => `<key>/${n}`).sort()])
    await remove('media', doc)
  })
  it('a form that arrives twice is saved once, and the second takes nothing from the first', async () => {
    const twice = [400, 'This form arrived twice, and it is saved only once. Look in the list whether the file is there. If it is not, upload it again.'], other = (await upload('media', 'other.mp4', MP4, film, { ...ready, alt: 'Another' }, editor)).body.doc!
    for (const [name, type, data] of [['twice.mp4', MP4, film], ['twice.jpg', JPEG, await photograph()]] as const) {
      const file = await ahead('media', name, type, data, editor), [one, two] = (await Promise.all([send('media', file, ready, editor), send('media', file, ready, editor)])).sort((a, b) => a.status - b.status)
      expect([one.status, first(two), first(await send('media', file, {}, editor, other.id))]).toEqual([201, twice, twice])
      expect([await open('media', one.body.doc!.filename), await open('media', other.filename)], name).toEqual([200, 200])
      await remove('media', one.body.doc)
    }
    await remove('media', other)
    expect(kept()).toEqual([])
  })
  it('a photograph whose name was taken in the same moment is not saved, and whoever sent it is told what to do', async () => {
    const add = async () => upload('media', 'IMG 0007.jpg', JPEG, await photograph(), ready, editor), there = (await add()).body.doc!, before = kept(), { db } = payload, find = db.find.bind(db)
    // It has looked for a free name before the other was stored.
    const looks = vi.spyOn(db, 'find').mockImplementation((async (args: Parameters<typeof find>[0]) => ((args.where as { filename?: { like?: string } })?.filename?.like ? { docs: [] } : find(args))) as never)
    try { expect(first(await add())).toEqual([400, 'Nothing was saved, because another file of this name was saved a moment ago. Please save again. This one then gets a name of its own.']) } finally { looks.mockRestore() }
    expect(kept()).toEqual(before)
    const again = (await add()).body.doc!
    expect(again.filename).toBe('IMG 0007-1.webp')
    await remove('media', there, again)
    expect(kept()).toEqual([])
  })
  it('one file does not become that of several entries', async () => {
    const said = [400, 'A file belongs to one entry, so nothing was saved. Open the entry it is for, and upload it there.'], both = [(await upload('media', 'one.mp4', MP4, film, { ...ready, alt: 'One' }, editor)).body.doc!, (await upload('media', 'two.mp4', MP4, film, { ...ready, alt: 'Two' }, editor)).body.doc!], before = kept()
    const which = `where[id][in]=${both.map((d) => d.id).join(',')}`
    for (const file of [await ahead('media', 'three.mp4', MP4, film, editor), of(film, MP4)]) expect(first(await send('media', file, {}, editor, which, 'three.mp4'))).toEqual(said)
    expect([kept(), await open('media', both[0].filename), await open('media', both[1].filename)]).toEqual([before, 200, 200])
    await remove('media', ...both)
    expect(kept()).toEqual([])
  })
})

describe('a file that does not arrive', () => {
  /** The form as the admin sends it, after the browser has tried to send the file itself to storage. */
  const saveWith = async (collection: keyof typeof route, name: string, type: string, data: Buffer, fields: object, who = editor) => {
    const sent: number[] = [], file = new File([new Uint8Array(data)], name, { type })
    let filename = name
    // The storage plugin's own part in the browser, step by step.
    const plugin: Send = async ({ file, updateFilename }) => {
      if (away) throw new TypeError('Failed to fetch')
      const p = await permission(collection, file.name, file.type, who)
      if (!p.token) throw new Error('Vercel Blob: Failed to retrieve the client token')
      updateFilename(p.filename!); sent.push(file.size)
      await put(p.pathname!, file, { access: ACCESS[collection], token: p.token, contentType: file.type })
      return p.clientUploadContext
    }
    const context = await sending(collection === 'media' ? 'media' : 'papers', plugin, async () => !(away && away--), (yes) => said.push(yes))({ file, updateFilename: (n) => { filename = n } })
    const form = new FormData()
    form.append('file', JSON.stringify({ clientUploadContext: context, collectionSlug: collection, filename, mimeType: type, size: file.size }))
    form.append('_payload', JSON.stringify(fields))
    const r = await call(`/api/${collection}`, { method: 'POST', headers: who, body: form })
    return [r.status, ((await r.json()) as { errors?: { message: string }[] }).errors?.[0].message, sent]
  }
  /** How many more times the site cannot be reached, and whether the browser said that it waits. */
  let away = 0, said: boolean[] = []
  const count = async () => (await payload.count({ collection: 'media' })).totalDocs
  const again = 'If yours is one of these, please try again in a few minutes.'
  const picture = `Nothing was saved, because the file did not arrive. Photographs can be JPEG, PNG, WebP, AVIF or TIFF files, and film MP4, MOV or WebM. ${again}`

  it('is not what becomes of a film from a phone: it leaves its place and its hour behind in the browser, and arrives', async () => {
    const told = (name: string) => readFileSync(new URL(`../films/${name}`, import.meta.url)), looks = { ...ready, alt: 'The bench' }, SAYS = /\+10\.0000|GPS|\xa9xyz|loci|ISO6709|Nobody|2026-01-02/i
    for (const [name, type] of [['table-last.mov', 'video/quicktime'], ['table-first.mov', 'video/quicktime'], ['table-last.mp4', 'video/mp4'], ['table-first.mp4', 'video/mp4'], ['drone.mp4', 'video/mp4']]) {
      expect(await saveWith('media', name, type, told(name), looks), name).toEqual([201, undefined, [told(name).length]])
      const [[place, film]] = store.files
      expect([place.endsWith(name), film.data.length, SAYS.test(told(name).toString('latin1')), SAYS.test(film.data.toString('latin1'))], name).toEqual([true, told(name).length, true, false])
      await payload.delete({ collection: 'media', where: { filename: { equals: name } }, overrideAccess: true })
      expect(kept()).toEqual([])
    }
    // One that cannot be read does not travel either.
    expect(await saveWith('media', 'half.mp4', 'video/mp4', told('table-last.mp4').subarray(0, 2700), looks)).toEqual([400, 'This film cannot be read, so nothing was saved. Save it anew in a film programme, as MP4, then upload that one.', [1]])
  })
  // With 413 the form for several files says that it was saved.
  it('because it is too large, is refused before it has travelled, with its size', async () => {
    const before = await count(), heavy = async (mb: number) => Buffer.concat([await photograph(), Buffer.alloc(mb * MB)])
    expect(await saveWith('media', 'heavy.jpg', 'image/jpeg', await heavy(61), ready)).toEqual([400, 'This photograph has 62 MB. The largest that can be uploaded has 60 MB.', [1]])
    expect(await saveWith('documents', 'heavy.pdf', 'application/pdf', await heavy(16), { kind: 'Consent' })).toEqual([400, 'This paper has 17 MB. The largest that can be uploaded has 15 MB.', [1]])
    expect([await count(), kept()]).toEqual([before, []])
  })
  it('because storage is busy or the kind of file is not used, is never counted as saved, and the reason is said in plain words', async () => {
    const before = await count()
    store.busy.put = /lost/
    expect(await saveWith('media', 'lost.jpg', 'image/jpeg', await photograph(), ready)).toEqual([400, picture, [expect.any(Number)]])
    expect(await saveWith('documents', 'lost.pdf', 'application/pdf', Buffer.from('%PDF-1.4'), { kind: 'Consent' })).toEqual([400, `Nothing was saved, because the file did not arrive. Papers can be PDF, JPEG or PNG files. ${again}`, [8]])
    expect(await saveWith('media', 'IMG 2032.heic', 'image/heic', await photograph(), ready)).toEqual([400, picture, []])
    // It has arrived, but storage does not give it back for the smaller sizes to be made.
    store.busy.get = /stuck/
    expect((await saveWith('media', 'stuck.jpg', 'image/jpeg', await photograph(), ready)).slice(0, 2)).toEqual([400, picture])
    expect(await saveWith('media', 'late.jpg', 'image/jpeg', await photograph(), ready, {} as typeof editor)).toEqual([401, 'Nothing was saved, because you are no longer signed in. Please sign in, then upload the file again.', []])
    // The site could be reached all the time, so nobody was told to wait.
    expect([await count(), said]).toEqual([before, []])
  })
  it('to its end, or that has more pixels than can be opened, is refused as one that cannot be read, and leaves nothing behind', async () => {
    const all = await count(), files = kept(), says = 'This picture cannot be read, so nothing was saved. Open it in a photo programme, save it anew as a JPEG of at most 10,000 pixels a side, then upload that one.'
    // A camera's card, or a telephone that has not fetched the whole of it, gives out only the beginning. The other says of itself that it has 400 million pixels.
    const cut = (await photograph()).subarray(0, 4000), wall = Buffer.from(await photograph()), size = wall.indexOf(Buffer.from([0xff, 0xc0])) + 5
    wall.writeUInt32BE(20000 * 65536 + 20000, size)
    for (const [collection, name, data] of [['media', 'broken off.jpg', cut], ['media', 'wall.jpg', wall], ['documents', 'scan.jpg', cut.subarray(0, 100)]] as const)
      expect((await saveWith(collection, name, 'image/jpeg', data, collection === 'media' ? ready : { kind: 'Other' })).slice(0, 2), name).toEqual([400, says])
    expect([await count(), kept()]).toEqual([all, files])
  })
  it('as what its name says, is refused with the kinds that the site uses', async () => {
    const all = await count(), files = kept(), letter = Buffer.from('Dear Sir,'), film = 'Photographs can be JPEG, PNG, WebP, AVIF or TIFF files, and film MP4, MOV or WebM.', paper = 'Papers can be PDF, JPEG or PNG files.'
    for (const [collection, name, type, data, kinds] of [['media', 'letter.jpg', 'image/jpeg', letter, film], ['media', 'nothing.png', 'image/png', Buffer.alloc(0), film], ['documents', 'letter.pdf', 'application/pdf', letter, paper], ['documents', 'first page.pdf', 'application/pdf', Buffer.from('%PDF-1.4'), paper]] as const)
      expect((await saveWith(collection, name, type, data, collection === 'media' ? ready : { kind: 'Other' })).slice(0, 2), name).toEqual([400, `Nothing was saved, because this file is damaged, or of a kind that is not used here. ${kinds} If yours is one of these, open it in its own programme and save it anew.`])
    expect([await count(), kept()]).toEqual([all, files])
  })
  it('because the line is down, is sent again when the site answers again, and until then the browser says that it waits', async () => {
    away = 2; said = []
    expect(await saveWith('media', 'on the way.jpg', 'image/jpeg', await photograph(), ready)).toEqual([201, undefined, [expect.any(Number)]])
    expect([away, said]).toEqual([0, [true, false]])
    await payload.delete({ collection: 'media', where: { filename: { equals: 'on the way.webp' } } })
    expect(kept()).toEqual([])
  })
  it('or whose form gets no answer, or only that of a host that gave up, is not counted as saved either', async () => {
    const form = { method: 'POST', body: new FormData() }, broken = async () => { throw new TypeError('Failed to fetch') }, gaveUp = async () => new Response('FUNCTION_INVOCATION_TIMEOUT', { status: 504 })
    for (const host of [broken, gaveUp]) {
      const r = await answered(host)('/api/media?depth=0', form)
      expect([r.status, ((await r.json()) as { errors: { message: string }[] }).errors[0].message]).toEqual([503, 'No answer came back, so this may not be saved. Please look in the list first. If it is not saved, save it again.'])
      // What is in the list already can be saved twice. The admin shows the words of an error, and the button can be pressed again.
      for (const entry of ['/api/media/7?depth=0', '/api/documents/7']) await expect(answered(host)(entry, { ...form, method: 'PATCH' })).rejects.toThrow('No answer came back, so this may not be saved. Please save it again in a moment.')
    }
    // Whatever the site says itself is handed on as it is, and so is everything else the admin asks for.
    const own = Response.json({ doc: {} }, { status: 201 })
    expect(await answered(async () => own)('/api/documents', form)).toBe(own)
    for (const other of [['/api/users/me'], ['/api/media/7/usage'], ['/admin/collections/media', form]] as Parameters<typeof fetch>[]) await expect(answered(broken)(...other)).rejects.toThrow('Failed to fetch')
  })
})

describe('the picture a page is shared with', () => {
  const film = () => readFileSync(new URL('../film.mp4', import.meta.url))
  it('is the copy of 1200 points that the site makes anyway, and of a film its poster frame', async () => {
    const { pageMeta } = await import('@/lib/meta')
    const shared = async (image: unknown, own?: { url: string; alt: string }) => {
      const { openGraph, twitter } = await pageMeta('/x', { title: 'X', image: own }, { image })
      expect(twitter!.images).toEqual(openGraph!.images)
      return (openGraph!.images as { url: string; alt: string }[]).map((i) => [i.url, i.alt])[0]
    }
    const copy = (name: string) => `http://localhost/_next/image?url=${encodeURIComponent(`/api/media/file/${encodeURIComponent(name)}`)}&w=1200&q=75`
    const still = (await upload('media', 'still (1).jpg', 'image/jpeg', await photograph(), ready, editor)).body.doc!, moving = (await upload('media', 'still.mp4', 'video/mp4', film(), { ...ready, alt: 'A film', poster: still.id }, editor)).body.doc!
    const [photo, played] = await Promise.all([still, moving].map((d) => payload.findByID({ collection: 'media', id: d.id, depth: 1 })))
    expect(await shared(null, { url: photo.url!, alt: 'On the page' })).toEqual([copy('still (1).webp'), 'On the page'])
    expect(await shared(photo, { url: '/another.webp', alt: 'On the page' })).toEqual([copy('still (1).webp'), 'A ring'])
    expect(await shared(played)).toEqual([copy('still (1).webp'), 'A ring'])
    expect(await shared({ ...played, poster: null })).toEqual(['/share.png', 'Kirthi Diamond Jewellery'])
    await remove('media', moving, still)
  })
  it('is otherwise the card of the house, drawn over what the owner chose, and light enough for a message', async () => {
    const { GET } = await import('@/app/(frontend)/share.png/route')
    const choose = async (image: number | null) => (await post('/api/globals/site-settings', { defaultImage: image }, owner)).status
    const card = async (image: number | null) => {
      expect(await choose(image)).toBe(200)
      const r = await GET(), b = Buffer.from(await r.arrayBuffer()), { width, height } = await sharp(b).metadata()
      // How light a small square is, not one point of it: the photograph has grain.
      const at = async (left: number) => (await sharp(b).extract({ left, top: 295, width: 40, height: 40 }).stats()).channels.slice(0, 3).map((c) => Math.round(c.mean))
      return { is: [r.status, r.headers.get('content-type'), width, height], middle: await at(580), edge: await at(1160), kb: b.length / 1024 }
    }
    const plain = await card(null)
    expect(plain.is).toEqual([200, 'image/png', 1200, 630])
    // Wide, light on the left and dark on the right, with the grain of a real photograph. Its middle was set to the left.
    const grain = await sharp({ create: { width: 2800, height: 700, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 24 }, background: '#000' } }).png().toBuffer()
    const wide = await sharp(grain).composite([{ input: await sharp({ create: { width: 1400, height: 700, channels: 3, background: '#111' } }).png().toBuffer(), left: 1400, top: 0 }]).jpeg().toBuffer()
    const still = (await upload('media', 'default.jpg', 'image/jpeg', wide, ready, editor)).body.doc!, moving = (await upload('media', 'default.mp4', 'video/mp4', film(), { ...ready, alt: 'A film', poster: still.id }, editor)).body.doc!
    expect((await call(`/api/media/${still.id}?uploadEdits[focalPoint][x]=0&uploadEdits[focalPoint][y]=50`, { method: 'PATCH', headers: { ...editor, 'content-type': 'application/json' }, body: '{}' })).status).toBe(200)
    const over = await card(still.id)
    expect(over.is).toEqual([200, 'image/jpeg', 1200, 630])
    for (const at of ['middle', 'edge'] as const) expect(Math.min(...over[at]), at).toBeGreaterThan(Math.max(...plain[at]) + 20)
    expect(over.kb).toBeLessThan(600)
    expect(await choose(moving.id)).toBe(400)
    // While storage does not answer there is a card, only without the photograph.
    store.busy.get = /default/
    expect((await card(still.id)).is).toEqual([200, 'image/png', 1200, 630])
    delete store.busy.get
    await card(null)
    await remove('media', moving, still)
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

describe('two at the same moment', () => {
  // On the host a save has a connection of its own. With the single one of the tests above, each would wait for the other anyway.
  beforeAll(() => { (payload.db as unknown as { pool: { options: { max: number } } }).pool.options.max = 5 })
  const film = () => readFileSync(new URL('../film.mp4', import.meta.url))
  /** The names alone: the two libraries need not lie in one folder. */
  const names = () => kept().map((k) => k.split('/').at(-1)).sort()
  /** On a slow machine the last of three can wait too long. It is told so, and does what the answer says. */
  const three = <T extends { status: number }>(work: (n: number) => Promise<T>) => Promise.all([0, 1, 2].map(async (n) => { for (;;) { const answer = await work(n); if (answer.status !== 409) return answer } }))
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const add = async (name: string) => (await upload('media', name, 'image/jpeg', await photograph(), ready, editor)).body.doc!
  const jpeg = async (name: string) => { const data = await photograph(); return { data, mimetype: 'image/jpeg', name, size: data.length } }
  /** What the first has done is not stored yet when the second comes. */
  const meanwhile = async <T,>(first: (req: never) => Promise<unknown>, second: () => Promise<T>) => {
    const step = (await payload.db.beginTransaction())!
    let answer: Promise<T>
    try { await first({ transactionID: step } as never); answer = second(); await wait(1000) } finally { await payload.db.commitTransaction(step) }
    return answer
  }

  it('photographs get a name each', async () => {
    const all = await three(async () => upload('media', 'image.jpg', 'image/jpeg', await photograph(), ready, editor))
    expect(all.map((r) => r.body.doc?.filename ?? r.body.errors).sort()).toEqual(['image-1.webp', 'image-2.webp', 'image.webp'])
    // “image” finds its name taken, and would take the one that “image-3” brings.
    const last = await meanwhile(async (req) => payload.create({ collection: 'media', data: ready as never, file: await jpeg('image-3.jpg'), req }), () => add('image.jpg'))
    expect(last?.filename).toBe('image-4.webp')
    await payload.delete({ collection: 'media', where: { filename: { like: 'image' } } })
    expect(kept()).toEqual([])
  })
  it('a film or a paper that finds its name taken when it arrives is told so, and has one of its own the next time', async () => {
    for (const [library, name, type, data, fields] of [['media', 'bench.mp4', 'video/mp4', film(), { ...ready, alt: 'A film' }], ['documents', 'consent.png', 'image/png', await sharp(await photograph()).png().toBuffer(), { kind: 'Consent' }]] as const) {
      const ways = [await permission(library, name, type, editor), await permission(library, name, type, editor)]
      const send = (way?: (typeof ways)[number]) => upload(library, name, type, data, fields, editor, undefined, way)
      const first = await send(ways[0]), second = await send(ways[1]), again = await send()
      expect([second.status, second.body.errors?.[0].message]).toEqual([400, 'Nothing was saved, because another file of this name was saved a moment ago. Please save again. This one then gets a name of its own.'])
      expect([first, again].map((r) => r.body.doc?.filename)).toEqual([name, name.replace('.', '-1.')])
      expect(names()).toEqual([name.replace('.', '-1.'), name])
      await remove(library, first.body.doc, again.body.doc)
    }
  })
  it('exchange the file of one entry, and nothing of the one that does not stay lies in storage', async () => {
    const photo = await add('first.jpg')
    const paper = (await upload('documents', 'first.png', 'image/png', await sharp(await photograph()).png().toBuffer(), { kind: 'Consent' }, editor)).body.doc!
    const [photos, papers] = await Promise.all([
      three(async (n) => upload('media', `photo ${n}.jpg`, 'image/jpeg', await photograph(900, 1100, 60 + n * 60), ready, editor, photo.id)),
      three(async (n) => upload('documents', `paper ${n}.png`, 'image/png', await sharp(await photograph()).png().toBuffer(), {}, editor, paper.id)),
    ])
    expect([...photos, ...papers].map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200])
    const stays = [await payload.findByID({ collection: 'media', id: photo.id }), await payload.findByID({ collection: 'documents', id: paper.id })]
    expect(names()).toEqual(stays.flatMap((d) => [d.filename, ...Object.values((d as { sizes?: Record<string, { filename?: string | null }> }).sizes ?? {}).map((s) => s.filename)]).sort())
    await remove('media', photo); await remove('documents', paper)
    expect(kept()).toEqual([])
  })
  it('one exchanges a file, and another changes or deletes its entry in the list: it is the new file that stays or goes', async () => {
    const one = await add('old.jpg'), beside = await add('beside.jpg'), both = `/api/media?where[id][in][0]=${one.id}&where[id][in][1]=${beside.id}`
    const change = async (path: string, who: Record<string, string>) => (await call(path, { method: 'PATCH', headers: { 'content-type': 'application/json', ...who }, body: '{"caption":"In the hall"}' })).status
    const exchange = (name: string) => async (req: never) => {
      await payload.update({ collection: 'media', id: one.id, data: {}, file: await jpeg(name), req })
      // A stranger is refused at once. Otherwise anybody could fill the site with calls that wait.
      expect(await Promise.race([change(`/api/media/${one.id}`, {}), wait(20_000)])).toBe(403)
    }
    expect(await meanwhile(exchange('new.jpg'), () => change(both, editor))).toBe(200)
    expect(await payload.findByID({ collection: 'media', id: one.id })).toMatchObject({ caption: 'In the hall', filename: 'new.webp' })
    expect(kept()).toEqual(expect.arrayContaining(['<key>/beside.webp', '<key>/new.webp']))
    expect((await meanwhile(exchange('newer.jpg'), () => call(both, { method: 'DELETE', headers: editor }))).status).toBe(200)
    expect(kept()).toEqual([])
  })
  it('one saves a picture made from an original, and another changes the two in the list: neither waits for ever for the other', async () => {
    const original = await add('original.jpg'), made = (await upload('media', 'made.jpg', 'image/jpeg', await photograph(), { ...ready, provenance: 'ai-extended', sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'A new ground' }, editor)).body.doc!
    // The first is in the middle of its save, just before it reads the entry, when the second begins.
    const read = payload.db.findOne.bind(payload.db)
    let goOn = () => {}
    const begun = new Promise<void>((yes) => { vi.spyOn(payload.db, 'findOne').mockImplementationOnce(async (asked) => { yes(); await new Promise<void>((r) => { goOn = r }); return read(asked) as never }) })
    const one = payload.update({ collection: 'media', id: made.id, data: { credit: 'Studio' } }).then(() => 'saved', (e: Error) => e.message)
    await begun
    const both = call(`/api/media?where[id][in][0]=${original.id}&where[id][in][1]=${made.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...editor }, body: '{"caption":"In the hall"}' })
    await wait(1000); goOn()
    expect([await one, (await both).status]).toEqual(['saved', 200])
    for (const d of [original, made]) expect(await payload.findByID({ collection: 'media', id: d.id })).toMatchObject({ caption: 'In the hall', credit: d === made ? 'Studio' : null })
    await remove('media', made, original)
  })
  it('one gives an original a new file while another adds a picture made from it, of the same name: neither waits for ever, and the first hears the reason', async () => {
    const original = await add('original.jpg'), find = payload.db.find.bind(payload.db)
    // The second is in the middle of its save, just when it looks for a free name, when the first begins.
    let goOn = () => {}
    const begun = new Promise<void>((yes) => { vi.spyOn(payload.db, 'find').mockImplementation(async (asked) => {
      if (asked.collection === 'media' && asked.where && 'filename' in asked.where) { vi.mocked(payload.db.find).mockRestore(); yes(); await new Promise<void>((r) => { goOn = r }) }
      return find(asked) as never
    }) })
    const made = upload('media', 'hall.jpg', 'image/jpeg', await photograph(), { ...ready, provenance: 'ai-extended', sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'A new ground' }, editor)
    await begun
    const exchange = upload('media', 'hall.jpg', 'image/jpeg', await photograph(), {}, editor, original.id)
    await wait(1500); goOn()
    const both = [await made, await exchange]
    expect(both.map((r) => r.body.doc?.filename ?? r.body.errors?.[0].message)).toEqual(['hall.webp', 'This is the original of “hall.webp”, so its file stays as it is. Upload the new photograph as an item of its own.'])
    await remove('media', both[0].body.doc, original)
  })
  it('whoever has waited for four seconds is told so, and nothing of a file that came with it stays in storage', async () => {
    const one = await add('held.jpg'), holds = (await payload.db.beginTransaction())!
    await payload.update({ collection: 'media', id: one.id, data: { caption: 'In the hall' }, file: await jpeg('new.jpg'), req: { transactionID: holds } as never })
    const says = (status: number, errors?: { message: string }[]) => [status, errors?.[0].message]
    const others = [
      call(`/api/media/${one.id}`, { method: 'DELETE', headers: editor }).then(async (r) => says(r.status, ((await r.json()) as { errors?: { message: string }[] }).errors)),
      // Another file for the same entry, and a new photograph with the name that the first is about to have.
      ...[['other.jpg', one.id], ['new.jpg']].map(async ([name, onto]) => { const r = await upload('media', name as string, 'image/jpeg', await photograph(), ready, editor, onto as number); return says(r.status, r.body.errors) }),
    ]
    const heard = await Promise.all(others.map((o) => Promise.race([o, wait(12_000).then(() => 'still waits')])))
    await payload.db.commitTransaction(holds); await Promise.all(others)
    for (const h of heard) expect(h).toEqual([409, 'This is still being saved from somewhere else, so nothing was saved from this screen. Try once more in a moment.'])
    const now = await payload.findByID({ collection: 'media', id: one.id })
    expect(now).toMatchObject({ caption: 'In the hall', filename: 'new.webp' })
    expect(names()).toEqual([now.filename, ...Object.values(now.sizes ?? {}).map((s) => s.filename)].sort())
    await remove('media', one)
  })
})
