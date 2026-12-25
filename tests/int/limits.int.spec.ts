import { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { signTime } from '@/lib/enquiry'
import { forgetProblems } from '@/lib/problems'
import config from '@/payload.config'

vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { void work() } }))
const { POST } = await import('@/app/(frontend)/enquire/route')

let payload: Payload, n = 0
/** A request as the form sends it, with a stamp of ours, from this address. */
async function send(headers: Record<string, string>, script = true, secret = process.env.PAYLOAD_SECRET || 'dev') {
  const words = { name: `Visitor ${++n}`, phone: '+91 90000 00001', message: `Request ${n}`, t: signTime(secret, Date.now() - 60_000) }
  const r = await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { ...headers, 'content-type': script ? 'application/json' : 'application/x-www-form-urlencoded', accept: script ? 'application/json' : 'text/html' }, body: script ? JSON.stringify(words) : String(new URLSearchParams(words)) }))
  return { status: r.status, says: script ? ((await r.json()) as { errors?: { form: string } }).errors?.form : r.headers.get('location') }
}
const stored = async () => (await payload.count({ collection: 'enquiries' })).totalDocs

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await payload.create({ collection: 'boutiques', data: { name: 'Kochi', slug: 'kochi', phone: '+91 98470 86990', streetAddress: 'Test', locality: 'Kochi', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' } as never })
}, 120_000)
afterEach(async () => { await payload.delete({ collection: 'enquiries', where: { id: { exists: true } } }); await payload.delete({ collection: 'problems', where: { id: { exists: true } } }); forgetProblems() })
afterAll(async () => { await payload.db.destroy?.() })

describe('how many requests one sender can store', () => {
  it('a range of the new addresses is not as many senders as it has lines', async () => {
    const line = (i: number, range = '77') => ({ 'x-forwarded-for': `2001:db8:${range}:${i.toString(16)}::1` })
    const answers = []
    for (let i = 0; i < 152; i++) answers.push(await send(line(i)))
    expect(answers.filter((a) => a.status === 200)).toHaveLength(150)
    expect(answers[151]).toEqual({ status: 429, says: 'Too many requests have come from this connection. Please call Kochi +91 98470 86990.' })
    // The range beside it has sent nothing yet.
    expect((await send(line(1, '78'))).status).toBe(200)
  }, 60_000)
  it('an invented line does not count: only Cloudflare can say for whom it asks', async () => {
    const invented = []
    for (let i = 0; i < 32; i++) invented.push((await send({ 'x-real-ip': '203.0.113.9', 'cf-connecting-ip': `198.51.100.${i}` })).status)
    expect(invented.filter((s) => s === 200)).toHaveLength(30)
    const real = []
    for (let i = 0; i < 32; i++) real.push((await send({ 'x-real-ip': '172.70.1.1', 'cf-connecting-ip': `198.51.100.${i}` })).status)
    expect(real.filter((s) => s === 200)).toHaveLength(32)
  }, 60_000)
  it('nobody can fill the database: from everywhere together there is a last limit for a day, and the owner is told when it is reached', async () => {
    const many = (count: number, hoursAgo: number) => payload.db.pool.query(`INSERT INTO enquiries (name, phone, status, mail, sender, created_at, updated_at) SELECT 'Early', '+919000000002', 'new', 'doubtful', md5(i::text), now() - interval '${hoursAgo} hours', now() FROM generate_series(1, ${count}) i`)
    await many(2999, 5)
    await many(50, 25)
    expect((await send({ 'x-forwarded-for': '203.0.113.10' })).status).toBe(200)
    const before = await stored()
    expect(await send({ 'x-forwarded-for': '203.0.113.11' })).toEqual({ status: 429, says: 'Very many requests came in today, and yours could not be stored. Please call Kochi +91 98470 86990.' })
    expect(await send({ 'x-forwarded-for': '203.0.113.12' }, false)).toEqual({ status: 303, says: expect.stringContaining('/contact?error=down#enquire-form') })
    expect(await stored()).toBe(before)
    await vi.waitFor(async () => expect((await payload.find({ collection: 'problems' })).docs).toMatchObject([{ page: '/enquire', message: expect.stringContaining('3000 requests came in within a day') }]))
    await payload.db.pool.query(`UPDATE enquiries SET created_at = created_at - interval '20 hours'`)
    expect((await send({ 'x-forwarded-for': '203.0.113.11' })).status).toBe(200)
  }, 60_000)
})

describe('a form that stood open while the key of the site was changed', () => {
  it('is a customer’s all the same: the boutique gets its mail, and the reason stands beside the request', async () => {
    vi.stubEnv('SMTP_HOST', '127.0.0.1')
    try {
      expect((await send({ 'x-forwarded-for': '203.0.113.20' }, true, 'the key of yesterday')).status).toBe(200)
      expect((await payload.find({ collection: 'enquiries' })).docs).toMatchObject([{ mail: 'waiting', doubt: expect.stringContaining('This happens to a form that was open when the key of the site was changed.') }])
      expect((await payload.count({ collection: 'payload-jobs', where: { taskSlug: { equals: 'mail-enquiry' } } })).totalDocs).toBe(1)
    } finally { vi.unstubAllEnvs(); await payload.delete({ collection: 'payload-jobs', where: { id: { exists: true } } }) }
  })
})
