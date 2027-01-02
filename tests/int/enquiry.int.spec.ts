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
  // The third is not open yet, so no visitor hears of it: every sentence below that gives the numbers gives two.
  for (const [name, slug, phone, _status] of [['Kochi', 'kochi', '+91 98470 86990', 'published'], ['Calicut', 'calicut', '+91 98470 86002', 'published'], ['Aluva', 'aluva', '+91 98470 86004', 'draft']])
    await payload.create({ collection: 'boutiques', data: { name, slug, phone, streetAddress: 'Test', locality: name, hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status } as never })
}, 120_000)
beforeEach(async () => { await payload.delete({ collection: 'enquiries', where: { id: { exists: true } } }) })
afterAll(async () => { await payload.db.destroy?.() })

describe('the form without JavaScript', () => {
  const post = async (fields: Record<string, string>) => {
    const form = new FormData()
    for (const [k, v] of Object.entries(fields)) form.append(k, v)
    const r = await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'x-forwarded-for': `10.1.0.${++line}` }, body: form }))
    const address = r.headers.get('location')!
    return { status: r.status, address, to: new URL(address, 'http://localhost') }
  }
  it('answers on the contact page, whichever page the form says it came from', async () => {
    const r = await post({ ...person, page: '/shop/a-ring', t: minutes(1), piece: '7' })
    expect(r).toMatchObject({ status: 303, to: { pathname: '/contact', hash: '#enquire-form' } })
    // Whatever name the server knows itself by, behind a host that is often only "localhost": the visitor stays where they are.
    expect(r.address).toMatch(/^\/contact\?/)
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
  it('keeps the boutique that was chosen, and nothing that a person typed', async () => {
    const kept = async (boutique: string) => (await post({ ...person, phone: 'x', boutique, t: minutes(1) })).to.search
    expect(await kept('kochi')).toBe('?error=phone&boutique=kochi')
    expect(await kept('stores/kochi')).toBe('?error=phone&boutique=stores/kochi')
    for (const odd of ['Anita, 90000 00001', 'kochi&sent=1', 'a'.repeat(201), '../kochi?x', '']) expect(await kept(odd), odd).toBe('?error=phone')
  })
})

it('a request goes to the boutique that was chosen, however long its address on the site is', async () => {
  const slug = `the-boutique-on-the-by-pass-road-${'near-the-old-market-'.repeat(3)}kochi`
  const far = await payload.create({ collection: 'boutiques', data: { name: 'Far away', slug, phone: '+91 98470 86003', streetAddress: 'Test', locality: 'Kochi', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' } as never })
  await send({ ...person, boutique: slug, t: minutes(1) })
  const [doc] = await stored()
  await payload.delete({ collection: 'boutiques', id: far.id })
  expect(doc).toMatchObject({ boutiqueChoice: slug, boutique: far.id })
})
it('and to none that is not open yet', async () => {
  await send({ ...person, boutique: 'aluva', t: minutes(1) })
  expect((await stored())[0]).toMatchObject({ boutiqueChoice: 'aluva', boutique: null })
})

describe('whatever a stranger sends instead of the form', () => {
  const raw = async (type: string, body: BodyInit) => {
    const r = await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': type, accept: 'application/json', 'x-forwarded-for': `10.2.0.${++line}` }, body }))
    return { status: r.status, body: await r.json() }
  }
  const asks = { ok: false, errors: { name: 'Please give your name.', phone: 'Please give a phone or WhatsApp number.' } }
  it('is answered like an empty form', async () => {
    for (const body of ['null', '5', '"words"', '[]', '[null]', 'true', '{', '']) expect(await raw('application/json', body), body).toEqual({ status: 400, body: asks })
    expect(await raw('text/plain', 'null')).toEqual({ status: 400, body: asks })
    expect(await raw('application/json', JSON.stringify({ name: { a: 1 }, phone: 919000000001 }))).toEqual({ status: 400, body: asks })
  })
  it('and beside a name and a number it is left out, never a fault of the site', async () => {
    const log = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never)
    for (const [i, odd] of [null, 5, ['a'], { a: 'b' }, true].entries())
      expect(await send({ name: `Odd ${i}`, phone: '+91 90000 00001', message: odd, t: odd, piece: odd, website: odd, email: odd, boutique: odd, context: odd, page: odd }), JSON.stringify(odd)).toMatchObject({ status: 200, body: { ok: true } })
    expect(await send({ ...person, name: 'Null\u0000 Byte', message: 'A ring\u0000.\r\nFor my sister.', t: minutes(1) })).toMatchObject({ status: 200 })
    const form = new FormData()
    for (const [k, v] of Object.entries({ ...person, name: 'A File', t: minutes(1) })) form.append(k, v)
    form.set('message', new File(['x'], 'ring.png')); form.set('piece', new File(['x'], 'ring.png'))
    expect((await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { accept: 'application/json', 'x-forwarded-for': '10.2.1.1' }, body: form }))).status).toBe(200)
    expect(log).not.toHaveBeenCalled()
    log.mockRestore()
    const docs = await stored()
    expect(docs).toHaveLength(7)
    expect(docs[5]).toMatchObject({ name: 'Null Byte', message: 'A ring.\nFor my sister.' })
    expect(docs[6].message ?? null).toBeNull()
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
  it('a correction a moment later is a request of its own, whatever was corrected', async () => {
    const [one, two] = await Promise.all(['one', 'two'].map((n) => payload.create({ collection: 'pieces', data: { name: 'Solitaire ring', slug: `solitaire-${n}`, _status: 'published' } as never })))
    const first = { ...person, t: minutes(1), email: 'anita@visitr.test', boutique: 'kochi', page: '/shop/solitaire-one', piece: String(one.id), context: 'Enquiry: Solitaire ring' }
    for (const change of [{}, { email: 'anita@visitor.test' }, { boutique: 'calicut' }, { boutique: '' }, { piece: String(two.id) }, { page: '/shop/solitaire-two' }, { message: 'A ring for my mother.' }, { message: '' }, { name: 'Anita Tester' }, { phone: '+91 90000 00009' }])
      for (const _ of ['sent', 'sent again']) expect(await send({ ...first, ...change }), JSON.stringify(change)).toMatchObject({ status: 200, body: { ok: true } })
    const docs = await stored()
    expect(docs).toHaveLength(10)
    expect(docs.map((d) => [d.email, d.boutiqueChoice ?? null, d.piece, d.page]).slice(0, 6)).toEqual([
      ['anita@visitr.test', 'kochi', one.id, '/shop/solitaire-one'], ['anita@visitor.test', 'kochi', one.id, '/shop/solitaire-one'], ['anita@visitr.test', 'calicut', one.id, '/shop/solitaire-one'],
      ['anita@visitr.test', null, one.id, '/shop/solitaire-one'], ['anita@visitr.test', 'kochi', two.id, '/shop/solitaire-one'], ['anita@visitr.test', 'kochi', one.id, '/shop/solitaire-two'],
    ])
  })
  it('from the page of one boutique is about the one that was chosen in the form, and about none when it is for either', async () => {
    const from = { ...person, t: minutes(1), page: '/boutiques/kochi', context: 'Consultation at Kochi' }
    for (const boutique of ['kochi', 'calicut', '', 'closed-since']) expect((await send({ ...from, boutique })).status).toBe(200)
    expect((await stored()).map((d) => [d.boutiqueChoice ?? null, d.context])).toEqual([['kochi', 'Consultation at Kochi'], ['calicut', 'Consultation at Calicut'], [null, 'Consultation request'], ['closed-since', 'Consultation request']])
  })
  it('the same number written in another way is still the same request', async () => {
    for (const phone of ['+91 90000 00001', '90000 00001', '090000-00001']) await send({ ...person, phone, t: minutes(1) })
    expect((await stored()).map((d) => [d.phone, d.phoneTyped ?? null])).toEqual([['+919000000001', null]])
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
  it('a flood in one moment gets no further than one that comes bit by bit, and a double tap is one request', async () => {
    const all = await Promise.all(Array.from({ length: 40 }, (_, i) => send({ ...person, name: `Visitor ${i}`, t: minutes(1) }, '10.1.1.1')))
    expect([all.filter((r) => r.status === 200).length, all.filter((r) => r.status === 429).length, (await stored()).length]).toEqual([30, 10, 30])
    expect((await Promise.all([0, 1].map(() => send({ ...person, name: 'Tapped Twice', t: minutes(1) }, '10.1.1.2')))).map((r) => r.status)).toEqual([200, 200])
    expect((await stored()).filter((d) => d.name === 'Tapped Twice')).toHaveLength(1)
  })
  it('five hundred machines in a day keep out the next machine, and nobody else', async () => {
    const past = async (mail: string, doubt: string) => { for (let i = 0; i < 500; i += 50) await Promise.all(Array.from({ length: 50 }, (_, n) => payload.create({ collection: 'enquiries', data: { name: `Early ${i + n}`, phone: '+919000000002', status: 'new', mail, doubt, sender: 'one line' } as never }))) }
    // Marked, but taken for people. One line alone can send as many in seventeen hours.
    await past('sent', 'The form came without its time stamp. This can happen on a weak connection.')
    expect(await send({ ...person, name: 'No Stamp' })).toMatchObject({ status: 200, body: { ok: true } })
    expect(await send({ ...person, name: 'Extension', website: 'x', t: minutes(1) })).toMatchObject({ status: 200, body: { ok: true } })
    await payload.db.updateMany({ collection: 'enquiries', where: { name: { like: 'Early' } }, data: { mail: 'doubtful' } } as never)
    expect(await send({ ...person, name: 'No Stamp either' })).toMatchObject({ status: 200, body: { ok: true } })
    const refused = await send({ ...person, name: 'Extension again', website: 'x', t: minutes(1) })
    expect(refused.status).toBe(429)
    expect(refused.body.errors!.form).not.toMatch(/connection/)
    expect(refused.body.errors!.form).toMatch(/^Very many automated requests came in today, .*It was not stored\. Please call Kochi \+91 98470 86990 or Calicut \+91 98470 86002\.$/)
    // Nor do machines stop the mails about people. After five hundred marked people the first one came among very many, after five hundred machines the last one did not.
    expect((await payload.find({ collection: 'enquiries', where: { sender: { not_equals: 'one line' } }, sort: 'createdAt' })).docs.map((d) => [d.name, /Very many requests/.test(d.doubt!)])).toEqual([['No Stamp', true], ['Extension', false], ['No Stamp either', false]])
  })
  it('a sender cannot pretend to be somebody new each time', async () => {
    // Anybody can write this line into a request. It counts only when the request comes through Cloudflare.
    for (let i = 0; i < 6; i++) await send({ ...person, name: `Invented ${i}`, t: minutes(1) }, '10.2.2.2', { 'cf-connecting-ip': `10.3.3.${i}` })
    // One household has a whole range of the new addresses to itself.
    for (let i = 0; i < 6; i++) await send({ ...person, name: `Range ${i}`, t: minutes(1) }, `2001:db8:1:2:${i}::${i}`)
    const marked = (await stored()).filter((d) => d.doubt).map((d) => d.name)
    expect(marked).toEqual(['Invented 5', 'Range 5'])
    for (let i = 0; i < 8; i++) await send({ ...person, name: `Through Cloudflare ${i}`, t: minutes(1) }, i % 2 ? '104.23.9.9' : '2606:4700:3035::1', { 'cf-connecting-ip': `10.4.4.${i}` })
    expect((await stored()).filter((d) => d.name.startsWith('Through') && !d.doubt)).toHaveLength(8)
  })
  it('a time stamp from weeks ago is stored with a remark, and one that somebody made up is no fault of the site', async () => {
    await send({ ...person, t: minutes(60 * 24 * 9) })
    for (const [i, t] of [`${Date.now()}.${'é'.repeat(32)}`, `${Date.now()}.${'0'.repeat(32)}`, '1.', '.', 'x'].entries()) expect((await send({ ...person, message: `Made up ${i}`, t })).status, t).toBe(200)
    const [old, ...madeUp] = (await stored()).map((d) => d.doubt)
    expect(old).toMatch(/more than a week ago/)
    expect(madeUp).toEqual(Array(5).fill(expect.stringMatching(/not one of ours/)))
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

describe('when the database is gone, a visitor is given the numbers all the same', () => {
  const built = [{ place: 'Kochi', phone: '+91 98470 86990' }, { place: 'Calicut', phone: '+91 98470 86002' }]
  const pool = () => (payload.db as unknown as { pool: { connect: () => unknown; query: () => unknown } }).pool
  const gone = () => { for (const way of ['connect', 'query'] as const) vi.spyOn(pool(), way).mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })) }
  /** The route in a process that has just begun and has read nothing yet, with the numbers it was built with. */
  const begun = async (numbers: object[]) => {
    vi.resetModules(); vi.stubEnv('HOUSE_NUMBERS', JSON.stringify(numbers)); later.length = 0
    const route = await import('@/app/(frontend)/enquire/route')
    return async (name: string) => {
      const r = await route.POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-for': `10.5.0.${++line}` }, body: JSON.stringify({ ...person, name, t: minutes(1) }) }))
      return [r.status, ((await r.json()) as { errors?: { form: string } }).errors?.form]
    }
  }
  beforeEach(() => { vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined as never) })
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

  it('those the site was built with, as long as nothing has been read', async () => {
    const ask = await begun(built)
    gone()
    expect(await ask('Early')).toEqual([503, 'Your request could not be stored just now. Please call Kochi +91 98470 86990 or Calicut +91 98470 86002.'])
  })
  it('those of the boutiques, once a request went well', async () => {
    const ask = await begun([])
    expect(await ask('Before')).toEqual([200, undefined])
    for (const work of later.splice(0)) await work()
    gone()
    expect(await ask('After')).toEqual([503, 'Your request could not be stored just now. Please call Kochi +91 98470 86990 or Calicut +91 98470 86002.'])
  })
  it('without waiting long for a database that does not answer', async () => {
    const ask = await begun(built)
    vi.spyOn(payload, 'create').mockRejectedValue(new Error('gone'))
    vi.spyOn(payload, 'find').mockReturnValue(new Promise(() => undefined) as never)
    const began = Date.now()
    expect(await ask('Hanging')).toEqual([503, expect.stringContaining('Kochi +91 98470 86990')])
    expect(Date.now() - began).toBeLessThan(4000)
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
    // Links to pictures are what people send who want something made.
    await send({ ...person, name: 'Three Links', message: 'A ring like one of these: https://a.test/1 https://a.test/2 https://b.test/3', t: minutes(1) })
    // The form stood open while the key of the site was changed.
    await send({ ...person, name: 'Old Key', t: signTime('the key of yesterday', Date.now() - 60_000) })
    await settle()
    expect(mail.mock.calls.map(([m]) => m.subject)).toEqual(['Consultation request: Anita Test', 'Consultation request: No Stamp', 'Consultation request: Three Links', 'Consultation request: Old Key'])
    expect(mail.mock.calls[0][0]).toMatchObject({ to: 'house@house.test', replyTo: { address: 'anita@visitor.test' } })
    const docs = await stored()
    // The link leads to the site itself, whatever name the host gave the machine that answered.
    expect(mail.mock.calls[0][0].text).toContain(`https://house.test/admin/collections/enquiries/${docs[0].id}`)
    expect(mail.mock.calls[1][0].text).toMatch(/time stamp/)
    expect(mail.mock.calls[2][0].text).toMatch(/Note: The message holds more than two links/)
    expect(docs.map((d) => [d.name, d.mail, d.mailedTo ?? null])).toEqual([['Anita Test', 'sent', 'house@house.test'], ['No Stamp', 'sent', 'house@house.test'], ['Robot', 'doubtful', null], ['Three Links', 'sent', 'house@house.test'], ['Old Key', 'sent', 'house@house.test']])
    // What was mailed like every other request is named on the first screen like every other request.
    const first = await seen()
    expect(first).not.toMatch(/did not go out by mail/)
    expect(first).toMatch(/New enquiries <b>4<\/b>/)
    for (const name of ['Anita Test', 'No Stamp', 'Three Links', 'Old Key']) expect(first).toContain(name)
    expect(first).not.toContain('Robot')
    expect(first).toMatch(/1 more may not be from a person/)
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
    expect(await seen()).toMatch(/1 did not go out by mail/)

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
    expect(await seen()).toMatch(/1 did not go out by mail/)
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
  it('leaves no line in the record of changes for the notes the site makes itself', async () => {
    const before = (await payload.count({ collection: 'audit-log' })).totalDocs
    await send({ ...person, t: minutes(1) })
    await settle()
    expect((await payload.count({ collection: 'audit-log' })).totalDocs).toBe(before + 1)
  })
})
