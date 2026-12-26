import { getPayload, handleEndpoints, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as readRate } from '@/app/(frontend)/gold-rate/refresh/route'
import { GET as nightly } from '@/app/(frontend)/housekeeping/route'
import { Dashboard } from '@/components/admin/Dashboard'
import { whose } from '@/lib/liveDatabase'
import config from '@/payload.config'

/** The host calls every ten minutes for what is planned. It ends each call after five minutes, whatever is being done. */
let payload: Payload
const SECRET = 'a secret of the host'
const call = async (headers: Record<string, string> = { authorization: `Bearer ${SECRET}` }) => (await handleEndpoints({ config, request: new Request('http://localhost:3000/api/payload-jobs/run', { headers }) })).status
const jobs = async () => (await payload.find({ collection: 'payload-jobs', limit: 50, sort: 'id' })).docs
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()
let n = 0
/** A piece that is planned for a minute ago, and the job for it. */
async function planned(job: object = {}) {
  const piece = await payload.create({ collection: 'pieces', data: { name: `Ring ${++n}`, _status: 'draft' } as never, draft: true })
  const { id } = await payload.db.create({ collection: 'payload-jobs', data: { taskSlug: 'schedulePublish', queue: 'default', processing: false, input: { type: 'publish', doc: { relationTo: 'pieces', value: piece.id } }, waitUntil: minutesAgo(1), ...job } })
  return { job: id, status: async () => (await payload.findByID({ collection: 'pieces', id: piece.id, draft: true }))._status, title: `Ring ${n}` }
}

beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
beforeEach(() => { vi.stubEnv('CRON_SECRET', SECRET) })
afterEach(async () => { vi.restoreAllMocks(); vi.unstubAllEnvs(); await payload.delete({ collection: 'payload-jobs' as never, where: { id: { exists: true } } }) })
afterAll(async () => { await payload.db.destroy?.() })

describe('the timed call for what is planned', () => {
  it('publishes at its time, and leaves alone what is being done at this moment', async () => {
    const due = await planned(), begun = await planned({ processing: true, updatedAt: minutesAgo(5) })
    expect(await call()).toBe(200)
    expect([await due.status(), await begun.status()]).toEqual(['published', 'draft'])
  })
  it('takes up again what was cut off in the middle', async () => {
    const plan = await planned()
    // The database drops every line just when the job has been taken: the call fails, and the job is left as if somebody were at it.
    const { updateJobs } = payload.db, { update } = payload, gone = () => Promise.reject(new Error('Connection terminated unexpectedly'))
    payload.db.updateJobs = async (args) => { const r = await updateJobs.call(payload.db, args); payload.db.updateJobs = gone; payload.update = gone; return r }
    try { expect(await call()).toBe(500) } finally { payload.db.updateJobs = updateJobs; payload.update = update }
    expect(await jobs()).toMatchObject([{ processing: true, hasError: false }])
    expect(await call()).toBe(200)
    expect(await plan.status()).toBe('draft')
    await payload.db.updateOne({ collection: 'payload-jobs', id: plan.job, data: { updatedAt: minutesAgo(16) } })
    expect(await call()).toBe(200)
    expect(await plan.status()).toBe('published')
    expect(await jobs()).toEqual([])
  })
  it('begins it once, although two calls come at the same moment', async () => {
    const plan = await planned({ processing: true, updatedAt: minutesAgo(16) })
    const { update } = payload, { updateOne } = payload.db
    let found = () => {}, begun = () => {}, turn = 0
    const bothFound = new Promise<void>((yes) => { found = yes }), isBegun = new Promise<void>((yes) => { begun = yes })
    const done = vi.spyOn(payload, 'update').mockImplementation(((args: never) => { begun(); return update.call(payload, args) }) as never)
    // Both have found the job before either takes it, and the slower one takes it when the other is at work on it already.
    vi.spyOn(payload.db, 'updateOne').mockImplementation(async (args) => {
      if (args.collection === 'payload-jobs') { if (turn++) { found(); await isBegun } else await bothFound }
      return updateOne.call(payload.db, args)
    })
    expect(await Promise.all([call(), call()])).toEqual([200, 200])
    expect(await plan.status()).toBe('published')
    expect(done.mock.calls.filter(([a]) => (a as { collection?: string }).collection === 'pieces')).toHaveLength(1)
  })
  it('gives up what is cut off every time, and the first screen says so', async () => {
    const plan = await planned({ processing: true, updatedAt: minutesAgo(16), totalTried: 4 })
    const screen = async () => renderToStaticMarkup(await Dashboard({ payload, user: { role: 'editor' } as never }))
    expect(await screen()).toContain(plan.title)
    expect(await call()).toBe(200)
    expect(await plan.status()).toBe('draft')
    expect(await jobs()).toMatchObject([{ processing: false, hasError: true, totalTried: 5 }])
    expect(await screen()).toMatch(new RegExp(`${plan.title}<span>was not published at its time`))
  })
  it('does the same for the mail about a request', async () => {
    const { id } = await payload.create({ collection: 'enquiries', data: { name: 'Anita Test', phone: '+919000000001', status: 'new', mail: 'waiting' } as never })
    await payload.db.create({ collection: 'payload-jobs', data: { taskSlug: 'mail-enquiry', queue: 'default', processing: true, input: { enquiry: id }, updatedAt: minutesAgo(16) } })
    expect(await call()).toBe(200)
    // Without a mail server the task notes that nobody was told, so it has been at work.
    expect(await payload.findByID({ collection: 'enquiries', id })).toMatchObject({ mail: 'off' })
  })
  it('notes that it has been, and that this is the live database, but only when it is the host’s own call to the live site', async () => {
    const when = async () => (await payload.kv.get<{ at: string }>('timed call: plans'))?.at
    await payload.kv.delete('timed call: plans')
    expect(await call({})).toBe(401)
    expect(await when()).toBeUndefined()
    expect(await call()).toBe(200)
    expect(Date.now() - Date.parse((await when())!)).toBeLessThan(5000)
    expect((await whose(payload.db.pool)).owner).toBeNull()
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(await call()).toBe(200)
    expect((await whose(payload.db.pool)).owner).toBe('live')
  })
  it('notes the other two calls as well: when the rate could not be read, but not when the work broke off', async () => {
    const been = async (what: string) => Boolean(await payload.kv.get(`timed call: ${what}`)), host = () => new Request('http://localhost:3000/', { headers: { authorization: `Bearer ${SECRET}` } })
    for (const what of ['gold rate', 'night']) await payload.kv.delete(`timed call: ${what}`)
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }))
    try { expect((await readRate(host())).status).toBe(503) } finally { vi.unstubAllGlobals() }
    expect(await been('gold rate')).toBe(true)
    vi.spyOn(payload, 'find').mockRejectedValueOnce(new Error('Connection terminated unexpectedly'))
    await expect(nightly(host())).rejects.toThrow('terminated')
    expect(await been('night')).toBe(false)
    expect((await nightly(host())).status).toBe(200)
    expect(await been('night')).toBe(true)
  })
})
