import { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { signTime } from '@/lib/enquiry'
import config from '@/payload.config'

/** Work the route leaves for after the reply. Collected here, so a test can wait for it. */
const later: Promise<unknown>[] = []
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { later.push(Promise.resolve().then(work)) } }))
const { POST } = await import('@/app/(frontend)/enquire/route')

let payload: Payload
const secret = process.env.PAYLOAD_SECRET!
const minutes = (n: number) => signTime(secret, Date.now() - n * 60_000)
const person = { name: 'Anita Test', phone: '+91 90000 00001', message: 'A ring for my sister.', page: '/contact', context: 'Consultation request' }
let line = 0
/** Sends the form the way the sheet does. Each test has its own connection unless it asks for the same one. */
const send = async (fields: Record<string, unknown>, ip = `10.0.0.${++line}`) => {
  const r = await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(fields) }))
  return { status: r.status, body: (await r.json()) as { ok: boolean; errors?: Record<string, string> } }
}
const stored = async () => (await payload.find({ collection: 'enquiries', sort: 'createdAt', limit: 100, depth: 0 })).docs

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const [name, slug, phone] of [['Kochi', 'kochi', '+91 98470 86990'], ['Calicut', 'calicut', '+91 98470 86002']])
    await payload.create({ collection: 'boutiques', data: { name, slug, phone, streetAddress: 'Test', locality: name, hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' } as never })
}, 120_000)
beforeEach(async () => { await payload.delete({ collection: 'enquiries', where: { id: { exists: true } } }) })
afterAll(async () => { await payload.db.destroy?.() })

describe('nobody is thanked for a request that is not stored', () => {
  const cases: [string, () => Record<string, unknown>, RegExp | null][] = [
    ['an ordinary request', () => ({ t: minutes(1) }), null],
    ['a page left open since the day before', () => ({ t: minutes(60 * 30) }), null],
    ['no time stamp, as on a weak connection', () => ({}), /time stamp/],
    ['a time stamp that is not ours', () => ({ t: `${Date.now() - 60_000}.abcdef` }), /time stamp/],
    ['a form filled in by the phone within two seconds', () => ({ t: signTime(secret, Date.now() - 300) }), /two seconds/],
    ['a message with many links', () => ({ t: minutes(1), message: 'http://a.test http://b.test http://c.test' }), /links/],
    ['the field that people cannot see, filled in by an extension', () => ({ t: minutes(1), website: 'x' }), /cannot see/],
  ]
  it.each(cases)('%s', async (_, extra, doubt) => {
    const r = await send({ ...person, ...extra() })
    expect(r).toMatchObject({ status: 200, body: { ok: true } })
    const [doc, ...more] = await stored()
    expect(more).toHaveLength(0)
    expect(doc).toMatchObject({ name: 'Anita Test', phone: '+919000000001', status: 'new' })
    if (doubt) expect(doc.doubt).toMatch(doubt)
    else expect(doc.doubt ?? null).toBeNull()
  })
  it('a piece that is gone does not lose the request', async () => {
    expect((await send({ ...person, t: minutes(1), piece: '999999', context: 'Enquiry: a ring' })).status).toBe(200)
    expect((await stored())[0]).toMatchObject({ context: 'Enquiry: a ring', piece: null })
  })
  it('a second tap on the button is one request, not two', async () => {
    const same = { ...person, t: minutes(1) }
    await send(same, '10.9.9.9')
    expect((await send(same, '10.9.9.9')).body.ok).toBe(true)
    expect(await stored()).toHaveLength(1)
  })
  it('many people behind one mobile network are all stored; the later ones are marked, and a flood is refused in plain words', async () => {
    const all = []
    for (let i = 0; i < 31; i++) all.push(await send({ ...person, name: `Visitor ${i}`, t: minutes(1) }, '10.1.1.1'))
    expect(all.slice(0, 30).every((r) => r.status === 200)).toBe(true)
    const docs = await stored()
    expect(docs).toHaveLength(30)
    expect(docs.filter((d) => d.doubt)).toHaveLength(25)
    expect(all[30]).toMatchObject({ status: 429, body: { ok: false } })
    expect(all[30].body.errors!.form).toContain('+91 98470 86990')
  })
  it('when the database fails, the visitor is told and given both numbers, and no name or number reaches the log', async () => {
    const log = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
    const broken = vi.spyOn(payload, 'create').mockRejectedValueOnce(Object.assign(new Error('Failed query: insert into "enquiries" params: Anita Test,+919000000001,A ring for my sister.'), { code: '53300' }))
    const r = await send({ ...person, t: minutes(1) })
    broken.mockRestore()
    expect(r).toMatchObject({ status: 503, body: { ok: false } })
    expect(r.body.errors!.form).toContain('+91 98470 86990')
    expect(r.body.errors!.form).toContain('+91 98470 86002')
    expect(log).toHaveBeenCalled()
    const said = JSON.stringify(log.mock.calls, (_, v) => (v instanceof Error ? { message: v.message, stack: v.stack } : v))
    log.mockRestore()
    expect(said).not.toMatch(/Anita|9000000001|sister/)
    expect(said).toContain('53300')
  })
})

describe('telling the boutique', () => {
  it('happens after the visitor has their answer, names the reason for doubt, and leaves plain spam to the admin', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.test')
    const mail = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined)
    later.length = 0
    await send({ ...person, t: minutes(1), boutique: 'kochi' })
    await send({ ...person, name: 'No Stamp' })
    await send({ ...person, name: 'Robot', website: 'http://spam.test', t: minutes(1) })
    await Promise.all(later)
    const subjects = mail.mock.calls.map(([m]) => String(m.subject))
    mail.mockRestore(); vi.unstubAllEnvs()
    expect(subjects).toEqual(['Consultation request: Anita Test', 'Consultation request: No Stamp'])
    expect(await stored()).toHaveLength(3)
  })
  it('a mail server that is down does not lose the request, and the log holds no name', async () => {
    vi.stubEnv('SMTP_HOST', 'mail.test')
    const log = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
    const mail = vi.spyOn(payload, 'sendEmail').mockRejectedValue(new Error('connect ECONNREFUSED while sending to Anita Test'))
    later.length = 0
    expect((await send({ ...person, t: minutes(1) })).body.ok).toBe(true)
    await Promise.all(later)
    mail.mockRestore(); vi.unstubAllEnvs()
    const said = JSON.stringify(log.mock.calls, (_, v) => (v instanceof Error ? { message: v.message, stack: v.stack } : v))
    log.mockRestore()
    expect(said).toMatch(/could not be sent/)
    expect(said).not.toMatch(/Anita/)
    expect(await stored()).toHaveLength(1)
  })
})
