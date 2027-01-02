import { readdirSync, readFileSync } from 'node:fs'
import { inspect } from 'node:util'
import { NextRequest } from 'next/server'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Answer } from '@/components/admin/Answer'
import { Dashboard } from '@/components/admin/Dashboard'
import { signTime } from '@/lib/enquiry'
import { mailFoot, sendMail } from '@/lib/mailFoot'
import config from '@/payload.config'

/** The mails about requests over hours and days: when the mail server is gone, when very many come at once, and when staff send one again. */
const later: (() => unknown)[] = []
// The library the admin is made of brings stylesheets, which only a browser reads. The button uses it to write "Sent" beside the request.
vi.mock('@payloadcms/ui', () => ({ useField: () => ({ setValue: () => undefined }) }))
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { later.push(work) } }))
const { POST } = await import('@/app/(frontend)/enquire/route')

let payload: Payload, line = 0
const token: Record<string, string> = {}
const mail = vi.fn(async (m: { to: string; subject: string; text: string; html?: string; from?: { name: string } }) => void m)
const MINUTE = 60_000
const send = async (fields: Record<string, unknown> = {}) => (await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-for': `10.0.0.${++line}` },
  body: JSON.stringify({ name: 'Anita Test', phone: '90000 00001', message: 'A ring for my sister.', page: '/contact', context: 'Consultation request', t: signTime(process.env.PAYLOAD_SECRET!, Date.now() - MINUTE), ...fields }) }))).status
const settle = async () => { while (later.length) await Promise.all(later.splice(0).map((work) => work())) }
type Job = { id: number; taskSlug: string; waitUntil?: string | null; hasError?: boolean; totalTried?: number }
const jobs = async () => (await payload.find({ collection: 'payload-jobs' as never, sort: 'createdAt', limit: 100, depth: 0 })).docs as unknown as Job[]
/** The timed call of the host, at a moment when everything that waits has come due. */
const timedCall = async () => {
  for (const j of await jobs()) if (j.waitUntil) await payload.update({ collection: 'payload-jobs' as never, id: j.id, data: { waitUntil: new Date(Date.now() - 1000).toISOString() } as never })
  await payload.jobs.run({ silent: true })
}
const stored = async () => (await payload.find({ collection: 'enquiries', sort: 'createdAt', limit: 100, depth: 0 })).docs
const firstScreen = async () => renderToStaticMarkup(await Dashboard({ payload, user: { role: 'editor' } as never }))
const ask = async (method: string, path: string, who?: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `JWT ${token[who]}` } : {}) }, body: data ? JSON.stringify(data) : undefined }) })
  return { status: r.status, body: (await r.json()) as { token: string; sentTo?: string; errors?: { message: string }[] } }
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'] as const) {
    const account = { email: `${role}@test.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, role } })
    token[role] = (await ask('POST', '/users/login', undefined, account)).body.token
  }
  const hours = [{ days: ['Monday'], opens: '10:00', closes: '19:00' }]
  await payload.create({ collection: 'boutiques', data: { name: 'Kirthi, Kochi', slug: 'kochi', phone: '+91 98470 86990', streetAddress: '1 Test Road,\nTest Junction, ', locality: 'Kochi', region: 'Kerala', postalCode: '682024', enquiryEmail: 'kochi@house.test', hours, _status: 'published' } as never })
  await payload.create({ collection: 'boutiques', data: { name: 'Kirthi, Calicut', slug: 'calicut', phone: '+91 98470 86002', streetAddress: '2 Test Road', locality: 'Calicut', hours, _status: 'published' } as never })
  await payload.create({ collection: 'boutiques', data: { name: 'Not open yet', slug: 'soon', phone: '+91 98470 86003', streetAddress: '3 Test Road', locality: 'Thrissur', email: 'soon@house.test', hours, _status: 'draft' } as never, draft: true })
}, 120_000)
beforeEach(async () => {
  vi.stubEnv('SMTP_HOST', 'mail.test'); vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
  mail.mockReset().mockResolvedValue(undefined)
  vi.spyOn(payload, 'sendEmail').mockImplementation((m) => mail(m as never))
  vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
  later.length = 0
  for (const collection of ['enquiries', 'payload-jobs'] as const) await payload.delete({ collection: collection as 'enquiries', where: { id: { exists: true } } })
  await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@house.test' } as never })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })
afterAll(async () => { await payload.db.destroy?.() })

describe('while the mail server takes nothing', () => {
  it('a mail is tried for two days, never more than two hours apart, and then the request says so', async () => {
    mail.mockRejectedValue(Object.assign(new Error('535 refused for Anita Test'), { code: 'EAUTH' }))
    await send(); await settle()
    const waits: number[] = []
    for (;;) {
      const [job] = await jobs()
      if (job.hasError) break
      waits.push(Math.round((Date.parse(job.waitUntil!) - Date.now()) / MINUTE))
      expect((await stored())[0].mail).toBe('failed')
      await timedCall()
    }
    expect(waits.slice(0, 7)).toEqual([5, 10, 20, 40, 80, 120, 120])
    expect(Math.max(...waits)).toBe(120)
    const hours = waits.reduce((a, b) => a + b, 0) / 60
    expect(hours).toBeGreaterThan(46)
    expect(hours).toBeLessThan(50)
    expect(mail).toHaveBeenCalledTimes(waits.length + 1)
    // No longer "Could not be sent yet": nothing will try it by itself any more.
    expect((await stored())[0].mail).toBe('given-up')
    expect(await firstScreen()).toMatch(/1 did not go out by mail/)
    // Neither the queue nor the log holds a word of the request, though the mail server repeats one. The log says why.
    const log = inspect(vi.mocked(payload.logger.error).mock.calls, { depth: 9 })
    expect(log).toMatch(/EAUTH/)
    for (const kept of [JSON.stringify(await jobs()), log]) expect(kept).not.toMatch(/Anita|90000/)
  })
})

describe('while very many requests come in, the mails about them are held back', () => {
  const crowd = () => Promise.all(Array.from({ length: 60 }, (_, i) => payload.create({ collection: 'enquiries', data: { name: `Early ${i}`, phone: '+919000000002', status: 'done', mail: 'sent', sender: `s${i}` } as never })))
  const subjects = () => mail.mock.calls.map(([m]) => m.subject)
  it('the house hears of it at once, and again every three hours with how many wait, until it is over', async () => {
    await crowd()
    await send({ name: 'Late 1' }); await settle()
    expect(subjects()).toEqual(['Very many requests are coming in from the website'])
    expect(mail.mock.calls[0][0].text).toMatch(/not mailed one by one/)
    expect(mail.mock.calls[0][0].text).toContain('1 of them waits for an answer in the admin:\nhttps://house.test/admin/collections/enquiries')
    // Everybody who would have got a mail for each, and nobody whose boutique is not open.
    expect(mail.mock.calls[0][0].to).toBe('house@house.test, kochi@house.test')

    for (let i = 2; i <= 5; i++) await send({ name: `Late ${i}` })
    await settle()
    expect(mail).toHaveBeenCalledTimes(1)
    const [next, ...others] = await jobs()
    expect(others).toEqual([])
    expect(Math.round((Date.parse(next.waitUntil!) - Date.now()) / MINUTE)).toBe(180)

    // Somebody has answered two of them by then.
    for (const e of (await stored()).filter((d) => /Late [12]/.test(d.name))) await payload.update({ collection: 'enquiries', id: e.id, data: { status: 'done' } })
    await timedCall()
    expect(mail).toHaveBeenCalledTimes(2)
    expect(mail.mock.calls[1][0].text).toContain('3 of them wait for an answer in the admin:')
    expect(mail.mock.calls.map(([m]) => m.text).join()).not.toMatch(/Late/)

    // Nobody else has come in the three hours after that.
    await timedCall()
    expect(mail).toHaveBeenCalledTimes(2)
    expect(await jobs()).toEqual([])
    expect(await firstScreen()).toMatch(/3 did not go out by mail/)
  })
  it('once, however many arrive in the same moment', async () => {
    await crowd()
    await Promise.all(Array.from({ length: 6 }, (_, i) => send({ name: `Late ${i}` })))
    await settle()
    expect(mail).toHaveBeenCalledTimes(1)
    expect(await jobs()).toHaveLength(1)
  })
  it('also when the timed call does not come: then the next request brings the mail that is due', async () => {
    await crowd()
    await send({ name: 'Late 1' }); await settle()
    const [due] = await jobs()
    await payload.update({ collection: 'payload-jobs' as never, id: due.id, data: { waitUntil: new Date(Date.now() - 1000).toISOString() } as never })
    await send({ name: 'Late 2' }); await settle()
    expect(mail).toHaveBeenCalledTimes(2)
    expect(mail.mock.calls[1][0].text).toContain('2 of them wait')
  })
  it('also when that mail was cut off in the middle: a quarter of an hour later the next request brings a new one', async () => {
    await crowd()
    await send({ name: 'Late 1' })
    // The host has ended the call while the mail went out. The queue believes for ever that somebody is at work on it.
    later.length = 0
    const [job] = await jobs()
    const begun = (minutes: number) => payload.db.updateOne({ collection: 'payload-jobs' as never, id: job.id, data: { processing: true, updatedAt: new Date(Date.now() - minutes * MINUTE).toISOString() } })
    await begun(5)
    await send({ name: 'Late 2' }); await settle()
    expect(mail).not.toHaveBeenCalled()
    await begun(20)
    await send({ name: 'Late 3' }); await settle()
    expect(subjects()).toEqual(['Very many requests are coming in from the website'])
    expect(mail.mock.calls[0][0].text).toContain('3 of them wait')
  })
  it('and when the mail server is gone as well, it hears of it later', async () => {
    await crowd()
    mail.mockRejectedValue(new Error('gone'))
    await send({ name: 'Late 1' }); await settle()
    mail.mockReset().mockResolvedValue(undefined)
    await timedCall()
    expect(subjects()).toEqual(['Very many requests are coming in from the website'])
  })
})

describe('a mail that did not go out is sent with one press', () => {
  const make = async (state: string | null, extra = {}) => (await payload.create({ collection: 'enquiries', data: { name: 'Anita Test', phone: '+919000000001', message: 'A ring.', status: 'new', mail: state, ...extra } as never })).id
  const press = (id: number, who?: string) => ask('POST', `/enquiries/${id}/mail`, who)
  const read = async (id: number) => { const e = await payload.findByID({ collection: 'enquiries', id }); return [e.mail, e.mailedTo ?? null] }

  it.each(['given-up', 'failed', 'many', 'off', 'doubtful'])('by an editor or the owner, whatever kept it back: %s', async (state) => {
    const id = await make(state)
    expect(await press(id, state === 'many' ? 'owner' : 'editor')).toEqual({ status: 200, body: { sentTo: 'house@house.test' } })
    expect(mail).toHaveBeenCalledTimes(1)
    expect(mail.mock.calls[0][0]).toMatchObject({ to: 'house@house.test', subject: 'Consultation request: Anita Test', text: expect.stringContaining('A ring.') })
    expect(await read(id)).toEqual(['sent', 'house@house.test'])
    // It stands in the record of changes as the act of a person, and without the name of the customer.
    const [act] = (await payload.find({ collection: 'audit-log', sort: '-id', limit: 1, depth: 0 })).docs
    expect(act).toMatchObject({ action: 'updated', userEmail: state === 'many' ? 'owner@test.invalid' : 'editor@test.invalid', area: 'enquiries', document: String(id) })
    expect(JSON.stringify(act)).not.toContain('Anita')
  })
  it('by nobody else', async () => {
    const id = await make('given-up')
    for (const who of [undefined, 'contributor']) expect((await press(id, who)).status, String(who)).toBe(403)
    expect(mail).not.toHaveBeenCalled()
    expect(await read(id)).toEqual(['given-up', null])
  })
  it('and when it fails again, the press says so and the request stays as it was', async () => {
    const id = await make('given-up')
    mail.mockRejectedValue(Object.assign(new Error('refused for Anita Test'), { code: 'ECONNREFUSED' }))
    const r = await press(id, 'editor')
    expect(r.status).toBe(424)
    expect(r.body.errors![0].message).toBe('The mail server did not take the mail. Try again later, or answer from here. Whoever looks after the site finds the reason in the log: ECONNREFUSED.')
    expect(await read(id)).toEqual(['given-up', null])
  })
  it('says what is missing when there is no address or no mail server', async () => {
    const id = await make('off')
    await payload.updateGlobal({ slug: 'site-settings', data: { email: null } as never })
    const lacks = await press(id, 'owner')
    expect([lacks.status, lacks.body.errors![0].message]).toEqual([400, 'There is no address to send it to. Enter one in the boutique under “Send enquiries for this boutique to”, or in Site settings under “Email”.'])
    vi.stubEnv('SMTP_HOST', '')
    expect((await press(id, 'owner')).body.errors![0].message).toBe('No mail server is set, so the site cannot send mails yet. Whoever looks after the site sets one.')
    expect(await read(id)).toEqual(['off', null])
  })
  it('never twice, and not one that is gone', async () => {
    const sent = await make('sent', { mailedTo: 'house@house.test' })
    expect(await press(sent, 'editor')).toMatchObject({ status: 409, body: { errors: [{ message: 'This mail has gone out already, to house@house.test.' }] } })
    expect((await press(999_999, 'editor')).status).toBe(404)
    expect(mail).not.toHaveBeenCalled()
  })
  it('is not tried again by itself after that', async () => {
    mail.mockRejectedValue(new Error('gone'))
    await send({ boutique: 'kochi' }); await settle()
    const [e] = await stored()
    mail.mockReset().mockResolvedValue(undefined)
    expect((await press(e.id, 'editor')).body).toEqual({ sentTo: 'kochi@house.test' })
    await timedCall()
    expect(mail).toHaveBeenCalledTimes(1)
    expect(await jobs()).toEqual([])
  })
  it('is offered above the request only where there is something to send', async () => {
    const offered = (data: object) => /Send the mail now/.test(renderToStaticMarkup(Answer({ data: { id: 7, phone: '+919000000001', ...data } } as never)))
    const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString()
    for (const state of ['given-up', 'failed', 'many', 'off', 'doubtful']) expect(offered({ mail: state, createdAt: ago(1) }), state).toBe(true)
    expect(offered({ mail: 'waiting', createdAt: ago(5) })).toBe(false)
    expect(offered({ mail: 'waiting', createdAt: ago(45) })).toBe(true)
    expect(offered({ mail: 'sent', createdAt: ago(45) })).toBe(false)
    vi.stubEnv('SMTP_HOST', '')
    expect(offered({ mail: 'off', createdAt: ago(45) }), 'without a mail server').toBe(false)
  })
})

describe('the links on the first screen', () => {
  it('lead to the requests they count, and to no others', async () => {
    const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString()
    for (const [name, mail, extra] of [['Told', 'sent'], ['With a remark', 'sent', { doubt: 'The form came without its time stamp.' }], ['Failed', 'failed'], ['Given up', 'given-up'], ['Held back', 'many'], ['No server', 'off'], ['Just now', 'waiting'], ['Stuck', 'waiting', { createdAt: ago(45) }], ['Robot', 'doubtful'], ['Dealt with', 'failed', { status: 'done' }]] as const)
      await payload.create({ collection: 'enquiries', data: { name, phone: '+919000000001', status: 'new', mail, ...extra } as never })
    const html = (await firstScreen()).replaceAll('&amp;', '&')
    // A remark alone sets nobody apart: only what no mail was sent about for that reason is counted for itself.
    expect(html).toContain('New enquiries <b>7</b>')
    const names = async (href: string) => {
      const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${href.replace('/admin/collections', '')}&limit=50`, { headers: { authorization: `JWT ${token.editor}` } }) })
      return ((await r.json()) as { docs: { name: string }[] }).docs.map((d) => d.name).sort()
    }
    const [, unsent, list] = /<strong>(\d+) did not go out by mail\.<\/strong> <a href="([^"]*)">/.exec(html)!
    expect([Number(unsent), await names(list)]).toEqual([5, ['Failed', 'Given up', 'Held back', 'No server', 'Stuck']])
    const [, link, count] = /<a href="([^"]*)">(\d+) more may not be from a person<\/a>/.exec(html)!
    expect([Number(count), await names(link)]).toEqual([2, ['Held back', 'Robot']])
  })
})

describe('every mail names its sender at the foot', () => {
  it('with the house, its boutiques, its address and who answers complaints, as far as they are filled in', async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@house.test', complaints: { name: 'A Person', title: 'Manager', phone: '+91 98470 86004', landline: '0484 400 0000', email: 'person@house.test' } } as never })
    const foot = 'Kirthi Diamond Jewellery\nKirthi, Kochi: 1 Test Road, Test Junction, Kochi, Kerala 682024. Telephone +91 98470 86990\nKirthi, Calicut: 2 Test Road, Calicut. Telephone +91 98470 86002\nEmail: house@house.test\nComplaints: A Person, Manager, +91 98470 86004, 0484 400 0000, person@house.test'
    expect(await mailFoot(payload)).toBe(foot)
    await send(); await settle()
    expect(mail.mock.calls[0][0].text.endsWith(`\n\n${foot}`)).toBe(true)
    expect(mail.mock.calls[0][0].text).toMatch(/^Name: Anita Test\nPhone: \+91 90000 00001 \(typed: 90000 00001\)\n/)
  })
  it('whatever the mail is about, because all of them go out through one door', async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@house.test', complaints: { name: 'A & B <Test>', title: null, phone: null, landline: null, email: null } } as never })
    mail.mockClear()
    await sendMail(payload, { to: 'a@test.invalid', subject: 'Test', html: '<p>Words.</p>' })
    expect(mail.mock.calls[0][0].from!.name).toBe('Kirthi Diamond Jewellery website')
    expect(mail.mock.calls[0][0].html).toMatch(/^<p>Words\.<\/p><p>Kirthi Diamond Jewellery<br>Kirthi, .*<br>Email: house@house\.test<br>Complaints: A &amp; B &lt;Test&gt;<\/p>$/)
    const src = new URL('../../src/', import.meta.url)
    expect((readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && readFileSync(new URL(f, src), 'utf8').includes('.sendEmail('))).toEqual(['lib/mailFoot.ts'])
  })
  it('and the boutiques stand in the order the owner gave them', async () => {
    const { docs } = await payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: 'name' }), told = async () => [...(await mailFoot(payload)).matchAll(/Kirthi, (\w+):/g)].map((m) => m[1])
    for (const wanted of [['Kochi', 'Calicut'], ['Calicut', 'Kochi']]) {
      for (const b of docs) await payload.update({ collection: 'boutiques', id: b.id, data: { sortOrder: wanted.findIndex((w) => b.name.endsWith(w)) + 1 } })
      expect(await told()).toEqual(wanted)
    }
  })
  it('and leaves out what is empty', async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { email: null, complaints: { name: ' ' } } as never })
    const { docs } = await payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } } })
    for (const b of docs) await payload.update({ collection: 'boutiques', id: b.id, data: { _status: 'draft' } })
    expect(await mailFoot(payload)).toBe('Kirthi Diamond Jewellery')
    for (const b of docs) await payload.update({ collection: 'boutiques', id: b.id, data: { _status: 'published' } })
  })
})
