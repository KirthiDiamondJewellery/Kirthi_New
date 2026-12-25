import { renderToStaticMarkup } from 'react-dom/server'
import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { onRequestError } from '@/instrumentation'
import { forget, health } from '@/lib/health'
import { flushProblems } from '@/lib/problems'
import config from '@/payload.config'

let payload: Payload
const where = { routerKind: 'App Router', routePath: '/(frontend)/shop/[slug]', routeType: 'render', renderSource: 'react-server-components', revalidateReason: undefined, renderType: 'dynamic' } as const
const fails = (error: unknown, path = '/shop/a-ring?name=Anita') => onRequestError(error, { path, method: 'GET', headers: { cookie: 'payload-token=secret' } }, where as never)
const noted = async () => (await payload.find({ collection: 'problems', limit: 50, depth: 0, sort: 'id' })).docs
const seen = async (role: string) => renderToStaticMarkup(await Dashboard({ payload, user: { role } as never }))

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
beforeEach(async () => {
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  forget(); flushProblems()
  await payload.delete({ collection: 'problems', where: { id: { exists: true } } })
  await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: true, readAt: new Date().toISOString() } as never, context: { internal: true } })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })
afterAll(async () => { await payload.db.destroy?.() })

describe('a fault of the site', () => {
  it('is noted once, counted, and shown to the owner without a word of the visitor', async () => {
    const words = 'Failed query: select "id" from "pieces" where "phone" = $1 params: +919000000001,Anita Test'
    await fails(Object.assign(new Error(words), { digest: '1234567', code: '53300' }))
    await fails(Object.assign(new Error(words), { digest: '1234567', code: '53300' }))
    await fails(new TypeError("Cannot read properties of undefined (reading 'url') for anita@visitor.test, 90000 00001"))
    flushProblems()
    await fails(Object.assign(new Error(words), { digest: '1234567', code: '53300' }))
    const all = await noted()
    expect(all.map((p) => [p.page, p.example, p.times])).toEqual([['/shop/[slug]', '/shop/a-ring', 3], ['/shop/[slug]', '/shop/a-ring', 1]])
    expect(all[0]).toMatchObject({ kind: 'Error 53300 1234567' })
    expect(all[1].message).toMatch(/Cannot read properties/)
    expect(JSON.stringify(all)).not.toMatch(/Anita|anita@|90000|secret/)
    expect(await seen('owner')).toMatch(/Faults the site noted/)
    for (const role of ['editor', 'contributor']) expect(await seen(role)).not.toMatch(/Faults the site noted/)
  })
  it('is for the owner alone, who may take it away', async () => {
    await fails(new Error('x'))
    const [p] = await noted()
    for (const role of ['editor', 'contributor']) await expect(payload.find({ collection: 'problems', overrideAccess: false, user: { id: 1, role, collection: 'users' } as never })).rejects.toThrow()
    await expect(payload.find({ collection: 'problems', overrideAccess: false })).rejects.toThrow()
    const owner = await payload.create({ collection: 'users', data: { email: 'owner@test.invalid', password: 'a long test phrase', name: 'Owner', role: 'owner' } as never })
    await payload.delete({ collection: 'problems', id: p.id, overrideAccess: false, user: { ...owner, collection: 'users' } as never })
    expect(await noted()).toHaveLength(0)
  })
  it('never makes matters worse when the database is what failed', async () => {
    vi.spyOn(payload, 'find').mockRejectedValue(new Error('down'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await expect(fails(new Error('Failed query params: Anita'))).resolves.toBeUndefined()
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Anita/)
  })
  it('a planned publication that failed is said on the first screen', async () => {
    const page = await payload.create({ collection: 'pages', data: { title: 'Planned page', _status: 'draft' } as never, draft: true })
    await payload.db.create({ collection: 'payload-jobs', data: { taskSlug: 'schedulePublish', hasError: true, input: { type: 'publish', doc: { relationTo: 'pages', value: page.id } } } })
    expect(await seen('editor')).toMatch(/Planned page.*was not published at its time/)
    await payload.delete({ collection: 'payload-jobs' as never, where: { id: { exists: true } } })
  })
})

describe('the health address', () => {
  const ask = async () => { const { GET } = await import('@/app/(frontend)/health/route'); const r = await GET(); return { status: r.status, body: await r.json(), robots: r.headers.get('x-robots-tag'), cache: r.headers.get('cache-control') } }
  it('says that all is well', async () => {
    expect(await ask()).toEqual({ status: 200, body: { ok: true, database: 'ok', timed: 'ok' }, robots: 'noindex', cache: 'no-store' })
  })
  it('says when the database does not answer, and does not wait for it', async () => {
    vi.spyOn(payload.db, 'findGlobal').mockImplementation(() => new Promise(() => {}))
    const t = Date.now()
    expect(await ask()).toMatchObject({ status: 503, body: { ok: false, database: 'down' } })
    expect(Date.now() - t).toBeLessThan(6000)
  })
  it('says when the timed calls have stopped, unless the reading is switched off', async () => {
    const old = new Date(Date.now() - 27 * 3600_000).toISOString()
    await payload.updateGlobal({ slug: 'gold-rate', data: { readAt: old } as never, context: { internal: true } })
    expect(await ask()).toMatchObject({ status: 503, body: { ok: false, database: 'ok', timed: 'late' } })
    forget()
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: false, readAt: old } as never, context: { internal: true } })
    expect((await ask()).status).toBe(200)
  })
  it('says when they have never come: a new site whose host was not given the secret', async () => {
    const [first] = (await payload.find({ collection: 'payload-migrations', sort: 'createdAt', limit: 1 })).docs
    const made = (createdAt: string) => payload.db.updateOne({ collection: 'payload-migrations', id: first.id, data: { createdAt } })
    await payload.updateGlobal({ slug: 'gold-rate', data: { readAt: null } as never, context: { internal: true } })
    try {
      await made(new Date(Date.now() - 5 * 3600_000).toISOString())
      expect((await ask()).status).toBe(200)
      forget()
      await made(new Date(Date.now() - 27 * 3600_000).toISOString())
      expect(await ask()).toMatchObject({ status: 503, body: { timed: 'late' } })
    } finally { await made(first.createdAt) }
  })
  it('says when a plan waits although its time has passed, also while the rate is kept by hand', async () => {
    await payload.updateGlobal({ slug: 'gold-rate', data: { automatic: false } as never, context: { internal: true } })
    const plan = (hours: number) => payload.db.create({ collection: 'payload-jobs', data: { taskSlug: 'schedulePublish', input: {}, processing: false, waitUntil: new Date(Date.now() - hours * 3600_000).toISOString() } })
    try {
      await plan(-3); await plan(0.2)
      expect((await ask()).status).toBe(200)
      forget()
      await plan(2)
      expect(await ask()).toMatchObject({ status: 503, body: { timed: 'late' } })
    } finally { await payload.delete({ collection: 'payload-jobs' as never, where: { id: { exists: true } } }) }
  })
  it('asks the database once in ten seconds, however often it is called', async () => {
    const asked = vi.spyOn(payload.db, 'findGlobal')
    await Promise.all([health(), health(), health()])
    await health()
    expect(asked).toHaveBeenCalledTimes(1)
  })
})
