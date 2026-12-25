import { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { signTime, verifyTime } from '@/lib/enquiry'
import config from '@/payload.config'

/** Work the route leaves for after the reply. Collected here, so a test can wait for it. */
const later: (() => unknown)[] = []
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { later.push(work) } }))
const { POST } = await import('@/app/(frontend)/enquire/route')

let payload: Payload
const secret = process.env.PAYLOAD_SECRET!
const minutes = (n: number) => signTime(secret, Date.now() - n * 60_000)
const person = { name: 'Anita Test', phone: '+91 90000 00001', message: 'A ring for my sister.', page: '/contact', context: 'Consultation request' }
let line = 0
/** Sends the form the way the sheet does. Each test has its own connection unless it asks for the same one. */
const send = async (fields: Record<string, unknown>, ip = `10.0.0.${++line}`, headers: Record<string, string> = {}) => {
  const r = await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-for': ip, ...headers }, body: JSON.stringify(fields) }))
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

describe('the form without JavaScript', () => {
  const post = async (fields: Record<string, string>) => {
    const form = new FormData()
    for (const [k, v] of Object.entries(fields)) form.append(k, v)
    const r = await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'x-forwarded-for': `10.1.0.${++line}` }, body: form }))
    return { status: r.status, to: new URL(r.headers.get('location')!, 'http://localhost') }
  }
  it('answers on the contact page, whichever page the form says it came from', async () => {
    const r = await post({ ...person, page: '/shop/a-ring', t: minutes(1), piece: '7' })
    expect(r).toMatchObject({ status: 303, to: { pathname: '/contact', hash: '#enquire-form' } })
    expect(r.to.searchParams.get('piece')).toBe('7')
    // The thanks hold for an hour and only when this site gave them, so a link passed on thanks nobody.
    expect(Date.now() - verifyTime(secret, r.to.searchParams.get('sent'))!).toBeLessThan(5000)
    expect(await stored()).toHaveLength(1)
  })
  it('names what is missing', async () => {
    const r = await post({ ...person, name: '', phone: 'x', t: minutes(1) })
    expect(r.to.searchParams.get('error')).toBe('name,phone')
    expect(r.to.searchParams.has('sent')).toBe(false)
    expect(await stored()).toHaveLength(0)
  })
})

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
  it('a sender cannot pretend to be somebody new each time', async () => {
    // Anybody can write this line into a request. It counts only when the house says that Cloudflare stands in front.
    for (let i = 0; i < 6; i++) await send({ ...person, name: `Invented ${i}`, t: minutes(1) }, '10.2.2.2', { 'cf-connecting-ip': `10.3.3.${i}` })
    // One household has a whole range of the new addresses to itself.
    for (let i = 0; i < 6; i++) await send({ ...person, name: `Range ${i}`, t: minutes(1) }, `2001:db8:1:2:${i}::${i}`)
    const marked = (await stored()).filter((d) => d.doubt).map((d) => d.name)
    expect(marked).toEqual(['Invented 5', 'Range 5'])
    vi.stubEnv('BEHIND_CLOUDFLARE', 'yes')
    for (let i = 0; i < 3; i++) await send({ ...person, name: `Through Cloudflare ${i}`, t: minutes(1) }, '10.2.2.2', { 'cf-connecting-ip': `10.4.4.${i}` })
    vi.unstubAllEnvs()
    expect((await stored()).filter((d) => d.name.startsWith('Through') && !d.doubt)).toHaveLength(3)
  })
  it('a time stamp from weeks ago is stored with a remark', async () => {
    await send({ ...person, t: minutes(60 * 24 * 9) })
    expect((await stored())[0].doubt).toMatch(/more than a week ago/)
  })
  it('when the log cannot be written nothing is stored, so nobody is thanked for it', async () => {
    const quiet = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
    const real = payload.db.create.bind(payload.db)
    // As the database does it: the line is refused, and everything else of the same step goes with it.
    const broken = vi.spyOn(payload.db, 'create').mockImplementation((args) => real(args.collection === 'audit-log' ? { ...args, data: { ...args.data, user: 999_999 } } : args))
    const r = await send({ ...person, t: minutes(1) })
    broken.mockRestore(); quiet.mockRestore()
    expect(await stored()).toHaveLength(0)
    expect(r).toMatchObject({ status: 503, body: { ok: false } })
    expect(r.body.errors!.form).toContain('+91 98470 86990')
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
  const mail = vi.spyOn({ send: async (m: Record<string, unknown>) => void m }, 'send')
  const settle = async () => { while (later.length) await later.shift()!() }
  const jobs = async () => (await payload.find({ collection: 'payload-jobs' as never, limit: 100, depth: 0 })).docs as unknown as { id: number; waitUntil?: string }[]
  const seen = async () => renderToStaticMarkup(await Dashboard({ payload, user: { role: 'editor' } as never }))
  beforeEach(async () => {
    vi.stubEnv('SMTP_HOST', 'mail.test'); vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
    mail.mockReset().mockResolvedValue(undefined)
    vi.spyOn(payload, 'sendEmail').mockImplementation((m) => mail(m as never))
    later.length = 0
    await payload.delete({ collection: 'payload-jobs' as never, where: { id: { exists: true } } })
    await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@house.test' } as never })
  })
  afterEach(async () => { await settle(); vi.restoreAllMocks(); vi.unstubAllEnvs() })

  it('happens after the visitor has their answer, names the reason for doubt, and leaves plain spam to the admin', async () => {
    await send({ ...person, t: minutes(1), boutique: 'kochi', email: 'anita@visitor.test' })
    expect(mail).not.toHaveBeenCalled()
    await settle()
    await send({ ...person, name: 'No Stamp' })
    await send({ ...person, name: 'Robot', website: 'http://spam.test', t: minutes(1) })
    await settle()
    expect(mail.mock.calls.map(([m]) => m.subject)).toEqual(['Consultation request: Anita Test', 'Consultation request: No Stamp'])
    expect(mail.mock.calls[0][0]).toMatchObject({ to: 'house@house.test', replyTo: { address: 'anita@visitor.test' } })
    const docs = await stored()
    // The link leads to the site itself, whatever name the host gave the machine that answered.
    expect(mail.mock.calls[0][0].text).toContain(`https://house.test/admin/collections/enquiries/${docs[0].id}`)
    expect(mail.mock.calls[1][0].text).toMatch(/time stamp/)
    expect(docs.map((d) => [d.name, d.mail, d.mailedTo ?? null])).toEqual([['Anita Test', 'sent', 'house@house.test'], ['No Stamp', 'sent', 'house@house.test'], ['Robot', 'doubtful', null]])
    expect(await seen()).not.toMatch(/did not go out by mail/)
  })
  it('is tried again when the mail server is down, the admin says so meanwhile, and the log holds no name', async () => {
    const log = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
    mail.mockRejectedValue(new Error('connect ECONNREFUSED while sending to Anita Test'))
    expect((await send({ ...person, t: minutes(1) })).body.ok).toBe(true)
    await settle()
    const said = JSON.stringify(log.mock.calls, (_, v) => (v instanceof Error ? { message: v.message, stack: v.stack } : v))
    expect(said).toMatch(/could not be sent/)
    const waiting = await jobs()
    expect(said + JSON.stringify(waiting)).not.toMatch(/Anita/)
    expect((await stored())[0].mail).toBe('failed')
    expect(await seen()).toMatch(/1 of them did not go out by mail/)

    // Ten minutes later the timed call comes round, and the server answers again.
    expect(waiting).toHaveLength(1)
    await payload.update({ collection: 'payload-jobs' as never, id: waiting[0].id, data: { waitUntil: new Date(Date.now() - 1000).toISOString() } as never })
    mail.mockReset().mockResolvedValue(undefined)
    await payload.jobs.run()
    expect(mail).toHaveBeenCalledTimes(1)
    expect((await stored())[0].mail).toBe('sent')
    expect(await jobs()).toHaveLength(0)
  })
  it('without a mail server is said on the first screen of the admin', async () => {
    vi.stubEnv('SMTP_HOST', '')
    await send({ ...person, t: minutes(1) })
    await settle()
    expect((await stored())[0].mail).toBe('off')
    expect(await seen()).toMatch(/1 of them did not go out by mail/)
  })
  it('stops one by one when very many arrive in an hour: they are stored, and one mail says so', async () => {
    await Promise.all(Array.from({ length: 60 }, (_, i) => payload.create({ collection: 'enquiries', data: { name: `Early ${i}`, phone: '+919000000002', status: 'new', mail: 'sent', sender: `s${i}` } as never })))
    for (let i = 0; i < 3; i++) await send({ ...person, name: `Late ${i}`, t: minutes(1) })
    await settle()
    const late = (await stored()).filter((d) => d.name.startsWith('Late'))
    expect(late.map((d) => d.mail)).toEqual(['many', 'many', 'many'])
    expect(late[0].doubt).toMatch(/very many/i)
    expect(mail).toHaveBeenCalledTimes(1)
    expect(mail.mock.calls[0][0].subject).toMatch(/very many requests/i)
    expect(mail.mock.calls[0][0].text).not.toMatch(/Late/)
  })
  it('leaves no line in the audit log for the notes the site makes itself', async () => {
    const before = (await payload.count({ collection: 'audit-log' })).totalDocs
    await send({ ...person, t: minutes(1) })
    await settle()
    expect((await payload.count({ collection: 'audit-log' })).totalDocs).toBe(before + 1)
  })
})
