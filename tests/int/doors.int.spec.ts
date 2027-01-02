import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { ownerLink } from '@/lib/ownerLink'
import config from '@/payload.config'

const asked = { draft: false, headers: new Headers() }
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: asked.draft }), headers: async () => asked.headers }))

/** Everything here is asked the way a stranger, or somebody signed in, would ask it over the net. */
let payload: Payload
const call = async (path: string, init: RequestInit = {}) => handleEndpoints({ config, request: new Request(`http://localhost${path}`, init) })
const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const PASSWORD = 'a long enough pass phrase'
const signIn = async (email: string) => ({ authorization: `JWT ${((await (await call('/api/users/login', json({ email, password: PASSWORD }))).json()) as { token: string }).token}` })
const upload = (path: string, name: string, type: string, data: Buffer, fields: object, headers: Record<string, string>) => {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(data)], { type }), name)
  form.append('_payload', JSON.stringify(fields))
  return call(path, { method: 'POST', headers, body: form })
}
const said = async (r: Response) => JSON.stringify(await r.json())

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterAll(async () => { await payload.db.destroy?.() })
afterEach(() => { vi.unstubAllEnvs() })

describe('the first account', () => {
  it('cannot be taken by whoever comes first', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const r = await call('/api/users/first-register', json({ email: 'stranger@test.invalid', password: PASSWORD }))
    expect(r.status).toBeGreaterThanOrEqual(400)
    expect((await payload.count({ collection: 'users' })).totalDocs).toBe(0)
  })
  it('is made for the owner by a link, which works once, and leaves the password to them', async () => {
    const { link, made } = await ownerLink(payload, 'Owner@test.invalid', 'https://house.test')
    expect(made).toBe(true)
    expect(link).toMatch(/^https:\/\/house\.test\/admin\/reset\/[0-9a-f]{40}$/)
    const token = link.split('/').pop()
    expect(await said(await call('/api/users/reset-password', json({ token, password: 'short' })))).toMatch(/12 characters/)
    expect((await call('/api/users/reset-password', json({ token, password: PASSWORD }))).status).toBe(200)
    expect((await call('/api/users/reset-password', json({ token, password: PASSWORD }))).status).toBeGreaterThanOrEqual(400)
    const me = (await (await call('/api/users/me', { headers: await signIn('owner@test.invalid') })).json()) as { user: { role: string } }
    expect(me.user.role).toBe('owner')
  })
  it('the same link is the way back in when a password is lost, and gives nobody a higher place', async () => {
    await payload.create({ collection: 'users', data: { email: 'editor@test.invalid', password: PASSWORD, role: 'editor' } })
    await payload.create({ collection: 'users', data: { email: 'contributor@test.invalid', password: PASSWORD, role: 'contributor' } })
    expect((await ownerLink(payload, 'editor@test.invalid', 'https://house.test')).made).toBe(false)
    expect((await payload.find({ collection: 'users', where: { email: { equals: 'editor@test.invalid' } } })).docs[0].role).toBe('editor')
    await expect(ownerLink(payload, 'unknown@test.invalid', 'https://house.test')).rejects.toThrow(/has an owner/)
  })
})

describe('accounts', () => {
  it('ask for a password that is long, and is not the name of the house', async () => {
    const owner = await signIn('owner@test.invalid')
    const make = (password: string) => call('/api/users', json({ email: 'new@test.invalid', password, role: 'contributor' }, owner))
    expect(await said(await make('eleven char'))).toMatch(/12 characters/)
    expect(await said(await make('KirthiDiamonds2006'))).toMatch(/name of the house/)
    expect((await make(PASSWORD)).status).toBe(201)
    const id = (await payload.find({ collection: 'users', where: { email: { equals: 'new@test.invalid' } } })).docs[0].id
    expect(await said(await call(`/api/users/${id}`, { ...json({ password: 'short' }, owner), method: 'PATCH' }))).toMatch(/12 characters/)
  })
  it('always keep one owner', async () => {
    const owner = await signIn('owner@test.invalid')
    const id = (await payload.find({ collection: 'users', where: { role: { equals: 'owner' } } })).docs[0].id
    expect(await said(await call(`/api/users/${id}`, { method: 'DELETE', headers: owner }))).toMatch(/only owner/)
    expect(await said(await call(`/api/users/${id}`, { ...json({ role: 'editor' }, owner), method: 'PATCH' }))).toMatch(/only owner/)
    expect((await payload.findByID({ collection: 'users', id })).role).toBe('owner')
    const second = await payload.create({ collection: 'users', data: { email: 'second@test.invalid', password: PASSWORD, role: 'owner' } })
    expect((await call(`/api/users/${second.id}`, { ...json({ role: 'editor' }, owner), method: 'PATCH' })).status).toBe(200)
  })
})

describe('the timed calls', () => {
  const run = (headers: Record<string, string> = {}) => call('/api/payload-jobs/run', { headers })
  it('are started by the host with its secret, or by the owner, and by nobody else', async () => {
    vi.stubEnv('CRON_SECRET', 'a-long-random-secret-for-the-host')
    expect((await run()).status).toBe(401)
    expect((await run({ authorization: 'Bearer a-long-random-secret-for-the-hosT' })).status).toBe(401)
    expect((await run(await signIn('contributor@test.invalid'))).status).toBe(401)
    expect((await run(await signIn('editor@test.invalid'))).status).toBe(401)
    expect((await run(await signIn('owner@test.invalid'))).status).toBe(200)
    expect((await run({ authorization: 'Bearer a-long-random-secret-for-the-host' })).status).toBe(200)
  })
  it('stay shut when no secret has been set', async () => {
    vi.stubEnv('CRON_SECRET', '')
    for (const a of ['Bearer ', 'Bearer undefined', 'Bearer']) expect((await run({ authorization: a })).status).toBe(401)
  })
})

describe('the data interface', () => {
  const photo = () => sharp({ create: { width: 400, height: 500, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer()

  it('shows a visitor no list, no record and no settings: the pages say what may be said', async () => {
    const piece = await payload.create({ collection: 'pieces', data: { name: 'Public piece', diamondValue: 250000, _status: 'published' } as never })
    const open: string[] = []
    for (const c of payload.config.collections) if ((await call(`/api/${c.slug}`)).ok) open.push(c.slug)
    for (const g of payload.config.globals) if ((await call(`/api/globals/${g.slug}`)).ok) open.push(g.slug)
    if ((await call(`/api/pieces/${piece.id}`)).ok) open.push('one piece')
    expect(open).toEqual([])
    expect((await call('/api/pieces', { headers: await signIn('contributor@test.invalid') })).status).toBe(200)
  })
  it('gives a visitor the file of a finished photograph, not of an unfinished one, and never the record', async () => {
    const data = await photo()
    const file = (name: string) => ({ data, mimetype: 'image/jpeg', name, size: data.length })
    const ready = await payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'A photographer', takenOn: '2026-01-01' }, file: file('ready.jpg') })
    const waiting = await payload.create({ collection: 'media', data: { alt: '' }, file: file('waiting.jpg') })
    expect((await call(`/api/media/file/${ready.filename}`)).status).toBe(200)
    expect((await call(`/api/media/file/${ready.sizes!.thumb!.filename}`)).status).toBe(200)
    expect((await call(`/api/media/file/${waiting.filename}`)).status).toBe(403)
    expect((await call(`/api/media/${ready.id}`)).status).toBe(403)
  })
  it('lets everybody keep a finished photograph for four hours, and nobody a refusal or what only staff may see', async () => {
    const data = await photo(), staff = await signIn('contributor@test.invalid')
    const add = (name: string, more = {}) => payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'A photographer', takenOn: '2026-01-01', ...more }, file: { data, mimetype: 'image/jpeg', name, size: data.length } })
    const seen = await add('kept.jpg'), unfinished = await add('unfinished.jpg', { alt: '' }), withheld = await add('withheld.jpg', { withheld: true })
    const ended = await add('ended.jpg', { rightsExpire: '2026-01-02T12:00:00.000Z' }), lost = await add('lost.jpg')
    rmSync(path.join(process.env.FILES_DIR!, 'media', lost.filename!))
    const asked = async (name: string, headers = {}) => { const r = await call(`/api/media/file/${name}`, { headers }); await r.arrayBuffer(); return `${r.status} ${r.headers.get('cache-control')}` }
    const all = 'public, max-age=14400', nobody = 'private, no-store'
    for (const who of [{}, staff]) expect([await asked(seen.filename!, who), await asked(seen.sizes!.thumb!.filename!, who), await asked(seen.filename!, { ...who, range: 'bytes=0-9' })]).toEqual([`200 ${all}`, `200 ${all}`, `206 ${all}`])
    for (const m of [unfinished, withheld, ended]) expect([await asked(m.filename!), await asked(m.filename!, staff)], m.filename!).toEqual([`403 ${nobody}`, `200 ${nobody}`])
    expect([await asked('nothing.webp'), await asked(lost.filename!), await asked(seen.filename!, { range: 'bytes=999999999-' })]).toEqual([`403 ${nobody}`, `500 ${nobody}`, `416 ${nobody}`])
    // A name that no file can have is no fault of the site.
    for (const who of [{}, staff]) expect([await asked('%00', who), await asked('a%0Ab.webp', who)]).toEqual([`404 ${nobody}`, `404 ${nobody}`])
  })
  it('lets nobody keep a copy of a paper on the way', async () => {
    const editor = await signIn('editor@test.invalid')
    const paper = await payload.create({ collection: 'documents', data: { title: 'Consent', kind: 'Consent' }, file: { data: await sharp(await photo()).png().toBuffer(), mimetype: 'image/png', name: 'consent.png', size: 1 } })
    const r = await call(`/api/documents/file/${paper.filename}`, { headers: editor })
    expect([r.status, r.headers.get('cache-control')]).toEqual([200, 'private, no-store'])
    for (const headers of [{}, await signIn('contributor@test.invalid')]) {
      const no = await call(`/api/documents/file/${paper.filename}`, { headers })
      expect([no.status, no.headers.get('cache-control')]).toEqual([403, 'private, no-store'])
    }
  })
})

describe('what may be uploaded', () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>')
  const page = Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>')
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

  it('is photographs and film only, by what is in the file and not by its name', async () => {
    const editor = await signIn('editor@test.invalid')
    const answers = await Promise.all([
      upload('/api/media', 'drawing.svg', 'image/svg+xml', svg, {}, editor), upload('/api/media', 'drawing.png', 'image/png', svg, {}, editor),
      upload('/api/media', 'page.jpg', 'image/jpeg', page, {}, editor), upload('/api/media', 'paper.pdf', 'application/pdf', pdf, {}, editor), upload('/api/documents', 'page.pdf', 'application/pdf', page, { kind: 'Other' }, editor),
    ])
    expect(answers.map((a) => a.status >= 400)).toEqual([true, true, true, true, true])
    expect((await payload.count({ collection: 'media', where: { filename: { contains: 'drawing' } } })).totalDocs).toBe(0)
  })
  it('gets a name of plain letters, also when it comes through the site itself', async () => {
    const editor = await signIn('editor@test.invalid'), jpg = await sharp({ create: { width: 40, height: 50, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer()
    const named = async (name: string) => ((await (await upload('/api/media', name, 'image/jpeg', jpg, {}, editor)).json()) as { doc: { filename: string } }).doc.filename
    expect([await named('വിവാഹം.jpg'), await named('മോതിരം.jpg'), await named('Café ring.jpg')]).toEqual(['photograph.webp', 'photograph-1.webp', 'Cafe ring.webp'])
  })
  it('is a film without its place and its hour, also when it comes with its form', async () => {
    const editor = await signIn('editor@test.invalid'), told = readFileSync(new URL('../films/table-last.mov', import.meta.url)), SAYS = /\+10\.0000|ISO6709|Nobody|2026-01-02/i
    const { doc } = (await (await upload('/api/media', 'IMG 2031.MOV', 'video/quicktime', told, { alt: 'The bench' }, editor)).json()) as { doc: { filename: string; filesize: number } }
    const film = readFileSync(path.join(process.env.FILES_DIR!, 'media', doc.filename))
    expect([doc.filesize, film.length, SAYS.test(told.toString('latin1')), SAYS.test(film.toString('latin1'))]).toEqual([told.length, told.length, true, false])
    const web = await upload('/api/media', 'walk.webm', 'video/webm', readFileSync(new URL('../films/place.webm', import.meta.url)), { alt: 'The bench' }, editor)
    expect([web.status, await web.text()]).toEqual([400, expect.stringContaining('This film still says where it was taken')])
    // Whoever is not signed in is refused as such: the site does not look into anything for them.
    expect((await upload('/api/media', 'IMG 2031.MOV', 'video/quicktime', told.subarray(0, 2700), { alt: 'The bench' }, {})).status).toBe(403)
  })
  it('has a size limit, said in plain words', async () => {
    const big = { data: Buffer.from(await sharp({ create: { width: 40, height: 50, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer()), mimetype: 'image/jpeg', name: 'big.jpg', size: 61 * 1024 * 1024 }
    await expect(payload.create({ collection: 'media', data: { alt: 'x' }, file: big })).rejects.toThrow(/61 MB.*60 MB/)
    await expect(payload.create({ collection: 'media', data: { alt: 'x' }, file: { ...big, mimetype: 'video/mp4', name: 'big.mp4', size: 201 * 1024 * 1024 } })).rejects.toThrow(/200 MB/)
    await expect(payload.create({ collection: 'documents', data: { kind: 'Other' }, file: { ...big, size: 16 * 1024 * 1024 } })).rejects.toThrow(/15 MB/)
  })
})

describe('drafts', () => {
  it('are shown in the preview to somebody signed in, and no longer once they have signed out', async () => {
    const { previewing } = await import('@/lib/cms')
    Object.assign(asked, { draft: true, headers: new Headers(await signIn('contributor@test.invalid')) })
    expect(await previewing()).toBe(true)
    asked.headers = new Headers()
    expect(await previewing()).toBe(false)
    Object.assign(asked, { draft: false, headers: new Headers(await signIn('contributor@test.invalid')) })
    expect(await previewing()).toBe(false)
  })
})
