import { getPayload, type Payload } from 'payload'
import { createElement } from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Complaint } from '@/lib/orders/contract'
import config from '@/payload.config'
import { aHouse, draw, each, loose, words } from '../draw'
import { NOW } from '../shop'

/** Complaints: the form, what is recorded and shown once, the page that says how far it has come, and the mails that are due (13.8, 15.5). */
let ip = '10.7.0.1'
vi.mock('next/cache', () => ({ revalidatePath: () => {}, refresh: () => {} }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers({ 'x-forwarded-for': ip }) }))
let payload: Payload, line = 0
const minutes = (n: number) => vi.setSystemTime(NOW.getTime() + n * 60_000)
const site = (data: object) => payload.updateGlobal({ slug: 'site-settings', data: data as never, context: { internal: true } })
const selling = (data: object) => payload.updateGlobal({ slug: 'selling', data: data as never, context: { internal: true } })
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  payload = await getPayload({ config: await config }); await aHouse(payload)
}, 120_000)
beforeEach(async () => {
  minutes(0); ip = `10.7.${++line}.1`
  await payload.delete({ collection: 'order-events', where: { complaint: { exists: true } } }); await payload.delete({ collection: 'complaints', where: { id: { exists: true } } })
})
afterEach(() => { vi.restoreAllMocks() })
afterAll(async () => { vi.useRealTimers(); await payload.db.destroy?.() })

const OFFICER = { name: 'Test Officer', title: 'Officer for complaints', phone: '+91 98000 00003', email: 'help@test.invalid' }
const GOOD = { name: 'Anita Test', phone: '98000 00009', email: 'anita@test.invalid', orderNumber: 'W2627-0001', text: 'The clasp opens by itself.\n\nPlease repair it.' }
const send = async (fields: Record<string, string> = {}) => {
  const { complain } = await import('@/app/(frontend)/complaints/action'), form = new FormData()
  for (const [name, value] of Object.entries({ ...GOOD, website: '', ...fields })) form.append(name, value)
  return complain({ values: {}, errors: {}, form: null, kept: null, n: 0 }, form)
}
const rows = async () => (await payload.find({ collection: 'complaints', sort: 'id', limit: 500, depth: 0, showHiddenFields: true })).docs as Complaint[]
const mails = async () => (await payload.find({ collection: 'order-events', where: { complaint: { exists: true } }, sort: 'id', depth: 0 })).docs.map((e) => [e.kind, e.what, e.to, e.complaint, e.at === e.dueAt])
const page = async () => { const { default: Page } = await import('@/app/(frontend)/complaints/page'); return Page().then((x) => draw(x), (e) => { if (!e?.digest) throw e; return e.digest as string }) }
const follow = async (number: string) => { const { default: Page } = await import('@/app/(frontend)/complaints/[number]/page'); return Page({ params: Promise.resolve({ number }) }).then((x) => draw(x), (e) => { if (!e?.digest) throw e; return e.digest as string }) }
/** What somebody sees who has sent this. */
const answered = async (state: Awaited<ReturnType<typeof send>>) => { const { ComplaintForm } = await import('@/components/shop/ComplaintForm'); return draw(createElement(ComplaintForm, { action: async () => state, first: state, lead: 'Tell us what went wrong.', notice: 'The notice.' })) }

describe('the form for complaints', () => {
  it('is there as soon as somebody is named for complaints, also while nothing can be bought', async () => {
    await site({ complaints: { ...OFFICER, title: '' } })
    expect(await page()).toContain('404')
    await site({ complaints: OFFICER }); await selling({ on: false })
    const html = await page(), text = words(html)
    expect([each(html, 'h1'), each(html, 'label').filter((l) => l !== 'Website'), each(html, 'button'), loose(html)]).toEqual([['Complaints'], ['Your name', 'Phone', 'E-mail', 'Order number (optional)', 'What happened?'], ['Send the complaint'], []])
    for (const said of ['Tell us what went wrong. Test Officer, Officer for complaints, confirms every complaint within 48 hours and settles it within one month.', 'One of the two is enough. With an e-mail address you get a copy at once. With a telephone number only, we send it by WhatsApp or post.',
      'You can also tell us here if something on this site is misleading.', 'We use your name and number only to deal with your complaint. Test House LLP, A street, Kochi 682001, keeps it for 3 years.', 'Would you rather talk to us?']) expect(text).toContain(said)
    // Before the legal name is entered the house stands there under its own name.
    await selling({ legalName: null, headOffice: null })
    expect(words(await page())).toMatch(/only to deal with your complaint\. [^.(]+ keeps it for 3 years\./)
    await selling({ on: true, legalName: 'Test House LLP', headOffice: 'A street, Kochi 682001' })
  })
  it('says what is missing or cannot be right, keeps what was typed, and records nothing', async () => {
    const wrong = async (fields: Record<string, string>) => { const { errors, form, kept, values } = await send(fields); expect([form, kept, values.name]).toEqual([null, null, { ...GOOD, ...fields }.name]); return errors }
    expect(await wrong({ name: ' ', phone: '', email: ' ', text: '\n' })).toEqual({ name: 'Please tell us your name.', phone: 'Please give us a phone number or an e-mail address, so that we can answer.', text: 'Please tell us what happened.' })
    expect(await wrong({ text: 'a'.repeat(4001) })).toEqual({ text: 'Please keep it under 4,000 characters.' })
    // An answer has to arrive, so what is given has to be whole, also when the other one would be enough.
    expect(Object.keys(await wrong({ phone: '12345' }))).toEqual(['phone'])
    expect(Object.keys(await wrong({ email: 'anita@' }))).toEqual(['email'])
    expect(await rows()).toEqual([])
    const html = await answered(await send({ name: '' }))
    expect([each(html, 'h2'), /value="98000 00009"/.test(html), loose(html)]).toEqual([['Please look at this field again'], true, []])
  })
  it('records it with a number and its dates, and shows once what was recorded', async () => {
    const state = await send(), [row] = await rows(), html = await answered(state), text = words(html)
    expect(row).toMatchObject({ number: expect.stringMatching(/^[0-9A-Z]{10}$/), name: 'Anita Test', phone: '+919800000009', email: 'anita@test.invalid', orderNumber: 'W2627-0001', text: GOOD.text, via: 'site', state: 'new', receivedAt: NOW.toISOString(), sender: expect.stringMatching(/^[0-9a-f]{32}$/) })
    expect([each(html, 'h2'), html.includes('<form'), loose(html)]).toEqual([[`Your complaint has the number ${row.number}.`], false, []])
    for (const said of ['We received it on 26 December 2026. Test Officer settles it by 26 January 2027. This is what we have recorded:', 'The clasp opens by itself.', 'Please repair it.', 'Anita Test', '+91 98000 00009', 'anita@test.invalid', 'W2627-0001', 'Please photograph or print this page. You can follow the complaint at ']) expect(text).toContain(said)
    expect(html).toContain(`/complaints/${row.number}"`)
    expect(await mails()).toEqual([['mail', 'complaint', 'buyer', row.id, true], ['mail', 'house-complaint', 'house', row.id, true]])
  })
  it('takes a telephone number alone or an address alone, and promises no copy that nobody can send', async () => {
    const one = await send({ email: '', orderNumber: '' }), html = await answered(one)
    expect([one.errors, (await mails()).map((m) => m[1]), /E-mail|Order number/.test(words(html))]).toEqual([{}, ['house-complaint'], false])
    ip = '10.7.99.1'
    expect((await send({ phone: '' })).errors).toEqual({})
    expect((await rows()).map((c) => [c.phone, c.email])).toEqual([['+919800000009', null], [null, 'anita@test.invalid']])
  })
  it('answers a second tap with the same number, and takes a changed text as another complaint', async () => {
    const first = await send(); minutes(9)
    expect((await send()).kept).toEqual(first.kept)
    expect((await send({ text: 'Something else.' })).kept!.number).not.toBe(first.kept!.number)
    minutes(11)
    expect((await send()).kept!.number).not.toBe(first.kept!.number)
    expect(await rows()).toHaveLength(3)
  })
  it('cannot be used to flood us, or to send mails to strangers', async () => {
    const CALL = 'Please call Kochi +91 98000 00001 or Calicut +91 98000 00002.'
    // Only a machine fills in a field that nobody sees.
    expect(await send({ website: 'x' })).toMatchObject({ kept: null, form: `Your complaint could not be recorded just now. ${CALL}`, values: { text: GOOD.text } })
    for (let i = 0; i < 5; i++) expect((await send({ text: `${i}` })).kept).toBeTruthy()
    expect(await send({ text: 'the sixth' })).toMatchObject({ kept: null, form: `Too many complaints have come from this connection. ${CALL}`, values: { text: 'the sixth' } })
    expect(await rows()).toHaveLength(5)
    minutes(61)
    expect((await send({ text: 'an hour later' })).kept).toBeTruthy()
    // Another line, and then very many of them.
    ip = '10.7.98.1'
    expect((await send()).kept).toBeTruthy()
    vi.spyOn(payload, 'count').mockImplementation(async (o) => ({ totalDocs: JSON.stringify(o.where).includes('sender') ? 0 : 300 }))
    expect(await send({ text: 'too much' })).toMatchObject({ kept: null, form: `Very many complaints came in today, and yours could not be recorded. ${CALL}` })
  })
  it('nor by sending many in one moment, and a double tap is one complaint', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => send({ text: `At once ${i}` })))
    expect([all.filter((x) => x.kept).length, (await rows()).length, (await mails()).filter(([, , to]) => to === 'buyer').length]).toEqual([5, 5, 5])
    ip = '10.7.99.1'
    const [a, b] = await Promise.all([send({ text: 'Tapped twice' }), send({ text: 'Tapped twice' })])
    expect(a.kept?.number).toBe(b.kept?.number)
    expect(await rows()).toHaveLength(6)
  })
  it('says so when it could not be recorded, and whom to call, and writes nothing private into the log', async () => {
    const logged = vi.spyOn(payload.logger, 'error').mockImplementation(() => {}); vi.spyOn(payload, 'create').mockRejectedValue(new Error(`invalid input: ${GOOD.name}, ${GOOD.text}`))
    const state = await send()
    expect(state).toMatchObject({ kept: null, form: 'Your complaint could not be recorded just now. Please call Kochi +91 98000 00001 or Calicut +91 98000 00002.', values: { name: GOOD.name, text: GOOD.text } })
    expect(logged).toHaveBeenCalled(); expect(JSON.stringify(logged.mock.calls)).not.toMatch(/Anita|clasp/)
  })
})

describe('how far a complaint has come', () => {
  it('its page says number, dates and state, and never who wrote what', async () => {
    const { kept } = await send(), [row] = await rows(), look = async () => { const html = await follow(kept!.number), text = words(html); expect(text).not.toMatch(/Anita|clasp|98000 00009|anita@/); return { html, text } }
    const now = await look()
    expect(each(now.html, 'h1')).toEqual([`Complaint ${row.number}`])
    for (const said of ['26 December 2026', '26 January 2027', 'It is being looked at.', 'You can also call the National Consumer Helpline, 1915.']) expect(now.text).toContain(said)
    minutes(60 * 24 * 5)
    await payload.update({ collection: 'complaints', id: row.id, data: { state: 'settled', answer: 'We have repaired it.' } })
    // The mail with the answer has not left yet.
    expect((await look()).text).toMatch(/It was settled on 31 December 2026\. /)
    await payload.update({ collection: 'order-events', where: { what: { equals: 'complaint-answer' } }, data: { doneAt: new Date().toISOString() } })
    const settled = await look()
    expect(settled.text).toContain('It was settled on 31 December 2026, and the answer was sent to you.'); expect(settled.text).not.toMatch(/being looked at|We have repaired it/)
  })
  it('a number that nobody has is a page that does not exist', async () => {
    for (const number of ['AAAAAAAAAA', 'x', '../order', '']) expect(await follow(number), number).toContain('404')
    const { metadata } = await import('@/app/(frontend)/complaints/[number]/page')
    expect(metadata).toMatchObject({ robots: { index: false, follow: false }, formatDetection: { telephone: false } })
  })
})

describe('a complaint that staff type in or answer', () => {
  const typed = (data: object) => payload.create({ collection: 'complaints', data: { name: 'Anita Test', text: 'By telephone.', via: 'phone', ...data } as never })
  it('is confirmed by mail where there is an address, unless the copy has gone another way', async () => {
    await typed({ email: 'anita@test.invalid' }); await typed({ phone: '+919800000009' }); await typed({ email: 'anita@test.invalid', copySentAt: NOW.toISOString(), copySentBy: 'post' })
    expect((await mails()).map((m) => m[1])).toEqual(['complaint', 'house-complaint', 'house-complaint', 'house-complaint'])
  })
  it('the answer goes out once, when it is settled, and only where there is an address', async () => {
    const one = await typed({ email: 'anita@test.invalid' }), other = await typed({ phone: '+919800000009' }), answers = async () => (await mails()).filter((m) => m[1] === 'complaint-answer').map((m) => m[3])
    const save = (id: number, data: object) => payload.update({ collection: 'complaints', id, data: data as never })
    await save(one.id, { state: 'in-hand' }); expect(await answers()).toEqual([])
    await save(one.id, { state: 'settled', answer: 'Repaired.' }); await save(one.id, { answer: 'Repaired today.' }); await save(other.id, { state: 'settled', answer: 'Told by telephone.' })
    expect(await answers()).toEqual([one.id])
    await save(one.id, { state: 'in-hand' }); await save(one.id, { state: 'settled', answer: 'Repaired again.' })
    expect(await answers()).toEqual([one.id, one.id])
  })
})
