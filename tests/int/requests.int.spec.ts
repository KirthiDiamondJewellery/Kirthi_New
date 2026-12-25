import { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { signTime } from '@/lib/enquiry'
import { keepHouse } from '@/lib/housekeeping'
import config from '@/payload.config'

const later: (() => unknown)[] = [], renewed = vi.fn()
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: (work: () => unknown) => { later.push(work) } }))
vi.mock('next/cache', () => ({ revalidatePath: renewed }))
const { POST } = await import('@/app/(frontend)/enquire/route')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const DAY = 24 * 3600_000, person = { name: 'Anita Test', phone: '+91 90000 00001', message: 'A ring for my sister.', page: '/shop/aurora', context: 'Piece enquiry' }
let payload: Payload
let kochi: number, calicut: number, piece: number
const make = async (collection: string, data: object, more: object = {}) => (await payload.create({ collection: collection as 'pieces', data: data as never, ...more })).id as number
beforeAll(async () => {
  vi.stubEnv('SMTP_HOST', 'mail.test')
  payload = await getPayload({ config: await config })
  const shop = { streetAddress: 'Test', phone: '+91 98470 86990', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' }
  kochi = await make('boutiques', { name: 'Kochi', slug: 'kochi', locality: 'Kochi', enquiryEmail: 'requests-kochi@house.test', email: 'kochi@house.test', ...shop })
  calicut = await make('boutiques', { name: 'Calicut', slug: 'calicut', locality: 'Calicut', email: 'calicut@house.test', ...shop })
  piece = await make('pieces', { name: 'Aurora ring', slug: 'aurora', _status: 'published' })
  await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@house.test' } as never })
}, 120_000)
afterAll(async () => { vi.unstubAllEnvs(); await payload.db.destroy?.() })

describe('a request', () => {
  const mail = vi.fn()
  const send = async (fields: object, ip: string) => (await POST(new NextRequest('http://localhost/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify({ ...person, t: signTime(process.env.PAYLOAD_SECRET!, Date.now() - 60_000), ...fields }) }))).status
  const stored = async () => (await payload.find({ collection: 'enquiries', sort: 'createdAt', limit: 200, depth: 0 })).docs
  beforeEach(async () => { mail.mockReset().mockResolvedValue(undefined); vi.spyOn(payload, 'sendEmail').mockImplementation((m) => mail(m as never)); later.length = 0; await payload.delete({ collection: 'enquiries', where: { id: { exists: true } } }) })

  it('goes to the address of the boutique that was chosen, with the number to call, and is kept with its piece', async () => {
    await send({ boutique: 'kochi', piece: String(piece) }, '10.1.0.1'); await send({ boutique: 'calicut', message: 'Another.' }, '10.1.0.2'); await send({ message: 'To whom it concerns.' }, '10.1.0.3')
    while (later.length) await later.shift()!()
    expect(mail.mock.calls.map(([m]) => m.to)).toEqual(['requests-kochi@house.test', 'calicut@house.test', 'house@house.test'])
    expect(mail.mock.calls[0][0].text).toMatch(/Phone: \+?91 ?90000 ?00001[\s\S]*Boutique: Kochi[\s\S]*Sent from: \/shop\/aurora[\s\S]*A ring for my sister\./)
    const docs = await stored()
    expect(docs.map((d) => [d.boutique ?? null, d.piece ?? null])).toEqual([[kochi, piece], [calicut, null], [null, null]])
    expect(JSON.stringify(docs)).not.toContain('10.1.0.')
    // Asked a second time, the job finds that the mail has gone out.
    await payload.jobs.queue({ task: 'mail-enquiry', input: { enquiry: docs[0].id as number, many: false } }); await payload.jobs.run()
    expect(mail).toHaveBeenCalledTimes(3)
  })
  it('is kept whenever it says something new, and again when the same is asked weeks later', async () => {
    await send({}, '10.1.0.4'); await send({}, '10.1.0.4')
    expect(await stored()).toHaveLength(1)
    await send({ message: 'And earrings, please.' }, '10.1.0.4')
    expect(await stored()).toHaveLength(2)
    for (const d of await stored()) await payload.db.updateOne({ collection: 'enquiries', id: d.id, data: { createdAt: new Date(Date.now() - 20 * DAY).toISOString() } as never })
    await send({}, '10.1.0.4')
    expect(await stored()).toHaveLength(3)
  })
  it('with a weak connection is still taken on a day with a hundred doubtful ones', async () => {
    await Promise.all(Array.from({ length: 100 }, (_, i) => make('enquiries', { name: `Robot ${i}`, phone: '+919000000002', status: 'new', mail: 'doubtful', sender: `s${i}`, doubt: 'x' })))
    expect(await send({ t: undefined }, '10.1.0.5')).toBe(200)
  })
})

describe('the pages are made new', () => {
  const all = ['/', 'layout'], prices = ['/(frontend)/shop/[slug]', 'page']
  it('whenever something is shown, changed or taken away, and every night', async () => {
    const picture = await make('media', { alt: 'A ring', provenance: 'original', source: 'Studio', takenOn: '2026-01-01' }, { file: { data: png, mimetype: 'image/png', name: 'a.png', size: png.length } })
    const quote = await make('testimonials', { kind: 'testimonial', source: 'Anita', text: 'Lovely.', consentConfirmed: true })
    const page = await make('pages', { title: 'A page', slug: 'a-page', _status: 'published' })
    await payload.updateGlobal({ slug: 'gold-rate', data: { rateDate: new Date().toISOString(), rate22: 11600, rate18: 9500, rate24: 12660 } as never, context: { internal: true } })
    const does: [string, () => Promise<unknown>, string[]][] = [
      ['a picture is taken off the site', () => payload.update({ collection: 'media', id: picture, data: { withheld: true } as never }), all],
      ['a customer’s words are withdrawn', () => payload.update({ collection: 'testimonials', id: quote, data: { consentConfirmed: false } }), all],
      ['a page changes', () => payload.update({ collection: 'pages', id: page, data: { title: 'Another title', _status: 'published' } }), all],
      ['a page is deleted', () => payload.delete({ collection: 'pages', id: page }), all],
      ['the facts change', () => payload.updateGlobal({ slug: 'facts', data: { gstPercent: 5 } as never }), all],
      ['the menu changes', () => payload.updateGlobal({ slug: 'navigation', data: {} as never }), all],
      ['the house’s own rate for 18kt alone changes', () => payload.updateGlobal({ slug: 'gold-rate', data: { own18: true, rate18: 9510 } as never, context: { internal: true } }), prices],
      ['the night comes', () => keepHouse(payload), all],
    ]
    const real: [string, unknown][] = []
    for (const [what, work] of does) { renewed.mockClear(); await work(); real.push([what, renewed.mock.calls[0] ?? 'nothing is made new']) }
    expect(real).toEqual(does.map(([what, , which]) => [what, which]))
  })
})
