import { execFile } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { lookAtLock, lookAtStore, onlyOurPapers, STORE_MARK } from '@/lib/liveStore'
import { storageStandIn } from '../storageStandIn'

/** The files of the live site: that a preview cannot touch them, and that a copy of them can be kept and brought back. */
type Store = Awaited<ReturnType<typeof storageStandIn>>
let payload: Payload, config: Promise<SanitizedConfig>, live: Store, folder: string
const KEY = 'vercel_blob_rw_teststore_secret'
/** A command as somebody types it, with the settings of one store. The store answers from this process, so it is not waited for in one go. */
const run = (store: Store, ...command: string[]) => new Promise<{ ok: boolean; said: string }>((done) => {
  execFile('pnpm', ['-s', ...command], { env: { ...process.env, ...store.env }, encoding: 'utf8' }, (error, out, err) => done({ ok: !error, said: out + err }))
})
const inFolder = () => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(folder, path.join(f.parentPath, f.name))).sort()
const picture = async (name: string, tone: number) => sharp({ create: { width: 700, height: 900, channels: 3, background: { r: tone, g: 90, b: 60 } } }).jpeg().toBuffer().then((data) => payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'House', takenOn: '2026-01-01' } as never, file: { data, mimetype: 'image/jpeg', name, size: data.length } }))

beforeAll(async () => {
  live = await storageStandIn()
  Object.assign(process.env, live.env)
  folder = mkdtempSync(path.join(tmpdir(), 'kirthi_run_files_'))
  config = (await import('@/payload.config')).default as Promise<SanitizedConfig>
  payload = await getPayload({ config: await config })
  await picture('ring.jpg', 200)
  await picture('a second ring.jpg', 90)
  const data = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#fff' } }).png().toBuffer()
  await payload.create({ collection: 'documents', data: { kind: 'Certificate' }, file: { data, mimetype: 'image/png', name: 'paper.png', size: data.length } })
}, 120_000)
afterEach(() => { vi.restoreAllMocks() })
afterAll(async () => { rmSync(folder, { recursive: true, force: true }); await payload?.db.destroy?.(); await live?.close(); for (const k of Object.keys(live?.env ?? {})) delete process.env[k] })

describe('the store of the live site', () => {
  it('is refused to a preview, and one of its own is not', async () => {
    const own = await storageStandIn()
    try {
      expect(await lookAtStore('preview', KEY)).toEqual({})
      expect(await lookAtStore('production', KEY)).toEqual({})
      expect((await lookAtStore('preview', KEY)).refused).toMatch(/^This is the file store of the live site, and this is not the live site\./)
      expect((await lookAtStore(undefined, KEY)).refused).toMatch(/connect the store of the live site to Production alone/)
      Object.assign(process.env, own.env)
      expect(await lookAtStore('preview', KEY)).toEqual({})
      expect([...own.files.keys()]).toEqual([])
    } finally { Object.assign(process.env, live.env); await own.close() }
  })
  it('is refused to the site on somebody’s own machine, where no deployment has looked first, but not to a build or a script, which touch no file', async () => {
    const start = async (what: string, settings: Record<string, string>) => {
      vi.resetModules()
      for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value)
      try { const p = await getPayload({ config: await (await import('@/payload.config')).default, key: what }); await p.db.destroy?.(); return 'starts' } finally { vi.unstubAllEnvs() }
    }
    const site = { NEXT_RUNTIME: 'nodejs' }
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    live.files.delete(STORE_MARK)
    expect(await start('a store of its own', site)).toBe('starts')
    await lookAtStore('production', KEY)
    await expect(start('pnpm dev', site)).rejects.toThrow(/^This is the file store of the live site.* take BLOB_READ_WRITE_TOKEN out of the file \.env/)
    expect(await start('pnpm build', { ...site, NEXT_PHASE: 'phase-production-build' })).toBe('starts')
    expect(await start('pnpm owner:link', {})).toBe('starts')
  }, 120_000)
  it('stops the deployment of the live site when it cannot take its files, and not when it only does not answer', async () => {
    let answer: [number, object] = [400, { code: 'bad_request', message: 'Cannot use public access on a private store.' }]
    const server = createServer((_, res) => { res.writeHead(answer[0], { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: answer[1] })) })
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
    process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    try {
      expect((await lookAtStore('production', KEY)).refused).toMatch(/private store\. It has to be a public store/)
      answer = [403, { code: 'forbidden' }]
      expect((await lookAtStore('production', KEY)).refused).toMatch(/BLOB_READ_WRITE_TOKEN its key/)
      answer = [503, { code: 'service_unavailable' }]
      expect(await lookAtStore('production', KEY)).toEqual({ note: expect.stringMatching(/does not answer at the moment/) })
      // Whoever cannot say that it is not the live one is not let in.
      expect((await lookAtStore('preview', KEY)).refused).toMatch(/does not say whether it belongs to the live site.*Give Preview a store of its own/)
    } finally { process.env.VERCEL_BLOB_API_URL = live.base; server.closeAllConnections(); server.close() }
  }, 20_000)
  it('is not waited for when it takes a question and says nothing', async () => {
    const silent = createServer(() => undefined)
    await new Promise<void>((ready) => silent.listen(0, '127.0.0.1', ready))
    process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${(silent.address() as AddressInfo).port}`
    try {
      const from = performance.now()
      expect((await lookAtStore(undefined, KEY, 300)).refused).toMatch(/does not say whether it belongs to the live site: it has not answered for 0\.3 seconds\. Take BLOB_READ_WRITE_TOKEN out of the file \.env, or try again/)
      expect(await lookAtStore('production', KEY, 300)).toEqual({ note: expect.stringMatching(/^The file store does not answer at the moment: it has not answered for 0\.3 seconds\./) })
      expect(performance.now() - from).toBeLessThan(3000)
    } finally { process.env.VERCEL_BLOB_API_URL = live.base; silent.closeAllConnections(); silent.close() }
  }, 10_000)
})

describe('the store for papers', () => {
  const PAPERS = 'vercel_blob_rw_testpapers_secret', MARK = `locked/${STORE_MARK}`
  it('is used when it gives out nothing without its key, and is refused to a preview when it is that of the live site', async () => {
    const own = await storageStandIn()
    try {
      Object.assign(process.env, own.env)
      expect([await lookAtLock('preview', PAPERS), await lookAtLock(undefined, PAPERS), [...own.locked.keys()]]).toEqual([null, null, ['locked/a-look-at-the-lock.txt']])
      expect([await lookAtLock('production', PAPERS), await lookAtLock('production', PAPERS)]).toEqual([null, null])
      expect(own.locked.has(MARK)).toBe(true)
      for (const stage of ['preview', undefined]) expect(await lookAtLock(stage, PAPERS)).toMatch(/^This is the store for papers of the live site, and this is not the live site\..* take PAPERS_READ_WRITE_TOKEN out of the file \.env\.$/)
      // Nor when somebody has written its key into the place of the other one.
      for (const stage of ['preview', undefined]) expect((await lookAtStore(stage, PAPERS)).refused).toMatch(/^This is the store for papers of the live site, and this is not the live site\..* take BLOB_READ_WRITE_TOKEN out of the file \.env\.$/)
      // The live site itself goes on.
      expect(await lookAtLock('production', PAPERS)).toBeNull()
      expect([...own.files.keys()]).toEqual([])
    } finally { Object.assign(process.env, live.env); await own.close() }
  })
  it('stops every deployment when it is not locked, is an open one, does not know the key or does not answer clearly', async () => {
    const own = await storageStandIn()
    try {
      Object.assign(process.env, own.env)
      for (const stage of ['production', 'preview']) {
        own.busy.lock = 'broken'
        expect(await lookAtLock(stage, PAPERS)).toMatch(/^The store for papers is not locked: it gave out a file to somebody without its key\./)
        delete own.busy.lock
        own.busy.get = /private/
        expect(await lookAtLock(stage, PAPERS)).toMatch(/^The store for papers does not say clearly whether it is locked: .*Try again in a few minutes\./)
        delete own.busy.get
        own.busy.put = /./
        expect(await lookAtLock(stage, PAPERS)).toMatch(/does not say clearly whether it is locked/)
        delete own.busy.put
        own.locked.clear()
        // The key of an open store, and one that nobody knows.
        expect(await lookAtLock(stage, KEY)).toMatch(/^The store for papers does not take them: .*It has to be a private store, and PAPERS_READ_WRITE_TOKEN its key\.$/)
        expect(await lookAtLock(stage, 'vercel_blob_rw_testpapers_wrong')).toMatch(/PAPERS_READ_WRITE_TOKEN its key\.$/)
      }
      expect([[...own.files.keys()], [...own.locked.keys()]]).toEqual([[], []])
    } finally { Object.assign(process.env, live.env); await own.close() }
  }, 30_000)
  it('is not given to any other site that begins its work, when it is that of the live site', async () => {
    const own = await storageStandIn(), site = { NEXT_RUNTIME: 'nodejs' }
    const start = async (what: string, settings: Record<string, string>) => {
      vi.resetModules()
      for (const [name, value] of Object.entries({ ...own.env, ...settings })) vi.stubEnv(name, value)
      try { const p = await getPayload({ config: await (await import('@/payload.config')).default, key: what }); await p.db.destroy?.(); return 'starts' } finally { vi.unstubAllEnvs() }
    }
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      expect(await start('a store of its own', site)).toBe('starts')
      expect([...own.locked.keys()]).toEqual([])
      own.locked.set(MARK, { data: Buffer.from('x'), type: 'text/plain', at: new Date().toISOString() })
      // A trial version may have been deployed before the live site left its mark there.
      for (const [what, settings] of Object.entries({ 'pnpm dev': site, 'a trial version': { ...site, VERCEL_ENV: 'preview' } })) await expect(start(what, settings), what).rejects.toThrow(/^This is the store for papers of the live site.* take PAPERS_READ_WRITE_TOKEN out of the file \.env\.$/)
      // A build or a script touches no file.
      for (const [what, settings] of Object.entries({ 'the live site': { ...site, VERCEL_ENV: 'production' }, 'pnpm build': { ...site, NEXT_PHASE: 'phase-production-build' }, 'pnpm owner:link': {} })) expect(await start(what, settings), what).toBe('starts')
    } finally { await own.close() }
  }, 120_000)
  it('is not waited for when it takes a question and says nothing', async () => {
    const silent = createServer(() => undefined)
    await new Promise<void>((ready) => silent.listen(0, '127.0.0.1', ready))
    vi.stubEnv('VERCEL_BLOB_API_URL', `http://127.0.0.1:${(silent.address() as AddressInfo).port}`)
    vi.stubEnv('PAPERS_READ_WRITE_TOKEN', PAPERS); vi.stubEnv('NEXT_RUNTIME', 'nodejs')
    try {
      const from = performance.now()
      for (const stage of ['production', 'preview']) expect(await lookAtLock(stage, PAPERS, 300)).toMatch(/^The store for papers does not say clearly whether it is locked: it has not answered for 0\.3 seconds\. Try again/)
      await expect(onlyOurPapers(300)).rejects.toThrow(/^The store for papers does not say whether it belongs to the live site: it has not answered for 0\.3 seconds\. Try again in a few minutes, or take PAPERS_READ_WRITE_TOKEN away, on a computer out of the file \.env\.$/)
      expect(performance.now() - from).toBeLessThan(5000)
    } finally { vi.unstubAllEnvs(); silent.closeAllConnections(); silent.close() }
  }, 10_000)
})

describe('a copy of the photographs, films and papers', () => {
  it('holds every file of the store, and is brought up to date by the same command', async () => {
    // One question to the store is answered with a thousand files at most.
    for (let i = 0; i < 1001; i++) live.files.set(`many/${i}.txt`, { data: Buffer.from(String(i)), type: 'text/plain', at: '2026-01-01T00:00:00.000Z' })
    const first = await run(live, 'keep:files', folder)
    expect(first).toMatchObject({ ok: true, said: expect.stringContaining(`The open store has ${live.files.size} files. ${live.files.size} of them were fetched now`) })
    expect(first.said).toContain('The locked store has 1 file. 1 of them was fetched now')
    expect(inFolder()).toEqual([...live.files.keys(), ...live.locked.keys()].sort())
    for (const [place, f] of [...live.files, ...live.locked]) expect(readFileSync(path.join(folder, place)).equals(f.data), place).toBe(true)
    expect(statSync(folder).mode & 0o077).toBe(0)

    for (let i = 1; i < 1001; i++) live.files.delete(`many/${i}.txt`)
    // The same name with other words of the same length, as when a photograph is cut differently.
    live.files.set('many/0.txt', { data: Buffer.from('X'), type: 'text/plain', at: new Date().toISOString() })
    const second = await run(live, 'keep:files', folder)
    expect(second.said).toContain('1 of them was fetched now')
    expect(readFileSync(path.join(folder, 'many/0.txt'), 'utf8')).toBe('X')
    // What was deleted in the meantime is named, because somebody may have asked for it.
    expect(second.said).toMatch(/no longer in the store[\s\S]*- many\/1000\.txt/)
    live.files.delete('many/0.txt')
    rmSync(path.join(folder, 'many'), { recursive: true })
    // Without the second key nobody may think that this copy is whole, nor delete the papers that are in it.
    const third = await run({ ...live, env: { ...live.env, PAPERS_READ_WRITE_TOKEN: '' } }, 'keep:files', folder)
    expect(third).toMatchObject({ ok: true, said: expect.stringContaining('this copy is without them') })
    expect(third.said).not.toMatch(/no longer in the store/)
  }, 240_000)
  it('is not put where the whole world could read it', async () => {
    expect(await run(live, 'keep:files', './papers')).toMatchObject({ ok: false, said: expect.stringContaining('The repository is public') })
    expect(await run(live, 'keep:files')).toMatchObject({ ok: false, said: expect.stringContaining('Say which folder') })
  })
  it('goes back into an empty store, and the site shows its photographs again', async () => {
    const empty = await storageStandIn(), ask = async (name: string) => { const r = await handleEndpoints({ config, request: new Request(`http://localhost/api/media/file/${encodeURIComponent(name)}`) }); return { status: r.status, type: r.headers.get('content-type'), bytes: (await r.arrayBuffer()).byteLength } }
    const [paper] = live.locked.keys(), place = [...live.files.keys()].find((k) => k.endsWith('ring.webp') && !k.includes('second'))!, whole = await ask('ring.webp')
    expect(whole).toMatchObject({ status: 200, type: 'image/webp' })
    // The only file that is in neither.
    const lost = [...live.files.keys()].find((k) => k.includes('second') && k.includes('blur') || /second.*-\d+x\d+/.test(k))!
    rmSync(path.join(folder, lost))
    writeFileSync(path.join(folder, 'of-nobody.webp'), 'x')
    // Neither the mark of the live store nor what no entry names comes along.
    const wanted = [...live.files.keys()].filter((k) => ![lost, STORE_MARK].includes(k)).sort()
    try {
      const { ok, said } = await run(empty, 'bring:files', folder)
      expect(said).toContain(`${wanted.length + 1} files brought back. 0 were in their store already.`)
      expect(said).toMatch(new RegExp(`neither in their store nor in the folder:\\n- ${lost.replace(/[()]/g, '\\$&')}\\n$`))
      expect(ok).toBe(false)
      expect([...empty.files.keys()].sort()).toEqual(wanted)
      // The paper goes back behind its lock, and nowhere else.
      expect([...empty.locked]).toEqual([[paper, expect.objectContaining({ type: 'image/png', data: live.locked.get(paper)!.data })]])
      expect(empty.files.get(place)).toMatchObject({ type: 'image/webp', data: live.files.get(place)!.data })
      expect((await run(empty, 'bring:files', folder)).said).toContain('0 files brought back.')
      empty.locked.clear()
      expect((await run({ ...empty, env: { ...empty.env, PAPERS_READ_WRITE_TOKEN: '' } }, 'bring:files', folder)).said).toContain(`${paper}: The key of the locked file store is not set.`)
      expect([[...empty.files.keys()].sort(), empty.locked.size]).toEqual([wanted, 0])
    } finally { await empty.close() }
  }, 240_000)
})

describe('a photograph that the store does not give out', () => {
  it('is what /health looks for, also when the store knows its name', async () => {
    const { forget, health } = await import('@/lib/health')
    expect(await health()).toMatchObject({ photographs: 'ok' })
    forget()
    const real = globalThis.fetch
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (at, init) => (String(at).startsWith(`${live.base}/files/`) ? new Response(null, { status: 503 }) : real(at, init)))
    expect(await health()).toMatchObject({ ok: false, photographs: 'down' })
  })
  it('is not suspected in the running site, where Next splits every fetched answer in two', async () => {
    const { createDedupeFetch } = await import('next/dist/server/lib/dedupe-fetch'), { forget, health } = await import('@/lib/health')
    const real = globalThis.fetch
    vi.spyOn(globalThis, 'fetch').mockImplementation(createDedupeFetch(real) as typeof fetch)
    forget()
    expect(await health()).toMatchObject({ photographs: 'ok' })
  })
})
