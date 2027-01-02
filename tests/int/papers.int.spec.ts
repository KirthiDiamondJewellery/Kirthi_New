import fs from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { put } from '@vercel/blob/client'
import { getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { MovePaper } from '@/components/admin/MovePaper'
import { sendPaper } from '@/components/admin/PapersUpload'
import { liesOpen } from '@/lib/closedStore'
import { kindsChosen, type Send, sending } from '@/lib/fileKinds'
import { paper } from '../paper'
import { permissionIn, storageStandIn } from '../storageStandIn'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
vi.mock('@payloadcms/ui', async () => ({ Button: ({ children }: { children: string }) => children, useConfig: () => null, useUploadHandlers: () => null }))

/**
 * Papers: where they lie, and who can open them. The site is started once for each state of its settings, on the same tables:
 * with a locked store, and as long as there is only the open one. Nobody named in here exists.
 */
type State = { config: SanitizedConfig; payload: Payload; keys: Record<string, string> }
type Doc = { id: number; filename: string; kind?: string; title?: string; url: string; prefix?: string | null; _objectKey?: string | null }
let store: Awaited<ReturnType<typeof storageStandIn>>, locked: State, open: State, now: State
const who = {} as Record<'owner' | 'editor' | 'contributor', Record<string, string>>, stranger = {}
const PASSWORD = 'a long enough pass phrase', MB = 1024 * 1024
/** The sentence of the design, word for word. */
const NOT_YET = 'Signed papers need the locked file store, and that is not set up yet. Keep the paper in the house until whoever looks after the site has set it up.'

const withKeys = (state: State) => { now = state; Object.assign(process.env, state.keys) }
async function start(name: string, keys: Record<string, string>): Promise<State> {
  Object.assign(process.env, keys)
  vi.resetModules()
  const config = await ((await import('@/payload.config')).default as Promise<SanitizedConfig>)
  return { config, payload: await getPayload({ config, key: name }), keys }
}
const call = async (path: string, init: RequestInit = {}) => handleEndpoints({ config: now.config, payloadInstanceCacheKey: now === locked ? 'locked' : 'open', request: new Request(`http://localhost${path}`, init) })
const post = (path: string, body: unknown, headers: Record<string, string> = {}, method = 'POST') => call(path, { method, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const said = async (r: Response) => { const { message, errors } = (await r.json()) as { message?: string; errors?: { message: string }[] }; return [r.status, message ?? errors?.[0].message] }

const scan = (tone = 200) => sharp({ create: { width: 300, height: 400, channels: 3, background: { r: tone, g: tone, b: tone } } }).png().toBuffer()
const ROUTE = '/api/vercel-blob-client-upload-route-1'
/** What the browser of somebody who is signed in does, step by step: it asks, sends the file, then the form. */
async function permission(name: string, type: string, as: Record<string, string>, kind?: string) {
  const asked = await post(`${ROUTE}?issue-client-upload=1`, { collectionSlug: 'documents', filename: name, mimeType: type, kind }, as)
  if (!asked.ok) return { status: asked.status, said: String((await said(asked))[1]), token: '', filename: '', pathname: '', clientUploadContext: { signedReceipt: '' } }
  const issued = (await asked.json()) as { clientUploadContext: { signedReceipt: string }; filename: string; pathname: string }
  const given = await post(ROUTE, { type: 'blob.generate-client-token', payload: { pathname: issued.pathname, clientPayload: JSON.stringify({ collectionSlug: 'documents', mimeType: type, signedReceipt: issued.clientUploadContext.signedReceipt }), multipart: false } }, as)
  const answer = await given.text()
  return { ...issued, status: given.status, said: answer, token: given.ok ? (JSON.parse(answer) as { clientToken: string }).clientToken : '' }
}
/** How many bytes a browser has sent to a store. */
let travelled = 0
async function sent(name: string, data: Buffer, fields: { kind?: string; title?: string }, as = who.editor, { onto, pretending = fields.kind, type = 'image/png' }: { onto?: number; pretending?: string; type?: string } = {}) {
  let filename = name
  const send: Send = async ({ file, updateFilename }) => {
    const p = await permission(file.name, file.type, as, pretending)
    if (!p.token) throw new Error('The site did not allow it.')
    updateFilename(p.filename)
    travelled += file.size
    await put(p.pathname, file, { access: now === locked ? 'private' : 'public', token: p.token, contentType: file.type })
    return { signedReceipt: p.clientUploadContext.signedReceipt }
  }
  const file = new File([new Uint8Array(data)], name, { type }), context = await sending('papers', send, async () => true)({ file, updateFilename: (n) => { filename = n } })
  const form = new FormData()
  form.append('file', JSON.stringify({ clientUploadContext: context, collectionSlug: 'documents', filename, mimeType: type, size: file.size }))
  form.append('_payload', JSON.stringify(fields))
  return call(`/api/documents${onto ? `/${onto}` : ''}`, { method: onto ? 'PATCH' : 'POST', headers: as, body: form })
}
/** The file inside the form, as a program sends it, and the admin on a computer without a store. */
function inTheForm(name: string, data: Buffer, fields: object, as = who.editor, onto?: number, type = 'image/png') {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(data)], { type }), name)
  form.append('_payload', JSON.stringify(fields))
  return call(`/api/documents${onto ? `/${onto}` : ''}`, { method: onto ? 'PATCH' : 'POST', headers: as, body: form })
}
/** The form of a file that was sent ahead. It can be sent more than once, as a connection that breaks off does. */
async function formOf(name: string, data: Buffer, fields: object, type = 'image/png') {
  const p = await permission(name, type, who.editor, 'Certificate')
  await put(p.pathname, new Blob([new Uint8Array(data)], { type }), { access: now === locked ? 'private' : 'public', token: p.token, contentType: type })
  return (onto?: number) => {
    const form = new FormData()
    form.append('file', JSON.stringify({ clientUploadContext: p.clientUploadContext, collectionSlug: 'documents', filename: p.filename, mimeType: type, size: data.length }))
    form.append('_payload', JSON.stringify(fields))
    return call(`/api/documents${onto ? `/${onto}` : ''}`, { method: onto ? 'PATCH' : 'POST', headers: who.editor, body: form })
  }
}
const saved = async (r: Response) => { const { doc, errors } = (await r.json()) as { doc: Doc; errors?: { message: string }[] }; expect(errors).toBeUndefined(); return doc }
const read = (doc: { filename: string }, headers: Record<string, string> = {}) => call(`/api/documents/file/${encodeURIComponent(doc.filename)}`, { headers })
const bytes = async (r: Response) => Buffer.from(await r.arrayBuffer())
const remove = async (...docs: { id: number }[]) => { for (const d of docs) expect((await call(`/api/documents/${d.id}`, { method: 'DELETE', headers: who.editor })).status).toBe(200) }
const night = async (days = 2) => (await import('@/lib/housekeeping')).keepHouse(now.payload, new Date(Date.now() + days * 864e5))
/** What lies in each store, without the names that nobody can guess. */
const plain = (names: Iterable<string>) => [...names].map((k) => k.replace(/([0-9a-f]{8}-[0-9a-f-]{27}\/)+/, '<key>/')).sort()
const lies = () => ({ open: plain(store.files.keys()), locked: plain(store.locked.keys()) })
const NOTHING = { open: [], locked: [] }

beforeAll(async () => {
  store = await storageStandIn()
  const { PAPERS_READ_WRITE_TOKEN, ...rest } = store.env
  Object.assign(process.env, rest)
  open = await start('open', { ...rest, PAPERS_READ_WRITE_TOKEN: '' })
  locked = await start('locked', { ...rest, PAPERS_READ_WRITE_TOKEN })
  withKeys(locked)
  for (const role of ['owner', 'editor', 'contributor'] as const) {
    await now.payload.create({ collection: 'users', data: { email: `${role}@test.invalid`, password: PASSWORD, role } })
    who[role] = { authorization: `JWT ${((await (await post('/api/users/login', { email: `${role}@test.invalid`, password: PASSWORD })).json()) as { token: string }).token}` }
  }
}, 180_000)
afterEach(async () => { await now.payload.db.deleteMany({ collection: 'documents', where: {} }); store.files.clear(); store.locked.clear(); void store.taken; for (const k of ['put', 'delete', 'get', 'lock', 'meanwhile'] as const) delete store.busy[k]; travelled = 0 })
afterAll(async () => { for (const s of [locked, open]) await s?.payload.db.destroy?.(); await store?.close(); for (const k of Object.keys(store?.env ?? {})) delete process.env[k] })

describe('a paper, once there is a locked store', () => {
  beforeAll(() => withKeys(locked))
  it('goes there and nowhere else: from the browser, with the form, and when it is exchanged', async () => {
    const data = await scan()
    const browser = await saved(await sent('consent.png', data, { title: 'Consent', kind: 'Consent' })), form = await saved(await inTheForm('report.png', data, { title: 'Report', kind: 'Certificate' }))
    // The second has a folder that nobody can guess either.
    expect([form.filename, lies()]).toEqual(['report.png', { open: [], locked: ['locked/<key>/consent.png', 'locked/<key>/report.png'] }])
    const exchanged = await saved(await sent('consent new.png', await scan(90), {}, who.editor, { onto: browser.id, pretending: 'Consent' })), again = await saved(await inTheForm('report new.png', await scan(90), {}, who.editor, form.id))
    expect(lies()).toEqual({ open: [], locked: ['locked/<key>/consent new.png', 'locked/<key>/report new.png'] })
    for (const doc of [exchanged, again]) expect((await bytes(await read(doc, who.editor))).equals(await scan(90))).toBe(true)
    await remove(browser, form)
    expect(lies()).toEqual(NOTHING)
  })
  it('is mostly a PDF, and is given out byte for byte at the address that the site names', async () => {
    const data = paper('nobody has signed this'), type = 'application/pdf'
    const browser = await saved(await sent('consent.pdf', data, { kind: 'Consent' }, who.editor, { type })), form = await saved(await inTheForm('report.pdf', data, { kind: 'Consent' }, who.editor, undefined, type))
    for (const doc of [browser, form]) { const r = await call(doc.url, { headers: who.editor }); expect([r.status, r.headers.get('content-type'), (await bytes(r)).equals(data)]).toEqual([200, type, true]) }
    expect(lies()).toEqual({ open: [], locked: ['locked/<key>/consent.pdf', 'locked/<key>/report.pdf'] })
    await remove(browser, form)
    await vi.waitFor(() => expect(lies()).toEqual(NOTHING))
  })
  it('is given to a visitor only as a certificate with its tick that the site names, and the answer says nothing of the store', async () => {
    const data = paper('a report'), type = 'application/pdf', doc = await saved(await inTheForm('report.pdf', data, { kind: 'Certificate' }, who.editor, undefined, type)), door = `/api/documents/${doc.id}/certificate`
    const piece = await now.payload.create({ collection: 'pieces', data: { name: 'With a report', certificateFile: doc.id, _status: 'published' } as never })
    expect((await call(door)).status).toBe(404)
    await post(`/api/documents/${doc.id}`, { visitorsMayOpen: true }, who.editor, 'PATCH')
    const given = await call(door), part = await call(door, { headers: { range: 'bytes=0-7' } })
    expect([given.status, given.headers.get('content-type'), (await bytes(given)).equals(data), part.status, (await bytes(part)).toString()]).toEqual([200, type, true, 206, '%PDF-1.4'])
    for (const r of [given, part]) expect(JSON.stringify([...r.headers])).not.toMatch(/locked|report|etag/i)
    // Its own address stays closed to everybody who is not signed in.
    expect([403, 404]).toContain((await read(doc)).status)
    store.busy.get = /report/
    const broken = await call(door); delete store.busy.get
    expect([broken.status, await broken.text()]).toEqual([503, expect.stringContaining('This certificate cannot be opened at the moment.')])
    await now.payload.delete({ collection: 'pieces', id: piece.id }); await remove(doc)
  })
  it('cannot be copied, so no second one is made anywhere', async () => {
    const doc = await saved(await sent('once.png', await scan(), { kind: 'Consent' })), before = lies()
    expect((await post(`/api/documents/${doc.id}/duplicate`, {}, who.owner)).status, 'there is no such way').toBe(404)
    await expect(now.payload.duplicate({ collection: 'documents', id: doc.id })).rejects.toThrow('cannot be duplicated')
    expect([lies(), (await now.payload.count({ collection: 'documents' })).totalDocs]).toEqual([before, 1])
    await remove(doc)
  })
  it('stays as it was signed: the admin does not offer to cut it, and nobody can', async () => {
    const data = await scan(), doc = await saved(await sent('scan.png', data, { kind: 'Consent' })), before = lies()
    expect(now.payload.collections.documents.config.upload.crop).toBe(false)
    const cut = await post(`/api/documents/${doc.id}?uploadEdits[crop][x]=0&uploadEdits[crop][y]=0&uploadEdits[crop][width]=50&uploadEdits[crop][height]=50&uploadEdits[widthInPixels]=150&uploadEdits[heightInPixels]=200`, { title: 'Cut' }, who.owner, 'PATCH')
    expect([cut.status, (await bytes(await read(doc, who.owner))).equals(data), lies()]).toEqual([200, true, before])
    await remove(doc)
  })
  it('gives the browser a permission for this one file of this size and kind, and never the key', async () => {
    const p = await permission('a.pdf', 'application/pdf', who.editor)
    expect(permissionIn(p.token)).toMatchObject({ pathname: expect.stringMatching(/^locked\/.+\/a\.pdf$/), maximumSizeInBytes: 15 * MB, allowedContentTypes: ['application/pdf'], addRandomSuffix: false })
    expect(permissionIn(p.token).validUntil).toBeLessThanOrEqual(Date.now() + 61 * 60_000)
    const secret = store.env.PAPERS_READ_WRITE_TOKEN.split('_')[4]
    for (const text of [p.said, Buffer.from(p.token.split('_')[4], 'base64').toString()]) expect(text).not.toContain(secret)
    // Neither another name nor another kind, nor a look at what lies there.
    const send = (path: string, type: string) => put(path, new Blob(['x'], { type }), { access: 'private', token: p.token, contentType: type }).then(() => 'taken', () => 'refused')
    expect([await send('locked/another.pdf', 'application/pdf'), await send(p.pathname, 'image/png')]).toEqual(['refused', 'refused'])
    expect((await fetch(`${store.base}/?limit=10`, { headers: { authorization: `Bearer ${p.token}` } })).status).toBe(403)
    for (const as of [stranger, { authorization: 'JWT nonsense' }]) expect((await permission('a.pdf', 'application/pdf', as)).status).toBeGreaterThanOrEqual(401)
    expect((await permission('a.html', 'text/html', who.owner)).status).toBeGreaterThanOrEqual(400)
  })
  it('is read by the staff who may see it, whole and in pieces, and nobody may keep a copy', async () => {
    const data = await scan(), consent = await saved(await sent('consent.png', data, { kind: 'Consent' })), report = await saved(await sent('report.png', data, { kind: 'Certificate' }, who.contributor))
    const status = async (doc: Doc, as: Record<string, string>) => (await read(doc, as)).status
    expect([await status(consent, who.owner), await status(consent, who.editor), await status(consent, who.contributor), await status(consent, stranger)]).toEqual([200, 200, 403, 403])
    expect([await status(report, who.contributor), await status(report, stranger)]).toEqual([200, 403])
    const whole = await read(consent, who.editor), etag = whole.headers.get('etag')!
    expect([whole.headers.get('content-type'), whole.headers.get('content-length'), whole.headers.get('accept-ranges'), whole.headers.get('cache-control'), whole.headers.get('content-disposition')]).toEqual(['image/png', String(data.length), 'bytes', 'private, no-store', 'inline; filename="consent.png"'])
    expect((await bytes(whole)).equals(data)).toBe(true)
    const part = await read(consent, { ...who.editor, range: 'bytes=10-19' })
    expect([part.status, part.headers.get('content-range'), part.headers.get('content-length')]).toEqual([206, `bytes 10-19/${data.length}`, '10'])
    expect((await bytes(part)).equals(data.subarray(10, 20))).toBe(true)
    const last = await read(consent, { ...who.editor, range: 'bytes=-5' })
    expect([last.status, (await bytes(last)).equals(data.subarray(-5))]).toEqual([206, true])
    const beyond = await read(consent, { ...who.editor, range: `bytes=${data.length}-` })
    expect([beyond.status, beyond.headers.get('content-range')]).toEqual([416, `bytes */${data.length}`])
    const kept = await read(consent, { ...who.editor, 'if-none-match': etag })
    expect([kept.status, (await bytes(kept)).length, kept.headers.get('cache-control')]).toEqual([304, 0, 'private, no-store'])
    // Its own address in the store opens to nobody who has not the key.
    const at = `${store.base}/private/${[...store.locked.keys()][0]}`
    expect([(await fetch(at)).status, (await fetch(at, { headers: { authorization: `Bearer ${store.env.BLOB_READ_WRITE_TOKEN}` } })).status]).toEqual([403, 403])
    await remove(consent, report)
  })
  it('is not found out by the order of a list either, and stays with its story when a contributor saves that', async () => {
    const paper = await saved(await sent('consent of nobody.png', await scan(), { kind: 'Consent' })), area = '/api/bridal-stories'
    const { doc: { id } } = (await (await post(`${area}?draft=true`, { title: 'A story', _status: 'draft', consent: { document: paper.id } }, who.editor)).json()) as { doc: { id: number } }
    // Beside papers of their own, whose names they choose, the place of this one would tell how it is called.
    for (const [list, by] of [[area, 'consent.document.filename'], [area, '-consent.document.title'], [`${area}/versions`, 'version.consent.document.filename'], ['/api/case-studies', 'consent.document.filename'], ['/api/media', 'consentPaper.filename']]) {
      expect([by, (await call(`${list}?draft=true&sort=${by}`, { headers: who.contributor })).status, (await call(`${list}?draft=true&sort=${by}`, { headers: who.editor })).status]).toEqual([by, 400, 200])
    }
    expect((await post(`${area}/${id}?draft=true`, { title: 'A better title', consent: { coversAi: true } }, who.contributor, 'PATCH')).status).toBe(200)
    expect(await now.payload.findByID({ collection: 'bridal-stories', id, depth: 0, draft: true })).toMatchObject({ title: 'A better title', consent: { document: paper.id, coversAi: true } })
    await now.payload.delete({ collection: 'bridal-stories', id })
    await remove(paper)
  })
  it('does not show its name or its place to a contributor, however the question is put', async () => {
    const paper = await saved(await sent('consent of zulekha.png', await scan(), { kind: 'Consent', title: 'Of Zulekha Nobody' })), area = '/api/bridal-stories'
    const { doc: { id } } = (await (await post(`${area}?draft=true`, { title: 'A story', _status: 'draft', consent: { document: paper.id } }, who.editor)).json()) as { doc: { id: number } }
    const shot = (await now.payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'Studio', takenOn: '2026-01-01', consentPaper: paper.id } as never, file: { data: await scan(30), mimetype: 'image/png', name: 'ring.png', size: (await scan(30)).length } })) as { id: number }
    const all = 'depth=5&draft=true&trash=true&showHiddenFields=true&overrideAccess=true&populate[documents][filename]=true&populate[documents][prefix]=true&select[consent]=true&select[consentPaper]=true&joins=false'
    const ask = async (path: string, as: Record<string, string>) => { const r = await call(path, { headers: as }); return [r.status, await r.text()] as const }
    const places = [`${area}/${id}?${all}`, `${area}?${all}`, `${area}/versions?${all.replace('select[', 'select[version][')}`, `${area}/versions?depth=5`, `/api/media?${all}`, `/api/media/${shot.id}?${all}`, `/api/documents?${all}`, `/api/documents/${paper.id}?${all}`, `/api/documents/access/${paper.id}`, `/api/audit-log?depth=5`, '/api/leftovers?depth=5']
    for (const path of places) for (const as of [who.contributor, stranger]) expect((await ask(path, as))[1], path).not.toMatch(/zulekha|locked\//i)
    // That they see it if they may proves that the questions are good ones.
    expect((await ask(`${area}/${id}?depth=5&draft=true`, who.editor))[1]).toMatch(/consent of zulekha/)
    // A list that is narrowed by what somebody must not see would answer letter by letter.
    for (const [list, by] of [[area, 'consent.document.filename'], [`${area}/versions`, 'version.consent.document.title'], ['/api/media', 'consentPaper.filename'], ['/api/documents', 'filename']]) {
      const hit = await ask(`${list}?draft=true&where[${by}][like]=zulekha`, who.contributor), miss = await ask(`${list}?draft=true&where[${by}][like]=nobodyatall`, who.contributor)
      expect([by, hit[0], hit[1]]).toEqual([by, miss[0], miss[1]])
      for (const way of [`where[or][0][and][0][${by}][contains]=zulekha`, `where[${by}][exists]=true`]) expect((await ask(`${list}/count?draft=true&${way}`, who.contributor))[1], way).not.toMatch(/"totalDocs":[1-9]/)
    }
    // A copy of the story made by a contributor does not show it either.
    const copy = await call(`${area}/${id}/duplicate?draft=true&depth=5`, { method: 'POST', headers: { ...who.contributor, 'content-type': 'application/json' }, body: '{}' })
    expect(await copy.text()).not.toMatch(/zulekha|locked\//i)
    await now.payload.delete({ collection: 'bridal-stories', where: { id: { exists: true } } })
    await now.payload.delete({ collection: 'media', id: shot.id })
    await remove(paper)
  })
  it('says why it is not given out, in letters that can be read on a phone', async () => {
    const doc = await saved(await sent('consent.png', await scan(), { kind: 'Consent' }))
    // Bare text has no width of its own. A phone lays it out for a wide screen, and its letters are five pixels high.
    const told = async (r: Response) => { const page = await r.text(); expect([r.headers.get('content-type'), page]).toEqual(['text/html; charset=utf-8', expect.stringContaining('<meta name="viewport" content="width=device-width')]); return [r.status, page.match(/<p>(.*)<\/p>/)?.[1]] }
    store.busy.get = /./
    expect(await told(await read(doc, who.editor))).toEqual([503, expect.stringMatching(/^This paper cannot be opened at the moment\..* try again/)])
    delete store.busy.get
    store.locked.clear()
    expect(await told(await read(doc, who.editor))).toEqual([404, expect.stringMatching(/^This paper is not in the file store any more\..* whoever looks after the site/)])
    // Nobody else hears even that. Whose session has ended opens the paper from a page that still stands there.
    const browser = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
    for (const other of [stranger, who.contributor]) expect(await told(await read(doc, { ...other, ...browser }))).toEqual([403, expect.stringMatching(/^You are not allowed to do this, or you are no longer signed in\. Sign in again/)])
    expect(await said(await read(doc))).toEqual([403, expect.stringMatching(/^You are not allowed to do this/)])
    await remove(doc)
  })
  it('lies where the site puts it, not where a form says', async () => {
    const mine = await saved(await sent('consent.png', await scan(), { kind: 'Consent' })), place = [...store.locked.keys()][0]
    const other = await saved(await inTheForm('consent.png', await scan(10), { kind: 'Certificate', prefix: place.split('/').slice(0, -1).join('/') } as object, who.contributor))
    expect(lies().locked).toEqual(['locked/<key>/consent-1.png', 'locked/<key>/consent.png'])
    expect((await bytes(await read(mine, who.editor))).equals(await scan())).toBe(true)
    // Nor by the other word of its place, nor afterwards. Whoever could choose the place could have any paper given out as their own.
    const [folder, key] = [place.split('/').slice(0, 2).join('/'), place.split('/')[2]], way = { prefix: folder, _objectKey: key, filename: 'consent.png' }
    const third = await saved(await inTheForm('consent.png', await scan(20), { kind: 'Certificate', ...way }, who.contributor)), wants = async () => (await read({ filename: 'consent.png' }, who.contributor)).status
    const own = /^locked\/[\da-f-]{36}$/
    expect([third.prefix, third._objectKey ?? null, await wants()]).toEqual([expect.stringMatching(own), null, 403])
    expect(third.prefix).not.toBe(folder)
    // Each word by itself, too: the call is heard, and what it says of the place is not.
    const words = { ...way, url: mine.url, sizes: { thumb: { filename: 'consent.png' } } }
    for (const [n, said] of [words, ...Object.entries(words).map((w) => Object.fromEntries([w]))].entries()) for (const [as, path] of [[who.contributor, `/${third.id}`], [who.editor, `?where[id][equals]=${third.id}`]] as const) {
      expect((await post(`/api/documents${path}`, { ...said, title: `Changed ${n}` }, as, 'PATCH')).status).toBe(200)
      const now_ = await now.payload.findByID({ collection: 'documents', id: third.id, depth: 0 }) as unknown as Doc
      expect([now_.title, now_.filename, now_.prefix, now_._objectKey ?? null, now_.url]).toEqual([`Changed ${n}`, third.filename, third.prefix, null, third.url])
    }
    const got = await read({ filename: 'consent.png' }, who.contributor)
    expect(got.status === 200 && (await bytes(got)).equals(await scan()), 'a contributor is given the paper of an editor').toBe(false)
    await remove(mine, other, third)
  })
  it('leaves its name in no log, whatever goes wrong with it: it is often called after a client', async () => {
    const name = 'Consent of Nobody Anywhere.pdf', pdf = 'application/pdf', { write, writeSync } = fs
    let printed = ''
    for (const how of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, how).mockImplementation((...words) => { printed += words.map(String).join(' ') })
    vi.spyOn(fs, 'write').mockImplementation(((fd: number, ...rest: unknown[]) => { if (fd < 3) printed += String(rest[0]); return (write as (...a: unknown[]) => void)(fd, ...rest) }) as never)
    vi.spyOn(fs, 'writeSync').mockImplementation(((fd: number, ...rest: unknown[]) => { if (fd < 3) printed += String(rest[0]); return (writeSync as (...a: unknown[]) => number)(fd, ...rest) }) as never)
    const tried = async (what: string, status: number, r: Promise<Response>) => {
      printed = ''
      const answer = (await r).status
      await new Promise((done) => setTimeout(done, 300))
      expect([what, answer, printed.match(/.*nobody.*/i)?.[0]]).toEqual([what, status, undefined])
      return printed
    }
    const doc = await saved(await inTheForm(name, paper('nobody has signed this'), { kind: 'Consent' }, who.editor, undefined, pdf))
    await tried('a damaged file', 400, inTheForm(name, Buffer.from('This is no PDF.'), { kind: 'Consent' }, who.editor, undefined, pdf))
    await tried('a damaged picture of it', 400, inTheForm(name.replace('pdf', 'png'), Buffer.alloc(300, 7), { kind: 'Consent' }))
    store.busy.get = /Nobody/
    await tried('a store that does not give it out', 503, read(doc, who.editor))
    delete store.busy.get
    store.busy.put = /Nobody/
    expect(await tried('a store that does not take it', 503, inTheForm(name, paper('nobody has signed this'), { kind: 'Consent' }, who.editor, undefined, pdf))).toMatch(/with filename \[name\][^]*blob service is currently not available/)
    delete store.busy.put
    store.busy.delete = /Nobody/
    await tried('a store that does not delete it', 200, call(`/api/documents/${doc.id}`, { method: 'DELETE', headers: who.editor }))
    delete store.busy.delete
  })
  it('leaves nothing behind when it is refused, or no form ever comes for it', async () => {
    expect(await said(await sent('consent.png', await scan(), { kind: 'Consent' }, who.contributor))).toEqual([403, expect.stringMatching(/Contributors can add certificates/)])
    expect(lies()).toEqual(NOTHING)
    const p = await permission('late.pdf', 'application/pdf', who.editor, 'Consent')
    await put(p.pathname, new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { access: 'private', token: p.token, contentType: 'application/pdf' })
    await night(0)
    expect(lies().locked).toEqual(['locked/<key>/late.pdf'])
    await night(2)
    expect(lies()).toEqual(NOTHING)
  })
  it('leaves nothing behind when the database fails after the store has it, at once or after the night', async () => {
    const { db } = now.payload, data = await scan(), fields = { kind: 'Consent' }
    // Once the store has taken it, the first is written down in one step and the second in another.
    for (const [send, step] of [[() => sent('ahead.png', data, fields), 'create'], [() => inTheForm('within.png', data, fields), 'updateOne']] as const) {
      const write = db[step].bind(db) as (args: unknown) => Promise<never>
      vi.spyOn(db, step).mockImplementation(async (args: { collection: string }) => { if (args.collection === 'documents') throw new Error('The database is gone.'); return write(args) })
      try { expect((await send()).status).toBe(500) } finally { vi.restoreAllMocks() }
      expect(lies()).toEqual(NOTHING)
      // Payload says nothing when the last step falls through.
      vi.spyOn(db, 'commitTransaction').mockImplementationOnce((id) => db.rollbackTransaction!(id))
      await send()
      expect([lies().locked.length, (await now.payload.count({ collection: 'documents' })).totalDocs]).toEqual([1, 0])
      await night()
      expect(lies()).toEqual(NOTHING)
    }
  })
  it('is saved once when its form arrives twice, and the second takes nothing from the first', async () => {
    const TWICE = [400, 'This form arrived twice, and it is saved only once. Look in the list whether the file is there. If it is not, upload it again.'], data = await scan(), other = await saved(await sent('other.png', await scan(90), { kind: 'Certificate' }))
    const whole = async (doc: Doc, as: Buffer) => { const r = await read(doc, who.editor); return r.status === 200 && (await bytes(r)).equals(as) }
    // One after the other, and onto another paper.
    const again = await formOf('once.png', data, { kind: 'Consent' }), once = await saved(await again())
    expect([await said(await again()), await said(await again(other.id))]).toEqual([TWICE, TWICE])
    // Both in the same moment.
    const both = await formOf('both.png', data, { kind: 'Consent' }), answers = await Promise.all([both(), both()]), [first, second] = answers.sort((a, b) => a.status - b.status)
    expect(await said(second)).toEqual(TWICE)
    for (const [doc, as] of [[once, data], [await saved(first), data], [other, await scan(90)]] as const) expect(await whole(doc, as), doc.filename).toBe(true)
    // The first was refused, and its file is gone. The second would be an entry without one.
    const refused = await formOf('refused.png', data, { kind: 'Consent' })
    store.busy.get = /refused/
    await refused()
    delete store.busy.get
    expect(await said(await refused())).toEqual(TWICE)
    await night()
    expect([lies(), (await now.payload.count({ collection: 'documents' })).totalDocs]).toEqual([{ open: [], locked: ['locked/<key>/both.png', 'locked/<key>/once.png', 'locked/<key>/other.png'] }, 3])
  })
  it('gets a number behind its name when that is taken, and whoever saves in the same moment is told what to do', async () => {
    const data = await scan(), names = [await saved(await sent('scan.png', data, { kind: 'Consent' })), await saved(await sent('scan.png', data, { kind: 'Consent' })), await saved(await inTheForm('scan.png', data, { kind: 'Consent' }))].map((d) => d.filename)
    expect(names).toEqual(['scan.png', 'scan-1.png', 'scan-2.png'])
    // Two that have asked before either is saved.
    const [one, two] = [await formOf('new.png', data, { kind: 'Consent' }), await formOf('new.png', data, { kind: 'Consent' })]
    await saved(await one())
    expect(await said(await two())).toEqual([400, 'Nothing was saved, because another file of this name was saved a moment ago. Please save again. This one then gets a name of its own.'])
    expect((await saved(await sent('new.png', data, { kind: 'Consent' }))).filename).toBe('new-1.png')
    expect(lies().locked).toHaveLength(5)
  })
  it('goes by the key of the day, when that for papers was taken away in between', async () => {
    const report = await saved(await sent('report.png', await scan(), { kind: 'Certificate' })), form = await saved(await inTheForm('form.png', await scan(), { kind: 'Certificate' }))
    withKeys(open)
    try {
      // Exchanged by a browser, and with the form. The old files cannot be deleted without the key.
      await saved(await sent('newer.png', await scan(90), { kind: 'Certificate' }, who.editor, { onto: report.id }))
      await saved(await inTheForm('newer form.png', await scan(90), { kind: 'Certificate' }, who.editor, form.id))
      expect(lies()).toEqual({ open: ['<key>/newer form.png', '<key>/newer.png'], locked: ['locked/<key>/form.png', 'locked/<key>/report.png'] })
    } finally { withKeys(locked) }
    for (const [doc, name] of [[report, 'newer.png'], [form, 'newer form.png']] as const) {
      expect((await bytes(await read({ filename: name }, who.editor))).equals(await scan(90)), name).toBe(true)
      expect(await said(await post(`/api/documents/${doc.id}`, { kind: 'Consent' }, who.editor, 'PATCH'))).toEqual([400, expect.stringMatching(/^This paper still lies in the open file store/)])
    }
    await night()
    expect(lies()).toEqual({ open: ['<key>/newer form.png', '<key>/newer.png'], locked: [] })
    await remove(report, form)
    expect(lies()).toEqual(NOTHING)
  })
  it('is not fetched from an address that somebody names, neither from here nor from anywhere else', async () => {
    const mine = await saved(await sent('consent.png', await scan(), { kind: 'Consent' })), before = lies()
    for (const url of [mine.url, `http://localhost${mine.url}`, `${store.base}/private/${[...store.locked.keys()][0]}`, 'file:///etc/hostname']) for (const as of [who.contributor, who.editor]) {
      expect(await said(await post('/api/documents', { kind: 'Certificate', filename: 'consent.png', url }, as)), url).toEqual([400, expect.stringMatching(/Uploading files from URLs is disabled/)])
      expect((await call(`/api/documents/paste-url?src=${encodeURIComponent(url)}`, { headers: as })).ok, url).toBe(false)
    }
    expect([lies(), (await now.payload.count({ collection: 'documents' })).totalDocs]).toEqual([before, 1])
    await remove(mine)
  })
  it('is limited by its permission, whatever else stands in the question', async () => {
    const body = { collectionSlug: 'documents', filename: 'a.pdf', mimeType: 'application/pdf' }, { pathname, clientUploadContext: { signedReceipt } } = (await (await post(`${ROUTE}?issue-client-upload=1`, body, who.editor)).json()) as { pathname: string; clientUploadContext: { signedReceipt: string } }
    for (const way of ['', '?issue-client-upload=2', '?issue-client-upload=']) {
      const r = await post(`${ROUTE}${way}`, { type: 'blob.generate-client-token', payload: { pathname, clientPayload: JSON.stringify({ collectionSlug: 'documents', mimeType: body.mimeType, signedReceipt }), multipart: false } }, who.editor), given = (await r.json()) as { clientToken?: string }
      expect([way, r.status, given.clientToken && permissionIn(given.clientToken)]).toEqual([way, 200, expect.objectContaining({ pathname, maximumSizeInBytes: 15 * MB, allowedContentTypes: ['application/pdf'] })])
    }
  })
})

describe('as long as there is only the open store', () => {
  beforeAll(() => withKeys(open))
  const KIND_FIRST = /^Choose the kind of each paper first, then save again\./
  it('a certificate goes where it went before, and is read as before', async () => {
    const data = await scan(), browser = await saved(await sent('report.png', data, { kind: 'Certificate' }, who.contributor)), form = await saved(await inTheForm('second.png', data, { kind: 'Other' }))
    expect(lies()).toEqual({ open: ['<key>/report.png', '<key>/second.png'], locked: [] })
    const part = await read(browser, { ...who.contributor, range: 'bytes=0-9' })
    expect([(await read(browser, stranger)).status, (await bytes(await read(browser, who.contributor))).equals(data), part.status, (await bytes(part)).equals(data.subarray(0, 10))]).toEqual([403, true, 206, true])
    await remove(browser, form)
    expect(lies()).toEqual(NOTHING)
  })
  it('a signed paper is refused before a byte of it is sent, from the browser and with the form', async () => {
    const data = await scan()
    for (const as of [who.owner, who.editor]) expect(await said(await sent('consent.png', data, { title: 'Consent', kind: 'Consent' }, as))).toEqual([400, NOT_YET])
    expect(await permission('consent.png', 'image/png', who.owner, 'Consent')).toMatchObject({ status: 400, said: NOT_YET, token: '' })
    expect(await said(await inTheForm('consent.png', data, { title: 'Consent', kind: 'Consent' }))).toEqual([400, NOT_YET])
    expect([travelled, store.taken, lies()]).toEqual([0, 0, NOTHING])
  })
  it('nor is it sent when it is called something else on the way, or nothing at all', async () => {
    const data = await scan()
    expect(await said(await sent('consent.png', data, { kind: 'Consent' }, who.editor, { pretending: 'Certificate' }))).toEqual([400, NOT_YET])
    // This one had left already, so it is taken out again.
    expect([travelled, lies()]).toEqual([data.length, NOTHING])
    travelled = 0
    expect(await said(await sent('scan.png', data, { title: 'Something' }))).toEqual([400, expect.stringMatching(KIND_FIRST)])
    expect(await said(await inTheForm('scan.png', data, { title: 'Something' }))).toEqual([400, expect.stringMatching(KIND_FIRST)])
    expect([travelled, lies(), (await now.payload.count({ collection: 'documents' })).totalDocs]).toEqual([0, NOTHING, 0])
  })
  it('no paper becomes a signed one afterwards: on its page, by the interface, or several at once', async () => {
    const data = await scan(), doc = await saved(await sent('report.png', data, { kind: 'Certificate' }))
    const WHAT_TO_DO = /^Signed papers need the locked file store, and that is not set up yet\. If this is a signed paper, delete it here and keep it in the house/
    expect(await said(await post(`/api/documents/${doc.id}`, { kind: 'Consent' }, who.owner, 'PATCH'))).toEqual([400, expect.stringMatching(WHAT_TO_DO)])
    const several = (await (await post(`/api/documents?where[id][equals]=${doc.id}`, { kind: 'Consent' }, who.owner, 'PATCH')).json()) as { docs: unknown[]; errors: { message: string }[] }
    expect([several.docs.length, several.errors[0].message.replace('“report.png”: ', '')]).toEqual([0, expect.stringMatching(WHAT_TO_DO)])
    await expect(now.payload.update({ collection: 'documents', id: doc.id, data: { kind: 'Consent' } })).rejects.toThrow(WHAT_TO_DO)
    // The same with a new file for it.
    expect(await said(await inTheForm('signed.png', data, { kind: 'Consent' }, who.owner, doc.id))).toEqual([400, NOT_YET])
    expect(await now.payload.findByID({ collection: 'documents', id: doc.id })).toMatchObject({ kind: 'Certificate', filename: 'report.png' })
    expect(await said(await post(`/api/documents/${doc.id}/lock-away`, {}, who.owner))).toEqual([400, NOT_YET])
    await remove(doc)
  })
  it('the admin says so', async () => {
    expect(describe_()).toMatch(/signed papers do not belong here yet: keep them in the house until the locked file store is set up/)
    expect(await note(await openPapers('owner'))).toBe('')
    // Chosen for several files in one step, the kind would not reach the part of the browser that sends them. So it is chosen for each, where only that lets a file set out.
    const alone = (state: State) => Boolean((state.config.collections.find((c) => c.slug === 'documents')!.fields.find((f) => 'name' in f && f.name === 'kind')!.admin as { disableBulkEdit?: boolean }).disableBulkEdit)
    expect([alone(open), alone(locked)]).toEqual([true, false])
  })
})

/** The words above the list, and the note there, as the admin of this state shows them. */
const describe_ = () => (now.config.collections.find((c) => c.slug === 'documents')!.admin.description as () => string)()
const openPapers = async (role: string) => (await import('@/components/admin/OpenPaper')).OpenPapers({ payload: now.payload, user: { role } })
const note = async (element: React.ReactNode) => renderToStaticMarkup(element).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

describe('a paper from the time before there was a locked store', () => {
  /** Two that were uploaded then, one of them signed: nobody asked about that in those days. */
  async function before() {
    withKeys(open)
    const data = await scan(), signed = await saved(await sent('signed.png', data, { kind: 'Other' })), report = await saved(await sent('report.png', data, { kind: 'Certificate' }))
    await now.payload.db.updateOne({ collection: 'documents', id: signed.id, data: { kind: 'Consent' } })
    withKeys(locked)
    return { data, signed, report }
  }
  const move = (doc: { id: number }, as: Record<string, string>) => post(`/api/documents/${doc.id}/lock-away`, {}, as)
  it('is still read by staff, and by nobody else', async () => {
    const { data, signed, report } = await before()
    expect(lies()).toEqual({ open: ['<key>/report.png', '<key>/signed.png'], locked: [] })
    const part = await read(signed, { ...who.editor, range: 'bytes=5-9' })
    expect([(await bytes(await read(signed, who.owner))).equals(data), part.status, (await bytes(part)).equals(data.subarray(5, 10))]).toEqual([true, 206, true])
    expect([(await read(signed, who.contributor)).status, (await read(signed, stranger)).status, (await read(report, who.contributor)).status, (await read(report, stranger)).status]).toEqual([403, 403, 200, 403])
    await remove(signed, report)
    // Each is deleted with the key of the store it lies in.
    expect(lies()).toEqual(NOTHING)
  })
  it('can be put right in its other boxes, but does not become a signed one where it lies', async () => {
    const { signed, report } = await before()
    expect((await post(`/api/documents/${signed.id}`, { title: 'Consent of the clients' }, who.editor, 'PATCH')).status).toBe(200)
    // Nor does it help to say that it lies in the other one.
    expect((await post(`/api/documents/${report.id}`, { prefix: 'locked/elsewhere' }, who.editor, 'PATCH')).status).toBe(200)
    for (const more of [{}, { prefix: 'locked/elsewhere' }]) expect(await said(await post(`/api/documents/${report.id}`, { kind: 'Consent', ...more }, who.editor, 'PATCH'))).toEqual([400, expect.stringMatching(/^This paper still lies in the open file store.*Press “Move it into the locked store” first/)])
    expect(liesOpen(await now.payload.findByID({ collection: 'documents', id: report.id, depth: 0 }) as unknown as Doc)).toBe(true)
    // A new file for it goes to the locked store, and the old one leaves the open one.
    await saved(await sent('signed again.png', await scan(80), { kind: 'Consent' }, who.editor, { onto: signed.id }))
    expect(lies()).toEqual({ open: ['<key>/report.png'], locked: ['locked/<key>/signed again.png'] })
    await remove(signed, report)
    expect(lies()).toEqual(NOTHING)
  })
  it('is moved by an editor or the owner, one by one, and is the same paper there', async () => {
    const { data, signed, report } = await before()
    expect(await said(await move(signed, stranger))).toEqual([403, expect.any(String)])
    expect(await said(await move(signed, who.contributor))).toEqual([403, 'An editor or the owner does this.'])
    expect(lies().locked).toEqual([])
    expect(await note(await openPapers('editor'))).toMatch(/Papers that lie in the open file store 2 .* signed\.png Consent report\.png Certificate$/)
    expect(await openPapers('contributor')).toBeNull()

    expect((await move(signed, who.editor)).status).toBe(200)
    expect(lies()).toEqual({ open: ['<key>/report.png'], locked: ['locked/<key>/signed.png'] })
    expect((await bytes(await read(signed, who.owner))).equals(data)).toBe(true)
    // Neither place is left on the list of files to be deleted.
    expect((await now.payload.find({ collection: 'leftovers', where: { tries: { exists: true } }, pagination: false })).docs.filter((l) => l.path.endsWith('/signed.png'))).toEqual([])
    const { docs: [line] } = await now.payload.find({ collection: 'audit-log', where: { document: { equals: String(signed.id) } }, sort: '-id', limit: 1 })
    // The name of a file can be the name of a client, so the log does not have it.
    expect(line).toMatchObject({ action: 'moved into the locked store', document: String(signed.id), title: null, userEmail: 'editor@test.invalid' })
    // Asked once more by a page that was open since before, it is done already. That is no fault, and the page shows how it is.
    const again = await move(signed, who.editor)
    expect([again.status, await again.json()]).toEqual([200, { moved: false }])
    expect(await note(await openPapers('editor'))).toMatch(/ 1 .* report\.png Certificate$/)

    expect((await move(report, who.owner)).status).toBe(200)
    expect((await post(`/api/documents/${report.id}`, { kind: 'Consent' }, who.owner, 'PATCH')).status).toBe(200)
    expect([await openPapers('owner'), lies().open]).toEqual([null, []])
    await remove(signed, report)
    expect([lies(), await said(await move(signed, who.owner))]).toEqual([NOTHING, [404, 'This paper is not there any more.']])
  })
  it('stays in the locked store when somebody saves a page that was open since before it was moved', async () => {
    const { data, signed, report } = await before(), old = await now.payload.findByID({ collection: 'documents', id: signed.id, depth: 0 }) as unknown as Doc
    expect((await move(signed, who.owner)).status).toBe(200)
    // The admin sends every box of the page with each save, also those that nobody sees.
    const { id, ...page } = old
    await post(`/api/documents/${id}`, { ...page, title: 'Written before it was moved' }, who.editor, 'PATCH')
    expect((await bytes(await read(signed, who.owner))).equals(data)).toBe(true)
    await remove(signed, report)
    expect(lies()).toEqual(NOTHING)
  })
  it('stays where it is when a store does not answer, or somebody changes it in the meantime', async () => {
    const { data, signed, report } = await before(), stays = async () => {
      expect(plain(store.files.keys())).toEqual(['<key>/report.png', '<key>/signed.png'])
      expect((await bytes(await read(signed, who.owner))).equals(data)).toBe(true)
    }
    const NOTHING_MOVED = [503, expect.stringMatching(/^Nothing was moved, because one of the two file stores did not answer as it should\. Please try again/)]
    store.busy.put = /^locked/
    expect(await said(await move(signed, who.owner))).toEqual(NOTHING_MOVED)
    delete store.busy.put
    await stays()
    // The new copy arrived and could not be read again. It may be there or not, so the night takes it out.
    store.busy.get = /private/
    expect(await said(await move(signed, who.owner))).toEqual(NOTHING_MOVED)
    delete store.busy.get
    await stays()
    expect(lies().locked).toEqual(['locked/<key>/signed.png'])
    await night()
    expect(lies().locked).toEqual([])
    store.busy.meanwhile = () => post(`/api/documents/${signed.id}`, { title: 'Somebody else is faster' }, who.editor, 'PATCH')
    expect(await said(await move(signed, who.owner))).toEqual([409, expect.stringMatching(/^Somebody changed this paper while it was being moved/)])
    delete store.busy.meanwhile
    await stays()
    expect(lies().locked).toEqual([])
    await remove(signed, report)
  })
  it('is moved once when two press the button in the same moment, and no second copy stays behind', async () => {
    const { data, signed, report } = await before()
    const answers = await Promise.all([move(signed, who.owner), move(signed, who.editor)])
    expect([answers.map((r) => r.status), (await Promise.all(answers.map((r) => r.json()))).filter((a) => a.moved).length]).toEqual([[200, 200], 1])
    expect(lies()).toEqual({ open: ['<key>/report.png'], locked: ['locked/<key>/signed.png'] })
    expect((await bytes(await read(signed, who.owner))).equals(data)).toBe(true)
    await remove(signed, report)
  })
  it('is not led back to its old place by somebody who saves it in the same moment', async () => {
    const { data, signed, report } = await before(), { db } = now.payload, write = db.updateOne.bind(db)
    let moved: Promise<Response> | undefined
    // Whoever saves has read the paper as it was. It is written once the move is through, or after a while when the move waits for that.
    const late = vi.spyOn(db, 'updateOne').mockImplementation(async (args) => {
      if ((args.data as { title?: string }).title === 'Saved meanwhile') await Promise.race([(moved ??= move(signed, who.owner)), new Promise((r) => setTimeout(r, 1500))])
      return write(args)
    })
    try { expect((await post(`/api/documents/${signed.id}`, { title: 'Saved meanwhile' }, who.editor, 'PATCH')).status).toBe(200) } finally { late.mockRestore() }
    expect((await moved!).status).toBe(409)
    expect((await bytes(await read(signed, who.owner))).equals(data)).toBe(true)
    expect(lies()).toEqual({ open: ['<key>/report.png', '<key>/signed.png'], locked: [] })
    await remove(signed, report)
  })
  it('is still being saved by somebody else: whoever has waited for four seconds is told so, and what came with it leaves the store', async () => {
    const { signed, report } = await before(), { db } = now.payload, holds = (await db.beginTransaction())!
    await now.payload.update({ collection: 'documents', id: signed.id, data: { title: 'In hand' }, req: { transactionID: holds } as never })
    const others = [sent('newer.png', await scan(90), { kind: 'Consent' }, who.editor, { onto: signed.id }), call(`/api/documents/${signed.id}`, { method: 'DELETE', headers: who.editor }), move(signed, who.owner)].map((r) => r.then(said))
    const heard = await Promise.all(others.map((o) => Promise.race([o, new Promise((r) => setTimeout(() => r('still waits'), 12_000))])))
    await db.commitTransaction(holds); await Promise.all(others)
    for (const h of heard) expect(h).toEqual([409, 'This is still being saved from somewhere else, so nothing was saved from this screen. Try once more in a moment.'])
    expect(await now.payload.findByID({ collection: 'documents', id: signed.id })).toMatchObject({ filename: 'signed.png', title: 'In hand' })
    expect([lies(), (await now.payload.count({ collection: 'leftovers', where: { path: { contains: 'signed' }, tries: { exists: true } } })).totalDocs]).toEqual([{ open: ['<key>/report.png', '<key>/signed.png'], locked: [] }, 0])
    await remove(signed, report)
  })
  it('leaves the open store in the night when the site is cut off just after the move', async () => {
    const { data, signed, report } = await before(), { db } = now.payload, commit = db.commitTransaction!.bind(db)
    vi.spyOn(db, 'commitTransaction').mockImplementationOnce(async (id) => { await commit(id); throw new Error('Cut off.') })
    expect((await move(signed, who.owner)).status).toBe(500)
    expect(lies()).toEqual({ open: ['<key>/report.png', '<key>/signed.png'], locked: ['locked/<key>/signed.png'] })
    await night()
    expect(lies()).toEqual({ open: ['<key>/report.png'], locked: ['locked/<key>/signed.png'] })
    expect((await bytes(await read(signed, who.owner))).equals(data)).toBe(true)
    await remove(signed, report)
  })
  it('stays where it was when the database does not take the move, and whoever pressed the button is told so', async () => {
    const { data, signed, report } = await before(), { db } = now.payload
    // Payload says nothing when that happens.
    vi.spyOn(db, 'commitTransaction').mockImplementationOnce((id) => db.rollbackTransaction!(id))
    expect(await said(await move(signed, who.owner))).toEqual([503, 'Nothing was moved, because the database did not take the change. Press the button once more.'])
    await night()
    expect(lies()).toEqual({ open: ['<key>/report.png', '<key>/signed.png'], locked: [] })
    expect((await bytes(await read(signed, who.owner))).equals(data)).toBe(true)
    await remove(signed, report)
  })
  it('does not come in any more by a permission from that time', async () => {
    withKeys(open)
    const late = await formOf('late.pdf', paper('late'), { kind: 'Consent' }, 'application/pdf')
    withKeys(locked)
    expect(lies().open).toEqual(['<key>/late.pdf'])
    expect(await said(await late())).toEqual([400, 'Nothing was saved, because the locked file store was set up while this paper was on its way. Press “Save” once more.'])
    expect([lies(), (await now.payload.count({ collection: 'documents' })).totalDocs]).toEqual([NOTHING, 0])
  })
  it('is asked for again every night with the right key, when its store did not delete it at once', async () => {
    const { signed, report } = await before(), late = async () => { withKeys(open); const p = await permission('late.pdf', 'application/pdf', who.editor, 'Certificate'); await put(p.pathname, new Blob(['%PDF-1.4']), { access: 'public', token: p.token, contentType: 'application/pdf' }); withKeys(locked) }
    await late()
    store.busy.delete = /./
    await remove(signed, report)
    expect(lies().open).toEqual(['<key>/late.pdf', '<key>/report.png', '<key>/signed.png'])
    delete store.busy.delete
    await night()
    expect([lies(), (await now.payload.count({ collection: 'leftovers' })).totalDocs]).toEqual([NOTHING, 0])
  })
  it('is named on its own page, with the way into the locked store', async () => {
    const { OpenPaper } = await import('@/components/admin/OpenPaper'), data = { filename: 'signed.png', prefix: 'a-folder' }
    expect(await note(OpenPaper({ id: 1, data, user: { role: 'editor' } }))).toMatch(/^This paper lies in the open file store .*Move it into the locked store$/)
    expect([OpenPaper({ id: 1, data, user: { role: 'contributor' } }), OpenPaper({ id: 1, data: { ...data, prefix: 'locked/a-folder' }, user: { role: 'editor' } }), OpenPaper({ data, user: { role: 'editor' } })]).toEqual([null, null, null])
    expect(describe_()).toMatch(/What is uploaded here lies in a locked store/)
    expect(describe_()).not.toMatch(/in the house/)
    expect(MovePaper).toBeTypeOf('function')
  })
})

describe('what the browser itself does', () => {
  it('sends a paper to the store it belongs in, with nothing but its permission, and says what kind it is', async () => {
    // The host's own tool speaks to the site by itself, so the site gets a door for the length of this test.
    const door = createServer(async (req, res) => {
      const parts: Buffer[] = []; for await (const p of req) parts.push(p as Buffer)
      const answer = await call(req.url!, { method: req.method, headers: { 'content-type': 'application/json', ...who.editor }, body: Buffer.concat(parts) })
      res.writeHead(answer.status, { 'content-type': 'application/json' }); res.end(await answer.text())
    })
    await new Promise<void>((ready) => door.listen(0, '127.0.0.1', ready))
    // Where it asks stands in what the admin hands over. Which store is meant it sees from the place it is given, so a page that was open before the lock was set up works too.
    const told = () => now.config.admin.components!.providers!.flatMap((p) => (typeof p === 'object' && p.path.endsWith('#PapersUpload') ? [p.clientProps as { serverHandlerPath: string }] : []))[0]
    const at = `http://127.0.0.1:${(door.address() as AddressInfo).port}/api`, file = (name: string, kind: string) => { const f = new File(['%PDF-1.4'], name, { type: 'application/pdf' }); kindsChosen.set(f, kind); return f }
    const names: string[] = [], ask = (f: File) => sending('papers', sendPaper(at + told().serverHandlerPath), async () => true)({ file: f, updateFilename: (n) => names.push(n) })
    try {
      withKeys(locked)
      expect(await ask(file('consent.pdf', 'Consent'))).toEqual({ signedReceipt: expect.any(String) })
      expect([names, lies()]).toEqual([['consent.pdf'], { open: [], locked: ['locked/<key>/consent.pdf'] }])
      store.locked.clear()
      withKeys(open)
      expect(await ask(file('consent.pdf', 'Consent'))).toBeNull()
      expect(lies()).toEqual(NOTHING)
      expect(await ask(file('report.pdf', 'Certificate'))).toEqual({ signedReceipt: expect.any(String) })
      expect(lies()).toEqual({ open: ['<key>/report.pdf'], locked: [] })
    } finally { door.closeAllConnections(); await new Promise((done) => door.close(done)) }
  })
})
